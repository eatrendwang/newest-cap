import asyncio
import json
from typing import AsyncGenerator
from app.nlp.preprocessor import preprocess
from app.nlp.claim_extractor import extract_claims, _make_chunks, _extract_chunk, _REF_HEADER
from app.nlp.citation_parser import parse_citations
from app.nlp.output_structurer import structure_output
from app.services.claim_citation_check import check, lookup, verify_citation
from app.services.citation_inheritance import resolve_inheritance
from app.services.warning_flagging import flag_claims, flag_citations, build_citation_warnings, worse
from app.repositories.log_repo import verify_logger
from app.repositories import cache_repo
from app.models.schemas import Claim, VerifyResponse, WarningLevel


def _build_annotated_html(text: str, claims: list[Claim]) -> str:
    positioned = [
        c for c in claims if c.start_char >= 0 and c.end_char > c.start_char
    ]

    positioned.sort(key=lambda c: (c.end_char - c.start_char), reverse=True)
    accepted: list[Claim] = []
    for claim in positioned:
        if any(
            claim.start_char < a.end_char and claim.end_char > a.start_char
            for a in accepted
        ):
            continue
        accepted.append(claim)

    accepted.sort(key=lambda c: c.start_char, reverse=True)

    result = text
    for claim in accepted:
        level_str = claim.warning_level.value if hasattr(claim.warning_level, 'value') else claim.warning_level
        tooltip = claim.warning_message or ""

        span = (
            f'<mark class="doc-hl doc-hl--claim doc-hl--{level_str}" '
            f'data-kind="claim" data-id="{claim.id}" data-level="{level_str}" title="{tooltip}">'
            f'{result[claim.start_char:claim.end_char]}</mark>'
        )
        result = result[:claim.start_char] + span + result[claim.end_char:]

    return result.replace("\n", "<br>")


async def run_verification(session_id: str, text: str, citation_style: str = "auto", llm_provider: str = "deepseek") -> VerifyResponse:
    cached = cache_repo.get(text, citation_style, llm_provider)
    if cached is not None:
        verify_logger.info("cache hit session=%s", session_id)
        return VerifyResponse(session_id=session_id, **cached)

    verify_logger.info("pipeline start session=%s chars=%d", session_id, len(text))

    cleaned, sentences = preprocess(text)
    verify_logger.info("preprocess done session=%s sentences=%d", session_id, len(sentences))

    citations, _, detected_style = parse_citations(cleaned, citation_style)
    verify_logger.info("citations parsed session=%s count=%d style=%s", session_id, len(citations), detected_style)

    loop = asyncio.get_running_loop()
    
    raw_claims, citations = await asyncio.gather(
        loop.run_in_executor(None, extract_claims, cleaned, llm_provider),
        lookup(citations),
    )
    verify_logger.info("claims extracted session=%s count=%d", session_id, len(raw_claims))

    # Citation base-level flagging (DB existence, metadata completeness/
    # consistency, style consistency, spelling heuristic) MUST run before
    # claim assessment below, since a claim's final level depends on its
    # linked citation's already-finalized level.
    citations = flag_citations(citations, citation_style)
    verify_logger.info("citations flagged session=%s count=%d", session_id, len(citations))

    claims, annotated = structure_output(cleaned, raw_claims, citations)

    # Backward/forward paragraph search for claims with no same-sentence
    # citation (Decision Logic steps 3-7).
    claims = await resolve_inheritance(claims, citations, cleaned, llm_provider)
    verify_logger.info("inheritance resolved session=%s", session_id)

    # LLM claim-vs-citation support assessment, combined with each
    # citation's finalized warning level (including any cannot_determine
    # escalation applied back onto the citation here).
    claims, citations = await check(claims, citations, llm_provider)

    # Final pass: flag any claim that still genuinely needs a citation and has none.
    claims, claim_warnings = flag_claims(claims)
    cite_warnings = build_citation_warnings(citations)
    all_warnings = claim_warnings + cite_warnings

    annotated_html = _build_annotated_html(cleaned, claims)

    verify_logger.info(
        "pipeline complete session=%s claims=%d citations=%d warnings=%d",
        session_id, len(claims), len(citations), len(all_warnings),
    )

    cache_payload = {
        "claims": claims,
        "citations": citations,
        "warnings": all_warnings,
        "annotated_text": annotated_html,
    }
    cache_repo.set(text, cache_payload, citation_style, llm_provider)
    verify_logger.info("cache stored session=%s cache_size=%d", session_id, cache_repo.size())

    return VerifyResponse(
        session_id=session_id,
        claims=claims,
        citations=citations,
        warnings=all_warnings,
        annotated_text=annotated_html,
        detected_style=detected_style,
    )


def _evt(step: str, **kwargs) -> str:
    return json.dumps({"step": step, **kwargs})


