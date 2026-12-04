from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database.session import get_db
from app.core.security import verify_password, create_access_token, hash_password
from app.schemas import LoginRequest, Token
from app.models import User, Role, LoginActivity
from app.permissions.dependencies import get_current_user
from app.audit.service import log_action

router = APIRouter(prefix="/api/auth", tags=["auth"])
MAX_FAILED = 5
LOCK_MINUTES = 15


@router.post("/login", response_model=Token)
def login(data: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == data.username.strip()).first()
    log = LoginActivity(user_id=user.id if user else None,
                        username_attempted=data.username.strip(), success=False)

    if user and user.locked_until and user.locked_until > datetime.now(timezone.utc):
        db.add(log); db.commit()
        raise HTTPException(423, "Account temporarily locked due to failed login attempts.")

    if not user or not verify_password(data.password, user.password_hash):
        if user:
            user.failed_logins += 1
            if user.failed_logins >= MAX_FAILED:
                user.locked_until = datetime.now(timezone.utc).timestamp() and \
                    datetime.fromtimestamp(datetime.now(timezone.utc).timestamp() + LOCK_MINUTES * 60, tz=timezone.utc)
                log_action(db, user.id, "ACCOUNT_LOCKED", "user", user.id)
        db.add(log); db.commit()
        raise HTTPException(401, "Invalid username or password.")

    log.success = True
    user.failed_logins = 0
    user.locked_until = None
    db.add(log)
    log_action(db, user.id, "LOGIN_SUCCESS", "user", user.id)
    db.commit()
    token = create_access_token({"sub": str(user.id), "role": user.role.name})
    return Token(access_token=token, role=user.role.name, full_name=user.full_name)


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return {"id": user.id, "full_name": user.full_name, "username": user.username,
            "role": user.role.name, "is_active": user.is_active}


@router.post("/logout")
def logout(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    log_action(db, user.id, "LOGOUT", "user", user.id)
    db.commit()
    return {"message": "Logged out."}