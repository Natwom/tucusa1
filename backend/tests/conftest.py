import os
os.environ["DATABASE_URL"] = "sqlite:///./test.db"
os.environ["SECRET_KEY"] = "test-secret"

import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.database.session import Base, engine, SessionLocal
from app.models import Role, User, Institution, SubCounty, Election, Position
from app.core.security import hash_password


@pytest.fixture(scope="session", autouse=True)
def setup_db():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    for name in ("SUPER_ADMIN", "ELECTION_SUPERVISOR", "CLERK"):
        if not db.query(Role).filter(Role.name == name).first():
            db.add(Role(name=name))
    db.commit()
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture()
def db():
    session = SessionLocal()
    yield session
    session.rollback()
    session.close()


def make_user(db, username, role):
    r = db.query(Role).filter(Role.name == role).first()
    u = User(full_name=username.title(), username=username,
             password_hash=hash_password("Passw0rd!123"), role_id=r.id, is_active=True)
    db.add(u); db.commit(); db.refresh(u)
    return u


@pytest.fixture()
def client(db):
    inst = Institution(institution_name="Test University", institution_code="TU01")
    db.add(inst); db.flush()
    inst2 = Institution(institution_name="Other College", institution_code="OC01")
    db.add(inst2); db.flush()
    sc = SubCounty(name="Test SubCounty")
    db.add(sc); db.flush()
    e = Election(election_name="TUCUSA Election 2026", election_status="ACTIVE")
    db.add(e); db.flush()
    db.add(Position(election_id=e.id, position_name="President"))
    db.add_all([make_user(db, f"{u}_user", r) for u, r in
                [("admin", "SUPER_ADMIN"), ("super", "ELECTION_SUPERVISOR"), ("clerk", "CLERK"),
                 ("clerk2", "CLERK")]])
    db.commit()

    c = TestClient(app)
    tokens = {}
    for u in ("admin_user", "super_user", "clerk_user", "clerk2_user"):
        resp = c.post("/api/auth/login", json={"username": u, "password": "Passw0rd!123"})
        tokens[u] = resp.json()["access_token"]
    c.tokens = tokens
    c.inst_id = inst.id
    c.inst2_id = inst2.id
    c.sub_id = sc.id
    yield c