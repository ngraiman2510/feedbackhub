"""Password hashing with bcrypt.

Hashing is slow on purpose (about a quarter of a second), so never call it on the event loop.
"""

import secrets

import bcrypt

MIN_PASSWORD_CHARS = 8
# bcrypt only looks at the first 72 bytes, so longer passwords are rejected instead of cut.
MAX_PASSWORD_BYTES = 72


def hash_password(password: str) -> str:
    """Hash a password that already meets the length limits."""
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


# Compared against when there is no real hash, so that takes as long as a wrong password.
_DUMMY_HASH = hash_password(secrets.token_urlsafe(16))


def verify_password(password: str, hashed_password: str | None) -> bool:
    """Check a password. Takes the same time when there is no hash to check against."""
    encoded = password.encode()
    matches = bcrypt.checkpw(
        encoded[:MAX_PASSWORD_BYTES], (hashed_password or _DUMMY_HASH).encode()
    )
    return matches and hashed_password is not None and len(encoded) <= MAX_PASSWORD_BYTES