async def run_verification_stream(
    session_id: str,
    text: str,
    citation_style: str = "auto",
    llm_provider: str = "deepseek",
) -> AsyncGenerator[str, None]:
    cached = cache_repo.get(text, citation_style, llm_provider)
    if cached is not None:
        verify_logger.info("cache hit (stream) session=%s", session_id)
        result = VerifyResponse(session_id=session_id, **cached)
        yield _evt("preprocess", sentences=0)
        yield _evt("citations_parsed",
                   citations=[c.model_dump() for c in result.citations],
                   detected_style=result.detected_style)
        yield _evt("citations_verified",
                   citations=[c.model_dump() for c in result.citations])
        yield _evt("claims_ready",
                   claims=[c.model_dump() for c in result.claims],
                   warnings=[w.model_dump() for w in result.warnings])
        yield _evt("complete",
                   claims=[c.model_dump() for c in result.claims],
                   citations=[c.model_dump() for c in result.citations],
                   warnings=[w.model_dump() for w in result.warnings],
                   annotated_text=result.annotated_text,
                   detected_style=result.detected_style)
        return

    verify_logger.info("pipeline start (stream) session=%s chars=%d", session_id, len(text))

    cleaned, sentences = preprocess(text)
    verify_logger.info("preprocess done session=%s sentences=%d", session_id, len(sentences))
    yield _evt("preprocess", sentences=len(sentences))

    loop = asyncio.get_running_loop()

    # Start extraction immediately — chunks only need the cleaned text, not citation data.
    # This lets extraction overlap with citation parsing and the citation_item emit loop.
    _ref_m = _REF_HEADER.search(cleaned)
    _body = cleaned[:_ref_m.start()] if _ref_m else cleaned
    _chunks = _make_chunks(_body)

    # For short documents (< 25k chars), extract_claims sends one request with the
    # full body — no chunking, no rate-limit pressure.  Replicate that logic here
    # so the stream path gets the same benefit.
    from app.nlp.claim_extractor import _WHOLE_DOC_THRESHOLD, _secondary_provider
    if len(_body) <= _WHOLE_DOC_THRESHOLD:
        verify_logger.info("claim extraction single-request session=%s chars=%d", session_id, len(_body))
        _chunk_futs = [
            asyncio.ensure_future(loop.run_in_executor(None, _extract_chunk, _body, llm_provider))
        ]
    else:
        _secondary = _secondary_provider(llm_provider)
        if _secondary and len(_chunks) > 1:
            # Dual-provider: even chunks → primary, odd chunks → secondary.
            # Each provider has its own Semaphore(1) so neither is flooded,
            # but both pipelines run concurrently — roughly 2× throughput.
            verify_logger.info(
                "claim extraction dual-provider primary=%s secondary=%s chunks=%d session=%s",
                llm_provider, _secondary, len(_chunks), session_id,
            )
            _sem_primary   = asyncio.Semaphore(1)
            _sem_secondary = asyncio.Semaphore(1)

            async def _extract_dual(chunk, idx):
                sem      = _sem_primary if idx % 2 == 0 else _sem_secondary
                provider = llm_provider if idx % 2 == 0 else _secondary
                async with sem:
                    return await loop.run_in_executor(None, _extract_chunk, chunk, provider)

            _chunk_futs = [
                asyncio.ensure_future(_extract_dual(chunk, i))
                for i, chunk in enumerate(_chunks)
            ]
        else:
            verify_logger.info("claim extraction single-provider chunks=%d session=%s", len(_chunks), session_id)
            _chunk_sem = asyncio.Semaphore(1)

            async def _extract_with_sem(chunk):
                async with _chunk_sem:
                    return await loop.run_in_executor(None, _extract_chunk, chunk, llm_provider)

            _chunk_futs = [
                asyncio.ensure_future(_extract_with_sem(chunk))
                for chunk in _chunks
            ]

    citations_raw, _, detected_style = parse_citations(cleaned, citation_style)
    verify_logger.info("citations parsed session=%s count=%d style=%s", session_id, len(citations_raw), detected_style)

    # Yield each citation immediately so the UI can render the list right away
    for c in citations_raw:
        yield _evt("citation_item", citation=c.model_dump(), detected_style=detected_style)
        await asyncio.sleep(0)
    yield _evt("citations_parsed",
               citations=[c.model_dump() for c in citations_raw],
               detected_style=detected_style)

    # Stream citation lookups — yield each citation as its lookup completes
    if citations_raw:
        lookup_tasks = [asyncio.ensure_future(verify_citation(c)) for c in citations_raw]
        for fut in asyncio.as_completed(lookup_tasks):
            try:
                c = await fut
                yield _evt("citation_update", citation=c.model_dump())
            except Exception as e:
                verify_logger.warning("lookup task failed session=%s error=%s", session_id, e)
        verify_logger.info("streaming lookups done session=%s", session_id)

    # Flag citations (needs full list for style-consistency checks)
    citations_raw = flag_citations(citations_raw, citation_style)
    verify_logger.info("citations flagged session=%s count=%d", session_id, len(citations_raw))
    yield _evt("citations_verified",
               citations=[c.model_dump() for c in citations_raw])

    by_id = {c.id: c for c in citations_raw}
    _seen: set[str] = set()
    _all_claims: list = []
    _uncited_all: list = []

    # Process each chunk serially: extract → check → emit, all inline.
    # This ensures each chunk's claims appear as soon as that chunk is done,
    # giving the user a progressive stream rather than a bulk dump at the end.
    for _chunk_fut in asyncio.as_completed(_chunk_futs):
        _raw_chunk = await _chunk_fut
        _new_raw = []
        for _r in _raw_chunk:
            _key = _r.get("text", "").strip().lower().rstrip('.!?')
            if _key and _key not in _seen:
                _seen.add(_key)
                _new_raw.append(_r)
        if not _new_raw:
            continue

        _chunk_claims, _ = structure_output(cleaned, _new_raw, citations_raw)
        _all_claims.extend(_chunk_claims)

        _chunk_no_db, _chunk_cited, _chunk_uncited = [], [], []
        for _c in _chunk_claims:
            if _c.citation_ref and _c.citation_ref in by_id:
                _cit = by_id[_c.citation_ref]
                if _cit.exists_in_crossref is False and _cit.exists_in_semantic_scholar is False:
                    _c.warning_level = worse(_c.warning_level, _cit.warning_level)
                    _chunk_no_db.append(_c)
                else:
                    _chunk_cited.append(_c)
            else:
                _chunk_uncited.append(_c)

        # Emit no-DB claims immediately
        for _claim in _chunk_no_db:
            yield _evt("claim_item", claim=_claim.model_dump())
            await asyncio.sleep(0)

        # Check cited claims inline and emit results right away
        if _chunk_cited:
            try:
                _checked, _ = await check(_chunk_cited, citations_raw, llm_provider)
                for _claim in _checked:
                    for _i, _c in enumerate(_all_claims):
                        if _c.id == _claim.id:
                            _all_claims[_i] = _claim
                            break
                    yield _evt("claim_item", claim=_claim.model_dump())
                    await asyncio.sleep(0)
            except Exception as e:
                verify_logger.warning("chunk check failed session=%s error=%s", session_id, e)

        _uncited_all.extend(_chunk_uncited)

    verify_logger.info("claims structured session=%s count=%d", session_id, len(_all_claims))

    # Resolve inheritance and emit newly-cited claims
    resolved_uncited = await resolve_inheritance(_uncited_all, citations_raw, cleaned, llm_provider)
    verify_logger.info("check+inheritance done session=%s", session_id)

    _newly_cited   = [c for c in resolved_uncited if c.citation_ref and c.citation_ref in by_id]
    _still_uncited = [c for c in resolved_uncited if not c.citation_ref or c.citation_ref not in by_id]

    if _newly_cited:
        checked_new, _ = await check(_newly_cited, citations_raw, llm_provider)
        for _claim in checked_new:
            for _i, _c in enumerate(_all_claims):
                if _c.id == _claim.id:
                    _all_claims[_i] = _claim
                    break
            yield _evt("claim_item", claim=_claim.model_dump())
            await asyncio.sleep(0)
    else:
        checked_new = []

    for _claim in _still_uncited:
        yield _evt("claim_item", claim=_claim.model_dump())
        await asyncio.sleep(0)

    verify_logger.info("claims emitted session=%s count=%d", session_id, len(_all_claims))

    # Final pass: flag_claims may update warning levels (e.g. missing-citation marks).
    # claims_ready carries these final versions so the frontend can reconcile.
    claims, claim_warnings = flag_claims(_all_claims)
    cite_warnings = build_citation_warnings(citations_raw)
    all_warnings = claim_warnings + cite_warnings

    yield _evt("claims_ready",
               claims=[c.model_dump() for c in claims],
               warnings=[w.model_dump() for w in all_warnings])

    annotated_html = _build_annotated_html(cleaned, claims)

    verify_logger.info(
        "pipeline complete (stream) session=%s claims=%d citations=%d warnings=%d",
        session_id, len(claims), len(citations_raw), len(all_warnings),
    )

    cache_payload = {
        "claims": claims,
        "citations": citations_raw,
        "warnings": all_warnings,
        "annotated_text": annotated_html,
    }
    cache_repo.set(text, cache_payload, citation_style, llm_provider)

    yield _evt("complete",
               claims=[c.model_dump() for c in claims],
               citations=[c.model_dump() for c in citations_raw],
               warnings=[w.model_dump() for w in all_warnings],
               annotated_text=annotated_html,
               detected_style=detected_style)
