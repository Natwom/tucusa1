"""link voter identity conflicts

Revision ID: a1c4e7b9d210
Revises: 0896cc6c2d2a
Create Date: 2026-12-03 03:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a1c4e7b9d210'
down_revision: Union[str, None] = '0896cc6c2d2a'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('voters', sa.Column('conflict_voter_id', sa.Integer(), nullable=True))
    op.add_column('voters', sa.Column('conflict_reason', sa.String(length=255), nullable=True))
    op.create_foreign_key('fk_voters_conflict_voter', 'voters', 'voters',
                          ['conflict_voter_id'], ['id'])


def downgrade() -> None:
    op.drop_constraint('fk_voters_conflict_voter', 'voters', type_='foreignkey')
    op.drop_column('voters', 'conflict_reason')
    op.drop_column('voters', 'conflict_voter_id')