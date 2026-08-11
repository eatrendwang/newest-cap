
from app.external import crossref, semantic_scholar
from tests.factories import make_citation


class FakeResponse:
    def __init__(self, status_code, payload):
        self.status_code = status_code
        self._payload = payload

    def json(self):
        return self._payload


class FakeAsyncClient:
    def __init__(self, responses):
        self.responses = iter(responses)

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        return False

    async def get(self, *args, **kwargs):
        return next(self.responses)


async def test_crossref_doi_lookup_populates_resolved_metadata(monkeypatch):
    response = FakeResponse(
        200,
        {
            "message": {
                "title": ["A Reliable Academic Source"],
                "author": [{"given": "Jane", "family": "Smith"}],
                "issued": {"date-parts": [[2021]]},
            }
        },
    )
    monkeypatch.setattr(crossref.httpx, "AsyncClient", lambda **kwargs: FakeAsyncClient([response]))

    citation = await crossref.lookup_citation(make_citation())

    assert citation.exists_in_crossref is True
    assert citation.db_authors == ["Jane Smith"]
    assert citation.resolved_metadata["year"] == "2021"


async def test_crossref_marks_unmatched_title_query_as_not_found(monkeypatch):
    response = FakeResponse(200, {"message": {"items": []}})
    monkeypatch.setattr(crossref.httpx, "AsyncClient", lambda **kwargs: FakeAsyncClient([response]))

    citation = await crossref.lookup_citation(make_citation(doi=None))

    assert citation.exists_in_crossref is False


async def test_semantic_scholar_accepts_matching_title_and_author(monkeypatch):
    response = FakeResponse(
        200,
        {
            "data": [{
                "title": "A Reliable Academic Source",
                "authors": [{"name": "Jane Smith"}],
                "year": 2021,
                "externalIds": {"DOI": "10.1000/example"},
            }]
        },
    )
    monkeypatch.setattr(
        semantic_scholar.httpx,
        "AsyncClient",
        lambda **kwargs: FakeAsyncClient([response]),
    )

    citation = await semantic_scholar.lookup_citation(make_citation(doi=None))

    assert citation.exists_in_semantic_scholar is True
    assert citation.doi is None  # original reference had no DOI; backfill no longer happens
    assert citation.resolved_metadata["doi"] == "10.1000/example"
    assert citation.metadata_source is None


async def test_semantic_scholar_rejects_unrelated_result(monkeypatch):
    response = FakeResponse(
        200,
        {"data": [{"title": "An Entirely Different Paper", "authors": [], "year": 2020}]},
    )
    monkeypatch.setattr(
        semantic_scholar.httpx,
        "AsyncClient",
        lambda **kwargs: FakeAsyncClient([response]),
    )

    citation = await semantic_scholar.lookup_citation(make_citation())

    assert citation.exists_in_semantic_scholar is False
