"""Local accounts, SMTP recovery, and short-lived HTTP-only sessions."""
import datetime
import hashlib
import hmac
import json
import os
import re
import secrets
import smtplib
import ssl
import time
from email.utils import parseaddr
from email.message import EmailMessage
from pathlib import Path
from urllib.parse import urlparse

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field, SecretStr
from sqlalchemy.exc import IntegrityError

from backend.db.database import SessionLocal
from backend.db.models import AuthCredential, PasswordResetToken

router = APIRouter(prefix="/api/auth", tags=["Authentication"])
SESSION_COOKIE = "emets_session"
SESSION_TTL_SECONDS = 8 * 60 * 60
_sessions: dict[str, tuple[float, str]] = {}
_HASH_ROUNDS = 310_000
_EMAIL_PATTERN = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=1, max_length=1024)


class SignupRequest(LoginRequest):
    password: str = Field(min_length=8, max_length=1024)
    recovery_email: str = Field(min_length=3, max_length=320)


class RecoveryEmailRequest(BaseModel):
    email: str = Field(min_length=3, max_length=320)


class SMTPSettingsRequest(BaseModel):
    host: str = Field(min_length=1, max_length=255)
    port: int = Field(ge=1, le=65535)
    username: str = Field(min_length=1, max_length=320)
    password: SecretStr | None = Field(default=None, max_length=512)
    sender: str = Field(min_length=3, max_length=320)
    use_ssl: bool = False
    starttls: bool = True


class ForgotPasswordRequest(BaseModel):
    email: str = Field(min_length=3, max_length=320)


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=32, max_length=256)
    password: str = Field(min_length=8, max_length=1024)


def hash_password(password: str) -> tuple[str, str]:
    """Return a fresh salt and PBKDF2-SHA256 password hash as hex strings."""
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, _HASH_ROUNDS)
    return salt.hex(), digest.hex()


def _normalize_email(email: str) -> str:
    normalized = email.strip().lower()
    if not _EMAIL_PATTERN.fullmatch(normalized):
        raise HTTPException(status_code=422, detail="Enter a valid recovery email address.")
    return normalized


def _environment_credentials() -> tuple[str, str] | None:
    username = os.getenv("EMETS_USERNAME", "")
    password = os.getenv("EMETS_PASSWORD", "")
    if bool(username) != bool(password):
        raise HTTPException(status_code=503, detail="Both EMETS_USERNAME and EMETS_PASSWORD must be set together.")
    return (username, password) if username else None


def _get_local_account(username: str | None = None) -> AuthCredential | None:
    with SessionLocal() as db:
        query = db.query(AuthCredential)
        if username:
            query = query.filter(AuthCredential.username == username)
        return query.order_by(AuthCredential.id.asc()).first()


def _setup_required() -> bool:
    return _environment_credentials() is None and _get_local_account() is None


def is_session_valid(request: Request) -> bool:
    token = request.cookies.get(SESSION_COOKIE)
    session = _sessions.get(token) if token else None
    if session is None:
        return False
    if session[0] <= time.time():
        _sessions.pop(token, None)
        return False
    return True


def require_session(request: Request):
    if not is_session_valid(request):
        raise HTTPException(status_code=401, detail="Please sign in to continue.")


def _session_username(request: Request) -> str:
    if not is_session_valid(request):
        raise HTTPException(status_code=401, detail="Please sign in to continue.")
    token = request.cookies.get(SESSION_COOKIE)
    return _sessions[token][1]


def _set_session(response: Response, username: str) -> None:
    token = secrets.token_urlsafe(32)
    _sessions[token] = (time.time() + SESSION_TTL_SECONDS, username)
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=SESSION_TTL_SECONDS,
        httponly=True,
        secure=os.getenv("EMETS_COOKIE_SECURE", "0") == "1",
        samesite="strict",
        path="/",
    )


