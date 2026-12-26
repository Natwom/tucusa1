import hashlib
import re

_BLOCKED_WORDS = ("password", "passw0rd", "tucusa", "admin", "qwerty", "12345", "letmein", "welcome")


def check_password(password: str, username: str | None = None) -> str:
    """Raises ValueError with a readable message if the password is too weak."""
    if len(password) < 10:
        raise ValueError("Password must be at least 10 characters long.")
    lowered = password.lower()
    if any(word in lowered for word in _BLOCKED_WORDS):
        raise ValueError("Password is too predictable. Avoid words like 'password', 'admin', "
                         "'tucusa' or '12345'.")
    if username and len(username.strip()) >= 3 and username.strip().lower() in lowered:
        raise ValueError("Password must not contain the username.")
    if not (re.search(r"[A-Za-z]", password) and re.search(r"\d", password)):
        raise ValueError("Password must contain both letters and numbers.")
    if len(set(password)) < 5:
        raise ValueError("Password is too repetitive.")
    return password


def password_version(password_hash: str) -> str:
    """Short fingerprint of the stored password hash.

    It is placed inside every login token. When a password is changed or reset the
    fingerprint changes, so tokens issued before the change stop working."""
    return hashlib.sha256((password_hash or "").encode()).hexdigest()[:16]