import json
import threading
from app.config import settings

CONTINUITY_PROMPT_BATCH = """\
You are an academic writing analysis assistant. Your role is to support students, not to accuse them.

For each entry below, a citation appears near a claim but NOT in the same sentence.
Decide whether the claim is still discussing the source associated with that citation.

Consider:
- Pronoun or referential language connecting the claim back to the source
- Whether the topic of the claim continues from the citation sentence without a clear shift
- The citation's metadata as a sanity check on relevance

Return a JSON array with one object per entry, in the same order as the input.
Each object must have:
  "plausible": true | false
  "message": one short, friendly sentence explaining the reasoning

Return ONLY the JSON array, no explanation, no markdown fences.

ENTRIES:
{entries}
"""

_clients = {}
_clients_lock = threading.Lock()


def _get_client(provider: str = "deepseek"):
    if provider not in _clients:
        with _clients_lock:
            if provider not in _clients:
                from openai import OpenAI
                if provider == "openai":
                    _clients[provider] = (
                        OpenAI(
                            api_key=settings.openai_api_key,
                            base_url=settings.openai_base_url,
                            timeout=60.0,
                        ),
                        settings.openai_model,
                    )
                else:
                    _clients[provider] = (
                        OpenAI(
                            api_key=settings.deepseek_api_key,
                            base_url=settings.llm_base_url,
                            timeout=60.0,
                        ),
                        settings.llm_model,
                    )
    return _clients[provider]


def _parse_json(text: str):
    text = text.strip()
    if text.startswith("```"):
        text = text.split("```")[1]
        if text.startswith("json"):
            text = text[4:]
    return json.loads(text.strip())


def check_continuity_batch(
    items: list[dict],
    provider: str = "deepseek",
) -> list[dict]:
    """
    items: [{"claim": str, "candidate_sentence": str, "citation": str}, ...]
    Returns: [{"plausible": bool, "message": str}, ...]
    """
    if not items:
        return []

    entries_text = "\n\n".join(
        f"Entry {i + 1}:\n  Claim: {it['claim']}\n  Citation sentence: {it['candidate_sentence']}\n  Citation: {it['citation']}"
        for i, it in enumerate(items)
    )

    client, model_name = _get_client(provider)
    max_tokens = min(len(items) * 80 + 64, 4096)

    try:
        response = client.chat.completions.create(
            model=model_name,
            messages=[{"role": "user", "content": CONTINUITY_PROMPT_BATCH.format(entries=entries_text)}],
            temperature=0,
            max_tokens=max_tokens,
        )
        results = _parse_json(response.choices[0].message.content)
        if not isinstance(results, list):
            raise ValueError("expected list")
    except Exception as e:
        from app.repositories.log_repo import verify_logger
        verify_logger.warning("batch continuity check failed provider=%s error=%s", provider, e)
        results = []

    default = {"plausible": False, "message": "Could not assess continuity automatically."}
    while len(results) < len(items):
        results.append(default)
    return results[: len(items)]


def check_continuity(claim: str, candidate_sentence: str, citation: str, provider: str = "deepseek") -> dict:
    """Single-item wrapper kept for backwards compatibility."""
    results = check_continuity_batch(
        [{"claim": claim, "candidate_sentence": candidate_sentence, "citation": citation}],
        provider,
    )
    return results[0]
