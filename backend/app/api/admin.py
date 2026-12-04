from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.database.session import get_db
from app.permissions.dependencies import require_role
from app.models import (User, Role, Institution, SubCounty, Election, Position,
                        Voter, BallotIssuance, AuditLog)
from app.schemas import (UserCreate, UserOut, InstitutionIn, SubCountyIn,
                         PositionIn, ElectionSettings, PasswordReset, VoterStats)
from app.core.security import hash_password
from app.audit.service import log_action

router = APIRouter(prefix="/api/admin", tags=["admin"])
admin_only = Depends(require_role("SUPER_ADMIN"))


def role_by_name(db, name):
    r = db.query(Role).filter(Role.name == name).first()
    if not r:
        raise HTTPException(400, f"Unknown role '{name}'.")
    return r


@router.get("/stats")
def stats(db: Session = Depends(get_db), _=admin_only):
    def count(q):
        return q.scalar() or 0
    return {
        "total_users": count(db.query(func.count(User.id))),
        "active_clerks": count(db.query(func.count(User.id)).filter(
            User.role.has(name="CLERK"), User.is_active.is_(True))),
        "supervisors": count(db.query(func.count(User.id)).filter(User.role.has(name="ELECTION_SUPERVISOR"))),
        "total_registered": count(db.query(func.count(Voter.id))),
        "approved": count(db.query(func.count(Voter.id)).filter(Voter.verification_status == "APPROVED")),
        "pending_review": count(db.query(func.count(Voter.id)).filter(Voter.verification_status == "PENDING REVIEW")),
        "flagged": count(db.query(func.count(Voter.id)).filter(Voter.registration_status == "FLAGGED")),
        "rejected": count(db.query(func.count(Voter.id)).filter(Voter.verification_status == "REJECTED")),
        "ballot_issued": count(db.query(func.count(Voter.id)).filter(Voter.verification_status == "BALLOT ISSUED")),
        "institutions": count(db.query(func.count(Institution.id)).filter(Institution.is_active.is_(True))),
    }


@router.get("/users", response_model=list[UserOut])
def list_users(db: Session = Depends(get_db), _=admin_only):
    return db.query(User).order_by(User.created_at.desc()).all()


@router.post("/users", response_model=UserOut, status_code=201)
def create_user(data: UserCreate, db: Session = Depends(get_db), admin=Depends(require_role("SUPER_ADMIN"))):
    if db.query(User).filter(User.username == data.username).first():
        raise HTTPException(409, "Username already exists.")
    user = User(full_name=data.full_name, username=data.username, email=data.email,
                password_hash=hash_password(data.password),
                role_id=role_by_name(db, data.role).id, is_active=True)
    db.add(user); db.flush()
    log_action(db, admin.id, "USER_CREATED", "user", user.id, new={"username": user.username, "role": data.role})
    db.commit(); db.refresh(user)
    return user


@router.post("/users/{user_id}/toggle-active")
def toggle_user(user_id: int, db: Session = Depends(get_db), admin=Depends(require_role("SUPER_ADMIN"))):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, "User not found.")
    if user.id == admin.id:
        raise HTTPException(400, "You cannot deactivate your own account.")
    user.is_active = not user.is_active
    log_action(db, admin.id, "USER_ACTIVATED" if user.is_active else "USER_DEACTIVATED", "user", user.id)
    db.commit()
    return {"is_active": user.is_active}


@router.post("/users/{user_id}/reset-password")
def reset_password(user_id: int, data: PasswordReset, db: Session = Depends(get_db),
                   admin=Depends(require_role("SUPER_ADMIN"))):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, "User not found.")
    user.password_hash = hash_password(data.new_password)
    user.failed_logins = 0
    user.locked_until = None
    log_action(db, admin.id, "PASSWORD_RESET", "user", user.id)
    db.commit()
    return {"message": "Password reset successfully."}


@router.get("/institutions", response_model=list[InstitutionIn])
def list_institutions(db: Session = Depends(get_db), _=Depends(require_role("SUPER_ADMIN", "ELECTION_SUPERVISOR", "CLERK"))):
    return db.query(Institution).filter(Institution.is_active.is_(True)).order_by(Institution.institution_name).all()


@router.post("/institutions", status_code=201)
def create_institution(data: InstitutionIn, db: Session = Depends(get_db), admin=Depends(require_role("SUPER_ADMIN"))):
    if db.query(Institution).filter(Institution.institution_name == data.institution_name).first():
        raise HTTPException(409, "Institution already exists.")
    inst = Institution(**data.model_dump())
    db.add(inst)
    log_action(db, admin.id, "INSTITUTION_CREATED", "institution", None, new=data.model_dump())
    db.commit()
    return {"message": "Institution created."}


