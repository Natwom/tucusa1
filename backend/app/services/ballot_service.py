from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from app.models import Voter, BallotIssuance, BallotIssuanceItem, Position, Election
from app.services.voter_service import generate_reference, voter_to_out
from app.audit.service import log_action

ALREADY_ISSUED_MSG = ("BALLOT ALREADY ISSUED. This voter has already received ballot papers. "
                      "Refer to the Election Supervisor if further review is necessary.")
NO_ELECTION_MSG = "NO ELECTION IS CURRENTLY ACTIVE. Ask the administrator to activate the election."


def _active_positions(db: Session):
    election = db.query(Election).filter(Election.election_status == "ACTIVE").first()
    if not election:
        return None, []
    positions = db.query(Position).filter(
        Position.election_id == election.id, Position.is_active.is_(True)).all()
    return election, positions


def issue_ballot(db: Session, clerk, voter_id: int):
    """Issues physical ballot papers inside a locked transaction."""
    # Row-level lock prevents two clerks issuing simultaneously to same voter
    voter = db.query(Voter).filter(Voter.id == voter_id).with_for_update().first()
    if not voter:
        return None, "VOTER RECORD NOT FOUND.", 404

    if voter.verification_status == "BALLOT ISSUED":
        return voter_to_out(db, voter), ALREADY_ISSUED_MSG, 409

    if voter.verification_status != "APPROVED":
        return voter_to_out(db, voter), "VOTER IS NOT APPROVED FOR BALLOT ISSUANCE.", 403

    existing = db.query(BallotIssuance).filter(
        BallotIssuance.voter_id == voter.id,
        BallotIssuance.issuance_status == "ISSUED"
    ).with_for_update().first()
    if existing:
        return voter_to_out(db, voter), ALREADY_ISSUED_MSG, 409

    election, positions = _active_positions(db)
    if not election:
        return voter_to_out(db, voter), NO_ELECTION_MSG, 409

    issuance = BallotIssuance(
        voter_id=voter.id,
        issued_by=clerk.id,
        issuance_reference=generate_reference("BLT"),
    )
    db.add(issuance)
    db.flush()
    for p in positions:
        db.add(BallotIssuanceItem(ballot_issuance_id=issuance.id, position_id=p.id, quantity=1))

    previous_status = voter.verification_status
    voter.verification_status = "BALLOT ISSUED"
    voter.registration_status = "BALLOT ISSUED"
    log_action(db, clerk.id, "BALLOT_ISSUED", "voter", voter.id,
               previous=previous_status,
               new={"status": "BALLOT ISSUED", "issuance_reference": issuance.issuance_reference})
    try:
        db.commit()
    except IntegrityError:  # DB-level unique index caught the race
        db.rollback()
        return None, ALREADY_ISSUED_MSG, 409
    return voter_to_out(db, voter), "BALLOT ISSUED SUCCESSFULLY.", 200


def reissue_ballot(db: Session, supervisor, voter_id: int, reason: str):
    """Authorised replacement of a spoiled/lost ballot. Requires documented reason."""
    voter = db.query(Voter).filter(Voter.id == voter_id).with_for_update().first()
    if not voter:
        return None, "VOTER RECORD NOT FOUND.", 404

    old = db.query(BallotIssuance).filter(
        BallotIssuance.voter_id == voter.id,
        BallotIssuance.issuance_status == "ISSUED"
    ).with_for_update().first()
    if not old:
        return voter_to_out(db, voter), "THIS VOTER HAS NO ISSUED BALLOT TO REPLACE.", 409

    election, positions = _active_positions(db)
    if not election:
        return voter_to_out(db, voter), NO_ELECTION_MSG, 409

    # void the old one first so the partial unique index allows the new row
    old.issuance_status = "VOID"
    db.flush()
    log_action(db, supervisor.id, "BALLOT_VOIDED_FOR_REISSUE", "ballot_issuance", old.id, reason=reason)

    issuance = BallotIssuance(
        voter_id=voter.id, issued_by=supervisor.id,
        issuance_reference=generate_reference("BLT"),
    )
    db.add(issuance)
    db.flush()
    for p in positions:
        db.add(BallotIssuanceItem(ballot_issuance_id=issuance.id, position_id=p.id, quantity=1))

    log_action(db, supervisor.id, "BALLOT_REISSUED", "voter", voter.id,
               reason=reason, new={"issuance_reference": issuance.issuance_reference})
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return None, ALREADY_ISSUED_MSG, 409
    return voter_to_out(db, voter), "BALLOT REISSUED SUCCESSFULLY.", 200