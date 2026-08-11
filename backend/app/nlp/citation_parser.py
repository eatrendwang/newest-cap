"""
Citation parser — reference-first approach.

When a reference section (References / Bibliography / Works Cited) is found:
  1. Parse reference list entries → extract metadata (author, year, title, DOI)
  2. For each reference, find its inline marker in the body text
  3. Build Citation objects: raw_text = inline marker, metadata from reference entry
  This eliminates false positives from numbered lists and body-text sentences.

When no reference section is found (fallback):
  Scan body text for inline patterns only.
  Reference-list patterns are skipped to avoid false positives.
"""

import re
import uuid
from dataclasses import dataclass, field
from typing import Optional
from app.models.schemas import Citation


# ── Reference section header ───────────────────────────────────────────────────
# Optional leading section number: "5. References" or "IV. References"
_REF_HEADER = re.compile(
    r'(?im)^\s*(?:(?:\d+|[IVXivx]+)[\.\s]+)?(references?|bibliography|works\s+cited|references?\s+list)\s*:?\s*$'
)

# ── Shared helpers ─────────────────────────────────────────────────────────────
_DOI = re.compile(r'10\.\d{4,9}/[^\s,;)\]]+')
_YEAR = re.compile(r'\b(19|20)\d{2}\b')


def _clean_doi(raw: str | None) -> str | None:
    """Strip trailing sentence punctuation that gets captured by _DOI."""
    return raw.rstrip('.,;') if raw else None


# ── Intermediate representation of a parsed reference entry ───────────────────
@dataclass
class _Ref:
    raw_entry: str
    ref_number: Optional[int] = None    # IEEE: number from [N]
    last_name: Optional[str] = None     # APA/Harvard: first author last name
    year: Optional[int] = None
    year_str: Optional[str] = None      # preserves suffix, e.g. "2021a"
    title: Optional[str] = None
    doi: Optional[str] = None
    authors: list[str] = field(default_factory=list)


# ── Reference entry parsers ────────────────────────────────────────────────────

def _extract_ieee_authors(content: str) -> list[str]:
    """Last names from 'A. B. Smith,' / 'and G. Zweig.' style segments."""
    names = re.findall(r'(?:[A-Z]\.\s*)+([A-Z][a-zA-Z\-]+)', content)
    if names:
        return names
    # Full-name lists: "Nadir Durrani, Barry Haddow, and Kenneth Heafield. Title"
    full = re.match(
        r'^((?:[A-Z][a-zA-Z\-]+(?:\s+[A-Z][a-zA-Z\-]+){0,3}(?:,\s+|(?:,?\s+and\s+)))+)[A-Z]',
        content,
    )
    if not full:
        return []
    chunk = content[: content.find('. ') + 1] if '. ' in content else content[:120]
    return re.findall(r'\b([A-Z][a-zA-Z\-]{2,})\b', chunk)


def _extract_ieee_title(content: str) -> str | None:
    """Quoted title, or unquoted title after the author block (common in CS PDFs)."""
    quoted = re.search(r'"([^"]{5,})"', content)
    if quoted:
        return quoted.group(1).rstrip('.,;:')

    # Authors usually end at lowercase-letter + period before the title sentence.
    parts = re.split(r'(?<=[a-z])\.\s+', content, maxsplit=1)
    if len(parts) < 2:
        return None
    rest = parts[1].strip()
    cut = re.split(
        r'\.\s+(?:In\s+|arXiv\b|IEEE\b|Proceedings\b|PhD\b|Master(?:\'s)?\b|http)',
        rest,
        maxsplit=1,
        flags=re.I,
    )
    title = cut[0].strip()
    title = re.sub(r',\s*\d{4}\s*$', '', title).strip().rstrip('.')
    if len(title) < 5:
        return None
    return title[:300]


def _parse_ieee_refs(ref_text: str) -> list[_Ref]:
    """Parse IEEE-style entries: [N] A. B. Author, "Title," Journal, Year.
    Also handles [N]. (period after bracket) which appears in some journals."""
    refs: list[_Ref] = []
    seen: set[int] = set()
    for m in re.finditer(r'(?m)^\[(\d+)\][.\s]+(.+)', ref_text):
        num = int(m.group(1))
        if num in seen:
            continue
        seen.add(num)
        content = m.group(2)
        authors = _extract_ieee_authors(content)
        year_m = _YEAR.search(content)
        title = _extract_ieee_title(content)
        doi_m = _DOI.search(content)
        refs.append(_Ref(
            raw_entry=m.group(0).strip(),
            ref_number=num,
            last_name=authors[0] if authors else None,
            year=int(year_m.group(0)) if year_m else None,
            title=title,
            doi=_clean_doi(doi_m.group(0) if doi_m else None),
            authors=authors or None,
        ))
    return refs


