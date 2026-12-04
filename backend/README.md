# TUCUSA Backend

## Setup
1. Create a PostgreSQL database.
2. `cp .env.example .env` and fill in `DATABASE_URL` and `SECRET_KEY`.
3. `pip install -r requirements.txt`
4. `alembic revision --autogenerate -m "init"` then `alembic upgrade head`
   (for quick local dev, `create_all` also runs on startup).
5. `uvicorn app.main:app --reload`

Default admin: **admin / Admin@12345** — change immediately after first login.

## Tests
`pytest tests/ -v`

## Notes
- Ballot issuance uses `SELECT ... FOR UPDATE` row locking plus a partial
  unique index so two simultaneous requests can never both succeed.
- National IDs are stored **hashed only** and only if collection is authorised.
- The system never records candidate selections — it only records ballot issuance.