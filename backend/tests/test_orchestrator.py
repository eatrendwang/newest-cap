import json

from app.models.schemas import WarningLevel
from app.repositories import cache_repo
from app.services import orchestrator
from tests.factories import make_citation, make_claim


async def test_verification_pipeline_and_cache(monkeypatch):
    citation = make_citation(exists_in_crossref=True, exists_in_semantic_scholar=False)
    calls = {"extract": 0}

    def fake_extract(text, provider):
        calls["extract"] += 1
        return [{"text": "A factual claim (Smith, 2021).", "needs_citation": True}]

    async def fake_lookup(citations):
        return citations

    async def fake_inheritance(claims, citations, text, provider="deepseek"):
        return claims

    async def fake_check(claims, citations, provider):
        return claims, citations

    monkeypatch.setattr(orchestrator, "extract_claims", fake_extract)
    monkeypatch.setattr(orchestrator, "parse_citations", lambda text, style: ([citation], [], "apa"))
    monkeypatch.setattr(orchestrator, "lookup", fake_lookup)
    monkeypatch.setattr(orchestrator, "resolve_inheritance", fake_inheritance)
    monkeypatch.setattr(orchestrator, "check", fake_check)

    text = "A factual claim (Smith, 2021)."
    first = await orchestrator.run_verification("session-1", text, "apa", "deepseek")
    second = await orchestrator.run_verification("session-2", text, "apa", "deepseek")

    assert calls["extract"] == 1
    assert first.claims[0].citation_ref == citation.id
    assert second.session_id == "session-2"
    assert cache_repo.size() == 1


def test_evt_serialises_step_and_kwargs():
    result = json.loads(orchestrator._evt("my_step", foo="bar", count=3))

    assert result == {"step": "my_step", "foo": "bar", "count": 3}


async def test_run_verification_stream_cache_hit():
    citation = make_citation()
    cache_repo.set(
        "cached text",
        {
            "claims": [],
            "citations": [citation],
            "warnings": [],
            "annotated_text": "<p>cached</p>",
            "detected_style": "apa",
        },
        "apa",
        "deepseek",
    )

    events = []
    async for event_json in orchestrator.run_verification_stream(
        "s-cache", "cached text", "apa", "deepseek"
    ):
        events.append(json.loads(event_json))

    steps = [e["step"] for e in events]
    assert steps == ["preprocess", "citations_parsed", "citations_verified", "claims_ready", "complete"]
    complete = events[-1]
    assert complete["detected_style"] == "apa"
    assert complete["annotated_text"] == "<p>cached</p>"


async def test_run_verification_stream_live_emits_claim_and_citation_items(monkeypatch):
    """Live (non-cached) stream path emits citation_item, citation_update, and claim_item events."""
    citation = make_citation(exists_in_crossref=True, exists_in_semantic_scholar=True)
    claim_raw = {"text": "A factual claim (Smith, 2021).", "needs_citation": True}

    # Patch extract_claims (used via run_in_executor → _extract_chunk path shortcut)
    monkeypatch.setattr(orchestrator, "_extract_chunk", lambda chunk, provider: [claim_raw])
    monkeypatch.setattr(orchestrator, "_make_chunks", lambda body: [body])
    monkeypatch.setattr(orchestrator, "parse_citations", lambda text, style: ([citation], [], "apa"))
    monkeypatch.setattr(orchestrator, "flag_citations", lambda citations, style: citations)

    async def fake_verify_citation(c):
        return c

    monkeypatch.setattr(orchestrator, "verify_citation", fake_verify_citation)

    async def fake_inheritance(claims, citations, text, provider="deepseek"):
        return claims

    async def fake_check(claims, citations, provider):
        return claims, citations

    monkeypatch.setattr(orchestrator, "resolve_inheritance", fake_inheritance)
    monkeypatch.setattr(orchestrator, "check", fake_check)

    # Use a long text so _WHOLE_DOC_THRESHOLD logic sends it as single chunk
    text = "A factual claim (Smith, 2021). " * 10

    events = []
    async for event_json in orchestrator.run_verification_stream("s-live", text, "apa", "deepseek"):
        events.append(json.loads(event_json))

    steps = [e["step"] for e in events]
    assert "citation_item" in steps
    assert "claim_item" in steps
    assert steps[-1] == "complete"


def test_annotated_html_marks_claim_severity():
    claim = make_claim(
        text="Claim",
        sentence="Claim",
        start_char=0,
        end_char=5,
        warning_level=WarningLevel.needs_checking,
        warning_message="Source needed",
    )

    html = orchestrator._build_annotated_html("Claim\nNext", [claim])

    assert 'doc-hl--needs_checking' in html
    assert "<mark" in html
    assert "<br>Next" in html
