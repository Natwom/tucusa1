from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import AuditLog, BallotIssuance, User, Voter


def user_to_out(u: User) -> dict:
    return {
        "id": u.id,
        "full_name": u.full_name,
        "username": u.username,
        "email": u.email,
        "role": u.role.name if u.role else "",
        "is_active": u.is_active,
        "created_at": u.created_at,
    }


def audit_to_out(a: AuditLog) -> dict:
    return {
        "id": a.id,
        "username": a.user.username if a.user else None,
        "action": a.action,
        "entity_type": a.entity_type,
        "entity_id": a.entity_id,
        "previous_value": a.previous_value,
        "new_value": a.new_value,
        "reason": a.reason,
        "created_at": a.created_at,
    }


def voter_stats(db: Session) -> dict:
    def count(*filters):
        return db.query(func.count(Voter.id)).filter(*filters).scalar() or 0

    approved_waiting = count(Voter.verification_status == "APPROVED")
    already_issued = count(Voter.verification_status == "BALLOT ISSUED")
    issued_rows = db.query(func.count(BallotIssuance.id)).filter(
        BallotIssuance.issuance_status == "ISSUED").scalar() or 0
    return {
        "total_registered": count(),
        "approved": approved_waiting + already_issued,
        "pending_review": count(Voter.verification_status == "PENDING_REVIEW"),
        "rejected": count(Voter.verification_status == "REJECTED"),
        "flagged": count(Voter.registration_status == "FLAGGED"),
        "ballot_issued": issued_rows,
        "approved_awaiting_ballot": approved_waiting,
    }


def respond(db: Session, voter_out, message: str, code: int, rich_errors: bool = False) -> JSONResponse:
    """Commit (so audit rows written during refusals are saved) and return a uniform body.

    Every body has `message` and `voter`; error responses also carry `detail`, so the
    frontend's e.response.data.detail works. `rich_errors` is accepted so existing
    callers (clerk.py) keep working; the body is always the rich form.
    """
    db.commit()
    body = {"message": message, "voter": jsonable_encoder(voter_out) if voter_out else None}
    if code >= 400:
        body["detail"] = message
    return JSONResponse(status_code=code, content=body)