def _normalize_title_key(title: str | None) -> str:
    """Compact title fingerprint for dedup (keeps same-author-same-year works apart)."""
    if not title:
        return ''
    t = title.lower()
    t = re.sub(r'[^a-z0-9\s]', '', t)
    t = re.sub(r'\s+', ' ', t).strip()
    return t[:48]


def _author_date_dedup_key(
    last_name: str,
    year_str: str | None,
    title: str | None,
    doi: str | None,
    raw_entry: str = '',
) -> tuple:
    """
    Dedup key for APA/Harvard/medical bibliography rows.
    Prefer DOI; else author + year_str + title prefix. Weak titles fall back to
    a raw-entry prefix so distinct glued lines do not collapse together.
    """
    if doi:
        return ('doi', doi.lower())
    title_key = _normalize_title_key(title)
    if len(title_key) >= 8:
        return (last_name.lower(), year_str or '', title_key)
    raw_key = re.sub(r'\s+', ' ', (raw_entry or '').lower()).strip()[:100]
    return (last_name.lower(), year_str or '', title_key, raw_key)


# APA/Harvard author tokens — include Latin letters so DOI-glued surnames like
# "González" / "Ďuriš" can be recognized at a split boundary.
_APA_LAST = r"[A-Z\u00C0-\u024F][A-Za-z\u00C0-\u024F\-']*"
_APA_INIT = r"[A-Z\u00C0-\u024F]\."


def _unglue_author_date_refs(ref_text: str) -> str:
    """
    Insert newlines before APA/Harvard/medical entry starts when PDF extraction
    glued multiple bibliography rows onto one line.
    """
    text = ref_text
    # APA: "...pages. Smith, J. (2021). Title"
    text = re.sub(
        r'(?<=[.?!;:\"\'\)\]])\s+(?=[A-Z][a-zA-Zé\-]+,\s+[A-Z][^(]{0,120}?\(\d{4}[a-z]?\)\.)',
        '\n',
        text,
    )
    # DOI / digit run with no trailing punctuation, then next APA author:
    # "...10.1080/...543709 González, A., … (2019)."
    # Require "Surname, X." so we do not split mid-title phrases like "Teaching, Learning (2018)".
    text = re.sub(
        rf'(?<=\d)\s+(?=({_APA_LAST}),\s+{_APA_INIT}[^(]{{0,120}}?\(\d{{4}}[a-z]?\)\.)',
        '\n',
        text,
    )
    # Medical/ICMJE: "...end. Al-Farsi YM, Brooks DR (2008): Title"
    text = re.sub(
        r'(?<=[.?!;:\"\'\)\]])\s+(?=[A-Z][a-zA-Z\-]+\s+[A-Z]{1,4}'
        r'(?:,\s+[A-Z][a-zA-Z\-]+(?:\s+[A-Z]{1,4})?)*\s*\(\d{4}[a-z]?\):)',
        '\n',
        text,
    )
    # Harvard: "...end. Smith, J. 2021. Title" (year not parenthesized)
    text = re.sub(
        r'(?<=[.?!;:\"\'\)\]])\s+(?=[A-Z][a-zA-Zé\-]+,\s+[A-Za-z&.\-\s,]{1,120}?\s\d{4}[a-z]?\.)',
        '\n',
        text,
    )
    return text


