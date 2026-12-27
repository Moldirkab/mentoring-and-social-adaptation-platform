"""add usernames, consents of children's legal representatives and the audit log

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-27
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0006'
down_revision: Union[str, None] = '0005'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

RELATIONSHIPS = ('INSTITUTION_HEAD', 'PARENT', 'GUARDIAN')
ACTIONS = (
    'MENTEE_CREATED',
    'MENTEE_VIEWED',
    'MENTEE_SUSPENDED',
    'MENTEE_REACTIVATED',
    'MENTEE_PASSWORD_RESET',
    'CONSENT_SCAN_OPENED',
)


def upgrade() -> None:
    # Children often have no email, so they sign in with a username. Existing users keep their email.
    op.add_column('users', sa.Column('username', sa.String(length=30), nullable=True))
    op.create_index('ix_users_username', 'users', ['username'], unique=True)
    op.alter_column('users', 'email', existing_type=sa.String(length=254), nullable=True)
    op.create_check_constraint('user_has_login', 'users', 'email IS NOT NULL OR username IS NOT NULL')

    op.create_table(
        'mentee_consents',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('mentee_id', sa.Uuid(), nullable=False),
        sa.Column('given_by', sa.String(length=200), nullable=False),
        sa.Column(
            'relationship_to_child',
            sa.Enum(*RELATIONSHIPS, name='consent_relationship', native_enum=False, create_constraint=True, length=32),
            nullable=False,
        ),
        sa.Column('given_on', sa.Date(), nullable=False),
        sa.Column('reference_number', sa.String(length=100), nullable=True),
        sa.Column('original_filename', sa.String(length=255), nullable=True),
        sa.Column('content_type', sa.String(length=100), nullable=True),
        sa.Column('size_bytes', sa.Integer(), nullable=True),
        sa.Column('storage_key', sa.String(length=255), nullable=True),
        sa.Column('recorded_by_id', sa.Uuid(), nullable=False),
        sa.Column('recorded_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['mentee_id'], ['users.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['recorded_by_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('mentee_id'),
        sa.UniqueConstraint('storage_key'),
    )
    op.create_table(
        'audit_log',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('actor_id', sa.Uuid(), nullable=False),
        sa.Column(
            'action',
            sa.Enum(*ACTIONS, name='audit_action', native_enum=False, create_constraint=True, length=32),
            nullable=False,
        ),
        sa.Column('mentee_id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_audit_log_mentee_id', 'audit_log', ['mentee_id'])


def downgrade() -> None:
    # Fails, without losing data, if there are accounts without an email.
    op.alter_column('users', 'email', existing_type=sa.String(length=254), nullable=False)
    op.drop_table('audit_log')
    op.drop_table('mentee_consents')
    op.drop_constraint('user_has_login', 'users', type_='check')
    op.drop_index('ix_users_username', table_name='users')
    op.drop_column('users', 'username')
