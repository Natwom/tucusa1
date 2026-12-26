from pydantic import BaseModel, Field, field_validator, model_validator
from typing import Optional, List
from datetime import datetime

from app.core.hardening import check_password


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str
    full_name: str


class LoginRequest(BaseModel):
    username: str
    password: str


class UserCreate(BaseModel):
    full_name: str
    username: str = Field(min_length=3, max_length=50)
    email: Optional[str] = None
    password: str = Field(min_length=10, max_length=128)
    role: str  # SUPER_ADMIN | ELECTION_SUPERVISOR | CLERK

    @model_validator(mode="after")
    def _strong_password(self):
        check_password(self.password, self.username)
        return self


class UserOut(BaseModel):
    id: int
    full_name: str
    username: str
    email: Optional[str]
    role: str
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class InstitutionIn(BaseModel):
    institution_name: str
    institution_code: str


class InstitutionOut(BaseModel):
    id: int
    institution_name: str
    institution_code: str
    is_active: bool

    class Config:
        from_attributes = True


class SubCountyIn(BaseModel):
    name: str


class SubCountyOut(BaseModel):
    id: int
    name: str

    class Config:
        from_attributes = True


class PositionIn(BaseModel):
    position_name: str


class PositionOut(BaseModel):
    id: int
    position_name: str
    is_active: bool

    class Config:
        from_attributes = True


class ElectionSettings(BaseModel):
    election_name: str
    election_date: Optional[datetime] = None
    election_status: str  # SETUP | ACTIVE | CLOSED


class VoterCreate(BaseModel):
    full_name: str = Field(min_length=3, max_length=150)
    institution_name: str = Field(min_length=2, max_length=150)
    admission_number: str = Field(min_length=2, max_length=50)
    sub_county_name: str = Field(min_length=2, max_length=100)
    national_id: Optional[str] = Field(default=None, min_length=5, max_length=20)  # only if authorised


class VoterOut(BaseModel):
    id: int
    voter_reference: str
    full_name: str
    institution: Optional[str] = None
    admission_number: str
    sub_county: Optional[str] = None
    registration_status: str
    verification_status: str
    registered_by: Optional[str] = None
    created_at: datetime
    ballot_issued: bool = False
    conflict_reason: Optional[str] = None   # only filled in supervisor/admin views
    conflict_with: Optional[dict] = None    # the existing record this one clashes with

    class Config:
        from_attributes = True


class ReviewDecision(BaseModel):
    decision: str  # APPROVED | REJECTED
    reason: Optional[str] = None


class BallotIssueRequest(BaseModel):
    voter_id: int


class ReissueRequest(BaseModel):
    voter_id: int
    reason: str = Field(min_length=5)


class PasswordReset(BaseModel):
    new_password: str = Field(min_length=10, max_length=128)

    @field_validator("new_password")
    @classmethod
    def _strong_password(cls, v):
        return check_password(v)


class AuditLogOut(BaseModel):
    id: int
    username: Optional[str] = None
    action: str
    entity_type: Optional[str]
    entity_id: Optional[str]
    previous_value: Optional[str]
    new_value: Optional[str]
    reason: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


class VoterStats(BaseModel):
    total_registered: int
    approved: int
    pending_review: int
    rejected: int
    flagged: int
    ballot_issued: int
    approved_awaiting_ballot: int