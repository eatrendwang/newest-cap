import re


_SENTENCE_END = re.compile(r'(?<=[.!?])\s+(?=[A-Z])')
_MULTI_SPACE = re.compile(r'[^\S\n]+')
_BLANK_LINE = re.compile(r'\n\s*\n')
_REF_HEADER = re.compile(
    r'(?im)^\s*(references?|bibliography|works\s+cited|references?\s+list)\s*:?\s*$'
)


def preprocess(text: str) -> tuple[str, list[str]]:
    """
    Returns:
        cleaned   — normalised text (newlines preserved so citation_parser can
                    detect the reference-section header)
        sentences — sentences from the body only (reference list excluded)
    """
    cleaned = _MULTI_SPACE.sub(' ', text.strip())

    # Split off the reference section so its entries don't appear as sentences
    ref_m = _REF_HEADER.search(cleaned)
    body_for_sentences = cleaned[:ref_m.start()] if ref_m else cleaned

    sentences = _SENTENCE_END.split(body_for_sentences)
    return cleaned, [s.strip() for s in sentences if s.strip()]


# ── Paragraph-aware indexing (added for backward/forward citation inheritance) ─

def _normalize(s: str) -> str:
    return re.sub(r'\s+', ' ', s).strip()


def build_paragraphs(text: str) -> list[list[str]]:
    """
    Splits the document body (reference list excluded, same boundary as
    preprocess()) into paragraphs, each represented as an ordered list of
    its sentences. Used by citation_inheritance to search backward/forward
    within the paragraph containing a claim.

    Paragraph boundaries are blank lines. A document with no blank lines
    at all (e.g. everything on one physical line) is treated as a single
    paragraph — this matches how most pasted/plain-text submissions look.
    """
    cleaned = _MULTI_SPACE.sub(' ', text.strip())
    ref_m = _REF_HEADER.search(cleaned)
    body = cleaned[:ref_m.start()] if ref_m else cleaned

    raw_paragraphs = [p.strip() for p in _BLANK_LINE.split(body) if p.strip()]
    if not raw_paragraphs:
        raw_paragraphs = [body.strip()] if body.strip() else []

    paragraphs: list[list[str]] = []
    for p in raw_paragraphs:
        single_line = _MULTI_SPACE.sub(' ', p.replace('\n', ' ')).strip()
        sentences = [s.strip() for s in _SENTENCE_END.split(single_line) if s.strip()]
        if sentences:
            paragraphs.append(sentences)
    return paragraphs


def locate_sentence(paragraphs: list[list[str]], sentence: str) -> tuple[int, int] | None:
    """
    Finds which (paragraph_index, sentence_index) a given sentence string
    belongs to, matching on whitespace-normalised equality first, then
    falling back to a substring match (the claim-extractor LLM occasionally
    returns a sentence with slightly different trailing punctuation/spacing
    than what our own sentence splitter produced).
    """
    target = _normalize(sentence)
    if not target:
        return None

    for p_idx, sentences in enumerate(paragraphs):
        for s_idx, s in enumerate(sentences):
            if _normalize(s) == target:
                return p_idx, s_idx

    for p_idx, sentences in enumerate(paragraphs):
        for s_idx, s in enumerate(sentences):
            norm_s = _normalize(s)
            if target in norm_s or norm_s in target:
                return p_idx, s_idx

    return None