@router.post("/institutions/{inst_id}/toggle")
def toggle_institution(inst_id: int, db: Session = Depends(get_db), admin=Depends(require_role("SUPER_ADMIN"))):
    inst = db.get(Institution, inst_id)
    if not inst:
        raise HTTPException(404, "Institution not found.")
    inst.is_active = not inst.is_active
    log_action(db, admin.id, "INSTITUTION_TOGGLED", "institution", inst.id, new={"is_active": inst.is_active})
    db.commit()
    return {"is_active": inst.is_active}


@router.get("/sub-counties", response_model=list[SubCountyIn])
def list_sub_counties(db: Session = Depends(get_db), _=Depends(require_role("SUPER_ADMIN", "ELECTION_SUPERVISOR", "CLERK"))):
    return db.query(SubCounty).order_by(SubCounty.name).all()


@router.post("/sub-counties", status_code=201)
def create_sub_county(data: SubCountyIn, db: Session = Depends(get_db), admin=Depends(require_role("SUPER_ADMIN"))):
    if db.query(SubCounty).filter(SubCounty.name == data.name).first():
        raise HTTPException(409, "Sub-county already exists.")
    db.add(SubCounty(name=data.name))
    db.commit()
    return {"message": "Sub-county created."}


@router.get("/election", response_model=ElectionSettings | None)
def get_election(db: Session = Depends(get_db), _=Depends(require_role("SUPER_ADMIN", "ELECTION_SUPERVISOR"))):
    e = db.query(Election).order_by(Election.id.desc()).first()
    return e


@router.put("/election")
def update_election(data: ElectionSettings, db: Session = Depends(get_db), admin=Depends(require_role("SUPER_ADMIN"))):
    e = db.query(Election).order_by(Election.id.desc()).first()
    if not e:
        e = Election(**data.model_dump())
        db.add(e)
    else:
        log_action(db, admin.id, "ELECTION_SETTINGS_CHANGED", "election", e.id,
                   previous={"name": e.election_name, "status": e.election_status},
                   new=data.model_dump())
        e.election_name = data.election_name
        e.election_date = data.election_date
        e.election_status = data.election_status
    db.commit()
    return {"message": "Election settings saved."}


@router.get("/positions", response_model=list[PositionIn])
def list_positions(db: Session = Depends(get_db), _=Depends(require_role("SUPER_ADMIN", "ELECTION_SUPERVISOR", "CLERK"))):
    e = db.query(Election).order_by(Election.id.desc()).first()
    if not e:
        return []
    return db.query(Position).filter(Position.election_id == e.id, Position.is_active.is_(True)).all()


@router.post("/positions", status_code=201)
def create_position(data: PositionIn, db: Session = Depends(get_db), admin=Depends(require_role("SUPER_ADMIN"))):
    e = db.query(Election).order_by(Election.id.desc()).first()
    if not e:
        raise HTTPException(400, "Create an election first.")
    db.add(Position(election_id=e.id, position_name=data.position_name))
    log_action(db, admin.id, "POSITION_ADDED", "position", None, new={"name": data.position_name})
    db.commit()
    return {"message": "Position added."}


@router.get("/audit-logs")
def audit_logs(skip: int = 0, limit: int = 200, db: Session = Depends(get_db), _=admin_only):
    rows = (db.query(AuditLog).order_by(AuditLog.created_at.desc())
            .offset(skip).limit(limit).all())
    return [{"id": r.id, "username": r.user.username if r.user else "system",
             "action": r.action, "entity_type": r.entity_type, "entity_id": r.entity_id,
             "previous_value": r.previous_value, "new_value": r.new_value,
             "reason": r.reason, "created_at": r.created_at} for r in rows]


@router.get("/voters")
def all_voters(status: str | None = None, db: Session = Depends(get_db), _=admin_only):
    from app.services.voter_service import voter_to_out
    q = db.query(Voter)
    if status:
        q = q.filter(Voter.verification_status == status)
    return [voter_to_out(db, v) for v in q.order_by(Voter.created_at.desc()).limit(1000).all()]


@router.get("/voter-stats", response_model=VoterStats)
def voter_stats(db: Session = Depends(get_db), _=Depends(require_role("SUPER_ADMIN", "ELECTION_SUPERVISOR"))):
    def c(f=None):
        q = db.query(func.count(Voter.id))
        return q.filter(f).scalar() if f is not None else q.scalar()
    approved = c(Voter.verification_status == "APPROVED")
    issued = c(Voter.verification_status == "BALLOT ISSUED")
    return VoterStats(
        total_registered=c(), approved=approved,
        pending_review=c(Voter.verification_status == "PENDING REVIEW"),
        rejected=c(Voter.verification_status == "REJECTED"),
        flagged=c(Voter.registration_status == "FLAGGED"),
        ballot_issued=issued, approved_awaiting_ballot=approved - issued,
    )