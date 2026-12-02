"""SQLAlchemy models for EMETS history and persistence."""
import datetime
import json
from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, Text, ForeignKey
from backend.db.database import Base


class AnalysisRecord(Base):
    __tablename__ = "analyses"

    id = Column(String(36), primary_key=True, index=True)
    client_name = Column(String(150), default="Anonymous Patient", index=True)
    filename = Column(String(255), nullable=False)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow, index=True)
    predicted_class = Column(String(50), nullable=False)
    confidence = Column(Float, nullable=False)
    uncertainty = Column(Float, nullable=False)
    quality_passed = Column(Boolean, default=True)
    resolution = Column(String(50), default="224x224")
    thumbnail_b64 = Column(Text, nullable=True)
    payload_json = Column(Text, nullable=False)

    def to_dict(self):
        return {
            "id": self.id,
            "client_name": self.client_name or "Anonymous Patient",
            "filename": self.filename,
            "timestamp": self.timestamp.isoformat(),
            "predicted_class": self.predicted_class,
            "confidence": self.confidence,
            "uncertainty": self.uncertainty,
            "quality_passed": self.quality_passed,
            "resolution": self.resolution,
            "thumbnail_b64": self.thumbnail_b64,
        }

    def get_full_payload(self):
        return json.loads(self.payload_json)


class AuthCredential(Base):
    """Local workspace accounts; passwords are stored as salted hashes."""
    __tablename__ = "auth_credentials"

    id = Column(Integer, primary_key=True)
    username = Column(String(255), nullable=False, unique=True)
    recovery_email = Column(String(320), nullable=True)
    password_salt = Column(String(64), nullable=False)
    password_hash = Column(String(128), nullable=False)


class PasswordResetToken(Base):
    """One-time, expiring password reset tokens stored only as hashes."""
    __tablename__ = "password_reset_tokens"

    token_hash = Column(String(64), primary_key=True)
    account_id = Column(Integer, ForeignKey("auth_credentials.id", ondelete="CASCADE"), nullable=False, index=True)
    expires_at = Column(DateTime, nullable=False)
    used_at = Column(DateTime, nullable=True)
