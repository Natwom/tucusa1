import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import settings
from app.core.security import hash_password
from app.database.session import SessionLocal
from app.models import Role, User
from app.api.routes import auth, admin, clerk, supervisor, reports, voters

log = logging.getLogger("tucusa")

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

        super_role = db.query(Role).filter(Role.name == "SUPER_ADMIN").first()
        has_admin = db.query(User).filter(User.role_id == super_role.id).first()

        if not has_admin:
            if len(settings.ADMIN_PASSWORD) < 12:
                log.error("No super admin exists and ADMIN_PASSWORD is missing or "
                          "shorter than 12 characters. Skipping admin creation.")
            else:
                db.add(User(full_name="System Administrator",
                            username=settings.ADMIN_USERNAME,
                            password_hash=hash_password(settings.ADMIN_PASSWORD),
                            role_id=super_role.id, is_active=True))
                log.warning("Initial super admin '%s' created.", settings.ADMIN_USERNAME)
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


app = FastAPI(title="TUCUSA Voter Verification & Ballot Issuance System",
              version="1.0.0", lifespan=lifespan)


def _parse_origins(raw: str) -> list[str]:
    # Browsers send the Origin header without a trailing slash, so strip it.
    return [o.strip().rstrip("/") for o in (raw or "").split(",") if o.strip()]


ALLOWED_ORIGINS = _parse_origins(settings.CORS_ORIGINS)
log.warning("CORS allowed origins: %s", ALLOWED_ORIGINS)

# Added first so CORS (added next) stays the outermost layer.
app.add_middleware(GZipMiddleware, minimum_size=1000)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {"status": "ok", "service": "TUCUSA API"}


@app.get("/health")
def health():
    return {"status": "ok"}


app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(clerk.router)
app.include_router(supervisor.router)
app.include_router(reports.router)
app.include_router(voters.router)