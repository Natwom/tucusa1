import time
from datetime import date, datetime, time as dtime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import case, func, select, text
from sqlalchemy.orm import Session, contains_eager

from app.audit.service import log_action
from app.core.security import hash_password
from app.database.session import get_db
from app.models import (AuditLog, BallotIssuance, Election, Institution, Position, Role,
                        SubCounty, User, Voter)
from app.permissions.dependencies import get_current_user, require_role
from app.schemas import (AuditLogOut, ElectionSettings, InstitutionIn, InstitutionOut,
                         PasswordReset, PositionIn, PositionOut, SubCountyIn, SubCountyOut,
                         UserCreate, UserOut)
from app.services.common import audit_to_out, user_to_out, voter_stats

router = APIRouter(prefix="/api/admin", tags=["admin"])
admin_only = require_role("SUPER_ADMIN")

VALID_ROLES = ("SUPER_ADMIN", "ELECTION_SUPERVISOR", "CLERK")
VALID_ELECTION_STATUS = ("SETUP", "ACTIVE", "CLOSED")

# Short in-memory cache for the dashboard numbers (same for every admin).
_STATS_TTL_SECONDS = 20
_stats_cache: dict = {"at": 0.0, "data": None}


# ------------------------------------------------------------------ health
# Public and cheap. Used by the frontend to wake a sleeping server and by an
# uptime pinger to keep it awake.
@router.get("/health")
def health(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ok"}


# ------------------------------------------------------------------ users
@router.get("/users", response_model=list[UserOut])
def list_users(db: Session = Depends(get_db), _: User = Depends(admin_only)):
    users = db.query(User).order_by(User.created_at.desc(), User.id.desc()).all()
    return [user_to_out(u) for u in users]


@router.post("/users", response_model=UserOut, status_code=201)
def create_user(body: UserCreate, db: Session = Depends(get_db), admin: User = Depends(admin_only)):
    role_name = body.role.strip().upper()
    if role_name not in VALID_ROLES:
        raise HTTPException(400, f"Role must be one of: {', '.join(VALID_ROLES)}.")
    role = db.query(Role).filter(Role.name == role_name).first()
    if not role:
        raise HTTPException(500, "Roles are not seeded. Restart the server.")
    username = body.username.strip().lower()
    if db.query(User).filter(func.lower(User.username) == username).first():
        raise HTTPException(409, "That username is already taken.")
    email = (body.email or "").strip().lower() or None
    if email and db.query(User).filter(func.lower(User.email) == email).first():
        raise HTTPException(409, "That email is already in use.")

    user = User(full_name=body.full_name.strip(), username=username, email=email,
                password_hash=hash_password(body.password), role_id=role.id, is_active=True)
    db.add(user)
    db.flush()
    log_action(db, admin.id, "USER_CREATED", "user", user.id,
               new={"username": username, "role": role_name})
    db.commit()
    db.refresh(user)
    _stats_cache["data"] = None
    return user_to_out(user)


def _set_active(db: Session, admin: User, user_id: int, active: bool) -> dict:
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, "User not found.")
    if user.id == admin.id and not active:
        raise HTTPException(400, "You cannot deactivate your own account.")
    previous = user.is_active
    user.is_active = active
    log_action(db, admin.id, "USER_ACTIVATED" if active else "USER_DEACTIVATED", "user", user.id,
               previous={"is_active": previous}, new={"is_active": active})
    db.commit()
    db.refresh(user)
    _stats_cache["data"] = None
    return user_to_out(user)


@router.post("/users/{user_id}/activate", response_model=UserOut)
def activate_user(user_id: int, db: Session = Depends(get_db), admin: User = Depends(admin_only)):
    return _set_active(db, admin, user_id, True)


@router.post("/users/{user_id}/deactivate", response_model=UserOut)
def deactivate_user(user_id: int, db: Session = Depends(get_db), admin: User = Depends(admin_only)):
    return _set_active(db, admin, user_id, False)


@router.post("/users/{user_id}/toggle-active", response_model=UserOut)
def toggle_user(user_id: int, db: Session = Depends(get_db), admin: User = Depends(admin_only)):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, "User not found.")
    return _set_active(db, admin, user_id, not user.is_active)


@router.post("/users/{user_id}/reset-password")
def reset_password(user_id: int, body: PasswordReset, db: Session = Depends(get_db),
                   admin: User = Depends(admin_only)):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, "User not found.")
    user.password_hash = hash_password(body.new_password)
    user.failed_logins = 0
    user.locked_until = None  # also unlocks the account
    log_action(db, admin.id, "PASSWORD_RESET", "user", user.id)
    db.commit()
    return {"message": "Password reset."}


