"""add email verification and password reset

Existing accounts count as verified, so nobody loses access.

Revision ID: 0010
Revises: 0009
Create Date: 2026-12-27
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0010'
down_revision: Union[str, None] = '0009'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('users', sa.Column('email_verified', sa.Boolean(), server_default=sa.true(), nullable=False))
    op.create_table(
        'email_links',
        sa.Column('user_id', sa.Uuid(), nullable=False),
        sa.Column(
            'purpose',
            sa.Enum('VERIFY_EMAIL', 'RESET_PASSWORD', name='link_purpose', native_enum=False, create_constraint=True, length=32),
            nullable=False,
        ),
        sa.Column('token_hash', sa.String(length=64), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('user_id', 'purpose'),
        sa.UniqueConstraint('token_hash'),
    )


def downgrade() -> None:
    op.drop_table('email_links')
    op.drop_column('users', 'email_verified')
