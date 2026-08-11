from pydantic import BaseModel, Field, field_validator
from typing import Optional
from enum import Enum
from datetime import datetime

class WarningLevel(str, Enum):
    needs_checking = "needs_checking"
    possible_issue = "possible_issue"
    ok = "ok"

class CitationStyle(str, Enum):
    auto = "auto"
    apa = "apa"
    harvard = "harvard"
    ieee = "ieee"
    mla = "mla"
    chicago_author_date = "chicago_author_date"
    chicago_notes_biblio = "chicago_notes_biblio"
    vancouver = "vancouver"

class UploadTextRequest(BaseModel):
    text: str
    citation_style: str = "auto"
    llm_provider: Optional[str] = "deepseek"

class VerifyRequest(BaseModel):
    session_id: str
    llm_provider: Optional[str] = "deepseek"

class Claim(BaseModel):
    id: str
    text: str
    sentence: str
    start_char: int
    end_char: int
    has_citation: bool
    citation_ref: Optional[str] = None
    warning_level: WarningLevel = WarningLevel.ok
    warning_message: Optional[str] = None
    needs_citation: bool = True
    citation_source: Optional[str] = None
    citation_distance: Optional[int] = None

class Citation(BaseModel):
    id: str
    raw_text: str
    title: Optional[str] = None
    authors: Optional[list[str]] = None
    db_authors: Optional[list[str]] = None
    year: Optional[int] = None
    journal: Optional[str] = None
    volume: Optional[str] = None
    issue: Optional[str] = None
    pages: Optional[str] = None
    doi: Optional[str] = None
    url: Optional[str] = None
    exists_in_crossref: Optional[bool] = None
    exists_in_semantic_scholar: Optional[bool] = None
    warning_level: WarningLevel = WarningLevel.ok
    warning_messages: list[str] = Field(default_factory=list)
    resolved_metadata: Optional[dict] = None
    metadata_consistent: Optional[bool] = None
    style_consistent: Optional[bool] = None
    spelling_ok: Optional[bool] = None
    metadata_source: Optional[str] = None

class VerificationWarning(BaseModel):
    type: str
    message: str
    level: WarningLevel
    location: Optional[str] = None

class UploadRequest(BaseModel):
    text: str
    citation_style: CitationStyle = CitationStyle.auto
    llm_provider: Optional[str] = "deepseek"

class UploadResponse(BaseModel):
    session_id: str
    word_count: int
    message: str
    source_text: str = ''
    document_name: str = ''

class VerifyResponse(BaseModel):
    session_id: str
    claims: list[Claim]
    citations: list[Citation]
    warnings: list[VerificationWarning]
    annotated_text: str
    detected_style: Optional[str] = None

class ReportResponse(BaseModel):
    session_id: str
    summary: str
    total_claims: int
    claims_with_citations: int
    claims_without_citations: int
    total_citations: int
    citations_verified: int
    citations_flagged: int
    warnings: list[VerificationWarning]
    claims: list[Claim]
    citations: list[Citation]
    guidance: list[str]
    annotated_text: str = ""
    detected_style: Optional[str] = None

class SessionSummary(BaseModel):
    session_id: str
    word_count: int
    citation_style: str
    has_result: bool
    created_at: str
    document_name: Optional[str] = None

class SessionListResponse(BaseModel):
    sessions: list[SessionSummary]
    total: int

# ===== User & Auth Schemas =====

class SendCodeRequest(BaseModel):
    email: str

class UserRegisterRequest(BaseModel):
    email: str
    username: str = Field(..., min_length=5, description="Username must be at least 5 characters long")
    password: str = Field(..., min_length=6, description="Password must be at least 6 characters long")
    verifycode: str

class UserResponse(BaseModel):
    id: str
    username: str
    email: str
    createdat: str
    preferred_style: Optional[str] = "auto"
    gender: Optional[str] = None
    birthday: Optional[str] = None

class UserLoginRequest(BaseModel):
    username: str
    password: str
    captchaid: str
    captchaanswer: str

class ResetPasswordRequest(BaseModel):
    email: str
    verifycode: str
    newpassword: str = Field(..., min_length=6, description="Password must be at least 6 characters long")

class UserProfileResponse(BaseModel):
    id: str
    username: str
    email: str
    createdat: str
    preferred_style: str = "auto"
    gender: Optional[str] = None
    birthday: Optional[str] = None

def _validate_date(v: str | None) -> str | None:
    if v is None or v.strip() == "":
        return None
    try:
        datetime.strptime(v, "%Y-%m-%d")
        return v
    except ValueError:
        raise ValueError("birthday must be YYYY-MM-DD and a valid date")

class UpdateProfileRequest(BaseModel):
    username: str = Field(..., min_length=5, description="Username must be at least 5 characters long")
    preferred_style: str = "auto"
    gender: Optional[str] = None
    birthday: Optional[str] = None

    @field_validator('birthday')
    @classmethod
    def check_birthday_format(cls, v):
        return _validate_date(v)
