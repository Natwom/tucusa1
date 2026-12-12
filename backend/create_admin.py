"""
Create a SUPER_ADMIN user for Tucusa2.

Usage (from the backend folder):
    source venv/bin/activate
    python create_admin.py

It uses the app's own hash_password(), reads the real columns of the
`users` table from the database, and asks for any other required value.
Everything runs in one transaction: if anything fails, nothing is saved.
"""
import asyncio
import getpass
import os
import sys
import uuid
from datetime import datetime, timezone

from sqlalchemy import MetaData, Table, create_engine, select, or_
from sqlalchemy.ext.asyncio import create_async_engine

from app.core.security import hash_password

try:
    from app.core.config import settings
except Exception:
    settings = None

ADMIN_ROLE = "SUPER_ADMIN"
PASSWORD_COLUMNS = ("hashed_password", "password_hash", "password")


# ---------- helpers ----------------------------------------------------------

def get_db_url() -> str:
    names = ("DATABASE_URL", "database_url", "SQLALCHEMY_DATABASE_URI", "DB_URL")
    for name in names:
        val = getattr(settings, name, None) if settings else None
        if val:
            return str(val)
    for name in names:
        if os.getenv(name):
            return os.environ[name]
    return input("Database URL (copy it from Neon): ").strip()


def ask(prompt: str, required: bool = True) -> str:
    while True:
        val = input(f"{prompt}: ").strip()
        if val or not required:
            return val
        print("  This field is required.")


def ask_password() -> str:
    while True:
        pw = getpass.getpass("Password (min 8 chars): ")
        if len(pw) < 8:
            print("  Too short.")
            continue
        if len(pw.encode()) > 72:
            print("  Too long for bcrypt (max 72 bytes).")
            continue
        if pw != getpass.getpass("Confirm password: "):
            print("  Passwords do not match.")
            continue
        return pw


def py_type(col):
    try:
        return col.type.python_type
    except NotImplementedError:
        return str


def now_for(col):
    aware = getattr(col.type, "timezone", False)
    now = datetime.now(timezone.utc)
    return now if aware else now.replace(tzinfo=None)


def convert(raw: str, col):
    t = py_type(col)
    if t is bool:
        return raw.lower() in ("1", "true", "yes", "y", "t")
    if t is int:
        return int(raw)
    if t is uuid.UUID:
        return uuid.UUID(raw)
    return raw


# ---------- main work (runs inside one transaction) --------------------------

def create_admin(conn):
    meta = MetaData()
    users = Table("users", meta, autoload_with=conn)
    roles = Table("roles", meta, autoload_with=conn)
    cols = users.c

    role_id = conn.execute(
        select(roles.c.id).where(roles.c.name == ADMIN_ROLE)
    ).scalar_one_or_none()
    if role_id is None:
        sys.exit(f"Role {ADMIN_ROLE} not found in roles table.")

    pw_col = next((c for c in PASSWORD_COLUMNS if c in cols), None)
    if pw_col is None:
        sys.exit(f"No password column found. users columns: {list(cols.keys())}")

    print(f"\nusers columns: {', '.join(cols.keys())}\n")

    values = {}

    # Core identity fields (only if the column exists)
    if "email" in cols:
        values["email"] = ask("Email").lower()
    if "username" in cols:
        values["username"] = ask("Username")
    if "full_name" in cols:
        values["full_name"] = ask("Full name")
    elif "name" in cols:
        values["name"] = ask("Full name")
    if "first_name" in cols:
        values["first_name"] = ask("First name")
    if "last_name" in cols:
        values["last_name"] = ask("Last name")
    for phone in ("phone", "phone_number"):
        if phone in cols:
            values[phone] = ask("Phone number", required=not cols[phone].nullable) or None

    values[pw_col] = hash_password(ask_password())

    # Role
    if "role_id" in cols:
        values["role_id"] = role_id
    elif "role" in cols:
        values["role"] = ADMIN_ROLE

    # Sensible flags
    for flag, val in (("is_active", True), ("is_verified", True),
                      ("is_deleted", False), ("must_change_password", False),
                      ("failed_login_attempts", 0), ("failed_logins", 0)):
        if flag in cols:
            values[flag] = val
    for ts in ("created_at", "updated_at"):
        if ts in cols:
            values[ts] = now_for(cols[ts])

    # Any other required column without a default -> ask
    for col in users.columns:
        if col.name in values:
            continue
        if col.primary_key:
            if py_type(col) is uuid.UUID and col.server_default is None:
                values[col.name] = uuid.uuid4()
            continue
        if col.nullable or col.server_default is not None:
            continue
        hint = ""
        if col.foreign_keys:
            hint = f" (references {next(iter(col.foreign_keys)).target_fullname})"
        raw = ask(f"Value for required column '{col.name}'{hint}")
        values[col.name] = convert(raw, col)

    # Refuse duplicates
    checks = [cols[k] == values[k] for k in ("email", "username") if k in values]
    if checks:
        existing = conn.execute(select(cols.id).where(or_(*checks))).first()
        if existing:
            sys.exit("A user with that email/username already exists. Nothing created.")

    result = conn.execute(users.insert().values(**values).returning(cols.id))
    new_id = result.scalar_one()
    print(f"\nSUPER_ADMIN created (id={new_id}). You can now log in.")


# ---------- entry point ------------------------------------------------------

def main():
    url = get_db_url()
    if "+asyncpg" in url or "+psycopg_async" in url:
        async def run():
            engine = create_async_engine(url)
            try:
                async with engine.begin() as conn:
                    await conn.run_sync(create_admin)
            finally:
                await engine.dispose()
        asyncio.run(run())
    else:
        engine = create_engine(url)
        with engine.begin() as conn:
            create_admin(conn)
        engine.dispose()


if __name__ == "__main__":
    main()