"""add the coordinator's decision to mentor applications

Revision ID: 0008
Revises: 0007
Create Date: 2026-12-27
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0008'
down_revision: Union[str, None] = '0007'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('mentor_applications', sa.Column('reviewed_by_id', sa.Uuid(), nullable=True))
    op.add_column('mentor_applications', sa.Column('reviewed_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('mentor_applications', sa.Column('review_comment', sa.Text(), nullable=True))
    op.create_foreign_key(
        'mentor_applications_reviewed_by_id_fkey', 'mentor_applications', 'users', ['reviewed_by_id'], ['id']
    )


def downgrade() -> None:
    op.drop_constraint('mentor_applications_reviewed_by_id_fkey', 'mentor_applications', type_='foreignkey')
    op.drop_column('mentor_applications', 'review_comment')
    op.drop_column('mentor_applications', 'reviewed_at')
    op.drop_column('mentor_applications', 'reviewed_by_id')
