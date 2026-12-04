from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models import BallotIssuance, User, Voter
from app.permissions.dependencies import require_role
from app.schemas import ReissueRequest, ReviewDecision, VoterOut
from app.services import ballot_service, voter_service
from app.services.common import respond, voter_stats

router = APIRouter(prefix="/api/supervisor", tags=["supervisor"])
supervisor_only = require_role("ELECTION_SUPERVISOR")
supervisor_or_admin = require_role("ELECTION_SUPERVISOR", "SUPER_ADMIN")
any_staff = require_role("ELECTION_SUPERVISOR", "SUPER_ADMIN", "CLERK")


@router.get("/monitor")
def monitor(db: Session = Depends(get_db), _: User = Depends(any_staff)):
    """Live counters. The clerk dashboard and the supervisor dashboard both read this."""
    data = voter_stats(db)
    data["awaiting_ballot"] = data["approved_awaiting_ballot"]
    rows = (db.query(BallotIssuance, Voter.full_name)
            .join(Voter, BallotIssuance.voter_id == Voter.id)
            .order_by(BallotIssuance.issued_at.desc(), BallotIssuance.id.desc())
            .limit(8).all())
    data["recent_issuance"] = [
        {"issuance_reference": b.issuance_reference, "voter_name": name,
         "status": b.issuance_status, "issued_at": b.issued_at}
        for b, name in rows
    ]
    return data


@router.get("/review-queue", response_model=list[VoterOut])
def review_queue(limit: int = Query(100, ge=1, le=200), db: Session = Depends(get_db),
                 _: User = Depends(supervisor_or_admin)):
    voters = (db.query(Voter).filter(Voter.verification_status == "PENDING_REVIEW")
              .order_by(Voter.created_at.asc()).limit(limit).all())
    return [voter_service.voter_to_out(db, v, include_conflict=True) for v in voters]


@router.post("/review/{voter_id}")
def review_voter(voter_id: int, body: ReviewDecision, db: Session = Depends(get_db),
                 supervisor: User = Depends(supervisor_only)):
    voter, message, code = voter_service.decide_voter(
        db, supervisor, voter_id, body.decision, body.reason,
        allowed_from=("PENDING_REVIEW", "NEW"))
    return respond(db, voter, message, code)


@router.get("/voters/search", response_model=list[VoterOut])
def search_voters(q: str = Query("", max_length=100), db: Session = Depends(get_db),
                  _: User = Depends(supervisor_or_admin)):
    return voter_service.search_voters(db, q)


@router.post("/ballots/reissue")
def reissue_ballot(body: ReissueRequest, db: Session = Depends(get_db),
                   supervisor: User = Depends(supervisor_only)):
    voter, message, code = ballot_service.reissue_ballot(
        db, supervisor, body.voter_id, body.reason.strip())
    return respond(db, voter, message, code)