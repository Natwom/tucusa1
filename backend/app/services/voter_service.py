import re
import uuid
import hmac
import hashlib
from sqlalchemy import func, or_
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from app.models import Voter, BallotIssuance, Institution, SubCounty, User, VerificationRecord
from app.schemas import VoterCreate
from app.core.config import settings
from app.audit.service import log_action


def generate_reference(prefix="TUC"):
    return f"{prefix}-{uuid.uuid4().hex[:10].upper()}"


def normalize_admission(value: str) -> str:
    return value.strip().upper().replace(" ", "")


def clean_text(value: str) -> str:
    """Trim and collapse repeated spaces: '  Kisii   University ' -> 'Kisii University'."""
    return " ".join((value or "").split())


def names_match(a: str, b: str) -> bool:
    """Case-insensitive name comparison that ignores extra spaces."""
    return clean_text(a).casefold() == clean_text(b).casefold()


def hash_national_id(raw: str) -> str:
    """Deterministic keyed hash so duplicate IDs can be detected. Never store the raw ID.
    Do not change SECRET_KEY later, or existing hashes stop matching."""
    return hmac.new(settings.SECRET_KEY.encode(), raw.strip().encode(), hashlib.sha256).hexdigest()


def get_voter_or_none(db: Session, institution_id: int, admission_number: str):
    return db.query(Voter).filter(
        Voter.institution_id == institution_id,
        Voter.admission_number == normalize_admission(admission_number)
    ).first()


# ------------------------------------------------- free-typed lookups
def _make_institution_code(db: Session, name: str) -> str:
    base = re.sub(r"[^A-Z0-9]", "", name.upper())[:12] or "INST"
    code, n = base, 1
    while db.query(Institution).filter(Institution.institution_code == code).first():
        n += 1
        code = f"{base}{n}"[:20]
    return code


def get_or_create_institution(db: Session, clerk, name: str) -> Institution:
    """Case-insensitive match on the typed name; creates it the first time a clerk types it."""
    found = db.query(Institution).filter(
        func.lower(Institution.institution_name) == name.lower()).first()
    if found:
        return found
    inst = Institution(institution_name=name, institution_code=_make_institution_code(db, name),
                       is_active=True)
    try:
        with db.begin_nested():
            db.add(inst)
            db.flush()
    except IntegrityError:  # another clerk created it a moment ago
        found = db.query(Institution).filter(
            func.lower(Institution.institution_name) == name.lower()).first()
        if found:
            return found
        raise
    log_action(db, clerk.id, "INSTITUTION_CREATED", "institution", inst.id,
               new={"name": name, "code": inst.institution_code, "source": "clerk entry"})
    return inst


def get_or_create_sub_county(db: Session, clerk, name: str) -> SubCounty:
    found = db.query(SubCounty).filter(func.lower(SubCounty.name) == name.lower()).first()
    if found:
        return found
    sub = SubCounty(name=name)
    try:
        with db.begin_nested():
            db.add(sub)
            db.flush()
    except IntegrityError:
        found = db.query(SubCounty).filter(func.lower(SubCounty.name) == name.lower()).first()
        if found:
            return found
        raise
    log_action(db, clerk.id, "SUB_COUNTY_CREATED", "sub_county", sub.id,
               new={"name": name, "source": "clerk entry"})
    return sub


def voters_to_out(db: Session, voters, include_conflict: bool = False) -> list[dict]:
    """Serialises many voters with a fixed number of queries (about 5), instead of 4-6 queries
    per voter. include_conflict adds the clashing record's details. Only pass True for
    supervisor/admin views, so clerks never see another student's details."""
    voters = list(voters)
    if not voters:
        return []
    voter_ids = [v.id for v in voters]

    others: dict[int, Voter] = {}
    if include_conflict:
        other_ids = list({v.conflict_voter_id for v in voters if v.conflict_voter_id})
        if other_ids:
            others = {o.id: o for o in db.query(Voter).filter(Voter.id.in_(other_ids)).all()}

    inst_ids = list({v.institution_id for v in voters} | {o.institution_id for o in others.values()})
    institutions = {row.id: row.institution_name
                    for row in db.query(Institution.id, Institution.institution_name)
                    .filter(Institution.id.in_(inst_ids)).all()}
    sub_ids = list({v.sub_county_id for v in voters})
    sub_counties = {row.id: row.name
                    for row in db.query(SubCounty.id, SubCounty.name)
                    .filter(SubCounty.id.in_(sub_ids)).all()}
    clerk_ids = list({v.registered_by for v in voters})
    clerks = {row.id: row.full_name
              for row in db.query(User.id, User.full_name).filter(User.id.in_(clerk_ids)).all()}
    issued_ids = {row.voter_id for row in db.query(BallotIssuance.voter_id).filter(
        BallotIssuance.voter_id.in_(voter_ids),
        BallotIssuance.issuance_status == "ISSUED").all()}

    result = []
    for v in voters:
        out = {
            "id": v.id,
            "voter_reference": v.voter_reference,
            "full_name": v.full_name,
            "institution": institutions.get(v.institution_id),
            "admission_number": v.admission_number,
            "sub_county": sub_counties.get(v.sub_county_id),
            "registration_status": v.registration_status,
            "verification_status": v.verification_status,
            "registered_by": clerks.get(v.registered_by),
            "created_at": v.created_at,
            "ballot_issued": v.id in issued_ids,
        }
        if include_conflict and v.conflict_voter_id:
            other = others.get(v.conflict_voter_id)
            out["conflict_reason"] = v.conflict_reason
            out["conflict_with"] = {
                "voter_reference": other.voter_reference,
                "full_name": other.full_name,
                "institution": institutions.get(other.institution_id),
                "admission_number": other.admission_number,
                "verification_status": other.verification_status,
            } if other else None
        result.append(out)
    return result


