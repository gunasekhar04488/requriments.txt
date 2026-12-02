"""Reset a local EMETS account password from the host terminal.

Run from the EMETS project root with:
    python -m backend.reset_password
"""
import getpass
import os
import sys

from backend.auth import hash_password
from backend.db.database import Base, SessionLocal, engine, ensure_auth_schema
from backend.db.models import AuthCredential


def main() -> int:
    Base.metadata.create_all(bind=engine)
    ensure_auth_schema()
    if os.getenv("EMETS_USERNAME") or os.getenv("EMETS_PASSWORD"):
        print("This backend uses environment-based login. Update both EMETS_USERNAME and EMETS_PASSWORD instead.")
        return 1

    username = input("Account username: ").strip()
    if not username:
        print("Username cannot be blank.")
        return 1

    new_password = getpass.getpass("New password (at least 8 characters): ")
    confirmation = getpass.getpass("Confirm new password: ")
    if len(new_password) < 8:
        print("Password must contain at least 8 characters.")
        return 1
    if new_password != confirmation:
        print("Passwords do not match.")
        return 1

    salt, digest = hash_password(new_password)
    with SessionLocal.begin() as db:
        account = db.query(AuthCredential).filter(AuthCredential.username == username).first()
        if account is None:
            print("No local account has that username.")
            return 1
        account.password_salt = salt
        account.password_hash = digest

    print("Password updated. Restart the EMETS backend to expire existing sessions.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
