import time
from types import SimpleNamespace

from app.nlp import claim_extractor


def test_parse_json_accepts_markdown_and_surrounding_text():
    parsed = claim_extractor._parse_json('Result:\n```json\n[{"text":"A claim","needs_citation":true}]\n```')

    assert parsed[0]["text"] == "A claim"


def test_parse_json_strips_fences_when_no_array_brackets():
    # Covers the else branch: text has fences but no [...] pattern
    parsed = claim_extractor._parse_json('```json\n{"key": "val"}\n```')

    assert parsed == {"key": "val"}


def test_make_chunks_overlaps_and_preserves_content(monkeypatch):
    monkeypatch.setattr(claim_extractor, "_CHUNK_SIZE", 40)
    text = "First sentence is factual. Second sentence is factual. Third sentence is factual."

    chunks = claim_extractor._make_chunks(text)

    assert len(chunks) > 1
    assert "First sentence" in chunks[0]
    assert any("Third sentence" in chunk for chunk in chunks)


def test_extract_claims_excludes_reference_list_and_deduplicates(monkeypatch):
    seen_chunks = []

    def fake_extract(chunk, provider):
        seen_chunks.append((chunk, provider))
        return [{"text": "A factual claim.", "needs_citation": True}]

    monkeypatch.setattr(claim_extractor, "_extract_chunk", fake_extract)
    text = "A factual claim. Another factual claim.\n\nReferences\nSmith, J. (2021). Source."

    result = claim_extractor.extract_claims(text, "openai")

    assert result == [{"text": "A factual claim.", "needs_citation": True}]
    assert all("References" not in chunk for chunk, _ in seen_chunks)
    assert all(provider == "openai" for _, provider in seen_chunks)


def test_extract_chunk_returns_empty_list_on_provider_error(monkeypatch):
    monkeypatch.setattr(
        claim_extractor,
        "get_llm_client_and_model",
        lambda provider: (_ for _ in ()).throw(RuntimeError("offline")),
    )
    monkeypatch.setattr(time, "sleep", lambda _: None)

    assert claim_extractor._extract_chunk("A claim.") == []


def test_extract_chunk_success(monkeypatch):
    payload = '[{"text": "Accuracy improved by 15%.", "needs_citation": true}]'
    fake_response = SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content=payload))]
    )
    fake_client = SimpleNamespace(
        chat=SimpleNamespace(
            completions=SimpleNamespace(create=lambda **_: fake_response)
        )
    )
    monkeypatch.setattr(
        claim_extractor, "get_llm_client_and_model", lambda p: (fake_client, "test-model")
    )

    result = claim_extractor._extract_chunk("Accuracy improved by 15%.")

    assert result == [{"text": "Accuracy improved by 15%.", "needs_citation": True}]


def test_extract_chunk_retries_on_empty_response(monkeypatch):
    """Empty LLM response (rate-limit signal) triggers retries with backoff."""
    call_count = [0]
    payload = '[{"text": "A claim.", "needs_citation": true}]'

    def fake_create(**_):
        call_count[0] += 1
        if call_count[0] < 3:
            # First two calls return empty string (rate-limited)
            return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=""))])
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=payload))])

    fake_client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=fake_create)))
    monkeypatch.setattr(claim_extractor, "get_llm_client_and_model", lambda p: (fake_client, "test-model"))
    monkeypatch.setattr(time, "sleep", lambda _: None)

    result = claim_extractor._extract_chunk("A claim.")

    assert result == [{"text": "A claim.", "needs_citation": True}]
    assert call_count[0] == 3


def test_extract_claims_uses_single_request_for_short_doc(monkeypatch):
    """Documents under the threshold are sent as one request, not chunked."""
    chunks_seen = []

    def fake_extract(chunk, provider):
        chunks_seen.append(chunk)
        return [{"text": "A claim.", "needs_citation": True}]

    monkeypatch.setattr(claim_extractor, "_extract_chunk", fake_extract)
    monkeypatch.setattr(claim_extractor, "_WHOLE_DOC_THRESHOLD", 10000)
    text = "A claim. " * 100  # ~900 chars, well under 10k threshold

    result = claim_extractor.extract_claims(text, "deepseek")

    assert len(chunks_seen) == 1
    assert result == [{"text": "A claim.", "needs_citation": True}]


def test_extract_claims_chunks_long_doc(monkeypatch):
    """Documents over the threshold are split into chunks."""
    chunks_seen = []

    def fake_extract(chunk, provider):
        chunks_seen.append(chunk)
        return [{"text": f"Claim from chunk {len(chunks_seen)}.", "needs_citation": True}]

    monkeypatch.setattr(claim_extractor, "_extract_chunk", fake_extract)
    monkeypatch.setattr(claim_extractor, "_CHUNK_SIZE", 50)
    monkeypatch.setattr(claim_extractor, "_WHOLE_DOC_THRESHOLD", 10)
    text = "First sentence is here. Second sentence follows. Third sentence ends."

    result = claim_extractor.extract_claims(text, "deepseek")

    assert len(chunks_seen) > 1
    assert len(result) > 0
    monkeypatch.setattr(claim_extractor, "_clients", {})
    captured = {}

    class FakeOpenAI:
        def __init__(self, api_key, base_url, timeout):
            captured["base_url"] = base_url

    monkeypatch.setattr(claim_extractor, "OpenAI", FakeOpenAI)

    client, model = claim_extractor.get_llm_client_and_model("deepseek")

    assert isinstance(client, FakeOpenAI)
    assert captured["base_url"] == claim_extractor.settings.llm_base_url


def test_get_llm_client_and_model_openai(monkeypatch):
    monkeypatch.setattr(claim_extractor, "_clients", {})
    captured = {}

    class FakeOpenAI:
        def __init__(self, api_key, base_url, timeout):
            captured["base_url"] = base_url

    monkeypatch.setattr(claim_extractor, "OpenAI", FakeOpenAI)

    client, model = claim_extractor.get_llm_client_and_model("openai")

    assert isinstance(client, FakeOpenAI)
    assert captured["base_url"] == claim_extractor.settings.openai_base_url
