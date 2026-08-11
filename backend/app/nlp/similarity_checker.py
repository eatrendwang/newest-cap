import json
import threading
from app.config import settings
from app.repositories.log_repo import nlp_logger

SIMILARITY_PROMPT = """\
You are an academic integrity assistant. Your role is to support students, not to accuse anyone.

Assess whether each citation plausibly supports its linked claim.
Use careful, non-accusatory language.

Return a JSON array with one object per pair, in the same order as the input.
Each object must have:
  "assessment": "supports" | "partial" | "mismatch" | "cannot_determine"
  "confidence": "high" | "medium" | "low"
  "message": one friendly sentence for the student explaining what to check

Return ONLY the JSON array, no explanation, no markdown fences.

PAIRS:
{pairs}
"""


def _parse_json(text: str):
    text = text.strip()
    if text.startswith("```"):
        text = text.split("```")[1]
        if text.startswith("json"):
            text = text[4:]
    return json.loads(text.strip())


_clients = {}
_clients_lock = threading.Lock()


def get_llm_client_and_model(provider: str = "deepseek"):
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
                        settings.openai_model
                    )
                else:
                    _clients[provider] = (
                        OpenAI(
                            api_key=settings.deepseek_api_key,
                            base_url=settings.llm_base_url,
                            timeout=60.0,
                        ),
                        settings.llm_model
                    )
    return _clients[provider]


def check_similarity_batch(pairs: list[dict], llm_provider: str = "deepseek") -> list[dict]:
    """
    Assess multiple claim-citation pairs in a single LLM call.
    pairs: [{"claim": str, "citation": str}, ...]
    Returns: [{"assessment": str, "confidence": str, "message": str}, ...]
    Missing/extra results are padded with cannot_determine defaults.
    """
    if not pairs:
        return []

    pairs_text = "\n\n".join(
        f"Pair {i+1}:\n  Claim: {p['claim']}\n  Citation: {p['citation']}"
        for i, p in enumerate(pairs)
    )

    client, model_name = get_llm_client_and_model(llm_provider)
    nlp_logger.info("batch similarity check provider=%s pairs=%d", llm_provider, len(pairs))

    # Allow ~150 tokens per pair for the response
    max_tokens = min(len(pairs) * 150 + 64, 4096)

    try:
        response = client.chat.completions.create(
            model=model_name,
            messages=[{"role": "user", "content": SIMILARITY_PROMPT.format(pairs=pairs_text)}],
            temperature=0,
            max_tokens=max_tokens,
        )
        results = _parse_json(response.choices[0].message.content)
        if not isinstance(results, list):
            raise ValueError("expected list")
    except Exception as e:
        nlp_logger.warning("batch similarity check failed provider=%s error=%s", llm_provider, e)
        results = []

    default = {"assessment": "cannot_determine", "confidence": "low", "message": "Could not assess this claim automatically."}
    # Pad or trim to match input length
    while len(results) < len(pairs):
        results.append(default)
    return results[:len(pairs)]


def check_similarity(claim: str, citation: str, llm_provider: str = "deepseek") -> dict:
    """Single-pair wrapper kept for backwards compatibility."""
    results = check_similarity_batch([{"claim": claim, "citation": citation}], llm_provider)
    return results[0]