def _parse_author_date_refs(ref_text: str) -> list[_Ref]:
    """
    Parse APA/Harvard-style entries:
    APA:     Smith, J. A. (2021). Title of paper. Journal, 10(2), 1–10.
    Harvard: Smith, J., Jones, B. & Lee, C. 2021. 'Title of paper', Journal, ...
    """
    ref_text = _unglue_author_date_refs(ref_text)
    refs: list[_Ref] = []
    seen: set[tuple] = set()

    def _extract_title(rest: str) -> str:
        sq = re.match(r"'([^']{5,})'", rest)
        if sq:
            return sq.group(1).rstrip('.,;:')
        dq = re.match(r'"([^"]{5,})"', rest)
        if dq:
            return dq.group(1).rstrip('.,;:')
        tm = re.match(r'([^.]{5,}?)\.', rest)
        return tm.group(1).strip() if tm else rest[:100].strip()

    def _extract_harvard_title(rest: str) -> str:
        # rest = "FirstName. Title. Publisher, ..."
        # skip author first-name segment (up to first period) then extract title
        m = re.match(r'[^.]+\.\s*(.*)', rest, re.DOTALL)
        after_name = m.group(1) if m else rest
        return _extract_title(after_name)

    def _extract_all_lastnames(author_section: str) -> list[str]:
        """Extract all last names from 'Smith, A., & Jones, B.' style author string."""
        return re.findall(r'([A-Z][a-zA-Zé\-]+),\s+[A-Z]', author_section)

    def _try_add(
        *,
        raw_entry: str,
        last_name: str,
        year_str: str | None,
        title: str | None,
        doi: str | None,
        authors: list[str],
    ) -> None:
        key = _author_date_dedup_key(last_name, year_str, title, doi, raw_entry)
        if key in seen:
            return
        seen.add(key)
        refs.append(_Ref(
            raw_entry=raw_entry.strip(),
            last_name=last_name,
            year=int(year_str[:4]) if year_str and year_str[:4].isdigit() else None,
            year_str=year_str,
            title=title,
            doi=doi,
            authors=authors,
        ))

    # APA: LastName, F. A. (Year). rest... — stay on one line after unglue
    pat_apa = re.compile(
        rf'(?m)^({_APA_LAST}),\s+{_APA_INIT}[^(]*\((\d{{4}}[a-z]?)\)[.\s]+([^\n]{{5,}})'
    )
    for m in pat_apa.finditer(ref_text):
        last_name = m.group(1)
        year_str = m.group(2)
        raw = m.group(0).strip()
        title = _extract_title(m.group(3))
        doi_m = _DOI.search(raw)
        doi = _clean_doi(doi_m.group(0) if doi_m else None)
        author_section = raw[: m.start(2) - m.start()]
        all_lastnames = _extract_all_lastnames(author_section) or [last_name]
        _try_add(
            raw_entry=raw,
            last_name=last_name,
            year_str=year_str,
            title=title,
            doi=doi,
            authors=all_lastnames,
        )

    # Harvard: LastName, FirstName(s)/Co-authors. Year. Title. Publisher.
    # Also matches journal-export format: Adams, R., Bischof, L., 1994. Title.
    # Use [^\n]*$ to prevent the match from crossing into the next reference line.
    pat_harvard = re.compile(
        r'(?m)^([A-Z][a-zA-Zé\-]+),\s+(.+?)\s+(\d{4}[a-z]?)\.[^\n]*$'
    )
    for m in pat_harvard.finditer(ref_text):
        last_name = m.group(1)
        year_str = m.group(3)
        raw = m.group(0).strip()
        # Skip rows already captured / shaped as APA ((Year). form). Also avoids
        # DOI fragments like "10.1080/...2010.543709" being read as Harvard years.
        if re.search(r'\(\d{4}[a-z]?\)\.', raw):
            continue
        year_end = m.end(3) - m.start()
        after_year = raw[year_end + 1:].strip()
        title = _extract_title(after_year) if after_year else _extract_harvard_title(m.group(2))
        doi_m = _DOI.search(raw)
        doi = _clean_doi(doi_m.group(0) if doi_m else None)
        author_section = m.group(1) + ', ' + m.group(2)
        all_lastnames = _extract_all_lastnames(author_section) or [last_name]
        _try_add(
            raw_entry=raw,
            last_name=last_name,
            year_str=year_str,
            title=title,
            doi=doi,
            authors=all_lastnames,
        )

    # Medical/ICMJE: LastName AB, LastName2 CD (Year): Title. Journal. Vol:pages.
    # e.g. "Al-Farsi YM, Brooks DR (2008): Descriptive epidemiology..."
    pat_medical = re.compile(
        r'(?m)^([A-Z][a-zA-Z\-]+)\s+[A-Z]{1,4}(?:,\s+[A-Z][a-zA-Z\-]+(?:\s+[A-Z]{1,4})?)*'
        r'\s*\((\d{4}[a-z]?)\)[:\s]+([^\n]{5,})'
    )
    for m in pat_medical.finditer(ref_text):
        last_name = m.group(1)
        year_str = m.group(2)
        raw = m.group(0).strip()
        title = _extract_title(m.group(3))
        doi_m = _DOI.search(raw)
        doi = _clean_doi(doi_m.group(0) if doi_m else None)
        all_lastnames = re.findall(r'([A-Z][a-zA-Z\-]+)\s+[A-Z]{1,4}', raw.split('(')[0]) or [last_name]
        _try_add(
            raw_entry=raw,
            last_name=last_name,
            year_str=year_str,
            title=title,
            doi=doi,
            authors=all_lastnames,
        )

    # Single-keyword reference: Keyword. Title. Publisher, Year. Web.
    # Covers entries where the "author" is a single topic keyword used as the
    # in-text key, e.g. "Architecture. Architecture. History World, 2002. Web."
    # Also handles n.d. (no date) entries like "Chartres. Chartres Cathedral. A Bit About, n.d. Web."
    pat_keyword = re.compile(
        r'(?m)^([A-Z][a-zA-Z]+)\.\s+([^.\n]{5,})\.[^\n]*?(?:,\s+(\d{4})|n\.d\.)[^\n]*$'
    )
    for m in pat_keyword.finditer(ref_text):
        keyword = m.group(1)
        year_str = m.group(3)  # None when n.d.
        raw = m.group(0).strip()
        title = m.group(2).strip()
        _try_add(
            raw_entry=raw,
            last_name=keyword,
            year_str=year_str or 'nd',
            title=title,
            doi=None,
            authors=[keyword],
        )

    return refs


