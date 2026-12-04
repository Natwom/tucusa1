from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session, contains_eager

from app.database.session import get_db
from app.models import AuditLog, BallotIssuance, Institution, SubCounty, User, Voter
from app.permissions.dependencies import require_role
from app.schemas import (AuditLogOut, BallotIssueRequest, InstitutionOut, ReviewDecision,
                         SubCountyOut, VoterCreate, VoterOut)
from app.services import ballot_service, voter_service
from app.services.common import audit_to_out, respond, voter_stats

router = APIRouter(prefix="/api/clerk", tags=["clerk"])
clerk_only = require_role("CLERK")


# suggestion lists for the registration form (clerks can still type new values)
@router.get("/institutions", response_model=list[InstitutionOut])
def institutions(db: Session = Depends(get_db), _: User = Depends(clerk_only)):
    return (db.query(Institution).filter(Institution.is_active.is_(True))
            .order_by(Institution.institution_name).all())


@router.get("/sub-counties", response_model=list[SubCountyOut])
def sub_counties(db: Session = Depends(get_db), _: User = Depends(clerk_only)):
    return db.query(SubCounty).order_by(SubCounty.name).all()


# registration + listing + search
@router.post("/voters/register")
def register_voter(body: VoterCreate, db: Session = Depends(get_db), clerk: User = Depends(clerk_only)):
    voter, message, code = voter_service.register_voter(db, clerk, body)
    return respond(db, voter, message, code, rich_errors=True)


@router.get("/voters", response_model=list[VoterOut])
def list_voters(q: str = Query("", max_length=100),
                status: str | None = Query(None, max_length=30),
                mine: bool = False,
                limit: int = Query(100, ge=1, le=200),
                offset: int = Query(0, ge=0),
                db: Session = Depends(get_db), clerk: User = Depends(clerk_only)):
    """All registered students (newest first). `mine=true` limits to this clerk's registrations."""
    return voter_service.list_voters(db, q=q, status=status,
                                     registered_by=clerk.id if mine else None,
                                     limit=limit, offset=offset)


@router.get("/voters/search", response_model=list[VoterOut])
def search_voters(q: str = Query("", max_length=100), db: Session = Depends(get_db),
                  _: User = Depends(clerk_only)):
    return voter_service.search_voters(db, q)


@router.get("/voters/{voter_id}", response_model=VoterOut)
def get_voter(voter_id: int, db: Session = Depends(get_db), _: User = Depends(clerk_only)):
    voter = db.get(Voter, voter_id)
    if not voter:
        raise HTTPException(404, "Voter record not found.")
    return voter_service.voter_to_out(db, voter)


# Normal (unflagged) voters are verified at the desk by the clerk.
# Flagged voters (verification_status = PENDING_REVIEW) can only be decided by a supervisor.
@router.post("/voters/{voter_id}/verify")
def verify_voter(voter_id: int, body: ReviewDecision, db: Session = Depends(get_db),
                 clerk: User = Depends(clerk_only)):
    voter, message, code = voter_service.decide_voter(
        db, clerk, voter_id, body.decision, body.reason, allowed_from=("NEW",))
    return respond(db, voter, message, code)


# ballot issuance
@router.post("/ballots/issue")
def issue_ballot(body: BallotIssueRequest, db: Session = Depends(get_db),
                 clerk: User = Depends(clerk_only)):
    voter, message, code = ballot_service.issue_ballot(db, clerk, body.voter_id)
    return respond(db, voter, message, code, rich_errors=True)


# my activity + stats
@router.get("/activity", response_model=list[AuditLogOut])
def my_activity(limit: int = Query(100, ge=1, le=500), db: Session = Depends(get_db),
                clerk: User = Depends(clerk_only)):
    rows = (db.query(AuditLog).outerjoin(AuditLog.user).options(contains_eager(AuditLog.user))
            .filter(AuditLog.user_id == clerk.id)
            .order_by(AuditLog.created_at.desc(), AuditLog.id.desc()).limit(limit).all())
    return [audit_to_out(a) for a in rows]


@router.get("/stats")
def my_stats(db: Session = Depends(get_db), clerk: User = Depends(clerk_only)):
    data = voter_stats(db)
    data["registered_by_me"] = db.query(func.count(Voter.id)).filter(
        Voter.registered_by == clerk.id).scalar() or 0
    data["ballots_issued_by_me"] = db.query(func.count(BallotIssuance.id)).filter(
        BallotIssuance.issued_by == clerk.id, BallotIssuance.issuance_status == "ISSUED").scalar() or 0
    return data