def _smtp_configuration() -> dict:
    host = os.getenv("EMETS_SMTP_HOST", "").strip()
    sender = os.getenv("EMETS_SMTP_FROM", "").strip()
    username = os.getenv("EMETS_SMTP_USERNAME", "").strip()
    password = os.getenv("EMETS_SMTP_PASSWORD", "")
    if not host or not sender:
        raise HTTPException(
            status_code=503,
            detail="Password recovery email is not configured. Set the EMETS_SMTP_* backend settings and restart the server.",
        )
    if bool(username) != bool(password):
        raise HTTPException(status_code=503, detail="Set both EMETS_SMTP_USERNAME and EMETS_SMTP_PASSWORD, or leave both blank.")
    try:
        port = int(os.getenv("EMETS_SMTP_PORT", "587"))
    except ValueError as exc:
        raise HTTPException(status_code=503, detail="EMETS_SMTP_PORT must be a valid port number.") from exc
    return {
        "host": host,
        "port": port,
        "sender": sender,
        "username": username,
        "password": password,
        "use_ssl": os.getenv("EMETS_SMTP_SSL", "0") == "1",
        "starttls": os.getenv("EMETS_SMTP_STARTTLS", "1") == "1",
    }


def _send_recovery_email(recipient: str, reset_link: str, settings: dict) -> None:
    message = EmailMessage()
    message["Subject"] = "Reset your EMETS password"
    message["From"] = settings["sender"]
    message["To"] = recipient
    message.set_content(
        "A password reset was requested for your EMETS account.\n\n"
        f"Use this one-time link within 60 minutes:\n{reset_link}\n\n"
        "If you did not request this, you can ignore this message."
    )
    try:
        if settings["use_ssl"]:
            with smtplib.SMTP_SSL(settings["host"], settings["port"], timeout=20, context=ssl.create_default_context()) as smtp:
                if settings["username"]:
                    smtp.login(settings["username"], settings["password"])
                smtp.send_message(message)
        else:
            with smtplib.SMTP(settings["host"], settings["port"], timeout=20) as smtp:
                smtp.ehlo()
                if settings["starttls"]:
                    smtp.starttls(context=ssl.create_default_context())
                    smtp.ehlo()
                if settings["username"]:
                    smtp.login(settings["username"], settings["password"])
                smtp.send_message(message)
    except Exception as exc:
        raise HTTPException(status_code=502, detail="Unable to send the recovery email. Check the SMTP settings.") from exc


def _check_local_client(request: Request) -> None:
    host = request.client.host if request.client else ""
    if host not in {"127.0.0.1", "::1", "localhost", "::ffff:127.0.0.1"}:
        raise HTTPException(status_code=403, detail="Mail settings can only be changed from the local machine.")
    origin = request.headers.get("origin")
    if origin and urlparse(origin).hostname not in {"localhost", "127.0.0.1", "::1"}:
        raise HTTPException(status_code=403, detail="Mail settings can only be changed from the local machine.")


def _store_local_smtp_settings(values: dict[str, str]) -> None:
    """Persist SMTP secrets to the private local .env and apply them immediately."""
    env_path = Path(__file__).resolve().parent.parent / ".env"
    existing = env_path.read_text(encoding="utf-8").splitlines() if env_path.exists() else []
    updated = []
    written = set()
    for line in existing:
        stripped = line.strip()
        key = stripped.partition("=")[0].removeprefix("export ").strip()
        if key in values:
            if key not in written:
                updated.append(f"{key}={json.dumps(values[key])}")
                written.add(key)
        else:
            updated.append(line)
    for key, value in values.items():
        if key not in written:
            updated.append(f"{key}={json.dumps(value)}")
        os.environ[key] = value
    env_path.parent.mkdir(parents=True, exist_ok=True)
    temporary_path = env_path.with_suffix(".env.tmp")
    temporary_path.write_text("\n".join(updated) + "\n", encoding="utf-8")
    temporary_path.replace(env_path)


def _verify_smtp_settings(settings: dict) -> None:
    try:
        if settings["use_ssl"]:
            with smtplib.SMTP_SSL(settings["host"], settings["port"], timeout=15, context=ssl.create_default_context()) as smtp:
                smtp.login(settings["username"], settings["password"])
        else:
            with smtplib.SMTP(settings["host"], settings["port"], timeout=15) as smtp:
                smtp.ehlo()
                if settings["starttls"]:
                    smtp.starttls(context=ssl.create_default_context())
                    smtp.ehlo()
                smtp.login(settings["username"], settings["password"])
    except Exception as exc:
        raise HTTPException(status_code=422, detail="Could not connect or sign in to SMTP. Check host, port, and app password.") from exc


