from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
import logging
import os
from pathlib import Path
import re
import secrets
import smtplib

from dotenv import dotenv_values, load_dotenv
import httpx
from sqlalchemy.orm import Session

from database.models import OtpVerification

logger = logging.getLogger("aquacity.otp")
ROOT_DIR = Path(__file__).resolve().parent.parent.parent
ENV_PATH = ROOT_DIR / ".env"


def _reload_env() -> None:
    if os.getenv("AQUACITY_TESTING") == "1":
        return
    if ENV_PATH.exists():
        load_dotenv(ENV_PATH, override=True)


def _normalize_mobile_10(mobile: str) -> str:
    digits = re.sub(r"\D", "", mobile or "")
    if len(digits) > 10 and digits.startswith("91"):
        return digits[-10:]
    return digits[-10:] if len(digits) >= 10 else digits


def _normalize_e164(mobile: str) -> str:
    cleaned = re.sub(r"[^\d+]", "", (mobile or "").strip())
    if cleaned.startswith("+"):
        return cleaned
    digits = re.sub(r"\D", "", cleaned)
    if len(digits) == 10:
        return f"+91{digits}"
    return f"+{digits}" if digits else ""


def send_email_via_smtp(recipient_email: str, otp_code: str, purpose: str) -> tuple[bool, str]:
    """Send 6-digit OTP email via Gmail / SMTP server configured in .env."""
    _reload_env()
    user = os.getenv("SMTP_USER", "").strip()
    password = os.getenv("SMTP_PASSWORD", "").replace(" ", "").strip()
    from_raw = os.getenv("SMTP_FROM_EMAIL", "").strip()
    login_user = user if "@" in user else (from_raw if "@" in from_raw else user)
    host = os.getenv("SMTP_HOST", "").strip() or ("smtp.gmail.com" if login_user else "")
    port = int(os.getenv("SMTP_PORT", "587") or "587")
    from_email = (
        f"{user} <{login_user}>"
        if (user and "@" not in user and "@" in login_user)
        else (from_raw or login_user or "noreply@svce-aquacity.local")
    )
    use_tls = os.getenv("SMTP_USE_TLS", "true").lower() == "true"

    if not host or not login_user or not password:
        return (
            False,
            "Gmail/SMTP is not configured yet in .env. Set your Gmail App Password in /admin -> System Settings.",
        )

    msg = EmailMessage()
    msg["Subject"] = f"SVCE AQUACITY AI — Your {purpose.title()} OTP Code: {otp_code}"
    msg["From"] = from_email
    msg["To"] = recipient_email
    msg.set_content(
        f"Hello,\n\n"
        f"Your 6-digit verification OTP for AQUACITY AI (SVCE Bengaluru) is: {otp_code}\n\n"
        f"This code expires in 10 minutes. Please do not share it with anyone.\n"
    )
    msg.add_alternative(
        f"""
        <div style="font-family:Inter,Arial,sans-serif;padding:20px;background:#0f172a;color:#e2e8f0;border-radius:12px;">
          <h2 style="margin:0 0 8px;color:#38bdf8;">AQUACITY AI — SVCE Bengaluru</h2>
          <p style="margin:0 0 16px;font-size:14px;">Use this one-time password to verify your {purpose.lower()} request:</p>
          <div style="display:inline-block;padding:12px 24px;font-size:26px;font-weight:700;letter-spacing:6px;background:#1e293b;color:#34d399;border-radius:8px;border:1px solid #334155;">
            {otp_code}
          </div>
          <p style="margin:16px 0 0;font-size:12px;color:#94a3b8;">Expires in 10 minutes. Ignore if you did not request this.</p>
        </div>
        """,
        subtype="html",
    )

    try:
        if port == 465:
            with smtplib.SMTP_SSL(host, port, timeout=12) as server:
                server.login(login_user, password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(host, port, timeout=12) as server:
                if use_tls:
                    server.starttls()
                server.login(login_user, password)
                server.send_message(msg)
        return True, f"6-digit OTP email sent directly to {recipient_email}"
    except Exception as exc:
        logger.warning("SMTP send failed (%s): %s", exc.__class__.__name__, exc)
        return False, f"Gmail SMTP error ({exc.__class__.__name__}: check App Password & TLS settings)."


def send_sms_via_gateway(recipient_mobile: str, otp_code: str, purpose: str) -> tuple[bool, str, str]:
    """Send 6-digit OTP SMS via Twilio or Fast2SMS if configured in .env."""
    _reload_env()
    twilio_sid = os.getenv("TWILIO_ACCOUNT_SID", "").strip()
    twilio_token = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
    twilio_from = os.getenv("TWILIO_FROM_NUMBER", "").strip()
    fast2sms_key = os.getenv("FAST2SMS_API_KEY", "").strip()

    body_text = f"SVCE AQUACITY AI: Your {purpose.title()} OTP verification code is {otp_code}. Valid for 10 mins."

    if twilio_sid and twilio_token and twilio_from:
        e164 = _normalize_e164(recipient_mobile)
        payload = {"To": e164, "Body": body_text}
        if twilio_from.startswith("MG"):
            payload["MessagingServiceSid"] = twilio_from
        else:
            payload["From"] = _normalize_e164(twilio_from)
        try:
            resp = httpx.post(
                f"https://api.twilio.com/2010-04-01/Accounts/{twilio_sid}/Messages.json",
                auth=(twilio_sid, twilio_token),
                data=payload,
                timeout=10.0,
            )
            if 200 <= resp.status_code < 300:
                return True, f"OTP SMS sent directly to {e164} via Twilio.", "TWILIO_SMS_SENT"
            err_msg = f"HTTP {resp.status_code}"
            try:
                err_data = resp.json()
                err_msg = f"{err_data.get('message', err_msg)} (Code {err_data.get('code', '')})"
            except Exception:
                pass
            return False, f"Twilio SMS rejected: {err_msg}", "SIMULATED_LOCAL_OTP"
        except Exception as exc:
            logger.warning("Twilio SMS error: %s", exc)
            return False, f"Twilio SMS connection error ({exc.__class__.__name__}).", "SIMULATED_LOCAL_OTP"

    if fast2sms_key:
        num10 = _normalize_mobile_10(recipient_mobile)
        try:
            resp = httpx.post(
                "https://www.fast2sms.com/dev/bulkV2",
                headers={"authorization": fast2sms_key, "Content-Type": "application/json"},
                json={"route": "q", "message": body_text, "language": "english", "numbers": num10},
                timeout=10.0,
            )
            data = resp.json() if resp.content else {}
            if resp.status_code == 200 and data.get("return") is True:
                return True, f"OTP SMS sent directly to {recipient_mobile} via Fast2SMS.", "FAST2SMS_SENT"
            return False, f"Fast2SMS error: {data.get('message', f'HTTP {resp.status_code}')}", "SIMULATED_LOCAL_OTP"
        except Exception as exc:
            logger.warning("Fast2SMS error: %s", exc)
            return False, f"Fast2SMS connection error ({exc.__class__.__name__}).", "SIMULATED_LOCAL_OTP"

    return (
        False,
        "SMS Gateway not configured yet in .env. Add Twilio or Fast2SMS API key in /admin -> System Settings.",
        "SIMULATED_LOCAL_OTP",
    )


def issue_otp(db: Session, target: str, channel: str, purpose: str = "REGISTER") -> dict:
    _reload_env()
    clean_target = target.strip().lower() if channel == "EMAIL" else target.strip()
    otp_code = f"{secrets.randbelow(900000) + 100000}"
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)

    db.query(OtpVerification).filter(
        OtpVerification.target == clean_target,
        OtpVerification.channel == channel,
        OtpVerification.verified == False,  # noqa: E712
    ).delete()

    strict_live = os.getenv("OTP_STRICT_LIVE", "false").lower() == "true"

    if channel == "EMAIL":
        sent_real, status_note = send_email_via_smtp(clean_target, otp_code, purpose)
        delivery_mode = "SMTP_EMAIL_SENT" if sent_real else "SIMULATED_LOCAL_OTP"
    else:
        sent_real, status_note, delivery_mode = send_sms_via_gateway(clean_target, otp_code, purpose)

    if not sent_real and strict_live:
        from fastapi import HTTPException
        raise HTTPException(status_code=503, detail=status_note)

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

    logger.info(
        "OTP issued for %s (%s) delivery=%s",
        clean_target,
        channel,
        delivery_mode,
    )
    return {
        "target": clean_target,
        "channel": channel,
        "delivery_mode": delivery_mode,
        "sent_externally": sent_real,
        "message": status_note,
        "expires_in_minutes": 10,
        "demo_otp_preview": None if sent_real else otp_code,
    }


