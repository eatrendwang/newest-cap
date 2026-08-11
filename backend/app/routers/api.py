import uuid
import asyncio
import time as _time
from fastapi import APIRouter, HTTPException, UploadFile, File, Form
from fastapi.responses import StreamingResponse
from openai import OpenAI
from app.models.schemas import (
    UploadRequest, UploadResponse,
    VerifyRequest, VerifyResponse,
    ReportResponse,
    SessionSummary, SessionListResponse,
)
from app.repositories import session_repo
from app.repositories.log_repo import api_logger
from app.repositories import cache_repo
from app.services.orchestrator import run_verification, run_verification_stream
from app.services.report_builder import build_report
from app.nlp.file_parser import extract_text
from app.config import settings

router = APIRouter(prefix="/api")

@router.post("/upload", response_model=UploadResponse)
async def upload(body: UploadRequest):
    text = body.text.strip()
    if not text:
        raise HTTPException(400, "Text cannot be empty.")
    if len(text) > settings.max_text_chars:
        raise HTTPException(400, f"Text exceeds {settings.max_text_chars:,} character limit.")

    session_id = str(uuid.uuid4())
    word_count = len(text.split())
    session_repo.save_session(session_id, text, word_count, body.citation_style.value)
    api_logger.info("upload session=%s words=%d source=paste style=%s", session_id, word_count, body.citation_style.value)

    return UploadResponse(
        session_id=session_id,
        word_count=word_count,
        message="Text uploaded successfully. Call /api/verify to start analysis.",
        source_text=text,
        document_name="Pasted text",
    )

@router.post("/upload-file", response_model=UploadResponse)
async def upload_file(
    file: UploadFile = File(...),
    citation_style: str = Form("auto"),
    llm_provider: str = Form("deepseek"),
):
    _VALID_STYLES = {"auto", "apa", "harvard", "ieee"}
    if citation_style not in _VALID_STYLES:
        citation_style = "auto"

    try:
        text = await extract_text(file)
    except HTTPException as e:
        api_logger.warning("upload-file rejected filename=%s status=%d detail=%s", file.filename, e.status_code, e.detail)
        raise
    text = text.strip()
    if len(text) > settings.max_text_chars:
        raise HTTPException(400, f"File content exceeds {settings.max_text_chars:,} character limit.")

    session_id = str(uuid.uuid4())
    word_count = len(text.split())
    session_repo.save_session(session_id, text, word_count, citation_style, document_name=file.filename)
    api_logger.info("upload session=%s words=%d source=file filename=%s style=%s", session_id, word_count, file.filename, citation_style)

    return UploadResponse(
        session_id=session_id,
        word_count=word_count,
        message=f"File '{file.filename}' uploaded successfully. Call /api/verify to start analysis.",
        source_text=text,
        document_name=file.filename,
    )

@router.post("/verify", response_model=VerifyResponse)
async def verify(body: VerifyRequest):
    text = session_repo.get_session_text(body.session_id)
    if text is None:
        raise HTTPException(404, "Session not found.")

    citation_style = session_repo.get_session_citation_style(body.session_id)
    api_logger.info("verify start session=%s style=%s provider=%s", body.session_id, citation_style, body.llm_provider)
    try:
        result = await run_verification(body.session_id, text, citation_style, body.llm_provider)
    except Exception as e:
        api_logger.error("verify failed session=%s error=%s", body.session_id, str(e))
        raise

    session_repo.save_result(
        body.session_id,
        {
            "claims": [c.model_dump() for c in result.claims],
            "citations": [c.model_dump() for c in result.citations],
            "warnings": [w.model_dump() for w in result.warnings],
            "annotated_text": result.annotated_text,
            "detected_style": result.detected_style,
        },
    )
    api_logger.info(
        "verify done session=%s claims=%d citations=%d warnings=%d",
        body.session_id, len(result.claims), len(result.citations), len(result.warnings),
    )
    return result

@router.get("/report/{session_id}", response_model=ReportResponse)
async def get_report(session_id: str):
    data = session_repo.get_result(session_id)
    if data is None:
        raise HTTPException(404, "No verification result found. Run /api/verify first.")

    from app.models.schemas import Claim, Citation, VerificationWarning
    claims = [Claim(**c) for c in data["claims"]]
    citations = [Citation(**c) for c in data["citations"]]
    warnings = [VerificationWarning(**w) for w in data["warnings"]]
    annotated_text = data.get("annotated_text", "")
    detected_style = data.get("detected_style")

    api_logger.info("report fetched session=%s", session_id)
    report = build_report(session_id, claims, citations, warnings)
    report.annotated_text = annotated_text
    report.detected_style = detected_style
    return report

