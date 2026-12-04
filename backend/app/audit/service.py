import json
from sqlalchemy.orm import Session
from app.models import AuditLog


def log_action(db: Session, user_id, action, entity_type=None, entity_id=None,
               previous=None, new=None, reason=None):
    entry = AuditLog(
        user_id=user_id,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        previous_value=json.dumps(previous, default=str) if previous is not None else None,
        new_value=json.dumps(new, default=str) if new is not None else None,
        reason=reason,
    )
    db.add(entry)