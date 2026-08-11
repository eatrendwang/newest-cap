from types import SimpleNamespace

from app.nlp import continuity_checker, similarity_checker


class FakeCompletions:
    def __init__(self, content):
        self.content = content
        self.calls = []

    def create(self, **kwargs):
        self.calls.append(kwargs)
        return SimpleNamespace(
            choices=[SimpleNamespace(message=SimpleNamespace(content=self.content))]
        )


def fake_client(content):
    completions = FakeCompletions(content)
    return SimpleNamespace(chat=SimpleNamespace(completions=completions)), completions


def test_similarity_json_parser_accepts_markdown_fence():
    result = similarity_checker._parse_json(
        '```json\n{"assessment":"supports","confidence":"high","message":"Aligned."}\n```'
    )

    assert result["assessment"] == "supports"


def test_similarity_checker_sends_claim_and_provider_model(monkeypatch):
    client, completions = fake_client(
        '[{"assessment":"partial","confidence":"medium","message":"Review it."}]'
    )
    monkeypatch.setattr(
        similarity_checker,
        "get_llm_client_and_model",
        lambda provider: (client, "test-model"),
    )

    result = similarity_checker.check_similarity("A claim", "A source", "openai")

    assert result["assessment"] == "partial"
    assert completions.calls[0]["model"] == "test-model"
    assert "A claim" in completions.calls[0]["messages"][0]["content"]


def test_continuity_json_parser_accepts_markdown_fence():
    result = continuity_checker._parse_json(
        '```json\n{"plausible":true,"message":"The topic continues."}\n```'
    )

    assert result["plausible"] is True


def test_continuity_checker_builds_context_prompt(monkeypatch):
    client, completions = fake_client('[{"plausible":false,"message":"Topic changed."}]')
    monkeypatch.setattr(continuity_checker, "_get_client", lambda provider: (client, "test-model"))

    result = continuity_checker.check_continuity(
        "The new claim.",
        "The source sentence (Smith, 2021).",
        "Reliable Research",
    )

    assert result["plausible"] is False
    prompt = completions.calls[0]["messages"][0]["content"]
    assert "The new claim." in prompt
    assert "Reliable Research" in prompt


def test_check_continuity_batch_returns_one_result_per_item(monkeypatch):
    client, completions = fake_client('[{"plausible":true,"message":"ok"},{"plausible":false,"message":"no"}]')
    monkeypatch.setattr(continuity_checker, "_get_client", lambda provider: (client, "test-model"))

    items = [
        {"claim": "Claim A", "candidate_sentence": "Sentence A (Smith, 2021).", "citation": "Source A"},
        {"claim": "Claim B", "candidate_sentence": "Sentence B (Jones, 2020).", "citation": "Source B"},
    ]
    results = continuity_checker.check_continuity_batch(items, "deepseek")

    assert len(results) == 2
    assert results[0]["plausible"] is True
    assert results[1]["plausible"] is False


def test_check_continuity_batch_pads_on_short_response(monkeypatch):
    """If LLM returns fewer results than items, missing ones get a default."""
    client, _ = fake_client('[{"plausible":true,"message":"ok"}]')
    monkeypatch.setattr(continuity_checker, "_get_client", lambda provider: (client, "test-model"))

    items = [
        {"claim": "C1", "candidate_sentence": "S1", "citation": "Ref1"},
        {"claim": "C2", "candidate_sentence": "S2", "citation": "Ref2"},
        {"claim": "C3", "candidate_sentence": "S3", "citation": "Ref3"},
    ]
    results = continuity_checker.check_continuity_batch(items)

    assert len(results) == 3
    assert results[0]["plausible"] is True
    assert results[1]["plausible"] is False  # default
    assert results[2]["plausible"] is False  # default


def test_check_continuity_batch_returns_empty_for_no_items(monkeypatch):
    results = continuity_checker.check_continuity_batch([])
    assert results == []
