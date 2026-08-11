import re
import httpx
from app.models.schemas import Citation
from app.repositories.log_repo import external_logger
from app.config import settings


def _title_words(title: str) -> set[str]:
    return {w.lower() for w in re.findall(r'[a-z]+', title.lower()) if len(w) > 2}


def _crossref_year(data: dict) -> str:
    for key in ("issued", "published", "published-print", "published-online"):
        parts = (data.get(key) or {}).get("date-parts", [])
        if parts and parts[0] and parts[0][0]:
            return str(parts[0][0])
    return ""


async def lookup_citation(citation: Citation) -> Citation:
    if not (citation.title or citation.doi):
        return citation

    try:
        async with httpx.AsyncClient(timeout=settings.crossref_timeout) as client:
            headers = {"User-Agent": settings.crossref_user_agent}
            if citation.doi:
                resp = await client.get(f"{settings.crossref_base_url}/{citation.doi}", headers=headers)
                if resp.status_code == 200:
                    data = resp.json().get("message", {})
                    citation.exists_in_crossref = True
                    db_title = (data.get("title") or [""])[0]
                    if not citation.title:
                        citation.title = db_title or None
                    raw_authors = data.get("author") or []
                    if raw_authors:
                        citation.db_authors = [
                            f"{a.get('given', '')} {a.get('family', '')}".strip()
                            for a in raw_authors if a.get("family")
                        ]
                    citation.resolved_metadata = {
                        "title": db_title,
                        "year": _crossref_year(data),
                        "authors": [a.get("family", "") for a in raw_authors if a.get("family")],
                    }
                    return citation

            query_parts = [citation.title or citation.raw_text]
            if citation.authors:
                query_parts.append(citation.authors[0])
            params = {"query": " ".join(query_parts), "rows": 3}
            if citation.year:
                params["filter"] = f"from-pub-date:{citation.year},until-pub-date:{citation.year}"
            resp = await client.get(settings.crossref_base_url, params=params, headers=headers)
            if resp.status_code == 200:
                items = resp.json().get("message", {}).get("items", [])
                our_words = _title_words(citation.title or citation.raw_text)
                best = None
                best_score = 0
                best_overlap = 0
                best_item_len = 0
                for item in items:
                    item_title = (item.get("title") or [""])[0]
                    item_words = _title_words(item_title)
                    overlap = len(our_words & item_words)
                    has_authors = bool(item.get("author"))
                    score = overlap * 2 + (1 if has_authors else 0)
                    if score > best_score:
                        best_score = score
                        best = item
                        best_overlap = overlap
                        best_item_len = len(item_words)
                shorter_len = min(len(our_words), best_item_len) if best_item_len else len(our_words)
                if best and shorter_len > 0 and best_overlap / shorter_len >= 0.7 and best.get("author"):
                    citation.exists_in_crossref = True
                    db_title = (best.get("title") or [""])[0]
                    if not citation.title:
                        citation.title = db_title or None
                    raw_authors = best.get("author") or []
                    if raw_authors:
                        citation.db_authors = [
                            f"{a.get('given', '')} {a.get('family', '')}".strip()
                            for a in raw_authors if a.get("family")
                        ]
                    citation.resolved_metadata = {
                        "title": db_title,
                        "year": _crossref_year(best),
                        "authors": [a.get("family", "") for a in raw_authors if a.get("family")],
                        "doi": best.get("DOI"),
                    }
                    external_logger.info("crossref hit id=%s score=%d db_authors=%s", citation.id, best_score, citation.db_authors)
                else:
                    citation.exists_in_crossref = False
    except Exception as e:
        external_logger.warning("crossref lookup failed id=%s error=%s", citation.id, str(e))

    return citation
