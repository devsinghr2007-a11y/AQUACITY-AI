from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
import logging
import os
import secrets
import smtplib
from sqlalchemy.orm import Session

from database.models import OtpVerification

logger = logging.getLogger("aquacity.otp")


def send_email_via_smtp(recipient_email: str, otp_code: str, purpose: str) -> tuple[bool, str]:
    """Send 6-digit OTP email via configured SMTP settings if present in environment."""
    host = os.getenv("SMTP_HOST", "").strip()
    user = os.getenv("SMTP_USER", "").strip()
    password = os.getenv("SMTP_PASSWORD", "").strip()
    port = int(os.getenv("SMTP_PORT", "587"))
    from_email = os.getenv("SMTP_FROM_EMAIL", user or "noreply@svce-aquacity.local").strip()
    use_tls = os.getenv("SMTP_USE_TLS", "true").lower() == "true"

    if not host or not user or not password:
        return False, "SMTP credentials not configured in .env; using local verification OTP preview."

    msg = EmailMessage()
    msg["Subject"] = f"SVCE AQUACITY AI — Your {purpose.title()} OTP Verification Code: {otp_code}"
    msg["From"] = from_email
    msg["To"] = recipient_email
    msg.set_content(
        f"Hello,\n\n"
        f"Your 6-digit OTP verification code for AQUACITY AI (SVCE Bengaluru) is: {otp_code}\n\n"
        f"This code expires in 10 minutes. Do not share it with anyone.\n"
    )

    try:
        if port == 465:
            with smtplib.SMTP_SSL(host, port, timeout=10) as server:
                server.login(user, password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(host, port, timeout=10) as server:
                if use_tls:
                    server.starttls()
                server.login(user, password)
                server.send_message(msg)
        return True, f"OTP email dispatched via {host}"
    except Exception as exc:
        logger.warning("SMTP send failed (%s); falling back to local demo OTP.", exc)
        return False, f"SMTP dispatch fallback ({exc.__class__.__name__})"


def issue_otp(db: Session, target: str, channel: str, purpose: str = "REGISTER") -> dict:
    clean_target = target.strip().lower() if channel == "EMAIL" else target.strip()
    otp_code = f"{secrets.randbelow(900000) + 100000}"
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)

    # Mark prior unverified OTPs for this target/channel superseded
    db.query(OtpVerification).filter(
        OtpVerification.target == clean_target,
        OtpVerification.channel == channel,
        OtpVerification.verified == False,  # noqa: E712
    ).delete()

    delivery_mode = "SIMULATED_LOCAL_OTP"
    status_note = "SMS gateway is running in software simulation mode."
    sent_real = False

    if channel == "EMAIL":
        sent_real, status_note = send_email_via_smtp(clean_target, otp_code, purpose)
        delivery_mode = "SMTP_EMAIL_SENT" if sent_real else "SIMULATED_LOCAL_OTP"

    record = OtpVerification(
        target=clean_target,
        channel=channel,
        otp_code=otp_code,
        purpose=purpose,
        delivery_mode=delivery_mode,
        expires_at=expires_at,
        verified=False,
    )
    db.add(record)
    db.commit()

    logger.info("OTP generated for %s (%s) via %s: %s", clean_target, channel, delivery_mode, otp_code if not sent_real else "***")
    return {
        "target": clean_target,
        "channel": channel,
        "delivery_mode": delivery_mode,
        "message": status_note,
        "expires_in_minutes": 10,
        "demo_otp_preview": None if sent_real else otp_code,
    }


def verify_otp_code(db: Session, target: str, channel: str, otp_code: str, consume: bool = True) -> bool:
    clean_target = target.strip().lower() if channel == "EMAIL" else target.strip()
    now = datetime.now(timezone.utc)
    rec = (
        db.query(OtpVerification)
        .filter(
            OtpVerification.target == clean_target,
            OtpVerification.channel == channel,
            OtpVerification.otp_code == otp_code.strip(),
        )
        .order_by(OtpVerification.created_at.desc())
        .first()
    )
    if not rec:
        return False
    exp = rec.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp < now:
        return False
    if consume:
        rec.verified = True
        db.commit()
    return True


def has_verified_otp(db: Session, target: str, channel: str) -> bool:
    clean_target = target.strip().lower() if channel == "EMAIL" else target.strip()
    now = datetime.now(timezone.utc)
    rec = (
        db.query(OtpVerification)
        .filter(
            OtpVerification.target == clean_target,
            OtpVerification.channel == channel,
            OtpVerification.verified == True,  # noqa: E712
        )
        .order_by(OtpVerification.created_at.desc())
        .first()
    )
    if not rec:
        return False
    exp = rec.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    return exp >= now - timedelta(minutes=30)
