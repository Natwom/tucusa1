from typing import Literal

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.audit.service import log_action
from app.database.session import get_db
from app.models import (AuditLog, BallotIssuance, Institution, SubCounty, User, Voter)
from app.permissions.dependencies import require_role
from app.reports.generator import build_excel, build_pdf
from app.services.common import voter_stats

router = APIRouter(prefix="/api/reports", tags=["reports"])
reports_access = require_role("ELECTION_SUPERVISOR", "SUPER_ADMIN")
admin_only = require_role("SUPER_ADMIN")

MEDIA = {"pdf": "application/pdf",
         "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}
MAX_ROWS = 20000


def _file(db: Session, user: User, kind: str, fmt: str, title: str, headers: list, rows: list):
    content = build_pdf(title, headers, rows) if fmt == "pdf" else build_excel(title, headers, rows)
    log_action(db, user.id, "REPORT_EXPORTED", "report", None, new={"report": kind, "format": fmt,
                                                                   "rows": len(rows)})
    db.commit()
    return Response(content=content, media_type=MEDIA[fmt],
                    headers={"Content-Disposition": f'attachment; filename="tucusa-{kind}.{fmt}"'})


def _fmt(dt):
    return dt.strftime("%Y-%m-%d %H:%M") if dt else ""


@router.get("/summary")
def summary(db: Session = Depends(get_db), _: User = Depends(reports_access)):
    data = voter_stats(db)
    by_inst = (db.query(Institution.institution_name,
                        func.count(Voter.id),
                        func.count(Voter.id).filter(Voter.verification_status == "BALLOT ISSUED"))
               .outerjoin(Voter, Voter.institution_id == Institution.id)
               .group_by(Institution.id, Institution.institution_name)
               .order_by(Institution.institution_name).all())
    by_sub = (db.query(SubCounty.name,
                       func.count(Voter.id),
                       func.count(Voter.id).filter(Voter.verification_status == "BALLOT ISSUED"))
              .outerjoin(Voter, Voter.sub_county_id == SubCounty.id)
              .group_by(SubCounty.id, SubCounty.name)
              .order_by(SubCounty.name).all())
    data["by_institution"] = [{"name": n, "voters": v, "ballots_issued": b} for n, v, b in by_inst]
    data["by_sub_county"] = [{"name": n, "voters": v, "ballots_issued": b} for n, v, b in by_sub]
    return data


@router.get("/voters")
def voters_report(
    format: Literal["pdf", "xlsx"] = "pdf",
    status: str | None = Query(None, description="verification_status filter, e.g. APPROVED"),
    db: Session = Depends(get_db),
    user: User = Depends(reports_access),
):
    q = (db.query(Voter, Institution.institution_name, SubCounty.name, User.full_name)
         .join(Institution, Voter.institution_id == Institution.id)
         .join(SubCounty, Voter.sub_county_id == SubCounty.id)
         .join(User, Voter.registered_by == User.id))
    if status:
        q = q.filter(Voter.verification_status == status.strip().upper())
    data = q.order_by(Voter.created_at.desc()).limit(MAX_ROWS).all()
    headers = ["Reference", "Full name", "Institution", "Admission no.", "Sub-county",
               "Registration", "Verification", "Registered by", "Created"]
    rows = [[v.voter_reference, v.full_name, inst, v.admission_number, sub,
             v.registration_status, v.verification_status, clerk, _fmt(v.created_at)]
            for v, inst, sub, clerk in data]
    return _file(db, user, "voters", format, "Voter Register", headers, rows)


@router.get("/ballots")
def ballots_report(
    format: Literal["pdf", "xlsx"] = "pdf",
    db: Session = Depends(get_db),
    user: User = Depends(reports_access),
):
    data = (db.query(BallotIssuance, Voter.voter_reference, Voter.full_name, User.full_name)
            .join(Voter, BallotIssuance.voter_id == Voter.id)
            .join(User, BallotIssuance.issued_by == User.id)
            .order_by(BallotIssuance.issued_at.desc()).limit(MAX_ROWS).all())
    headers = ["Issuance ref", "Voter ref", "Voter", "Issued by", "Issued at", "Status"]
    rows = [[b.issuance_reference, vref, vname, issuer, _fmt(b.issued_at), b.issuance_status]
            for b, vref, vname, issuer in data]
    return _file(db, user, "ballots", format, "Ballot Issuance Log", headers, rows)


@router.get("/audit")
def audit_report(
    format: Literal["pdf", "xlsx"] = "pdf",
    db: Session = Depends(get_db),
    user: User = Depends(admin_only),
):
    data = (db.query(AuditLog, User.username)
            .outerjoin(User, AuditLog.user_id == User.id)
            .order_by(AuditLog.created_at.desc(), AuditLog.id.desc()).limit(MAX_ROWS).all())
    headers = ["Time", "User", "Action", "Entity", "Entity ID", "Reason"]
    rows = [[_fmt(a.created_at), uname or "", a.action, a.entity_type or "",
             a.entity_id or "", a.reason or ""] for a, uname in data]
    return _file(db, user, "audit", format, "Audit Log", headers, rows)