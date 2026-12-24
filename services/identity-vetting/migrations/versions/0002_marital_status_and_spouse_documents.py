"""add marital status and extend mentor document types

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-18
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0002'
down_revision: Union[str, None] = '0001'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

OLD_TYPES = (
    'ID_DOCUMENT', 'CRIMINAL_RECORD_CERTIFICATE', 'NARCOLOGY_CERTIFICATE',
    'PSYCHIATRIC_CERTIFICATE', 'HEALTH_CERTIFICATE',
)
NEW_TYPES = OLD_TYPES + (
    'INCOME_CERTIFICATE', 'MENTORSHIP_APPLICATION', 'SPOUSE_CONSENT', 'SPOUSE_HEALTH_CERTIFICATE',
    'SPOUSE_NARCOLOGY_CERTIFICATE', 'SPOUSE_PSYCHIATRIC_CERTIFICATE', 'SPOUSE_CRIMINAL_RECORD_CERTIFICATE',
)


def _set_document_types(values: tuple[str, ...], old_length: int, new_length: int) -> None:
    op.drop_constraint('document_type', 'mentor_documents', type_='check')
    op.alter_column(
        'mentor_documents', 'document_type',
        existing_type=sa.String(length=old_length), type_=sa.String(length=new_length), existing_nullable=False,
    )
    op.create_check_constraint('document_type', 'mentor_documents', sa.column('document_type').in_(values))


def upgrade() -> None:
    # Nullable: the marital status of already registered mentors is unknown and must not be guessed.
    op.add_column('mentor_profiles', sa.Column('marital_status', sa.String(length=32), nullable=True))
    op.create_check_constraint(
        'marital_status', 'mentor_profiles', sa.column('marital_status').in_(('MARRIED', 'NOT_MARRIED'))
    )
    # SPOUSE_CRIMINAL_RECORD_CERTIFICATE does not fit in the previous 32 characters.
    _set_document_types(NEW_TYPES, old_length=32, new_length=64)


def downgrade() -> None:
    # Fails, without losing data, if documents of the new types exist.
    _set_document_types(OLD_TYPES, old_length=64, new_length=32)
    op.drop_constraint('marital_status', 'mentor_profiles', type_='check')
    op.drop_column('mentor_profiles', 'marital_status')
