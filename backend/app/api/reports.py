from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy.orm import Session
from app.database.session import get_db
from app.permissions.dependencies import require_role
from app.models import Voter, BallotIssuance, Institution, SubCounty, AuditLog, User
from app.services.voter_service import voter_to_out
from app.reports.generator import build_pdf, build_excel

router = APIRouter(prefix="/api/reports", tags=["reports"])
any_official = Depends(require_role("SUPER_ADMIN", "ELECTION_SUPERVISOR"))


def _filters(db, status, institution_id, date_from, date_to):
    q = db.query(Voter)
    if status:
        q = q.filter(Voter.verification_status == status)
    if institution_id:
        q = q.filter(Voter.institution_id == institution_id)
    if date_from:
        q = q.filter(Voter.created_at >= datetime.fromisoformat(date_from))
    if date_to:
        q = q.filter(Voter.created_at <= datetime.fromisoformat(date_to))
    return q


def _rows(db, voters):
    return [[v["voter_reference"], v["full_name"], v["institution"] or "",
             v["admission_number"], v["sub_county"] or "", v["verification_status"],
             v["created_at"].strftime("%Y-%m-%d %H:%M")] for v in voters]


HEADERS = ["Reference", "Full Name", "Institution", "Admission No.", "Sub-County", "Status", "Registered At"]
REPORTS = {
    "voter_register": ("COMPLETE VOTER REGISTER", None),
    "approved": ("APPROVED VOTER REGISTER", "APPROVED"),
    "pending": ("PENDING VERIFICATION REPORT", "PENDING REVIEW"),
    "rejected": ("REJECTED VOTER REPORT", "REJECTED"),
    "flagged": ("FLAGGED VOTER REPORT", "FLAGGED"),
    "awaiting_ballot": ("APPROVED VOTERS AWAITING BALLOT", "APPROVED"),
}


@router.get("/{report_type}")
def generate(report_type: str, format: str = "pdf", institution_id: int | None = None,
             date_from: str | None = None, date_to: str | None = None,
             db: Session = Depends(get_db), _=any_official):
    if report_type == "ballot_issuance":
        rows = db.query(BallotIssuance).order_by(BallotIssuance.issued_at).all()
        data = [[i.issuance_reference, i.voter.voter_reference, i.voter.full_name,
                 i.voter.institution.institution_name, i.issued_by_user.full_name if i.issued_by_user else "",
                 i.issued_at.strftime("%Y-%m-%d %H:%M"), i.issuance_status,
                 ", ".join(p.position_name for p in i.items)] for i in rows]
        headers = ["Issuance Ref", "Voter Ref", "Voter Name", "Institution", "Issued By", "Issued At", "Status", "Ballot Categories"]
        title = "BALLOT ISSUANCE REPORT"
    elif report_type == "duplicates":
        logs = db.query(AuditLog).filter(AuditLog.action == "DUPLICATE_REGISTRATION_ATTEMPT").all()
        data = [[l.user.username if l.user else "", l.created_at.strftime("%Y-%m-%d %H:%M"), l.new_value or ""] for l in logs]
        headers = ["Clerk", "Attempted At", "Details"]
        title = "DUPLICATE REGISTRATION ATTEMPTS"
    elif report_type == "clerk_activity":
        clerks = db.query(User).filter(User.role.has(name="CLERK")).all()
        data = [[u.full_name, u.username,
                 db.query(Voter).filter(Voter.registered_by == u.id).count(),
                 db.query(BallotIssuance).filter(BallotIssuance.issued_by == u.id).count(),
                 "Active" if u.is_active else "Inactive"] for u in clerks]
        headers = ["Clerk Name", "Username", "Registrations", "Ballots Issued", "Account Status"]
        title = "CLERK ACTIVITY REPORT"
    elif report_type == "institution_stats":
        data = [[i.institution_name,
                 db.query(Voter).filter(Voter.institution_id == i.id).count(),
                 db.query(Voter).filter(Voter.institution_id == i.id, Voter.verification_status == "APPROVED").count(),
                 db.query(Voter).filter(Voter.institution_id == i.id, Voter.verification_status == "BALLOT ISSUED").count()]
                for i in db.query(Institution).all()]
        headers = ["Institution", "Registered", "Approved", "Ballots Issued"]
        title = "INSTITUTION REGISTRATION STATISTICS"
    elif report_type == "subcounty_stats":
        data = [[s.name, db.query(Voter).filter(Voter.sub_county_id == s.id).count()]
                for s in db.query(SubCounty).all()]
        headers = ["Sub-County", "Registered Voters"]
        title = "SUB-COUNTY STATISTICS"
    elif report_type == "summary":
        total = db.query(Voter).count()
        issued = db.query(Voter).filter(Voter.verification_status == "BALLOT ISSUED").count()
        approved = db.query(Voter).filter(Voter.verification_status == "APPROVED").count()
        data = [["Total Registered", total], ["Approved Voters", approved],
                ["Ballots Issued", issued], ["Approved Awaiting Ballot", approved - issued],
                ["Voter Turnout (issued / registered)", f"{(issued/total*100 if total else 0):.1f}%"]]
        headers = ["Metric", "Value"]
        title = "FINAL ELECTION ADMINISTRATION SUMMARY"
    elif report_type in REPORTS:
        title, status = REPORTS[report_type]
        q = _filters(db, status, institution_id, date_from, date_to)
        voters = [voter_to_out(db, v) for v in q.order_by(Voter.full_name).all()]
        if report_type == "awaiting_ballot":
            voters = [v for v in voters if not v["ballot_issued"]]
        data = _rows(db, voters)
        headers = HEADERS
    else:
        raise HTTPException(404, "Unknown report type.")

    if format == "excel":
        content = build_excel(title, headers, data)
        return Response(content, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                        headers={"Content-Disposition": f'attachment; filename="{report_type}.xlsx"'})
    content = build_pdf(title, headers, data)
    return Response(content, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="{report_type}.pdf"'})