def voter_to_out(db: Session, voter: Voter, include_conflict: bool = False):
    """Single-voter version (same output as before)."""
    return voters_to_out(db, [voter], include_conflict)[0]


def _describe_conflict(db: Session, other: Voter, full_name: str, institution: Institution,
                       admission: str) -> str:
    other_inst = db.get(Institution, other.institution_id)
    diffs = []
    diffs.append("same name" if names_match(other.full_name, full_name) else "different name")
    diffs.append("same school" if other.institution_id == institution.id else "different school")
    diffs.append("same admission no." if other.admission_number == admission else "different admission no.")
    return (f"National ID already registered to {other.full_name} "
            f"({other_inst.institution_name if other_inst else 'unknown school'}, "
            f"{other.admission_number}): {', '.join(diffs)}.")[:255]


def register_voter(db: Session, clerk, data: VoterCreate):
    """Returns (voter_dict_or_None, message, http_status).
    Institution and sub-county are typed by the clerk and created on first use.
    Admission number, school, name and National ID are tied together (see rules in comments)."""
    admission = normalize_admission(data.admission_number)
    full_name = clean_text(data.full_name)
    inst_name = clean_text(data.institution_name)
    sub_name = clean_text(data.sub_county_name)
    if len(inst_name) < 2:
        return None, "INSTITUTION NAME IS REQUIRED.", 400
    if len(sub_name) < 2:
        return None, "SUB-COUNTY NAME IS REQUIRED.", 400

    institution = get_or_create_institution(db, clerk, inst_name)
    if not institution.is_active:
        return None, "THIS INSTITUTION HAS BEEN DISABLED. CONTACT THE ADMINISTRATOR.", 400
    sub_county = get_or_create_sub_county(db, clerk, sub_name)

    id_hash = hash_national_id(data.national_id) if (data.national_id or "").strip() else None

    # Rule 1: school + admission number is one student. Name and National ID must agree with it.
    existing = get_voter_or_none(db, institution.id, admission)
    if existing:
        name_ok = names_match(existing.full_name, full_name)
        id_ok = (not id_hash) or (not existing.national_id_hash) or existing.national_id_hash == id_hash
        if name_ok and id_ok:
            log_action(db, clerk.id, "DUPLICATE_REGISTRATION_ATTEMPT", "voter", existing.id,
                       new={"admission_number": admission, "institution_id": institution.id})
            return voter_to_out(db, existing), "THIS ADMISSION NUMBER IS ALREADY REGISTERED.", 409
        differs = " AND ".join(label for label, bad in (("NAME", not name_ok),
                                                          ("NATIONAL ID", not id_ok)) if bad)
        log_action(db, clerk.id, "IDENTITY_MISMATCH_ATTEMPT", "voter", existing.id,
                   new={"admission_number": admission, "institution": institution.institution_name,
                        "differs": differs.lower()},
                   reason=f"Same school and admission number but different {differs.lower()}")
        # The existing record is not returned, so a clerk never sees another student's details.
        return None, (f"THIS ADMISSION NUMBER IS ALREADY REGISTERED AT "
                      f"{institution.institution_name.upper()} WITH A DIFFERENT {differs}. "
                      "DO NOT ISSUE A BALLOT. REFER TO THE ELECTION SUPERVISOR."), 409

    # Rule 2: a National ID belongs to one student. If it is already on a record with a different
    # school, admission number or name, the new record is flagged and linked for the supervisor.
    conflict = None
    if id_hash:
        matches = db.query(Voter).filter(Voter.national_id_hash == id_hash).order_by(Voter.id).all()
        active = [m for m in matches if m.verification_status != "REJECTED"]
        conflict = (active or matches or [None])[0]
    needs_review = conflict is not None

    voter = Voter(
        voter_reference=generate_reference(),
        full_name=full_name,
        institution_id=institution.id,
        admission_number=admission,
        sub_county_id=sub_county.id,
        national_id_hash=id_hash,
        registration_status="FLAGGED" if needs_review else "NEW",
        verification_status="PENDING_REVIEW" if needs_review else "NEW",
        registered_by=clerk.id,
        conflict_voter_id=conflict.id if conflict else None,
        conflict_reason=_describe_conflict(db, conflict, full_name, institution, admission)
        if conflict else None,
    )
    db.add(voter)
    try:
        db.flush()
    except IntegrityError:  # two clerks registered the same admission number at once
        db.rollback()
        return None, "THIS ADMISSION NUMBER IS ALREADY REGISTERED.", 409

    log_action(db, clerk.id, "VOTER_REGISTERED", "voter", voter.id,
               new={"voter_reference": voter.voter_reference, "status": voter.verification_status,
                    "conflicts_with": conflict.voter_reference if conflict else None},
               reason=voter.conflict_reason)

    if needs_review:
        return voter_to_out(db, voter), "VOTER RECORD REQUIRES SUPERVISOR REVIEW.", 201
    return voter_to_out(db, voter), "NEW VOTER RECORD CREATED.", 201