# ── Inline marker finders ──────────────────────────────────────────────────────

def _find_ieee_inline(body: str, ref_number: int) -> list[str]:
    """
    Detect whether [N] appears in the body, including compact forms [1,2,3] / [1-3].

    Always returns the canonical singleton marker '[N]' (never the compact
    multi-number string). Callers dedupe on raw_text; returning '[14, 4]' would
    merge several references into one report row and attach the wrong metadata.
    """
    n = str(ref_number)
    # Standalone [N] — use digit boundaries so [1] does not match inside [10]
    if re.search(rf'\[{ref_number}\]', body):
        return [f'[{n}]']
    for m in re.finditer(r'\[(\d+(?:\s*[,\-–]\s*\d+)+)\]', body):
        if n in _expand_num_range(m.group(1)):
            return [f'[{n}]']
    return []


def _find_author_date_inline(
    body: str,
    last_name: str,
    year: Optional[int],
    year_str: Optional[str] = None,
) -> list[str]:
    """
    Find inline citation strings for a given author+year.

    Covers:
      Parenthetical:  (Smith, 2021)  (Smith & Jones, 2021)  (Smith et al., 2021)
                      (Smith, 2021; Jones, 2019)  — multi-citation group
      Narrative:      Smith (2021)   Smith et al. (2021)
      Author-page:    (Smith 1)  (Smith pp. 45)  — MLA/no-date style

    When year_str ends with a letter (2021a), prefer that exact suffix so two
    same-year works do not both claim the same unmarked (Smith, 2021).

    Phase 1 tries an exact year match. Phase 2 (any-year) fires only when
    Phase 1 finds nothing AND there is exactly one matching year in the body
    — handles year-mismatch cases (e.g. body says "(Winters, 1992)" while
    the reference list records pub year 2002), while avoiding false links
    when multiple different inline years exist for the same author name.

    Returns exact substrings as they appear in body.
    """
    n = re.escape(last_name)
    found: dict[str, bool] = {}

    def _scan_paren(target: dict, y_pattern: str) -> None:
        for m in re.finditer(r'\(([^()]{1,200})\)', body):
            content = m.group(1)
            if (re.search(rf'\b{n}\b', content, re.IGNORECASE) and
                    re.search(y_pattern, content)):
                target[m.group(0)] = True

    def _scan_narrative(target: dict, y_pattern: str) -> None:
        pat = re.compile(
            rf'\b{n}(?:,\s+[A-Z][a-zA-Z\-]+)*(?:,?\s+(?:et\s+al\.?|(?:and|&)\s+[A-Z][a-zA-Z\-]+))?\s*\({y_pattern}\)',
            re.IGNORECASE,
        )
        for m in pat.finditer(body):
            target[m.group(0)] = True

    if year is not None:
        # Prefer lettered year (2021a) when the bibliography uses one.
        if year_str and re.search(r'[a-z]$', year_str, re.I):
            y_exact = re.escape(year_str)
            _scan_paren(found, rf'\b{y_exact}\b')
            _scan_narrative(found, y_exact)
        if not found:
            y = str(year)
            _scan_paren(found, rf'\b{y}[a-z]?\b')
            _scan_narrative(found, rf'{y}[a-z]?')

    # Phase 2: if Phase 1 found nothing, try any 4-digit year.
    # Only accept when there is exactly one distinct year match in the body
    # — avoids mis-linking when the same author appears with multiple years.
    if not found and year is not None:
        candidate: dict[str, bool] = {}
        _scan_paren(candidate, r'\b(?:19|20)\d{2}[a-z]?\b')
        _scan_narrative(candidate, r'(?:19|20)\d{2}[a-z]?')
        # Extract distinct years from the candidate matches
        distinct_years = {
            m.group(0)
            for raw in candidate
            for m in re.finditer(r'\b(?:19|20)\d{2}[a-z]?\b', raw)
        }
        if len(distinct_years) == 1:
            found.update(candidate)

    # Author-page (MLA/no-date style): (Smith 1) / (Smith pp. 45) / (Smith 113-115)
    # Also runs when year is None (n.d. entries) as the only matching strategy.
    author_page = re.compile(
        rf'\({n}(?:\s+et\s+al\.?)?\s+(?:pp?\.\s*)?\d+(?:[–\-]\d+)?\)',
        re.IGNORECASE,
    )
    for m in author_page.finditer(body):
        found[m.group(0)] = True

    return list(found.keys())


