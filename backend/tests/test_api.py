from app.models.schemas import Claim, Citation, VerificationWarning, VerifyResponse, WarningLevel
from app.repositories import session_repo
from app.routers import api


def verification_result(session_id):
    citation = Citation(
        id="citation-1",
        raw_text="(Smith, 2021)",
        title="A source",
        exists_in_crossref=True,
    )
    claim = Claim(
        id="claim-1",
        text="A factual claim.",
        sentence="A factual claim (Smith, 2021).",
        start_char=0,
        end_char=16,
        has_citation=True,
        citation_ref="citation-1",
    )
    warning = VerificationWarning(
        type="reference_issue",
        message="Review the source.",
        level=WarningLevel.possible_issue,
    )
    return VerifyResponse(
        session_id=session_id,
        claims=[claim],
        citations=[citation],
        warnings=[warning],
        annotated_text="<mark>A factual claim.</mark>",
        detected_style="apa",
    )


def test_health_check(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_upload_rejects_empty_text(client):
    response = client.post("/api/upload", json={"text": "   ", "citation_style": "apa"})

    assert response.status_code == 400
    assert response.json()["detail"] == "Text cannot be empty."


def test_upload_verify_and_report_flow(client, monkeypatch):
    async def fake_verification(session_id, text, citation_style, provider):
        assert text == "A factual claim (Smith, 2021)."
        assert citation_style == "apa"
        assert provider == "openai"
        return verification_result(session_id)

    monkeypatch.setattr(api, "run_verification", fake_verification)
    upload = client.post(
        "/api/upload",
        json={"text": "A factual claim (Smith, 2021).", "citation_style": "apa"},
    )
    session_id = upload.json()["session_id"]
    verify = client.post(
        "/api/verify",
        json={"session_id": session_id, "llm_provider": "openai"},
    )
    report = client.get(f"/api/report/{session_id}")

    assert upload.status_code == 200
    assert verify.status_code == 200
    assert report.status_code == 200
    assert report.json()["total_claims"] == 1
    assert report.json()["detected_style"] == "apa"


def test_upload_file_supports_txt(client):
    response = client.post(
        "/api/upload-file",
        data={"citation_style": "harvard"},
        files={"file": ("draft.txt", b"A short academic draft.", "text/plain")},
    )

    assert response.status_code == 200
    session_id = response.json()["session_id"]
    assert session_repo.get_session_text(session_id) == "A short academic draft."
    assert session_repo.get_session_citation_style(session_id) == "harvard"


def test_verify_and_report_unknown_session_return_404(client):
    verify = client.post("/api/verify", json={"session_id": "missing"})
    report = client.get("/api/report/missing")

    assert verify.status_code == 404
    assert report.status_code == 404


def test_sessions_and_cache_stats(client):
    session_repo.save_session("session-1", "Text", 1, "auto")

    sessions = client.get("/api/sessions?limit=500")
    cache = client.get("/api/cache/stats")

    assert sessions.status_code == 200
    assert sessions.json()["total"] == 1
    assert len(sessions.json()["sessions"]) == 1
    assert cache.json()["ttl_seconds"] == 3600
