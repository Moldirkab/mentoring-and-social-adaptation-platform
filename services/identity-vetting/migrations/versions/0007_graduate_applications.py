"""add applications of graduates and their documents

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-27
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0007'
down_revision: Union[str, None] = '0006'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

OLD_ROLES = (
    'MENTEE_MINOR',
    'MENTEE_GRADUATE',
    'MENTOR_CANDIDATE',
    'MENTOR',
    'NGO_COORDINATOR',
    'SYSTEM_ADMIN',
    'GUARDIANSHIP_OFFICER',
    'ORPHANAGE_STAFF',
)
STATUSES = ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED')
DOCUMENT_TYPES = ('INSTITUTION_CERTIFICATE', 'GUARDIANSHIP_DOCUMENT', 'SCHOOL_LEAVING_CERTIFICATE')


def _set_roles(values: tuple[str, ...]) -> None:
    op.drop_constraint('user_role', 'users', type_='check')
    op.create_check_constraint('user_role', 'users', sa.column('role').in_(values))


def upgrade() -> None:
    _set_roles(('GRADUATE_CANDIDATE',) + OLD_ROLES)
    op.create_table(
        'graduate_applications',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('graduate_id', sa.Uuid(), nullable=False),
        sa.Column(
            'status',
            sa.Enum(*STATUSES, name='application_status', native_enum=False, create_constraint=True, length=32),
            nullable=False,
        ),
        sa.Column('institution_name', sa.String(length=200), nullable=False),
        sa.Column('graduation_year', sa.Integer(), nullable=False),
        sa.Column('consent_given_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('consent_version', sa.String(length=20), nullable=False),
        sa.Column('submitted_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('reviewed_by_id', sa.Uuid(), nullable=True),
        sa.Column('reviewed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('review_comment', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['graduate_id'], ['users.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['reviewed_by_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('graduate_id'),
    )
    op.create_index('ix_graduate_applications_status', 'graduate_applications', ['status'])
    op.create_table(
        'graduate_documents',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('application_id', sa.Uuid(), nullable=False),
        sa.Column(
            'document_type',
            sa.Enum(
                *DOCUMENT_TYPES, name='graduate_document_type', native_enum=False, create_constraint=True, length=64
            ),
            nullable=False,
        ),
        sa.Column('original_filename', sa.String(length=255), nullable=False),
        sa.Column('content_type', sa.String(length=100), nullable=False),
        sa.Column('size_bytes', sa.Integer(), nullable=False),
        sa.Column('storage_key', sa.String(length=255), nullable=False),
        sa.Column('uploaded_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['application_id'], ['graduate_applications.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('storage_key'),
    )
    op.create_index('ix_graduate_documents_application_id', 'graduate_documents', ['application_id'])


def downgrade() -> None:
    # Fails, without losing data, if there are graduates whose application is not approved yet.
    _set_roles(OLD_ROLES)
    op.drop_table('graduate_documents')
    op.drop_table('graduate_applications')
