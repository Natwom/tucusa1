from sqlalchemy import (Column, Integer, String, Boolean, DateTime, ForeignKey,
                        UniqueConstraint, Index, Text, func, text)
from sqlalchemy.orm import relationship
from app.database.session import Base


class Role(Base):
    __tablename__ = "roles"
    id = Column(Integer, primary_key=True)
    name = Column(String(50), unique=True, nullable=False)
    description = Column(String(255))


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    full_name = Column(String(150), nullable=False)
    username = Column(String(50), unique=True, nullable=False, index=True)
    email = Column(String(150), unique=True, nullable=True)
    password_hash = Column(String(255), nullable=False)
    role_id = Column(Integer, ForeignKey("roles.id"), nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    failed_logins = Column(Integer, default=0, nullable=False)
    locked_until = Column(DateTime, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())
    # joined: the role is fetched in the same query as the user (every request needs it)
    role = relationship("Role", lazy="joined")


class Institution(Base):
    __tablename__ = "institutions"
    id = Column(Integer, primary_key=True)
    institution_name = Column(String(150), unique=True, nullable=False)
    institution_code = Column(String(20), unique=True, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, server_default=func.now())


class SubCounty(Base):
    __tablename__ = "sub_counties"
    id = Column(Integer, primary_key=True)
    name = Column(String(100), unique=True, nullable=False)


class Election(Base):
    __tablename__ = "elections"
    id = Column(Integer, primary_key=True)
    election_name = Column(String(150), nullable=False)
    election_date = Column(DateTime, nullable=True)
    election_status = Column(String(30), default="SETUP", nullable=False)  # SETUP, ACTIVE, CLOSED
    created_at = Column(DateTime, server_default=func.now())


class Position(Base):
    __tablename__ = "candidates_or_positions"
    id = Column(Integer, primary_key=True)
    election_id = Column(Integer, ForeignKey("elections.id"), nullable=False)
    position_name = Column(String(100), nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)


class Voter(Base):
    __tablename__ = "voters"
    __table_args__ = (
        UniqueConstraint("institution_id", "admission_number", name="uq_voter_institution_admission"),
        Index("ix_voters_name", "full_name"),
        Index("ix_voters_status", "verification_status"),
        Index("ix_voters_institution_id", "institution_id"),
        Index("ix_voters_sub_county_id", "sub_county_id"),
        Index("ix_voters_registered_by", "registered_by"),
        Index("ix_voters_created_at", "created_at"),
        Index("ix_voters_registration_status", "registration_status"),
    )
    id = Column(Integer, primary_key=True)
    voter_reference = Column(String(30), unique=True, nullable=False, index=True)
    full_name = Column(String(150), nullable=False)
    institution_id = Column(Integer, ForeignKey("institutions.id"), nullable=False)
    admission_number = Column(String(50), nullable=False)
    sub_county_id = Column(Integer, ForeignKey("sub_counties.id"), nullable=False)
    national_id_hash = Column(String(255), nullable=True, index=True)  # hashed only - never store raw ID
    registration_status = Column(String(30), default="NEW", nullable=False)
    verification_status = Column(String(30), default="NEW", nullable=False)
    registered_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    # set when this record shares a National ID with another voter (flagged for supervisor review)
    conflict_voter_id = Column(Integer, ForeignKey("voters.id"), nullable=True)
    conflict_reason = Column(String(255), nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())
    institution = relationship("Institution")
    sub_county = relationship("SubCounty")


class VoterIdentityReference(Base):
    __tablename__ = "voter_identity_references"
    id = Column(Integer, primary_key=True)
    voter_id = Column(Integer, ForeignKey("voters.id"), nullable=False)
    reference_type = Column(String(50), nullable=False)
    protected_reference = Column(String(255), nullable=False)  # hashed
    verification_status = Column(String(30), default="UNVERIFIED", nullable=False)
    created_at = Column(DateTime, server_default=func.now())


class VerificationRecord(Base):
    __tablename__ = "verification_records"
    __table_args__ = (
        Index("ix_verification_records_voter_id", "voter_id"),
    )
    id = Column(Integer, primary_key=True)
    voter_id = Column(Integer, ForeignKey("voters.id"), nullable=False)
    reviewed_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    decision = Column(String(30), nullable=False)  # APPROVED / REJECTED
    decision_reason = Column(Text, nullable=True)
    reviewed_at = Column(DateTime, server_default=func.now())


class BallotIssuance(Base):
    __tablename__ = "ballot_issuance"
    __table_args__ = (
        # Only ONE active (ISSUED) issuance per voter - enforced at DB level
        Index("uq_one_active_issuance", "voter_id", unique=True,
              postgresql_where=text("issuance_status = 'ISSUED'")),
        Index("ix_ballot_issuance_issued_at", "issued_at"),
        Index("ix_ballot_issuance_status", "issuance_status"),
        Index("ix_ballot_issuance_issued_by", "issued_by"),
    )
    id = Column(Integer, primary_key=True)
    voter_id = Column(Integer, ForeignKey("voters.id"), nullable=False)
    issued_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    issuance_reference = Column(String(30), unique=True, nullable=False)
    issued_at = Column(DateTime, server_default=func.now())
    issuance_status = Column(String(20), default="ISSUED", nullable=False)  # ISSUED / VOID
    items = relationship("BallotIssuanceItem", cascade="all, delete-orphan")


class BallotIssuanceItem(Base):
    __tablename__ = "ballot_issuance_items"
    __table_args__ = (
        Index("ix_ballot_issuance_items_ballot_issuance_id", "ballot_issuance_id"),
    )
    id = Column(Integer, primary_key=True)
    ballot_issuance_id = Column(Integer, ForeignKey("ballot_issuance.id"), nullable=False)
    position_id = Column(Integer, ForeignKey("candidates_or_positions.id"), nullable=False)
    quantity = Column(Integer, default=1, nullable=False)
    created_at = Column(DateTime, server_default=func.now())
    position = relationship("Position")


class AuditLog(Base):
    __tablename__ = "audit_logs"
    __table_args__ = (
        Index("ix_audit_logs_user_id", "user_id"),
    )
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    action = Column(String(100), nullable=False)
    entity_type = Column(String(50), nullable=True)
    entity_id = Column(String(50), nullable=True)
    previous_value = Column(Text, nullable=True)
    new_value = Column(Text, nullable=True)
    reason = Column(Text, nullable=True)
    created_at = Column(DateTime, server_default=func.now(), index=True)
    user = relationship("User")


class LoginActivity(Base):
    __tablename__ = "login_activity"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    username_attempted = Column(String(50), nullable=False)
    ip_address = Column(String(50), nullable=True)
    success = Column(Boolean, nullable=False)
    created_at = Column(DateTime, server_default=func.now())