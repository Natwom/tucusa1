"""add performance indexes

Revision ID: b7d2f4a1c9e3
Revises: a1c4e7b9d210
"""
from alembic import op

revision = "b7d2f4a1c9e3"
down_revision = "a1c4e7b9d210"
branch_labels = None
depends_on = None

INDEXES = [
    ("ix_voters_institution_id", "voters", ["institution_id"]),
    ("ix_voters_sub_county_id", "voters", ["sub_county_id"]),
    ("ix_voters_registered_by", "voters", ["registered_by"]),
    ("ix_voters_created_at", "voters", ["created_at"]),
    ("ix_voters_registration_status", "voters", ["registration_status"]),
    ("ix_ballot_issuance_issued_at", "ballot_issuance", ["issued_at"]),
    ("ix_ballot_issuance_status", "ballot_issuance", ["issuance_status"]),
    ("ix_ballot_issuance_issued_by", "ballot_issuance", ["issued_by"]),
    ("ix_ballot_issuance_items_ballot_issuance_id", "ballot_issuance_items", ["ballot_issuance_id"]),
    ("ix_verification_records_voter_id", "verification_records", ["voter_id"]),
    ("ix_audit_logs_user_id", "audit_logs", ["user_id"]),
]


def upgrade():
    for name, table, cols in INDEXES:
        op.create_index(name, table, cols, if_not_exists=True)


def downgrade():
    for name, table, _ in reversed(INDEXES):
        op.drop_index(name, table_name=table, if_exists=True)