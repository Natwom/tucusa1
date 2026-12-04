from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.database.session import get_db
from app.permissions.dependencies import require_role
from app.models import User, Voter, VerificationRecord, BallotIssuance, AuditLog, Institution
from app.schemas import ReviewDecision, ReissueRequest
from app.services import ballot_service, voter_service
from app.audit.service import log_action

router = APIRouter(prefix="/api/supervisor", tags=["supervisor"])
sup_only = Depends(require_role("ELECTION_SUPERVISOR"))


@router.get("/review-queue")
def review_queue(db: Session = Depends(get_db), _=sup_only):
    voters = db.query(Voter).filter(
        Voter.verification_status.in_(["PENDING REVIEW", "FLAGGED"])
    ).order_by(Voter.created_at.asc()).all()
    return [voter_service.voter_to_out(db, v) for v in voters]


@router.post("/review/{voter_id}")
def review(voter_id: int, data: ReviewDecision, db: Session = Depends(get_db),
           sup: User = Depends(require_role("ELECTION_SUPERVISOR"))):
    voter = db.get(Voter, voter_id)
    if not voter:
        raise HTTPException(404, "Voter not found.")
    if data.decision not in ("APPROVED", "REJECTED"):
        raise HTTPException(400, "Decision must be APPROVED or REJECTED.")
    if data.decision == "REJECTED" and not (data.reason and data.reason.strip()):
        raise HTTPException(400, "A reason is required when rejecting a registration.")
    previous = voter.verification_status
    voter.verification_status = data.decision
    voter.registration_status = data.decision
    db.add(VerificationRecord(voter_id=voter.id, reviewed_by=sup.id,
                              decision=data.decision, decision_reason=data.reason))
    log_action(db, sup.id, f"VOTER_{data.decision}", "voter", voter.id,
               previous=previous, new=data.decision, reason=data.reason)
    db.commit()
    return {"message": f"Voter {data.decision.lower()} successfully.", "voter": voter_service.voter_to_out(db, voter)}


@router.get("/monitor")
def monitor(db: Session = Depends(get_db), _=sup_only):
    def c(f=None):
        q = db.query(func.count(Voter.id))
        return q.filter(f).scalar() if f is not None else q.scalar()
    approved = c(Voter.verification_status == "APPROVED")
    issued = c(Voter.verification_status == "BALLOT ISSUED")
    duplicate_attempts = db.query(func.count(AuditLog.id)).filter(
        AuditLog.action == "DUPLICATE_REGISTRATION_ATTEMPT").scalar()
    recent_issuance = (db.query(BallotIssuance).order_by(BallotIssuance.issued_at.desc())
                       .limit(50).all())
    return {
        "total_registered": c(), "approved": approved, "ballot_issued": issued,
        "awaiting_ballot": approved - issued,
        "pending_review": c(Voter.verification_status == "PENDING REVIEW"),
        "rejected": c(Voter.verification_status == "REJECTED"),
        "flagged": c(Voter.registration_status == "FLAGGED"),
        "duplicate_attempts": duplicate_attempts,
        "recent_issuance": [{
            "issuance_reference": i.issuance_reference, "voter_reference": i.voter.voter_reference,
            "voter_name": i.voter.full_name, "issued_by": i.issued_by_user.full_name if i.issued_by_user else None,
            "issued_at": i.issued_at, "status": i.issuance_status,
        } for i in recent_issuance],
    }


@router.get("/clerks/activity")
def clerks_activity(db: Session = Depends(get_db), _=sup_only):
    rows = (db.query(User).filter(User.role.has(name="CLERK")).all())
    return [{
        "id": u.id, "full_name": u.full_name, "username": u.username, "is_active": u.is_active,
        "registrations": db.query(func.count(Voter.id)).filter(Voter.registered_by == u.id).scalar(),
        "issuances": db.query(func.count(BallotIssuance.id)).filter(BallotIssuance.issued_by == u.id).scalar(),
    } for u in rows]


@router.post("/ballots/reissue")
def reissue(data: ReissueRequest, db: Session = Depends(get_db),
            sup: User = Depends(require_role("ELECTION_SUPERVISOR"))):
    voter, message, status = ballot_service.reissue_ballot(db, sup, data.voter_id, data.reason)
    if voter is None:
        raise HTTPException(status, message)
    return {"message": message, "voter": voter}


@router.get("/issuance")
def issuance_history(db: Session = Depends(get_db), _=sup_only):
    rows = db.query(BallotIssuance).order_by(BallotIssuance.issued_at.desc()).limit(500).all()
    return [{
        "issuance_reference": i.issuance_reference, "voter_reference": i.voter.voter_reference,
        "voter_name": i.voter.full_name, "institution": i.voter.institution.institution_name,
        "issued_by": i.issued_by_user.full_name if i.issued_by_user else None,
        "issued_at": i.issued_at, "status": i.issuance_status,
        "positions": [it.position.position_name for it in i.items],
    } for i in rows]