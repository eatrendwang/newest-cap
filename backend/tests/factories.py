from app.models.schemas import Citation, Claim


def make_citation(**overrides) -> Citation:
    values = {
        "id": "citation-1",
        "raw_text": "(Smith, 2021)",
        "title": "A Reliable Academic Source",
        "authors": ["Smith"],
        "year": 2021,
        "doi": "10.1000/example",
    }
    values.update(overrides)
    return Citation(**values)


def make_claim(**overrides) -> Claim:
    values = {
        "id": "claim-1",
        "text": "The intervention improved outcomes.",
        "sentence": "The intervention improved outcomes (Smith, 2021).",
        "start_char": 0,
        "end_char": 35,
        "has_citation": True,
        "citation_ref": "citation-1",
    }
    values.update(overrides)
    return Claim(**values)
