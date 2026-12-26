from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models import User, Voter
from app.permissions.dependencies import require_role
from app.services.voter_service import voters_to_out

router = APIRouter(prefix="/api/voters", tags=["voters"])
staff_view = require_role("SUPER_ADMIN", "ELECTION_SUPERVISOR")


@router.get("")
def list_registered_voters(
    q: str = Query("", max_length=100),
    status: str | None = Query(None, max_length=30),
    institution_id: int | None = None,
    sub_county_id: int | None = None,
    limit: int = Query(25, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    _: User = Depends(staff_view),
):
    """Paged list of all registered voters for admins and supervisors.
    `counts` are per verification status for the current search/institution/sub-county filters
    (ignoring the status filter) so the filter chips can show numbers."""
    base = db.query(Voter)
    text = q.strip()
    if text:
        like = f"%{text}%"
        base = base.filter(or_(
            Voter.full_name.ilike(like),
            Voter.admission_number.ilike(like),
            Voter.voter_reference.ilike(like),
        ))
    if institution_id:
        base = base.filter(Voter.institution_id == institution_id)
    if sub_county_id:
        base = base.filter(Voter.sub_county_id == sub_county_id)

    counts = dict(base.with_entities(Voter.verification_status, func.count(Voter.id))
                  .group_by(Voter.verification_status).all())

    query = base.filter(Voter.verification_status == status.strip()) if status else base
    total = query.count()
    rows = (query.order_by(Voter.created_at.desc(), Voter.id.desc())
            .offset(offset).limit(limit).all())

    # one batch of lookups for the whole page, instead of several queries per voter
    return {"total": total, "counts": counts,
            "items": voters_to_out(db, rows, include_conflict=True)}