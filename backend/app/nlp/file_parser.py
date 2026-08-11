import io
import re
from fastapi import UploadFile, HTTPException


async def extract_text(file: UploadFile) -> str:
    filename = (file.filename or "").lower()
    content = await file.read()

    if filename.endswith(".txt"):
        return _from_txt(content)
    elif filename.endswith(".pdf"):
        return _from_pdf(content)
    elif filename.endswith(".docx"):
        return _from_docx(content)
    else:
        raise HTTPException(400, "Unsupported file type. Please upload a .txt, .pdf, or .docx file.")


def _from_txt(content: bytes) -> str:
    for encoding in ("utf-8", "utf-8-sig", "latin-1"):
        try:
            return content.decode(encoding)
        except UnicodeDecodeError:
            continue
    raise HTTPException(400, "Could not decode text file. Please ensure it is UTF-8 encoded.")


_REF_HEADER = re.compile(
    r'(?im)^\s*(?:\d+[\.\s]+)?(references?|bibliography|works\s+cited|references?\s+list)\s*:?\s*$'
)


_UNICODE_REPLACEMENTS = [
    # ASCII control chars used as punctuation by some PDF fonts
    ('\x02', '('), ('\x01', ')'),
    ('\x03', '-'), ('\x04', ':'),
    # Parenthesis variants → ASCII ()
    ('（', '('), ('）', ')'),
    ('﹙', '('), ('﹚', ')'),
    ('❨', '('), ('❩', ')'),
    ('〔', '('), ('〕', ')'),
    ('❬', '('), ('❭', ')'),
    ('⟨', '('), ('⟩', ')'),
    # Square bracket variants → ASCII []
    ('［', '['), ('］', ']'),
    ('【', '['), ('】', ']'),
    # Dashes/hyphens → ASCII -
    ('–', '-'), ('—', '-'), ('‒', '-'), ('―', '-'),
    # Non-breaking and thin spaces → regular space
    (' ', ' '), (' ', ' '), (' ', ' '),
    # Zero-width characters → empty
    ('​', ''), ('‌', ''), ('‍', ''),
    # Fullwidth punctuation
    ('，', ','), ('．', '.'), ('；', ';'), ('：', ':'),
    # Curly quotes → straight
    ('‘', "'"), ('’', "'"), ('“', '"'), ('”', '"'),
]


def _normalize_unicode(text: str) -> str:
    for old, new in _UNICODE_REPLACEMENTS:
        text = text.replace(old, new)
    # Wrap first: no newline crossing
    text = re.sub(r'\ufffd([^\ufffd\n]{1,40})\ufffd', r'(\1)', text)
    # Remaining U+FFFD between digits -> dash for page ranges: 215-248
    text = re.sub(r'(\d)\ufffd(\d)', r'\1-\2', text)
    return text


def _clean_body(text: str) -> str:
    text = re.sub(r'-\n(\w)', r'\1', text)
    text = re.sub(r'(?<!\n)\n(?!\n)', ' ', text)
    text = re.sub(r' {2,}', ' ', text)
    text = re.sub(r'\n{3,}', '\n\n', text)
    return text


_ENTRY_START = re.compile(
    r'^\s*(?:'
    r'\[\d+\]'                      # IEEE: [1]
    r'|\d+[.)]\s'                   # Vancouver/numbered: 1. or 1)
    r'|[A-Z][a-zA-Zé\-]+,\s+[A-Z]' # APA/Harvard: Last, F
    r')'
)


def _clean_refs(text: str) -> str:
    # Fix hyphenated line breaks and collapse excess spaces, but preserve newlines
    # so each entry stays on its own line for citation_parser's line-anchored regexes.
    text = re.sub(r'-\n(\w)', r'\1', text)
    text = re.sub(r'[^\S\n]{2,}', ' ', text)
    text = re.sub(r'\n{3,}', '\n\n', text)

    # Merge soft-wrapped continuation lines into the entry they belong to.
    # A line that doesn't start a new citation marker is a continuation of the
    # previous entry (PDF column-width wrapping).
    lines = text.splitlines(keepends=True)
    out: list[str] = []
    for line in lines:
        bare = line.rstrip('\n')
        if not bare.strip():
            out.append(line)
        elif _ENTRY_START.match(bare) or not out:
            out.append(line)
        else:
            # Append to the previous non-empty line (strip its trailing newline first)
            out[-1] = out[-1].rstrip('\n') + ' ' + bare.lstrip() + '\n'
    return ''.join(out)


