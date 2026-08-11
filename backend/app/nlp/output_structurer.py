import re
import uuid
from app.models.schemas import Claim, Citation

_REF_HEADER = re.compile(
    r'(?im)^\s*(references?|bibliography|works\s+cited|references?\s+list)\s*:?\s*$'
)


def citation_pos_in_sentence(citation: Citation, sentence: str) -> int:
    """
    Return the position of this citation in the sentence, or -1 if not found.
    Tries exact raw_text match first; falls back to author+year pattern to
    handle narrative forms (e.g. raw_text is "(Smith, 2021)" but sentence
    contains "Smith (2021)").

    Made public (no leading underscore) so citation_inheritance.py can reuse
    the same matching logic when scanning neighbouring sentences.
    """
    pos = sentence.find(citation.raw_text)
    if pos != -1:
        return pos

    # Narrative fallback: "Smith (2021)" / "Smith et al. (2021)" / "Smith and Jones (2021)" / "Smith, Jones, and Clark (2021)"
    if citation.authors and citation.year:
        last_name = citation.authors[0]
        n = re.escape(last_name)
        y = str(citation.year)
        m = re.search(
            rf'\b{n}(?:,\s+[A-Z][a-zA-Z\-]+)*(?:,?\s+(?:et\s+al\.?|(?:and|&)\s+[A-Z][a-zA-Z\-]+))?\s*\({y}[a-z]?\)',
            sentence, re.IGNORECASE,
        )
        if m:
            return m.start()

    return -1


# Backward-compatible alias — keep the old private name importable in case
# anything else in the codebase still refers to it directly.
_citation_pos_in_sentence = citation_pos_in_sentence


def structure_output(
    text: str,
    raw_claims: list[dict],
    citations: list[Citation],
) -> tuple[list[Claim], str]:
    """
    Merge LLM claim output with parsed citations.

    Only resolves SAME-SENTENCE citations here. A claim that has no
    same-sentence citation is left with citation_ref=None / has_citation=False
    and citation_source=None — citation_inheritance.resolve_inheritance() is
    responsible for the backward/forward paragraph search that may fill
    those in afterwards.

    Returns structured Claim list and the original text unchanged.
    """
    structured: list[Claim] = []

    ref_m = _REF_HEADER.search(text)
    body = text[:ref_m.start()] if ref_m else text

    for rc in raw_claims:
        phrase = rc.get("text", "")
        sentence = rc.get("sentence", "") or phrase
        needs_citation = rc.get("needs_citation", True)

        start = body.find(phrase)
        end = start + len(phrase) if start != -1 else -1

        # Find all citations that appear in this sentence, pick the leftmost.
        found_citation_id = None
        if sentence:
            matches = []
            for c in citations:
                pos = citation_pos_in_sentence(c, sentence)
                if pos != -1:
                    matches.append((pos, len(c.raw_text), c))
            if matches:
                matches.sort(key=lambda x: (x[0], -x[1]))
                found_citation_id = matches[0][2].id

        structured.append(Claim(
            id=str(uuid.uuid4())[:8],
            text=phrase,
            sentence=sentence,
            start_char=max(start, 0),
            end_char=max(end, 0),
            has_citation=found_citation_id is not None,
            citation_ref=found_citation_id,
            citation_source="same_sentence" if found_citation_id else None,
            citation_distance=0 if found_citation_id else None,
            needs_citation=needs_citation,
        ))

    return structured, text
