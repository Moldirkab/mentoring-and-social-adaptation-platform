"""add organisation type

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-27
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0004'
down_revision: Union[str, None] = '0003'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Until now organisations could be added only for coordinators, so existing ones are NGOs.
    op.add_column('organisations', sa.Column('type', sa.String(length=32), server_default='NGO', nullable=False))
    # No default from here on: the type of a new organisation must be chosen.
    op.alter_column('organisations', 'type', server_default=None)
    op.create_check_constraint(
        'organisation_type', 'organisations', sa.column('type').in_(('NGO', 'ORPHANAGE', 'BOARDING_SCHOOL'))
    )


def downgrade() -> None:
    op.drop_constraint('organisation_type', 'organisations', type_='check')
    op.drop_column('organisations', 'type')
