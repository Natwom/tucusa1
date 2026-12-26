import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import settings
from app.core.security import hash_password
from app.database.session import SessionLocal
from app.models import Role, User
from app.api.routes import auth, admin, clerk, supervisor, reports, voters

log = logging.getLogger("tucusa")

# The interactive docs and the API map are on locally, and off on Render unless you set ENABLE_DOCS=1.
ON_RENDER = bool(os.getenv("RENDER"))
DOCS_ENABLED = (not ON_RENDER) or os.getenv("ENABLE_DOCS") == "1"

ROLES = [
    ("SUPER_ADMIN", "System administrator"),
    ("ELECTION_SUPERVISOR", "Election oversight"),
    ("CLERK", "Voter verification clerk"),
]


def seed_defaults():
    db = SessionLocal()
    try:
        for name, desc in ROLES:
            if not db.query(Role).filter(Role.name == name).first():
                db.add(Role(name=name, description=desc))
        db.flush()

        has_admin = (db.query(User).join(Role, User.role_id == Role.id)
                     .filter(Role.name == "SUPER_ADMIN").first())
        if not has_admin:
            username = os.getenv("ADMIN_USERNAME", "admin").strip().lower()
            password = os.getenv("ADMIN_PASSWORD", "")
            full_name = os.getenv("ADMIN_FULL_NAME", "System Administrator")
            if len(password) < 12:
                log.error("No SUPER_ADMIN exists and ADMIN_PASSWORD is missing or shorter than "
                          "12 characters. No admin was created.")
            else:
                role = db.query(Role).filter(Role.name == "SUPER_ADMIN").first()
                db.add(User(full_name=full_name, username=username,
                            password_hash=hash_password(password), role_id=role.id, is_active=True))
                log.warning("SUPER_ADMIN '%s' created from environment variables.", username)
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        log.error("Database not ready. Did you run: alembic upgrade head ?")
        raise
    finally:
        db.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    seed_defaults()
    yield


app = FastAPI(
    title="TUCUSA Voter Verification & Ballot Issuance System",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs" if DOCS_ENABLED else None,
    redoc_url="/redoc" if DOCS_ENABLED else None,
    openapi_url="/openapi.json" if DOCS_ENABLED else None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip().rstrip("/") for o in settings.CORS_ORIGINS.split(",") if o.strip()],
    allow_credentials=False,  # the app signs in with a Bearer header, not cookies
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
    max_age=600,
)


@app.middleware("http")
async def security_headers(request, call_next):
    response = await call_next(request)
    h = response.headers
    h["X-Content-Type-Options"] = "nosniff"
    h["X-Frame-Options"] = "DENY"
    h["Referrer-Policy"] = "no-referrer"
    h["Permissions-Policy"] = "geolocation=(), camera=(), microphone=()"
    h["Cache-Control"] = "no-store"  # voter data must not be kept in browser or proxy caches
    if ON_RENDER:
        h["Strict-Transport-Security"] = "max-age=31536000"
    if not DOCS_ENABLED:
        h["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
    return response


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/api/admin/health")
def admin_health():
    """Public wake-up ping. The frontend client.js calls this URL on page load."""
    return {"status": "ok"}


app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(clerk.router)
app.include_router(supervisor.router)
app.include_router(reports.router)
app.include_router(voters.router)