def search_voters(db: Session, q: str):
    q = q.strip()
    if len(q) < 2:
        return []
    like = f"%{q}%"
    voters = db.query(Voter).filter(or_(
        Voter.full_name.ilike(like),
        Voter.admission_number.ilike(like),
        Voter.voter_reference.ilike(like)
    )).order_by(Voter.created_at.desc()).limit(50).all()
    return voters_to_out(db, voters)


def list_voters(db: Session, q: str = "", status: str | None = None,
                registered_by: int | None = None, limit: int = 100, offset: int = 0):
    """Newest-first list of voters, optionally filtered by text, status or the registering clerk."""
    query = db.query(Voter)
    q = (q or "").strip()
    if q:
        like = f"%{q}%"
        query = query.filter(or_(
            Voter.full_name.ilike(like),
            Voter.admission_number.ilike(like),
            Voter.voter_reference.ilike(like),
        ))
    if status:
        query = query.filter(Voter.verification_status == status.strip())
    if registered_by:
        query = query.filter(Voter.registered_by == registered_by)
    rows = query.order_by(Voter.created_at.desc(), Voter.id.desc()).offset(offset).limit(limit).all()
    return voters_to_out(db, rows)


def decide_voter(db: Session, reviewer, voter_id: int, decision: str, reason, allowed_from: tuple):
    """Approve or reject a voter. Returns (voter_dict_or_None, message, http_status)."""
    decision = (decision or "").strip().upper()
    if decision not in ("APPROVED", "REJECTED"):
        return None, "DECISION MUST BE APPROVED OR REJECTED.", 400
    reason = (reason or "").strip() or None
    if decision == "REJECTED" and (not reason or len(reason) < 5):
        return None, "A REASON IS REQUIRED WHEN REJECTING A VOTER.", 400

    voter = db.query(Voter).filter(Voter.id == voter_id).with_for_update().first()
    if not voter:
        return None, "VOTER RECORD NOT FOUND.", 404
    if voter.verification_status not in allowed_from:
        return voter_to_out(db, voter), f"VOTER IS ALREADY {voter.verification_status.replace('_', ' ')}.", 409

    # Approving someone whose National ID is on another active record needs a documented reason.
    if decision == "APPROVED" and voter.conflict_voter_id:
        other = db.get(Voter, voter.conflict_voter_id)
        if other and other.verification_status != "REJECTED" and (not reason or len(reason) < 5):
            return None, ("THIS VOTER SHARES A NATIONAL ID WITH ANOTHER ACTIVE RECORD. "
                          "A WRITTEN REASON (5+ CHARACTERS) IS REQUIRED TO APPROVE."), 400

    previous = {"verification_status": voter.verification_status,
                "registration_status": voter.registration_status}
    voter.verification_status = decision
    voter.registration_status = "REGISTERED" if decision == "APPROVED" else "REJECTED"
    db.add(VerificationRecord(voter_id=voter.id, reviewed_by=reviewer.id,
                              decision=decision, decision_reason=reason))
    log_action(db, reviewer.id, f"VOTER_{decision}", "voter", voter.id, previous=previous,
               new={"verification_status": decision}, reason=reason)
    db.flush()
    return voter_to_out(db, voter), f"VOTER {decision}.", 200