# ── MLA helpers ────────────────────────────────────────────────────────────────

def _parse_mla_refs(ref_text: str) -> list[_Ref]:
    """Parse MLA bibliography: Smith, John. "Title." Journal vol (Year): pages."""
    refs: list[_Ref] = []
    seen: set[tuple] = set()
    pat = re.compile(r'(?m)^([A-Z][a-zA-Zé\-]+),\s+[A-Z][^\n]+')
    for m in pat.finditer(ref_text):
        entry = m.group(0)
        last_name = m.group(1)
        year_m = re.search(r'\((\d{4})\)', entry)
        year_str = year_m.group(1) if year_m else (_YEAR.search(entry).group(0) if _YEAR.search(entry) else None)
        key = (last_name.lower(), year_str or '')
        if key in seen:
            continue
        seen.add(key)
        title_m = re.search(r'"([^"]{5,})"', entry)
        doi_m = _DOI.search(entry)
        refs.append(_Ref(
            raw_entry=entry.strip(),
            last_name=last_name,
            year=int(year_str) if year_str else None,
            year_str=year_str,
            title=title_m.group(1).rstrip('.,;:') if title_m else None,
            doi=_clean_doi(doi_m.group(0) if doi_m else None),
            authors=[last_name],
        ))
    return refs


def _find_mla_inline(body: str, last_name: str) -> list[str]:
    """Find MLA inline: (Smith 45), (Smith et al. 45), (Smith)"""
    n = re.escape(last_name)
    found: dict[str, bool] = {}
    pat = re.compile(
        rf'\({n}(?:\s+et\s+al\.?)?(?:\s+(?:pp?\.\s*)?\d+(?:[–\-]\d+)?)?\)',
        re.IGNORECASE,
    )
    for m in pat.finditer(body):
        found[m.group(0)] = True
    return list(found.keys())


# ── Vancouver helpers ───────────────────────────────────────────────────────────

def _parse_vancouver_refs(ref_text: str) -> list[_Ref]:
    """Parse Vancouver entries: 1. Author AB. Title. Journal. Year."""
    refs: list[_Ref] = []
    seen: set[int] = set()
    for m in re.finditer(r'(?m)^\s*(\d+)\.\s+(.+)', ref_text):
        num = int(m.group(1))
        if num in seen:
            continue
        seen.add(num)
        content = m.group(2)
        author_m = re.search(r'^([A-Z][a-zA-Z\-]+)', content)
        year_m = _YEAR.search(content)
        title_m = re.search(r'[.]\s+([A-Z][^.]{5,}?)\.', content)
        doi_m = _DOI.search(content)
        refs.append(_Ref(
            raw_entry=m.group(0).strip(),
            ref_number=num,
            last_name=author_m.group(1) if author_m else None,
            year=int(year_m.group(0)) if year_m else None,
            title=title_m.group(1).strip() if title_m else None,
            doi=_clean_doi(doi_m.group(0) if doi_m else None),
        ))
    return refs


def _find_vancouver_inline(body: str, ref_number: int) -> list[str]:
    """Find Vancouver inline: (1), [1], (1,2), [1-3]"""
    found: set[str] = set()
    for m in re.finditer(r'[\[\(](\d+(?:\s*[,–\-]\s*\d+)*)[\]\)]', body):
        if str(ref_number) in _expand_num_range(m.group(1)):
            found.add(m.group(0))
    return list(found)


# ── Chicago Notes-Biblio helpers ────────────────────────────────────────────────

_INT_TO_SUP = {'0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹'}


def _to_superscript(n: int) -> str:
    return ''.join(_INT_TO_SUP[c] for c in str(n))


def _parse_chicago_nb_refs(ref_text: str) -> list[_Ref]:
    """Parse Chicago NB bibliography: Smith, John. "Title." Journal (Year): pages."""
    refs: list[_Ref] = []
    seen: set[tuple] = set()
    pat = re.compile(r'(?m)^([A-Z][a-zA-Zé\-]+),\s+[A-Z][^\n]+')
    for m in pat.finditer(ref_text):
        entry = m.group(0)
        last_name = m.group(1)
        year_m = re.search(r'\((\d{4})\)', entry)
        year_str = year_m.group(1) if year_m else (_YEAR.search(entry).group(0) if _YEAR.search(entry) else None)
        key = (last_name.lower(), year_str or '')
        if key in seen:
            continue
        seen.add(key)
        title_m = re.search(r'"([^"]{5,})"', entry)
        doi_m = _DOI.search(entry)
        refs.append(_Ref(
            raw_entry=entry.strip(),
            last_name=last_name,
            year=int(year_str) if year_str else None,
            year_str=year_str,
            title=title_m.group(1).rstrip('.,;:') if title_m else None,
            doi=_clean_doi(doi_m.group(0) if doi_m else None),
            authors=[last_name],
        ))
    return refs


