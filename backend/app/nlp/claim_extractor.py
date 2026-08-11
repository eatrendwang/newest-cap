import json
import re
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from openai import OpenAI
from app.config import settings
from app.repositories.log_repo import nlp_logger

_clients = {}
_SENTENCE_END = re.compile(r'(?<=[.!?])\s+(?=[A-Z])')
_REF_HEADER = re.compile(
    r'(?im)^\s*(?:(?:\d+|[IVXivx]+)[\.\s]+)?(references?|bibliography|works\s+cited|references?\s+list)\s*:?\s*$'
)
_CHUNK_SIZE = 4000
_OVERLAP_SENTENCES = 2
_MAX_ATTEMPTS = 6   # total attempts across all providers per chunk
_SWITCH_WAIT  = 2   # seconds between attempts; short because we switch providers
_WHOLE_DOC_THRESHOLD = 8000


_provider_reachable: dict[str, bool] = {}

_PROBE_URLS = {
    "deepseek": "https://api.deepseek.com/models",
    "openai":   "https://api.openai.com/v1/models",
}


def _check_reachable(provider: str, api_key: str) -> bool:
    """Quick TCP probe (4s connect timeout). Result cached for the process lifetime."""
    if provider in _provider_reachable:
        return _provider_reachable[provider]
    if not api_key:
        _provider_reachable[provider] = False
        return False
    import urllib.request, urllib.error
    url = _PROBE_URLS.get(provider, "")
    try:
        req = urllib.request.Request(url, headers={"Authorization": f"Bearer {api_key}"})
        with urllib.request.urlopen(req, timeout=4) as resp:
            ok = resp.status == 200
    except urllib.error.HTTPError as e:
        ok = e.code in (401, 429)   # key invalid / rate-limited → server IS reachable
    except Exception:
        ok = False
    _provider_reachable[provider] = ok
    nlp_logger.info("provider probe %s reachable=%s", provider, ok)
    return ok


def _secondary_provider(primary: str) -> str | None:
    """Return the other provider if its API key is configured AND reachable, else None."""
    if primary == "deepseek" and settings.openai_api_key:
        return "openai" if _check_reachable("openai", settings.openai_api_key) else None
    if primary == "openai" and settings.deepseek_api_key:
        return "deepseek" if _check_reachable("deepseek", settings.deepseek_api_key) else None
    return None


def get_llm_client_and_model(provider: str = "deepseek") -> tuple[OpenAI, str]:
    """Return and cache the API client and model for the selected provider."""
    nlp_logger.info("claim extraction provider=%s", provider)
    if provider not in _clients:
        # Fast connect timeout (5s) prevents long hangs when OpenAI is unreachable.
        # Read timeout (45s) allows the actual LLM inference to complete.
        from httpx import Timeout
        if provider == "openai":
            _clients[provider] = (
                OpenAI(
                    api_key=settings.openai_api_key,
                    base_url=settings.openai_base_url,
                    timeout=Timeout(5.0, read=45.0)
                ),
                settings.openai_model
            )
        else:
            _clients[provider] = (
                OpenAI(
                    api_key=settings.deepseek_api_key,
                    base_url=settings.llm_base_url,
                    timeout=Timeout(5.0, read=45.0)
                ),
                settings.llm_model
            )
    return _clients[provider]


CLAIM_PROMPT = """\
You are an academic writing analysis assistant.

Given the following academic text, identify ALL factual claims — both those that
already have a citation marker and those that do not.

A factual claim is a statement that asserts information about the world that can be
objectively verified or disproven using evidence.

Identify statements matching any of these categories:
1. Statistics or numerical facts (e.g. "accuracy improved by 15%", "affects 10% of women")
2. Causal or comparative statements (e.g. "Method A outperforms Method B by 8%")
3. Generalisations about populations or phenomena
4. Research findings attributed to prior work or to this work
5. Assertions about real-world conditions, events, or properties

Do NOT include:
- Pure implementation details the authors chose (e.g. "We set the batch size to 8")
- Section transitions or structural sentences (e.g. "This paper is organised as follows")
- Definitions or notation introductions

Return a JSON array. Each item must have:
- "text": the full sentence containing the claim, copied exactly as it appears in the input
- "needs_citation": true if the statement asserts a fact that should be supported by
  external evidence (regardless of whether a citation marker is already present in
  the sentence), false otherwise

Return only the JSON array, no explanation.

TEXT:
{text}
"""


def _parse_json(text: str):
    """Extract a JSON array from optional prose or Markdown fences."""
    text = text.strip()
    # Strip control characters that DeepSeek occasionally embeds in JSON output
    # (causes json.loads to raise "Invalid control character").
    text = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f]', '', text)
    match = re.search(r'\[.*\]', text, re.DOTALL)
    if match:
        text = match.group(0)
    else:
        # Remove Markdown fences when no array-shaped substring was found.
        text = re.sub(r'^```[a-zA-Z]*\s*', '', text)
        text = re.sub(r'\s*```$', '', text)
    return json.loads(text.strip())