def _clean_pdf_text(text: str) -> str:
    text = _normalize_unicode(text)
    # Strip web-print headers/footers: "9 of 11\n7/23/26, 14:51" and URL lines
    text = re.sub(r'\d+\s+of\s+\d+\s*\n\d+/\d+/\d+,?\s+\d+:\d+', '', text)
    text = re.sub(r'^https?://\S+$', '', text, flags=re.MULTILINE)
    # Strip lines that are clearly truncated website titles (contain "..." and "|")
    text = re.sub(r'^.{10,}\.{3}\s*$', '', text, flags=re.MULTILINE)
    # Web-printed PDFs often glue the section heading to the last body sentence on
    # the same line (e.g. "...bandwagon. References\n[1]…").  Move it to its own
    # line so _REF_HEADER can match it.
    text = re.sub(
        r'(?i)(?<=\S)[ \t]+(references?(?:\s+list)?|bibliography|works\s+cited)\s*:?\s*(?=\n|$)',
        r'\n\1',
        text,
    )
    m = _REF_HEADER.search(text)
    if m:
        body = _clean_body(text[:m.start()])
        refs = _clean_refs(text[m.start():])
        return (body.rstrip() + '\n\n' + refs.lstrip()).strip()
    return _clean_body(text).strip()


def _fffd_ratio(text: str) -> float:
    return text.count('�') / max(len(text), 1)


def _extract_with_pymupdf(content: bytes) -> str | None:
    try:
        import fitz
        doc = fitz.open(stream=content, filetype="pdf")
        pages = []
        for page in doc:
            blocks = page.get_text("blocks")
            # Each block: (x0, y0, x1, y1, text, block_no, block_type); type 0 = text
            text_blocks = [(b[0], b[1], b[2], b[3], b[4]) for b in blocks if b[6] == 0 and b[4].strip()]
            if not text_blocks:
                continue

            page_width = page.rect.width
            mid = page_width / 2

            def col_of(x0, x1):
                # Block spanning >55% of page width is full-width (title, abstract, etc.)
                if (x1 - x0) > page_width * 0.55:
                    return 0
                return 0 if (x0 + x1) / 2 < mid else 1

            # Only apply column sorting when right-side blocks actually exist
            if any(col_of(b[0], b[2]) == 1 for b in text_blocks):
                text_blocks.sort(key=lambda b: (col_of(b[0], b[2]), b[1]))
            else:
                text_blocks.sort(key=lambda b: b[1])

            pages.append("\n".join(b[4].strip() for b in text_blocks))

        return "\n\n".join(pages) if pages else None
    except Exception:
        return None


def _extract_with_pdfplumber(content: bytes) -> str | None:
    try:
        import pdfplumber
        pages = []
        with pdfplumber.open(io.BytesIO(content)) as pdf:
            for page in pdf.pages:
                t = page.extract_text() or page.extract_text(x_tolerance=2, y_tolerance=3)
                if t and t.strip():
                    pages.append(t)
        return "\n\n".join(pages) if pages else None
    except Exception:
        return None


def _extract_with_pypdf(content: bytes) -> str | None:
    try:
        from pypdf import PdfReader
        reader = PdfReader(io.BytesIO(content))
        pages = [p.extract_text() or "" for p in reader.pages]
        text = "\n\n".join(p for p in pages if p.strip())
        return text if text.strip() else None
    except Exception:
        return None


def _from_pdf(content: bytes) -> str:
    _FFFD_THRESHOLD = 0.02  # >2% replacement chars → try next extractor

    for extractor in (_extract_with_pymupdf, _extract_with_pdfplumber, _extract_with_pypdf):
        text = extractor(content)
        if text and _fffd_ratio(text) <= _FFFD_THRESHOLD:
            return _clean_pdf_text(text)

    # All extractors produced garbled output — use whichever got the most text
    candidates = [t for t in (
        _extract_with_pymupdf(content),
        _extract_with_pdfplumber(content),
        _extract_with_pypdf(content),
    ) if t]

    if not candidates:
        raise HTTPException(400, "Could not extract text from this PDF. It may be a scanned or image-based file. Please copy and paste your text directly instead.")

    return _clean_pdf_text(max(candidates, key=len))


def _from_docx(content: bytes) -> str:
    try:
        import docx
        doc = docx.Document(io.BytesIO(content))
        text = "\n\n".join(p.text for p in doc.paragraphs if p.text.strip())
        if not text.strip():
            raise HTTPException(400, "Could not extract text from the Word document.")
        return text
    except ImportError:
        raise HTTPException(500, "DOCX support not available.")
