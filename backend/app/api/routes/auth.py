from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.audit.service import log_action
from app.core.security import create_access_token, verify_password
from app.database.session import get_db
from app.models import LoginActivity, User
from app.permissions.dependencies import get_current_user
from app.schemas import LoginRequest, Token, UserOut
from app.services.common import user_to_out

MAX_FAILED_LOGINS = 5
LOCK_MINUTES = 15

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _authenticate(db: Session, username: str, password: str, request: Request) -> dict:
    username = username.strip()
    ip = request.client.host if request.client else None
    now = datetime.utcnow()
    user = db.query(User).filter(func.lower(User.username) == username.lower()).first()

    def record(user_id, success):
        db.add(LoginActivity(user_id=user_id, username_attempted=username[:50],
                             ip_address=ip, success=success))

    if not user:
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

    token = create_access_token({"sub": str(user.id), "role": user.role.name})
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