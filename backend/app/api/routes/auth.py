import secrets
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.audit.service import log_action
from app.core.hardening import password_version
from app.core.security import create_access_token, hash_password, verify_password
from app.database.session import get_db
from app.models import LoginActivity, User
from app.permissions.dependencies import get_current_user
from app.schemas import LoginRequest, Token, UserOut
from app.services.common import user_to_out

MAX_FAILED_LOGINS = 5       # per account, then that account locks
LOCK_MINUTES = 15
MAX_FAILED_PER_IP = 20      # per connection address, then that address is blocked
IP_WINDOW_MINUTES = 15
MAX_PASSWORD_LENGTH = 128

# Lets unknown usernames cost the same time as real ones, so response time
# cannot be used to find out which usernames exist.
_DUMMY_HASH = hash_password(secrets.token_hex(16))

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _ip_is_throttled(db: Session, ip: str | None) -> bool:
    if not ip:
        return False
    recent_failures = db.query(func.count(LoginActivity.id)).filter(
        LoginActivity.ip_address == ip,
        LoginActivity.success.is_(False),
        LoginActivity.created_at > func.now() - timedelta(minutes=IP_WINDOW_MINUTES),
    ).scalar() or 0
    return recent_failures >= MAX_FAILED_PER_IP


def _authenticate(db: Session, username: str, password: str, request: Request) -> dict:
    username = username.strip()
    password = password[:MAX_PASSWORD_LENGTH]
    ip = request.client.host if request.client else None
    now = datetime.utcnow()

    # Checked before any password hashing, so a flood of attempts stays cheap for the server.
    if _ip_is_throttled(db, ip):
        raise HTTPException(
            429, "Too many failed sign-in attempts from this connection. Please wait a few minutes.",
            headers={"Retry-After": str(IP_WINDOW_MINUTES * 60)})

    user = db.query(User).filter(func.lower(User.username) == username.lower()).first()

    def record(user_id, success):
        db.add(LoginActivity(user_id=user_id, username_attempted=username[:50],
                             ip_address=ip, success=success))

    if not user:
        verify_password(password, _DUMMY_HASH)  # same cost as a real check
        record(None, False)
        db.commit()
        raise HTTPException(401, "Invalid username or password.")

    if user.locked_until and user.locked_until > now:
        minutes = int((user.locked_until - now).total_seconds() // 60) + 1
        record(user.id, False)
        db.commit()
        raise HTTPException(423, f"Account temporarily locked. Try again in {minutes} minute(s).")

    if not verify_password(password, user.password_hash):
        user.failed_logins = (user.failed_logins or 0) + 1
        record(user.id, False)
        if user.failed_logins >= MAX_FAILED_LOGINS:
            user.locked_until = now + timedelta(minutes=LOCK_MINUTES)
            user.failed_logins = 0
            log_action(db, user.id, "ACCOUNT_LOCKED", "user", user.id,
                       reason=f"{MAX_FAILED_LOGINS} failed login attempts")
        db.commit()
        raise HTTPException(401, "Invalid username or password.")

    if not user.is_active:
        record(user.id, False)
        db.commit()
        raise HTTPException(403, "This account has been disabled. Contact the administrator.")

    user.failed_logins = 0
    user.locked_until = None
    record(user.id, True)
    log_action(db, user.id, "LOGIN", "user", user.id)
    db.commit()

    token = create_access_token({
        "sub": str(user.id),
        "role": user.role.name,
        "pv": password_version(user.password_hash),  # tokens die when the password changes
    })
    return {"access_token": token, "token_type": "bearer",
            "role": user.role.name, "full_name": user.full_name}


@router.post("/login", response_model=Token)
def login(body: LoginRequest, request: Request, db: Session = Depends(get_db)):
    """JSON login used by the frontend."""
    return _authenticate(db, body.username, body.password, request)


@router.post("/token", response_model=Token)
def login_form(request: Request, form: OAuth2PasswordRequestForm = Depends(),
               db: Session = Depends(get_db)):
    """Form login, used only by the Swagger 'Authorize' button."""
    return _authenticate(db, form.username, form.password, request)


@router.post("/logout")
def logout(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    log_action(db, user.id, "LOGOUT", "user", user.id)
    db.commit()
    return {"message": "Logged out."}


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user_to_out(user)