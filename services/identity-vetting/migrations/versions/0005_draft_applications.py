"""add draft applications, consent and two questionnaire fields

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-27
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0005'
down_revision: Union[str, None] = '0004'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

OLD_STATUSES = ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED')


def _set_statuses(values: tuple[str, ...]) -> None:
    op.drop_constraint('application_status', 'mentor_applications', type_='check')
    op.create_check_constraint('application_status', 'mentor_applications', sa.column('status').in_(values))


def upgrade() -> None:
    # Existing applications keep their status.
    _set_statuses(('DRAFT',) + OLD_STATUSES)
    # Nullable: consent and submission time of existing applications are unknown and must not be guessed.
    op.add_column('mentor_applications', sa.Column('submitted_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('mentor_applications', sa.Column('consent_given_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('mentor_applications', sa.Column('consent_version', sa.String(length=20), nullable=True))
    op.add_column(
        'mentor_profiles',
        sa.Column('separated_from_spouse', sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    op.add_column('mentor_profiles', sa.Column('education_and_skills', sa.Text(), nullable=True))


def downgrade() -> None:
    # Fails, without losing data, if draft applications exist.
    _set_statuses(OLD_STATUSES)
    op.drop_column('mentor_profiles', 'education_and_skills')
    op.drop_column('mentor_profiles', 'separated_from_spouse')
    op.drop_column('mentor_applications', 'consent_version')
    op.drop_column('mentor_applications', 'consent_given_at')
    op.drop_column('mentor_applications', 'submitted_at')