@router.get("/session")
def session_status(request: Request):
    _environment_credentials()
    return {"authenticated": is_session_valid(request), "setup_required": _setup_required(), "signup_available": True}


@router.post("/setup")
@router.post("/signup")
def signup(credentials: SignupRequest, request: Request, response: Response):
    """Create a local account from a loopback connection."""
    _environment_credentials()
    client_host = request.client.host if request.client else ""
    if client_host not in {"127.0.0.1", "::1", "localhost"}:
        raise HTTPException(status_code=403, detail="Sign up is available only from the local machine.")
    username = credentials.username.strip()
    if not username:
        raise HTTPException(status_code=422, detail="Username cannot be blank.")
    email = _normalize_email(credentials.recovery_email)
    salt, digest = hash_password(credentials.password)
    account = AuthCredential(username=username, recovery_email=email, password_salt=salt, password_hash=digest)
    try:
        with SessionLocal.begin() as db:
            db.add(account)
            db.flush()
    except IntegrityError as exc:
        raise HTTPException(status_code=409, detail="That username or recovery email is already registered.") from exc
    _set_session(response, username)
    return {"authenticated": True}


@router.post("/login")
def login(credentials: LoginRequest, response: Response):
    configured = _environment_credentials()
    valid = bool(configured) and hmac.compare_digest(credentials.username, configured[0]) and hmac.compare_digest(credentials.password, configured[1])
    if valid:
        authenticated_username = credentials.username
    else:
        account = _get_local_account(credentials.username)
        if not account:
            valid = False
        else:
            candidate = hashlib.pbkdf2_hmac(
                "sha256", credentials.password.encode("utf-8"), bytes.fromhex(account.password_salt), _HASH_ROUNDS
            ).hex()
            valid = hmac.compare_digest(candidate, account.password_hash)
        authenticated_username = account.username if account and valid else ""

    if not valid:
        detail = "Create the local workspace account first." if _setup_required() else "The username or password is incorrect."
        raise HTTPException(status_code=401, detail=detail)
    _set_session(response, authenticated_username)
    return {"authenticated": True}


@router.get("/recovery-email")
def get_recovery_email(request: Request):
    username = _session_username(request)
    account = _get_local_account(username)
    return {"email": account.recovery_email if account else None, "environment_managed": account is None}


@router.put("/recovery-email")
def set_recovery_email(payload: RecoveryEmailRequest, request: Request):
    username = _session_username(request)
    email = _normalize_email(payload.email)
    try:
        with SessionLocal.begin() as db:
            account = db.query(AuthCredential).filter(AuthCredential.username == username).first()
            if account is None:
                raise HTTPException(status_code=409, detail="Recovery email cannot be changed for an environment-managed account.")
            account.recovery_email = email
            db.flush()
    except IntegrityError as exc:
        raise HTTPException(status_code=409, detail="That recovery email is already used by another account.") from exc
    return {"email": email}


@router.get("/email-settings")
def get_email_settings(request: Request):
    _session_username(request)
    host = os.getenv("EMETS_SMTP_HOST", "").strip()
    sender = os.getenv("EMETS_SMTP_FROM", "").strip()
    return {
        "configured": bool(host and sender and os.getenv("EMETS_SMTP_USERNAME") and os.getenv("EMETS_SMTP_PASSWORD")),
        "host": host,
        "port": os.getenv("EMETS_SMTP_PORT", "587"),
        "username": os.getenv("EMETS_SMTP_USERNAME", ""),
        "sender": sender,
        "use_ssl": os.getenv("EMETS_SMTP_SSL", "0") == "1",
        "starttls": os.getenv("EMETS_SMTP_STARTTLS", "1") == "1",
    }


