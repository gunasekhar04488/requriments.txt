"""Database configuration for EMETS using SQLite and SQLAlchemy."""
import os
# Disable SQLAlchemy C-extensions to avoid Windows AppControl DLL restrictions
os.environ["DISABLE_SQLALCHEMY_CEXT"] = "1"

from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.path.join(BASE_DIR, "emets.db")
SQLALCHEMY_DATABASE_URL = f"sqlite:///{DB_PATH}"

engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False}
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def ensure_auth_schema():
    """Add recovery-email storage to older local SQLite databases."""
    with engine.begin() as connection:
        existing_tables = connection.execute(
            text("SELECT name FROM sqlite_master WHERE type='table' AND name='auth_credentials'")
        ).fetchone()
        if existing_tables:
            columns = {row[1] for row in connection.execute(text("PRAGMA table_info(auth_credentials)"))}
            if "recovery_email" not in columns:
                connection.execute(text("ALTER TABLE auth_credentials ADD COLUMN recovery_email VARCHAR(320)"))
            connection.execute(text(
                "CREATE UNIQUE INDEX IF NOT EXISTS uq_auth_credentials_recovery_email "
                "ON auth_credentials (recovery_email) WHERE recovery_email IS NOT NULL"
            ))


def get_db():
    """Dependency that provides a database session and ensures cleanup."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