# ----------------------------------------------------------- institutions
# Readable by every logged-in user. Institutions are normally created automatically
# when a clerk types one while registering a student; the admin can still add or disable them.
@router.get("/institutions", response_model=list[InstitutionOut])
def list_institutions(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    q = db.query(Institution)
    if user.role.name != "SUPER_ADMIN":
        q = q.filter(Institution.is_active.is_(True))
    return q.order_by(Institution.institution_name).all()


@router.post("/institutions", response_model=InstitutionOut, status_code=201)
def create_institution(body: InstitutionIn, db: Session = Depends(get_db),
                       admin: User = Depends(admin_only)):
    name = body.institution_name.strip()
    code = body.institution_code.strip().upper()
    if not name or not code:
        raise HTTPException(400, "Name and code are required.")
    if db.query(Institution).filter(
            (func.lower(Institution.institution_name) == name.lower()) |
            (Institution.institution_code == code)).first():
        raise HTTPException(409, "An institution with that name or code already exists.")
    inst = Institution(institution_name=name, institution_code=code, is_active=True)
    db.add(inst)
    db.flush()
    log_action(db, admin.id, "INSTITUTION_CREATED", "institution", inst.id,
               new={"name": name, "code": code})
    db.commit()
    db.refresh(inst)
    _stats_cache["data"] = None
    return inst


@router.post("/institutions/{inst_id}/toggle-active", response_model=InstitutionOut)
def toggle_institution(inst_id: int, db: Session = Depends(get_db), admin: User = Depends(admin_only)):
    inst = db.get(Institution, inst_id)
    if not inst:
        raise HTTPException(404, "Institution not found.")
    previous = inst.is_active
    inst.is_active = not inst.is_active
    log_action(db, admin.id, "INSTITUTION_TOGGLED", "institution", inst.id,
               previous={"is_active": previous}, new={"is_active": inst.is_active})
    db.commit()
    db.refresh(inst)
    return inst


# ------------------------------------------------------------ sub-counties
@router.get("/sub-counties", response_model=list[SubCountyOut])
def list_sub_counties(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return db.query(SubCounty).order_by(SubCounty.name).all()


@router.post("/sub-counties", response_model=SubCountyOut, status_code=201)
def create_sub_county(body: SubCountyIn, db: Session = Depends(get_db),
                      admin: User = Depends(admin_only)):
    name = body.name.strip()
    if not name:
        raise HTTPException(400, "Name is required.")
    if db.query(SubCounty).filter(func.lower(SubCounty.name) == name.lower()).first():
        raise HTTPException(409, "That sub-county already exists.")
    sub = SubCounty(name=name)
    db.add(sub)
    db.flush()
    log_action(db, admin.id, "SUB_COUNTY_CREATED", "sub_county", sub.id, new={"name": name})
    db.commit()
    db.refresh(sub)
    _stats_cache["data"] = None
    return sub


# --------------------------------------------------------------- election
def _current_election(db: Session):
    return db.query(Election).order_by(Election.id.desc()).first()


def _election_out(e):
    if not e:
        return {"id": None, "election_name": "", "election_date": None, "election_status": "SETUP"}
    return {"id": e.id, "election_name": e.election_name, "election_date": e.election_date,
            "election_status": e.election_status}


@router.get("/election")
def get_election(db: Session = Depends(get_db), _: User = Depends(admin_only)):
    return _election_out(_current_election(db))


@router.put("/election")
def save_election(body: ElectionSettings, db: Session = Depends(get_db),
                  admin: User = Depends(admin_only)):
    status = body.election_status.strip().upper()
    if status not in VALID_ELECTION_STATUS:
        raise HTTPException(400, f"Status must be one of: {', '.join(VALID_ELECTION_STATUS)}.")
    name = body.election_name.strip()
    if not name:
        raise HTTPException(400, "Election name is required.")

    election = _current_election(db)
    if election:
        previous = _election_out(election)
        election.election_name = name
        election.election_date = body.election_date
        election.election_status = status
        action = "ELECTION_UPDATED"
    else:
        previous = None
        election = Election(election_name=name, election_date=body.election_date,
                            election_status=status)
        db.add(election)
        action = "ELECTION_CREATED"
    db.flush()
    log_action(db, admin.id, action, "election", election.id,
               previous=previous, new=_election_out(election))
    db.commit()
    db.refresh(election)
    _stats_cache["data"] = None  # the election banner must update immediately
    return _election_out(election)


# -------------------------------------------------------------- positions
@router.get("/positions", response_model=list[PositionOut])
def list_positions(db: Session = Depends(get_db), _: User = Depends(admin_only)):
    election = _current_election(db)
    if not election:
        return []
    return db.query(Position).filter(Position.election_id == election.id).order_by(Position.id).all()


@router.post("/positions", response_model=PositionOut, status_code=201)
def create_position(body: PositionIn, db: Session = Depends(get_db), admin: User = Depends(admin_only)):
    election = _current_election(db)
    if not election:
        raise HTTPException(409, "Save the election settings first, then add positions.")
    name = body.position_name.strip()
    if not name:
        raise HTTPException(400, "Position name is required.")
    if db.query(Position).filter(Position.election_id == election.id,
                                  func.lower(Position.position_name) == name.lower()).first():
        raise HTTPException(409, "That position already exists.")
    pos = Position(election_id=election.id, position_name=name, is_active=True)
    db.add(pos)
    db.flush()
    log_action(db, admin.id, "POSITION_CREATED", "position", pos.id, new={"name": name})
    db.commit()
    db.refresh(pos)
    return pos


@router.post("/positions/{position_id}/toggle-active", response_model=PositionOut)
def toggle_position(position_id: int, db: Session = Depends(get_db), admin: User = Depends(admin_only)):
    pos = db.get(Position, position_id)
    if not pos:
        raise HTTPException(404, "Position not found.")
    previous = pos.is_active
    pos.is_active = not pos.is_active
    log_action(db, admin.id, "POSITION_TOGGLED", "position", pos.id,
               previous={"is_active": previous}, new={"is_active": pos.is_active})
    db.commit()
    db.refresh(pos)
    return pos


# ------------------------------------------------------------ audit + stats
@router.get("/audit-logs", response_model=list[AuditLogOut])
def audit_logs(
    action: str | None = None,
    username: str | None = None,
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    q = (db.query(AuditLog).outerjoin(AuditLog.user).options(contains_eager(AuditLog.user)))
    if action:
        q = q.filter(AuditLog.action == action.strip().upper())
    if username:
        q = q.filter(User.username.ilike(f"%{username.strip()}%"))
    rows = q.order_by(AuditLog.created_at.desc(), AuditLog.id.desc()).limit(limit).offset(offset).all()
    return [audit_to_out(a) for a in rows]


def _daily_counts(db: Session, column, days: int, *filters):
    """Counts per calendar day for the last `days` days (missing days are 0)."""
    start = date.today() - timedelta(days=days - 1)
    day = func.date(column)
    rows = (db.query(day, func.count())
            .filter(column >= datetime.combine(start, dtime.min), *filters)
            .group_by(day).all())
    by_day = {str(d): n for d, n in rows}
    labels = [(start + timedelta(days=i)).isoformat() for i in range(days)]
    return labels, [by_day.get(label, 0) for label in labels]


def _build_stats(db: Session) -> dict:
    data = voter_stats(db)

    # users: one query gives totals and active counts per role
    role_rows = (db.query(Role.name, func.count(User.id),
                          func.sum(case((User.is_active.is_(True), 1), else_=0)))
                 .select_from(User).join(Role, User.role_id == Role.id)
                 .group_by(Role.name).all())
    by_role = {name: int(total) for name, total, _ in role_rows}
    active_by_role = {name: int(active or 0) for name, _, active in role_rows}
    total_users = sum(by_role.values())

    # institutions + sub-counties: one query
    n_institutions, n_sub_counties = db.query(
        select(func.count(Institution.id)).scalar_subquery(),
        select(func.count(SubCounty.id)).scalar_subquery(),
    ).one()

    data.update({
        "total_users": total_users,
        "users_total": total_users,
        "users_active": sum(active_by_role.values()),
        "active_clerks": active_by_role.get("CLERK", 0),
        "clerks": by_role.get("CLERK", 0),
        "supervisors": by_role.get("ELECTION_SUPERVISOR", 0),
        "admins": by_role.get("SUPER_ADMIN", 0),
        "users_by_role": by_role,
        "institutions": n_institutions or 0,
        "sub_counties": n_sub_counties or 0,
    })

    # trend: last 14 days
    labels, registered = _daily_counts(db, Voter.created_at, 14)
    _, issued = _daily_counts(db, BallotIssuance.issued_at, 14,
                              BallotIssuance.issuance_status == "ISSUED")
    data["trend"] = {"labels": labels, "registered": registered, "issued": issued}

    # breakdowns
    inst_rows = (db.query(Institution.institution_name, func.count(Voter.id))
                 .join(Voter, Voter.institution_id == Institution.id)
                 .group_by(Institution.id, Institution.institution_name)
                 .order_by(func.count(Voter.id).desc()).limit(8).all())
    sub_rows = (db.query(SubCounty.name, func.count(Voter.id))
                .join(Voter, Voter.sub_county_id == SubCounty.id)
                .group_by(SubCounty.id, SubCounty.name)
                .order_by(func.count(Voter.id).desc()).limit(8).all())
    data["by_institution"] = [{"label": n, "value": c} for n, c in inst_rows]
    data["by_sub_county"] = [{"label": n, "value": c} for n, c in sub_rows]

    recent = (db.query(AuditLog).outerjoin(AuditLog.user).options(contains_eager(AuditLog.user))
              .order_by(AuditLog.created_at.desc(), AuditLog.id.desc()).limit(6).all())
    data["recent_activity"] = [audit_to_out(a) for a in recent]

    data["election"] = _election_out(_current_election(db))
    return data


@router.get("/stats")
def stats(refresh: bool = Query(False), db: Session = Depends(get_db),
          _: User = Depends(admin_only)):
    now = time.monotonic()
    if (not refresh and _stats_cache["data"] is not None
            and now - _stats_cache["at"] < _STATS_TTL_SECONDS):
        return _stats_cache["data"]
    data = _build_stats(db)
    _stats_cache["data"] = data
    _stats_cache["at"] = now
    return data