def _make_chunks(text: str) -> list[str]:
    sentences = [s.strip() for s in _SENTENCE_END.split(text) if s.strip()]
    chunks = []
    i = 0
    while i < len(sentences):
        chunk_sentences = []
        length = 0
        j = i
        while j < len(sentences):
            s = sentences[j]
            if length + len(s) + 1 > _CHUNK_SIZE and chunk_sentences:
                break
            chunk_sentences.append(s)
            length += len(s) + 1
            j += 1
        chunks.append(" ".join(chunk_sentences))
        i = max(i + 1, j - _OVERLAP_SENTENCES)
    return chunks


def _extract_chunk(chunk: str, provider: str = "deepseek") -> list[dict]:
    """
    Extract claims from one chunk, alternating between providers on each failure.
    With two providers: A→B→A→B→A→B (6 attempts, 2s gap).
    With one provider:  A→A→A→A→A→A (6 attempts, 2s gap).
    Returns [] only after all attempts are exhausted.
    """
    secondary = _secondary_provider(provider)
    rotation = [provider, secondary] if secondary else [provider]
    last_exc = None

    for attempt in range(_MAX_ATTEMPTS):
        current = rotation[attempt % len(rotation)]
        try:
            client, model_name = get_llm_client_and_model(current)
            response = client.chat.completions.create(
                model=model_name,
                messages=[{"role": "user", "content": CLAIM_PROMPT.format(text=chunk)}],
                temperature=0,
                max_tokens=settings.llm_max_tokens_claims,
            )
            content = response.choices[0].message.content or ""
            if not content.strip():
                raise ValueError("empty LLM response (rate-limited or overloaded)")
            claims = _parse_json(content)
            nlp_logger.info(
                "claim chunk ok provider=%s attempt=%d/%d claims=%d",
                current, attempt + 1, _MAX_ATTEMPTS, len(claims),
            )
            return claims
        except Exception as exc:
            last_exc = exc
            next_p = rotation[(attempt + 1) % len(rotation)] if attempt < _MAX_ATTEMPTS - 1 else None
            nlp_logger.warning(
                "claim chunk fail attempt=%d/%d provider=%s error=%s%s",
                attempt + 1, _MAX_ATTEMPTS, current, exc,
                f" → switching to {next_p}" if next_p and next_p != current else " → retrying same" if next_p else " → giving up",
            )
            if attempt < _MAX_ATTEMPTS - 1:
                time.sleep(_SWITCH_WAIT)

    nlp_logger.warning("claim chunk gave up after %d attempts error=%s", _MAX_ATTEMPTS, last_exc)
    return []


def extract_claims(text: str, provider: str = "deepseek") -> list[dict]:
    ref_m = _REF_HEADER.search(text)
    body = text[:ref_m.start()] if ref_m else text

    if len(body) <= _WHOLE_DOC_THRESHOLD:
        # Single request — avoids inter-chunk rate limiting entirely.
        nlp_logger.info("claim extraction single-request chars=%d provider=%s", len(body), provider)
        results = [_extract_chunk(body, provider)]
    else:
        chunks = _make_chunks(body)
        secondary = _secondary_provider(provider)

        if secondary and len(chunks) > 1:
            # Dual-provider: even-indexed chunks → primary, odd-indexed → secondary.
            # Both run with max_workers=1 (serial within each provider) so neither
            # provider is flooded, but the two streams run concurrently.
            nlp_logger.info(
                "claim extraction dual-provider primary=%s secondary=%s chunks=%d",
                provider, secondary, len(chunks),
            )
            primary_chunks  = [(i, c) for i, c in enumerate(chunks) if i % 2 == 0]
            secondary_chunks = [(i, c) for i, c in enumerate(chunks) if i % 2 == 1]
            results = [None] * len(chunks)

            def _run_primary():
                for i, chunk in primary_chunks:
                    results[i] = _extract_chunk(chunk, provider)

            def _run_secondary():
                for i, chunk in secondary_chunks:
                    results[i] = _extract_chunk(chunk, secondary)

            with ThreadPoolExecutor(max_workers=2) as executor:
                f1 = executor.submit(_run_primary)
                f2 = executor.submit(_run_secondary)
                f1.result()
                f2.result()
        else:
            # Single-provider serial fallback.
            nlp_logger.info("claim extraction single-provider chunks=%d provider=%s", len(chunks), provider)
            results = [None] * len(chunks)
            with ThreadPoolExecutor(max_workers=1) as executor:
                future_to_idx = {executor.submit(_extract_chunk, chunk, provider): i for i, chunk in enumerate(chunks)}
                for future in as_completed(future_to_idx):
                    idx = future_to_idx[future]
                    results[idx] = future.result()

    seen_texts: set[str] = set()
    all_claims: list[dict] = []
    for claims in results:
        for claim in (claims or []):
            key = claim.get("text", "").strip().lower().rstrip('.!?')
            if key and key not in seen_texts:
                seen_texts.add(key)
                all_claims.append(claim)

    nlp_logger.info("claim extraction done total=%d", len(all_claims))
    return all_claims