def _find_chicago_nb_inline(body: str, ref_number: int) -> list[str]:
    """Find Chicago NB footnote markers: unicode superscripts or ^N notation."""
    found: set[str] = set()
    sup = _to_superscript(ref_number)
    if sup in body:
        found.add(sup)
    for m in re.finditer(rf'\^{ref_number}(?!\d)', body):
        found.add(m.group(0))
    return list(found)


# ── Build Citation objects from parsed refs ────────────────────────────────────

def _build_citations(
    refs: list[_Ref],
    body: str,
    is_ieee: bool,
    seen_raw: dict[str, str],
    finder=None,
) -> list[Citation]:
    """
    For each reference, find its inline markers in body.
    Creates one Citation per unique inline marker, enriched with reference metadata.
    If no inline marker is found, creates a Citation from the raw reference entry
    (so the report can flag it as potentially unreferenced in the text).
    """
    citations: list[Citation] = []

    def _add(raw: str, ref: _Ref) -> None:
        if raw in seen_raw:
            return
        cid = str(uuid.uuid4())[:8]
        seen_raw[raw] = cid
        authors = ref.authors or ([ref.last_name] if ref.last_name else None)
        citations.append(Citation(
            id=cid,
            raw_text=raw,
            title=ref.title,
            authors=authors,
            year=ref.year,
            doi=ref.doi,
        ))

    for ref in refs:
        if finder is not None:
            markers = finder(body, ref)
        elif is_ieee and ref.ref_number is not None:
            markers = _find_ieee_inline(body, ref.ref_number)
        elif not is_ieee and ref.last_name:
            markers = _find_author_date_inline(
                body, ref.last_name, ref.year, year_str=ref.year_str,
            )
        else:
            markers = []

        if markers:
            # IEEE: always store canonical [N], even when the hit was a compact
            # group like [14, 4]. One reference list row per number.
            if is_ieee and ref.ref_number is not None:
                _add(f'[{ref.ref_number}]', ref)
                continue
            # Prefer parenthetical markers like (Smith, 2021) over narrative
            # Smith (2021) — same reference, avoid duplicate report entries.
            paren = [m for m in markers if m.startswith('(')]
            chosen = paren if paren else markers
            for marker in chosen:
                _add(marker, ref)
            # Always keep the bibliography line too. Two same-author-same-year
            # works often share one ambiguous in-text marker; seen_raw would
            # otherwise drop the second work entirely.
            _add(ref.raw_entry, ref)
        else:
            # No inline marker found — still include the reference entry in the
            # report so it can be flagged as missing an in-text citation.
            if is_ieee and ref.ref_number is not None:
                _add(f'[{ref.ref_number}]', ref)
            else:
                _add(ref.raw_entry, ref)

    return citations


# ── Fallback: inline-only regex scan (no reference section found) ─────────────

_INLINE_APA = re.compile(
    r'\(([A-Z][a-zA-Zé\-]+(?:\s+(?:et\s+al\.?|&\s+[A-Z][a-zA-Z\-]+))?),\s*(\d{4}[a-z]?)\)'
)
_INLINE_HARVARD = re.compile(
    r'\(([A-Z][a-zA-Zé\-]+(?:\s+(?:et\s+al\.?|(?:and|&)\s+[A-Z][a-zA-Z\-]+))?)\s+(\d{4}[a-z]?)\)'
)
# Narrative: Smith (2021) / Smith and Jones (2021) / Smith et al. (2021)
# Also handles multi-author: Kirschner, Sweller, and Clark (2006)
_INLINE_NARRATIVE = re.compile(
    r'\b([A-Z][a-zA-Zé\-]+(?:,\s+[A-Z][a-zA-Zé\-]+)*(?:,?\s+(?:et\s+al\.?|(?:and|&)\s+[A-Z][a-zA-Zé\-]+))?)\s*\((\d{4}[a-z]?)\)'
)
_INLINE_NUM = re.compile(r'\[(\d+(?:[,\-]\s*\d+)*)\]')
# Chicago Author-Date: (Smith 2021) or (Smith 2021, 45)
_INLINE_CHICAGO_AD = re.compile(
    r'\(([A-Z][a-zA-Zé\-]+(?:\s+(?:et\s+al\.?|(?:and|&)\s+[A-Z][a-zA-Z\-]+))?)\s+(\d{4}[a-z]?)(?:,\s*\d+[–\-]?\d*)?\)'
)
# MLA: (Smith 45), (Smith et al. 45), (Smith) — author + optional page, no year
_INLINE_MLA_FB = re.compile(
    r'\(([A-Z][a-zA-Zé\-]+(?:\s+(?:et\s+al\.?|and\s+[A-Z][a-zA-Z\-]+))?)(?:\s+(?:pp?\.\s*)?\d+(?:[–\-]\d+)?)?\)'
)
# Vancouver: (1), [1], (1,2), [1-3]
_INLINE_VANCOUVER_FB = re.compile(r'[\[\(](\d+(?:\s*[,–\-]\s*\d+)*)[\]\)]')
# Chicago NB superscript unicode
_SUP_DIGIT = re.compile(r'[⁰¹²³⁴⁵⁶⁷⁸⁹]+')


def _expand_num_range(token: str) -> list[str]:
    token = token.strip()
    # Normalize en/em dashes to hyphen for ranges like [1–3]
    token = token.replace('–', '-').replace('—', '-')
    if '-' in token and re.fullmatch(r'\d+\s*-\s*\d+', token):
        parts = token.split('-')
        try:
            return [str(n) for n in range(int(parts[0].strip()), int(parts[1].strip()) + 1)]
        except ValueError:
            pass
    return [t.strip() for t in token.split(',') if t.strip()]


def _fallback_inline_scan(body: str, style: str) -> tuple[list[Citation], dict[str, str]]:
    """
    Scan body text for inline citation patterns only.
    Reference-list patterns are intentionally skipped here to avoid false
    positives from numbered lists and author-name sentences in body text.
    """
    citations: list[Citation] = []
    seen_raw: dict[str, str] = {}

    def _add(raw: str, extra: dict) -> None:
        if raw in seen_raw:
            return
        cid = str(uuid.uuid4())[:8]
        seen_raw[raw] = cid
        year = extra.pop('year', None)
        if year is None:
            ym = _YEAR.search(raw)
            year = int(ym.group(0)) if ym else None
        doi_m = _DOI.search(raw)
        citations.append(Citation(
            id=cid, raw_text=raw,
            doi=_clean_doi(doi_m.group(0) if doi_m else None),
            year=year, **extra,
        ))

    if style in ('auto', 'apa'):
        for m in _INLINE_APA.finditer(body):
            _add(m.group(0), {'authors': [m.group(1)], 'year': int(m.group(2)[:4])})

    if style in ('auto', 'harvard'):
        for m in _INLINE_HARVARD.finditer(body):
            raw = m.group(0)
            if raw not in seen_raw:
                _add(raw, {'authors': [m.group(1)], 'year': int(m.group(2)[:4])})

    if style in ('auto', 'ieee'):
        for m in _INLINE_NUM.finditer(body):
            for num in _expand_num_range(m.group(1)):
                _add(f'[{num}]', {})

    if style == 'chicago_author_date':
        for m in _INLINE_CHICAGO_AD.finditer(body):
            raw = m.group(0)
            if raw not in seen_raw:
                _add(raw, {'authors': [m.group(1)], 'year': int(m.group(2)[:4])})

    if style == 'mla':
        for m in _INLINE_MLA_FB.finditer(body):
            raw = m.group(0)
            if raw not in seen_raw:
                _add(raw, {'authors': [m.group(1).split()[0]]})

    if style == 'vancouver':
        for m in _INLINE_VANCOUVER_FB.finditer(body):
            for num in _expand_num_range(m.group(1)):
                raw = f'({num})'
                if raw not in seen_raw:
                    _add(raw, {})

    if style == 'chicago_notes_biblio':
        for m in _SUP_DIGIT.finditer(body):
            raw = m.group(0)
            if raw not in seen_raw:
                _add(raw, {})
        for m in re.finditer(r'\^\d+', body):
            raw = m.group(0)
            if raw not in seen_raw:
                _add(raw, {})

    # Narrative forms: Smith (2021) / Smith and Jones (2021) / Smith et al. (2021)
    # These are not covered by the parenthetical APA/Harvard patterns above.
    for m in _INLINE_NARRATIVE.finditer(body):
        raw = m.group(0)
        if raw not in seen_raw:
            author_part = m.group(1)
            # Extract just the first last name for authors field
            first_author = re.split(r',|\s+and\s+|\s+&\s+|\s+et\s+', author_part)[0].strip()
            _add(raw, {'authors': [first_author], 'year': int(m.group(2)[:4])})

    return citations, seen_raw


# ── Style detection ───────────────────────────────────────────────────────────

_IEEE_ENTRY = re.compile(r'(?m)^\s*\[\d+\]')
_APA_YEAR = re.compile(r'\(\d{4}[a-z]?\)\.')       # (Year).
_HARVARD_YEAR = re.compile(r'(?<!\))\s\d{4}[a-z]?\.')  # Year. NOT after )
_VANCOUVER_ENTRY = re.compile(r'(?m)^\s*\d+\.\s+[A-Z]')  # N. Author...
_MLA_YEAR_PAREN = re.compile(r'\(\d{4}\)\s*:')     # (Year): typical in MLA


def _detect_style(ref_text: str) -> str:
    ieee = len(_IEEE_ENTRY.findall(ref_text))
    apa = len(_APA_YEAR.findall(ref_text))
    harvard = max(0, len(_HARVARD_YEAR.findall(ref_text)) - apa)
    vancouver = len(_VANCOUVER_ENTRY.findall(ref_text))
    scores = {'ieee': ieee, 'apa': apa, 'harvard': harvard, 'vancouver': vancouver}
    best = max(scores, key=scores.get)
    return best if scores[best] > 0 else 'unknown'


# ── Public API ─────────────────────────────────────────────────────────────────

def parse_citations(text: str, citation_style: str = 'auto') -> tuple[list[Citation], dict[str, str], str]:
    """
    Extract citations using reference-first approach when possible.
    Returns (citations, seen_raw, detected_style).

    Reference-first (preferred): parses the reference list as ground truth,
    then finds each reference's inline marker in body text. Only citations
    that exist in the reference list are surfaced — no pattern-based false positives.

    Fallback: if no reference section header is detected, scans body text for
    inline patterns only (APA/Harvard/IEEE as configured by citation_style).
    """
    style = (citation_style or 'auto').lower()
    ref_m = _REF_HEADER.search(text)

    if ref_m:
        body = text[:ref_m.start()]
        ref_text = text[ref_m.start():]
        seen_raw: dict[str, str] = {}
        all_citations: list[Citation] = []

        detected = _detect_style(ref_text) if style == 'auto' else style

        if detected in ('auto', 'ieee', 'unknown') or style == 'ieee':
            ieee_refs = _parse_ieee_refs(ref_text)
            cits = _build_citations(ieee_refs, body, is_ieee=True, seen_raw=seen_raw)
            all_citations.extend(cits)

        if detected in ('auto', 'apa', 'harvard', 'chicago_author_date', 'unknown') or style in ('apa', 'harvard', 'chicago_author_date'):
            ad_refs = _parse_author_date_refs(ref_text)
            cits = _build_citations(ad_refs, body, is_ieee=False, seen_raw=seen_raw)
            all_citations.extend(cits)

        if style == 'mla':
            mla_refs = _parse_mla_refs(ref_text)
            cits = _build_citations(mla_refs, body, is_ieee=False, seen_raw=seen_raw,
                                    finder=lambda b, r: _find_mla_inline(b, r.last_name) if r.last_name else [])
            all_citations.extend(cits)

        if detected == 'vancouver' or style == 'vancouver':
            van_refs = _parse_vancouver_refs(ref_text)
            # Vancouver refs with IEEE inline markers [N] (common in CS papers)
            body_has_ieee_inline = bool(re.search(r'\[\d+(?:[,\-–]\s*\d+)*\]', body))
            if body_has_ieee_inline:
                cits = _build_citations(van_refs, body, is_ieee=True, seen_raw=seen_raw,
                                        finder=lambda b, r: _find_ieee_inline(b, r.ref_number) if r.ref_number is not None else [])
            else:
                cits = _build_citations(van_refs, body, is_ieee=False, seen_raw=seen_raw,
                                        finder=lambda b, r: _find_vancouver_inline(b, r.ref_number) if r.ref_number is not None else [])
            all_citations.extend(cits)

        if style == 'chicago_notes_biblio':
            nb_refs = _parse_chicago_nb_refs(ref_text)
            cits = _build_citations(nb_refs, body, is_ieee=False, seen_raw=seen_raw,
                                    finder=lambda b, r: _find_chicago_nb_inline(b, r.ref_number) if r.ref_number is not None else (_find_mla_inline(b, r.last_name) if r.last_name else []))
            all_citations.extend(cits)

        return all_citations, seen_raw, detected

    # No reference section — fallback to inline-only scan
    citations, seen_raw = _fallback_inline_scan(body=text, style=style)
    return citations, seen_raw, style