def get_otp_gateway_status() -> dict:
    _reload_env()
    smtp_user = os.getenv("SMTP_USER", "").strip()
    smtp_pass = os.getenv("SMTP_PASSWORD", "").strip()
    smtp_host = os.getenv("SMTP_HOST", "").strip() or ("smtp.gmail.com" if smtp_user else "")
    twilio_sid = os.getenv("TWILIO_ACCOUNT_SID", "").strip()
    twilio_token = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
    twilio_from = os.getenv("TWILIO_FROM_NUMBER", "").strip()
    fast2sms_key = os.getenv("FAST2SMS_API_KEY", "").strip()
    strict_live = os.getenv("OTP_STRICT_LIVE", "false").lower() == "true"

    sms_provider = "TWILIO" if (twilio_sid and twilio_token and twilio_from) else ("FAST2SMS" if fast2sms_key else "NONE")
    return {
        "email_configured": bool(smtp_host and smtp_user and smtp_pass),
        "smtp_host": smtp_host or "smtp.gmail.com",
        "smtp_port": int(os.getenv("SMTP_PORT", "587") or "587"),
        "smtp_user": smtp_user,
        "sms_configured": sms_provider != "NONE",
        "sms_provider": sms_provider,
        "twilio_from_number": twilio_from,
        "strict_live": strict_live,
    }


def save_otp_gateway_config(updates: dict[str, str]) -> dict:
    """Persist Gmail SMTP & SMS gateway credentials cleanly into local .env (gitignored)."""
    existing: dict[str, str] = {}
    if ENV_PATH.exists():
        raw_vals = dotenv_values(ENV_PATH)
        existing = {k: str(v) for k, v in raw_vals.items() if k and v is not None}

    for k, v in updates.items():
        if v is not None and str(v).strip() != "":
            existing[k] = str(v).strip()
            os.environ[k] = str(v).strip()
        elif k == "OTP_STRICT_LIVE":
            existing[k] = str(v).lower()
            os.environ[k] = str(v).lower()

    lines = [f"{k}={v}" for k, v in existing.items()]
    ENV_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")
    _reload_env()
    return get_otp_gateway_status()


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
