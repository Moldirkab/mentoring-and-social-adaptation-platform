"""Audit log of access to children's data (NFR-02).

The API has no endpoint that changes or deletes records.
"""

import uuid

from sqlalchemy.orm import Session

from app.models import AuditAction, AuditRecord, User


def record(db: Session, actor: User, action: AuditAction, mentee_id: uuid.UUID) -> None:
    """Add a record to the current transaction. The caller commits it together with the action."""
    db.add(AuditRecord(actor_id=actor.id, action=action, mentee_id=mentee_id))