@router.get("/sessions", response_model=SessionListResponse)
def list_sessions(limit: int = 20, offset: int = 0):
    if limit > 100:
        limit = 100
    rows = session_repo.get_all_sessions(limit=limit, offset=offset)
    total = session_repo.count_sessions()
    sessions = [
        SessionSummary(
            session_id=r["id"],
            word_count=r["word_count"] or 0,
            citation_style=r["citation_style"] or "auto",
            has_result=bool(r["has_result"]),
            created_at=r["created_at"] or "",
            document_name=r["document_name"] or None,
        )
        for r in rows
    ]
    return SessionListResponse(sessions=sessions, total=total)

@router.delete("/sessions/{session_id}")
def delete_session(session_id: str):
    deleted = session_repo.delete_session(session_id)
    if not deleted:
        raise HTTPException(404, "Session not found.")
    api_logger.info("session deleted session=%s", session_id)
    return {"deleted": True}


_llm_status_cache: dict = {}
_LLM_STATUS_TTL = 30  # seconds

_PROBE_URLS = {
    "deepseek": "https://api.deepseek.com/models",
    "openai":   "https://api.openai.com/v1/models",
}


def _probe_provider(api_key: str, provider: str) -> bool:
    """
    GET /models with the API key — returns in ~1s.
    200 = online, 401 = bad key, connection error = offline.
    """
    import urllib.request
    import urllib.error
    url = _PROBE_URLS.get(provider, "")
    if not url:
        return False
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {api_key}"})
    try:
        with urllib.request.urlopen(req, timeout=4) as resp:
            return resp.status == 200
    except urllib.error.HTTPError as e:
        # 401 = key invalid, 429 = rate limited but reachable → treat 429 as online
        return e.code == 429
    except Exception:
        return False


@router.get("/llm-status")
async def llm_status():
    now = _time.monotonic()
    if _llm_status_cache.get("expires_at", 0) > now:
        return _llm_status_cache["data"]

    loop = asyncio.get_running_loop()
    deepseek_configured = bool(settings.deepseek_api_key)
    openai_configured   = bool(settings.openai_api_key)

    async def probe(key, provider):
        return await loop.run_in_executor(None, _probe_provider, key, provider)

    tasks = [
        probe(settings.deepseek_api_key, "deepseek")
        if deepseek_configured else asyncio.sleep(0, result=False),
        probe(settings.openai_api_key, "openai")
        if openai_configured else asyncio.sleep(0, result=False),
    ]
    deepseek_ok, openai_ok = await asyncio.gather(*tasks)

    result = {
        "deepseek": {"configured": deepseek_configured, "online": bool(deepseek_ok)},
        "openai":   {"configured": openai_configured,   "online": bool(openai_ok)},
    }
    _llm_status_cache["data"] = result
    _llm_status_cache["expires_at"] = now + _LLM_STATUS_TTL
    return result

@router.get("/cache/stats")
def cache_stats():
    evicted = cache_repo.evict_expired()
    return {"cached_entries": cache_repo.size(), "evicted": evicted, "ttl_seconds": 3600}


@router.post("/verify-stream")
async def verify_stream(body: VerifyRequest):
    text = session_repo.get_session_text(body.session_id)
    if text is None:
        raise HTTPException(404, "Session not found.")

    citation_style = session_repo.get_session_citation_style(body.session_id)
    api_logger.info("verify-stream start session=%s style=%s provider=%s", body.session_id, citation_style, body.llm_provider)

    result_holder: dict = {}

    async def event_generator():
        try:
            async for event_json in run_verification_stream(body.session_id, text, citation_style, body.llm_provider):
                yield f"data: {event_json}\n\n"
                import json as _json
                evt = _json.loads(event_json)
                if evt.get("step") == "complete":
                    result_holder["data"] = evt
        except Exception as e:
            import json as _json
            api_logger.error("verify-stream failed session=%s error=%s", body.session_id, str(e))
            yield f"data: {_json.dumps({'step': 'error', 'message': str(e)})}\n\n"
        finally:
            if "data" in result_holder:
                d = result_holder["data"]
                session_repo.save_result(
                    body.session_id,
                    {
                        "claims": d.get("claims", []),
                        "citations": d.get("citations", []),
                        "warnings": d.get("warnings", []),
                        "annotated_text": d.get("annotated_text", ""),
                        "detected_style": d.get("detected_style"),
                    },
                )
                api_logger.info("verify-stream done session=%s", body.session_id)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )
