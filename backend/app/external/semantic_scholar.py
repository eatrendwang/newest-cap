import re
import httpx
from app.models.schemas import Citation
from app.repositories.log_repo import external_logger
from app.config import settings


def _title_words(title: str) -> set[str]:
    return {w for w in re.findall(r'[a-z]+', title.lower()) if len(w) > 2}


_MARKER_ONLY = re.compile(r'^\[\d+(?:\s*[,\-–]\s*\d+)*\]$')


def _lookup_query_too_weak(citation: Citation) -> bool:
    """Skip DB search when the query is only [N] / thin text (avoids random hits)."""
    if citation.doi:
        return False
    title = (citation.title or '').strip()
    if len(_title_words(title)) >= 3:
        return False
    raw = (citation.raw_text or '').strip()
    if _MARKER_ONLY.match(raw):
        return True
    if citation.authors and citation.year and title:
        return False
    return len(_title_words(title or raw)) < 3


def _titles_match(query_title: str, result_title: str) -> bool:
    q_words = _title_words(query_title)
    r_words = _title_words(result_title)
    if not q_words or not r_words:
        return False
    overlap = len(q_words & r_words)
    shorter = min(len(q_words), len(r_words))
    return overlap / shorter >= 0.5


def _authors_match(local_authors: list[str], db_last_names: list[str]) -> bool:
    """True if at least one local author name appears in the DB author list."""
    if not local_authors or not db_last_names:
        return False
    db_str = " ".join(a.lower() for a in db_last_names)
    return any(la.lower() in db_str for la in local_authors)


async def lookup_citation(citation: Citation) -> Citation:
    if _lookup_query_too_weak(citation):
        citation.exists_in_semantic_scholar = False
        return citation

    query = citation.title or citation.raw_text
    if not query:
        return citation

    try:
        async with httpx.AsyncClient(timeout=settings.semantic_scholar_timeout) as client:
            params = {"query": query[:200], "limit": 1, "fields": "title,authors,year,externalIds"}
            resp = await client.get(settings.semantic_scholar_base_url, params=params)
            if resp.status_code == 200:
                data = resp.json().get("data", [])
                if data:
                    paper = data[0]
                    db_title = paper.get("title") or ""
                    raw_authors = paper.get("authors") or []
                    db_last_names = [a.get("name", "").split()[-1] for a in raw_authors if a.get("name")]
                    # Reject if title doesn't overlap sufficiently.
                    if citation.title and db_title and not _titles_match(citation.title, db_title):
                        citation.exists_in_semantic_scholar = False
                        return citation
                    # Reject if local authors are known but none appear in the DB result.
                    if citation.authors and not _authors_match(citation.authors, db_last_names):
                        citation.exists_in_semantic_scholar = False
                        return citation
                    # Filling an empty local title requires either author overlap or a strong query title
                    # (already enforced by _lookup_query_too_weak). Still require DB title overlap
                    # when we searched by bibliography-like raw_text.
                    if not citation.title and db_title:
                        if citation.authors and not _authors_match(citation.authors, db_last_names):
                            citation.exists_in_semantic_scholar = False
                            return citation
                    citation.exists_in_semantic_scholar = True
                    if not citation.title:
                        citation.title = db_title or None
                    if not citation.year and paper.get("year"):
                        citation.year = paper["year"]
                    if raw_authors:
                        citation.db_authors = [a.get("name", "") for a in raw_authors if a.get("name")]
                    citation.resolved_metadata = {
                        "title": db_title,
                        "year": str(paper.get("year") or ""),
                        "authors": db_last_names,
                        "doi": (paper.get("externalIds") or {}).get("DOI"),
                    }
                else:
                    citation.exists_in_semantic_scholar = False
    except Exception as e:
        external_logger.warning("semantic_scholar lookup failed id=%s error=%s", citation.id, str(e))

    return citation
