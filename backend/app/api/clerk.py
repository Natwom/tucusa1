from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database.session import get_db
from app.permissions.dependencies import require_role
from app.models import User, Voter, AuditLog, BallotIssuance
from app.schemas import VoterCreate, BallotIssueRequest, VoterOut
from app.services import voter_service, ballot_service

router = APIRouter(prefix="/api/clerk", tags=["clerk"])
clerk_only = Depends(require_role("CLERK"))


@router.post("/voters/register", response_model=VoterOut, status_code=201)
def register(data: VoterCreate, db: Session = Depends(get_db), clerk: User = clerk_only):
    voter, message, status = voter_service.register_voter(db, clerk, data)
    db.commit()
    if voter is None:
        raise HTTPException(status, message)
    voter["message"] = message
    return voter


@router.get("/voters/search", response_model=list[VoterOut])
def search(q: str, db: Session = Depends(get_db), _=clerk_only):
    return voter_service.search_voters(db, q)


@router.get("/voters/{voter_id}")
def get_voter(voter_id: int, db: Session = Depends(get_db), _=clerk_only):
    voter = db.get(Voter, voter_id)
    if not voter:
        raise HTTPException(404, "Voter not found.")
    return voter_service.voter_to_out(db, voter)


@router.post("/ballots/issue")
def issue(data: BallotIssueRequest, db: Session = Depends(get_db), clerk: User = clerk_only):
    voter, message, status = ballot_service.issue_ballot(db, clerk, data.voter_id)
    if voter is None and status >= 400:
        raise HTTPException(status, message)
    if status >= 400:
        raise HTTPException(status, detail={"message": message, "voter": voter})
    return {"message": message, "voter": voter}


@router.get("/activity")
def my_activity(db: Session = Depends(get_db), clerk: User = clerk_only):
    logs = (db.query(AuditLog).filter(AuditLog.user_id == clerk.id)
            .order_by(AuditLog.created_at.desc()).limit(100).all())
    return [{"id": l.id, "action": l.action, "entity_type": l.entity_type,
             "entity_id": l.entity_id, "reason": l.reason, "created_at": l.created_at} for l in logs]