@router.put("/email-settings")
def configure_email_settings(payload: SMTPSettingsRequest, request: Request):
    # Permit initial SMTP setup from localhost so a locked-out user can restore
    # email recovery. Once configured, editing these secrets requires a session.
    configured = all(os.getenv(key, "").strip() for key in (
        "EMETS_SMTP_HOST", "EMETS_SMTP_USERNAME", "EMETS_SMTP_PASSWORD", "EMETS_SMTP_FROM"
    ))
    if configured:
        _session_username(request)
    _check_local_client(request)
    username = payload.username.strip()
    sender = payload.sender.strip()
    sender_address = parseaddr(sender)[1]
    if not _EMAIL_PATTERN.fullmatch(username) or not _EMAIL_PATTERN.fullmatch(sender_address):
        raise HTTPException(status_code=422, detail="Enter valid SMTP username and sender email addresses.")
    if payload.use_ssl and payload.starttls:
        raise HTTPException(status_code=422, detail="Choose SSL or STARTTLS, not both.")
    secret = "".join(payload.password.get_secret_value().split()) if payload.password else os.getenv("EMETS_SMTP_PASSWORD", "").strip()
    if not secret:
        raise HTTPException(status_code=422, detail="Enter the mail provider app password.")
    settings = {
        "host": payload.host.strip(),
        "port": payload.port,
        "username": username,
        "password": secret,
        "sender": sender,
        "use_ssl": payload.use_ssl,
        "starttls": payload.starttls,
    }
    if not settings["host"] or any(char.isspace() for char in settings["host"]):
        raise HTTPException(status_code=422, detail="Enter a valid SMTP server host.")
    _verify_smtp_settings(settings)
    _store_local_smtp_settings({
        "EMETS_SMTP_HOST": settings["host"],
        "EMETS_SMTP_PORT": str(settings["port"]),
        "EMETS_SMTP_USERNAME": settings["username"],
        "EMETS_SMTP_PASSWORD": settings["password"],
        "EMETS_SMTP_FROM": settings["sender"],
        "EMETS_SMTP_SSL": "1" if settings["use_ssl"] else "0",
        "EMETS_SMTP_STARTTLS": "1" if settings["starttls"] else "0",
    })
    return {"configured": True, "host": settings["host"], "username": username, "sender": sender}


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest):
    email = _normalize_email(payload.email)
    smtp_settings = _smtp_configuration()
    token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    reset_link = f"{os.getenv('EMETS_PUBLIC_URL', 'http://localhost:5173').rstrip('/')}?reset_token={token}"
    recipient = None
    with SessionLocal.begin() as db:
        account = db.query(AuthCredential).filter(AuthCredential.recovery_email == email).first()
        if account:
            recipient = account.recovery_email
            db.query(PasswordResetToken).filter(PasswordResetToken.account_id == account.id).delete()
            db.add(PasswordResetToken(
                token_hash=token_hash,
                account_id=account.id,
                expires_at=datetime.datetime.utcnow() + datetime.timedelta(minutes=60),
            ))
    if recipient:
        try:
            _send_recovery_email(recipient, reset_link, smtp_settings)
        except HTTPException:
            with SessionLocal.begin() as db:
                db.query(PasswordResetToken).filter(PasswordResetToken.token_hash == token_hash).delete()
            raise
    return {"message": "If that address is linked to an account, a password reset link has been sent."}


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest):
    token_hash = hashlib.sha256(payload.token.encode("utf-8")).hexdigest()
    now = datetime.datetime.utcnow()
    username = None
    with SessionLocal.begin() as db:
        reset_token = db.query(PasswordResetToken).filter(
            PasswordResetToken.token_hash == token_hash,
            PasswordResetToken.used_at.is_(None),
            PasswordResetToken.expires_at > now,
        ).first()
        if reset_token is None:
            raise HTTPException(status_code=400, detail="This reset link is invalid or expired. Request a new one.")
        account = db.query(AuthCredential).filter(AuthCredential.id == reset_token.account_id).first()
        if account is None:
            raise HTTPException(status_code=400, detail="This reset link is invalid or expired. Request a new one.")
        salt, digest = hash_password(payload.password)
        account.password_salt = salt
        account.password_hash = digest
        username = account.username
        db.query(PasswordResetToken).filter(PasswordResetToken.account_id == account.id).delete()
    for session_token, (_expires_at, session_username) in list(_sessions.items()):
        if session_username == username:
            _sessions.pop(session_token, None)
    return {"password_reset": True}


@router.post("/logout")
def logout(request: Request, response: Response):
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        _sessions.pop(token, None)
    response.delete_cookie(SESSION_COOKIE, path="/", httponly=True, samesite="strict")
    return {"authenticated": False}
