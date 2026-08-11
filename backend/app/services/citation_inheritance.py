"""
Citation inheritance — implements Decision Logic steps 3-7.

For each uncited claim, search surrounding paragraph sentences backward
(no cap) and forward (up to MAX_FORWARD_SENTENCES) for the nearest citation.
Collect all candidate judgements across all claims, then make ONE batched
LLM call instead of one call per candidate.
"""

import asyncio
from app.models.schemas import Claim, Citation
from app.nlp.preprocessor import build_paragraphs, locate_sentence
from app.nlp.output_structurer import citation_pos_in_sentence
from app.nlp.continuity_checker import check_continuity_batch
from app.repositories.log_repo import verify_logger

MAX_FORWARD_SENTENCES = 2


def _find_direction_candidate(
    paragraph_sentences: list[str],
    start_idx: int,
    citations: list[Citation],
    direction: int,
):
    """
    direction: -1 backward (no cap), +1 forward (capped at MAX_FORWARD_SENTENCES).
    Returns (citation, distance_in_sentences, sentence_text) or None.
    """
    idx = start_idx
    steps = 0
    while True:
        idx += direction
        if idx < 0 or idx >= len(paragraph_sentences):
            return None
        steps += 1
        if direction == 1 and steps > MAX_FORWARD_SENTENCES:
            return None

        sentence = paragraph_sentences[idx]
        matches = []
        for c in citations:
            pos = citation_pos_in_sentence(c, sentence)
            if pos != -1:
                matches.append((pos, len(c.raw_text), c))
        if matches:
            matches.sort(key=lambda x: (x[0], -x[1]))
            return matches[0][2], steps, sentence


async def resolve_inheritance(
    claims: list[Claim],
    citations: list[Citation],
    body_text: str,
    llm_provider: str = "deepseek",
) -> list[Claim]:
    paragraphs = build_paragraphs(body_text)

    # ── Phase 1: collect all candidates without any LLM calls ────────────────
    # For each uncited claim that has a candidate, record which batch indices
    # correspond to its backward/forward candidates so we can look them up
    # after the single batch call.

    batch_items: list[dict] = []          # inputs for check_continuity_batch
    # per-claim slot: (claim, backward_idx_or_None, forward_idx_or_None,
    #                  backward_candidate, forward_candidate)
    claim_slots: list[tuple] = []

    for claim in claims:
        if claim.citation_ref or not claim.needs_citation:
            claim_slots.append((claim, None, None, None, None))
            continue

        located = locate_sentence(paragraphs, claim.sentence)
        if not located:
            claim_slots.append((claim, None, None, None, None))
            continue

        para_idx, sent_idx = located
        paragraph_sentences = paragraphs[para_idx]

        backward = _find_direction_candidate(paragraph_sentences, sent_idx, citations, -1)
        forward  = _find_direction_candidate(paragraph_sentences, sent_idx, citations, +1)

        b_idx = f_idx = None

        if backward:
            citation_text = backward[0].title or backward[0].raw_text
            b_idx = len(batch_items)
            batch_items.append({
                "claim": claim.text,
                "candidate_sentence": backward[2],
                "citation": citation_text,
            })

        if forward:
            citation_text = forward[0].title or forward[0].raw_text
            f_idx = len(batch_items)
            batch_items.append({
                "claim": claim.text,
                "candidate_sentence": forward[2],
                "citation": citation_text,
            })

        claim_slots.append((claim, b_idx, f_idx, backward, forward))

    if not batch_items:
        return claims

    # ── Phase 2: one batched LLM call for all candidates ─────────────────────
    verify_logger.info(
        "continuity batch items=%d for %d claims",
        len(batch_items),
        sum(1 for s in claim_slots if s[1] is not None or s[2] is not None),
    )
    loop = asyncio.get_running_loop()
    batch_results: list[dict] = await loop.run_in_executor(
        None, check_continuity_batch, batch_items, llm_provider
    )

    # ── Phase 3: apply results ────────────────────────────────────────────────
    for claim, b_idx, f_idx, backward, forward in claim_slots:
        if b_idx is None and f_idx is None:
            continue

        b_result = batch_results[b_idx] if b_idx is not None else None
        f_result = batch_results[f_idx] if f_idx is not None else None

        b_plausible = b_result and b_result.get("plausible")
        f_plausible = f_result and f_result.get("plausible")

        if not b_plausible and not f_plausible:
            continue

        if b_plausible and f_plausible:
            b_dist = backward[1]
            f_dist = forward[1]
            if backward[0].id == forward[0].id:
                chosen_dir = "backward" if b_dist <= f_dist else "forward"
                chosen_cit = backward[0]
                chosen_msg = (b_result if b_dist <= f_dist else f_result).get("message")
                chosen_dist = min(b_dist, f_dist)
            else:
                if b_dist <= f_dist:
                    chosen_dir, chosen_cit, chosen_dist = "backward", backward[0], b_dist
                    chosen_msg = b_result.get("message")
                else:
                    chosen_dir, chosen_cit, chosen_dist = "forward", forward[0], f_dist
                    chosen_msg = f_result.get("message")
        elif b_plausible:
            chosen_dir, chosen_cit, chosen_dist = "backward", backward[0], backward[1]
            chosen_msg = b_result.get("message")
        else:
            chosen_dir, chosen_cit, chosen_dist = "forward", forward[0], forward[1]
            chosen_msg = f_result.get("message")

        claim.citation_ref = chosen_cit.id
        claim.has_citation = True
        claim.citation_source = f"inherited_{chosen_dir}"
        claim.citation_distance = chosen_dist
        if chosen_msg:
            claim.warning_message = chosen_msg

    return claims
