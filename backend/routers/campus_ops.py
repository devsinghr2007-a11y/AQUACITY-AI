from datetime import datetime, timedelta, timezone
import hashlib
import hmac
from io import BytesIO
import json
import os
from fastapi import APIRouter, Depends, Header, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy.orm import Session

from backend.services.otp_service import (
    get_otp_gateway_status,
    has_verified_otp,
    issue_otp,
    save_otp_gateway_config,
    verify_otp_code,
)
from database.models import (
    Alert,
    AppUser,
    CampusProfile,
    CitizenComplaint,
    GreenChampion,
    LoginSessionLog,
    Prediction,
    WasteBin,
    WasteCollectionLog,
    WaterTank,
)
from database.seed import _hash_pw
from database.session import get_db

router = APIRouter(prefix="/api", tags=["Campus Operations, Sustainability, Finance & Auth"])

AUTH_SECRET = os.getenv("AQUACITY_AUTH_SECRET", "svce-aquacity-demo-secret-key")
DEMO_USERS = {
    "admin@svce.edu.in": {"password": "admin123", "role": "ADMIN", "name": "SVCE Chief Facilities Admin", "department": "Facilities & Infrastructure", "work_type": "NONE", "occupation_type": "FACILITIES_ADMIN"},
    "staff@svce.edu.in": {"password": "staff123", "role": "STAFF", "name": "Dr. Kavitha S (Dept. of CSE)", "department": "CSE", "work_type": "NONE", "occupation_type": "FACULTY_STAFF"},
    "student@svce.edu.in": {"password": "student123", "role": "STUDENT", "name": "Aarav Mehta (1VE23CS004)", "department": "CSE", "work_type": "NONE", "occupation_type": "STUDENT"},
}


class LoginRequest(BaseModel):
    email: str
    password: str
    portal_origin: str = "CAMPUS_PORTAL"


class OtpSendRequest(BaseModel):
    target: str = Field(min_length=4, max_length=160)
    channel: str = Field(pattern="^(EMAIL|MOBILE)$")
    purpose: str = Field(default="REGISTER", pattern="^(REGISTER|LOGIN)$")


class OtpVerifyRequest(BaseModel):
    target: str = Field(min_length=4, max_length=160)
    channel: str = Field(pattern="^(EMAIL|MOBILE)$")
    otp_code: str = Field(min_length=4, max_length=12)


class WorkerRegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    work_type: str = Field(pattern="^(GARBAGE_TAKER|PLUMBER_REPAIR|CLEANING_SANITATION|CAMPUS_MAINTENANCE)$")
    mobile_number: str = Field(min_length=8, max_length=24)
    email: str = Field(min_length=5, max_length=160)
    password: str = Field(min_length=4, max_length=80)
    department: str = Field(default="Campus Operations", max_length=80)
    email_otp: str = ""
    mobile_otp: str = ""


class StaffRegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    department: str = Field(default="CSE", max_length=80)
    occupation_type: str = Field(default="FACULTY_STAFF", pattern="^(FACULTY_STAFF|LAB_COORDINATOR|HOD_COORDINATOR|EXAM_CELL_STAFF)$")
    mobile_number: str = Field(min_length=8, max_length=24)
    email: str = Field(min_length=5, max_length=160)
    password: str = Field(min_length=4, max_length=80)
    email_otp: str = ""
    mobile_otp: str = ""


class StudentRegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    department: str = Field(default="CSE", max_length=80)
    mobile_number: str = Field(min_length=8, max_length=24)
    email: str = Field(min_length=5, max_length=160)
    password: str = Field(min_length=4, max_length=80)
    email_otp: str = ""
    mobile_otp: str = ""


class FinanceCalcRequest(BaseModel):
    water_cost_per_1000l_inr: float = Field(default=68.0, ge=1.0, le=1000.0)
    collection_cost_per_trip_inr: float = Field(default=420.0, ge=10.0, le=10000.0)
    trips_per_week: int = Field(default=14, ge=1, le=100)
    proposed_upgrade_cost_inr: float = Field(default=185000.0, ge=1000.0, le=10000000.0)


class ChampionAwardRequest(BaseModel):
    usn: str
    student_name: str
    department: str
    activity_type: str = Field(pattern="^(WATER_SAVING|WASTE_SEGREGATION|VERIFIED_REPORT|RAINWATER_DRIVE|FALSE_REPORT_PENALTY)$")
    points: int = Field(default=25, ge=1, le=200)


class CampusCreateRequest(BaseModel):
    id: str = Field(min_length=3, max_length=32)
    name: str = Field(min_length=4, max_length=160)
    city: str = Field(min_length=2, max_length=80)
    students_count: int = Field(default=2400, ge=100, le=50000)
    roof_area_m2: float = Field(default=3800.0, ge=100.0, le=100000.0)
    water_capacity_liters: float = Field(default=140000.0, ge=5000.0, le=2000000.0)


def _sign_token(email: str, role: str, name: str, work_type: str = "NONE") -> str:
    payload = f"{email}|{role}|{name}|{work_type}"
    sig = hmac.new(AUTH_SECRET.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()[:24]
    return f"{payload}|{sig}"


def _verify_token(token: str) -> dict | None:
    parts = token.split("|")
    if len(parts) == 5:
        email, role, name, work_type, sig = parts
        payload = f"{email}|{role}|{name}|{work_type}"
    elif len(parts) == 4:
        email, role, name, sig = parts
        work_type = "NONE"
        payload = f"{email}|{role}|{name}"
    else:
        return None
    expected = hmac.new(AUTH_SECRET.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()[:24]
    if hmac.compare_digest(sig, expected):
        return {"email": email, "role": role, "name": name, "work_type": work_type}
    return None


@router.post("/auth/send-otp", response_model=dict)
def send_auth_otp(payload: OtpSendRequest, db: Session = Depends(get_db)):
    return issue_otp(db, target=payload.target, channel=payload.channel, purpose=payload.purpose)


@router.post("/auth/verify-otp", response_model=dict)
def verify_auth_otp(payload: OtpVerifyRequest, db: Session = Depends(get_db)):
    ok = verify_otp_code(db, target=payload.target, channel=payload.channel, otp_code=payload.otp_code, consume=True)
    if not ok:
        raise HTTPException(status_code=400, detail=f"Invalid or expired {payload.channel.lower()} OTP code.")
    return {"verified": True, "target": payload.target.strip(), "channel": payload.channel}


def _ensure_email_and_mobile_verified(db: Session, email: str, mobile: str, email_otp: str, mobile_otp: str) -> None:
    email_ok = has_verified_otp(db, email, "EMAIL")
    if not email_ok and email_otp:
        email_ok = verify_otp_code(db, email, "EMAIL", email_otp, consume=True)
    if not email_ok:
        raise HTTPException(status_code=400, detail="Email OTP verification required. Request & enter your Email OTP first.")

    mobile_ok = has_verified_otp(db, mobile, "MOBILE")
    if not mobile_ok and mobile_otp:
        mobile_ok = verify_otp_code(db, mobile, "MOBILE", mobile_otp, consume=True)
    if not mobile_ok:
        raise HTTPException(status_code=400, detail="Mobile number OTP verification required. Request & enter your Mobile OTP first.")


@router.post("/auth/register-worker", response_model=dict)
def register_worker(payload: WorkerRegisterRequest, db: Session = Depends(get_db)):
    clean_email = payload.email.strip().lower()
    clean_mobile = payload.mobile_number.strip()
    if db.query(AppUser).filter(AppUser.email == clean_email).first():
        raise HTTPException(status_code=409, detail="An account with this email already exists. Please sign in.")

    _ensure_email_and_mobile_verified(db, clean_email, clean_mobile, payload.email_otp, payload.mobile_otp)

    user = AppUser(
        email=clean_email,
        full_name=payload.full_name.strip(),
        role="WORKER",
        work_type=payload.work_type,
        occupation_type=payload.work_type,
        mobile_number=clean_mobile,
        department=payload.department,
        password_hash=_hash_pw(payload.password),
        email_verified=True,
        mobile_verified=True,
        admin_approved=True,
    )
    db.add(user)
    db.add(
        LoginSessionLog(
            user_email=clean_email,
            full_name=user.full_name,
            role=user.role,
            occupation_type=user.occupation_type,
            department=user.department,
            mobile_number=user.mobile_number,
            portal_origin="CAMPUS_PORTAL",
        )
    )
    db.commit()
    db.refresh(user)
    token = _sign_token(user.email, user.role, user.full_name, user.work_type)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "email": user.email,
            "role": user.role,
            "work_type": user.work_type,
            "occupation_type": user.occupation_type,
            "name": user.full_name,
            "mobile_number": user.mobile_number,
            "department": user.department,
            "email_verified": user.email_verified,
            "mobile_verified": user.mobile_verified,
        },
    }


@router.post("/auth/register-staff", response_model=dict)
def register_staff(payload: StaffRegisterRequest, db: Session = Depends(get_db)):
    clean_email = payload.email.strip().lower()
    clean_mobile = payload.mobile_number.strip()
    if db.query(AppUser).filter(AppUser.email == clean_email).first():
        raise HTTPException(status_code=409, detail="An account with this email already exists. Please sign in.")

    _ensure_email_and_mobile_verified(db, clean_email, clean_mobile, payload.email_otp, payload.mobile_otp)

    user = AppUser(
        email=clean_email,
        full_name=payload.full_name.strip(),
        role="STAFF",
        work_type="NONE",
        occupation_type=payload.occupation_type,
        mobile_number=clean_mobile,
        department=payload.department,
        password_hash=_hash_pw(payload.password),
        email_verified=True,
        mobile_verified=True,
        admin_approved=True,
    )
    db.add(user)
    db.add(
        LoginSessionLog(
            user_email=clean_email,
            full_name=user.full_name,
            role="STAFF",
            occupation_type=user.occupation_type,
            department=user.department,
            mobile_number=user.mobile_number,
            portal_origin="CAMPUS_PORTAL",
        )
    )
    db.commit()
    db.refresh(user)
    token = _sign_token(user.email, user.role, user.full_name, "NONE")
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "email": user.email,
            "role": user.role,
            "work_type": "NONE",
            "occupation_type": user.occupation_type,
            "name": user.full_name,
            "mobile_number": user.mobile_number,
            "department": user.department,
            "email_verified": user.email_verified,
            "mobile_verified": user.mobile_verified,
        },
    }


@router.post("/auth/register-student", response_model=dict)
def register_student(payload: StudentRegisterRequest, db: Session = Depends(get_db)):
    clean_email = payload.email.strip().lower()
    clean_mobile = payload.mobile_number.strip()
    if db.query(AppUser).filter(AppUser.email == clean_email).first():
        raise HTTPException(status_code=409, detail="An account with this email already exists. Please sign in.")

    _ensure_email_and_mobile_verified(db, clean_email, clean_mobile, payload.email_otp, payload.mobile_otp)

    user = AppUser(
        email=clean_email,
        full_name=payload.full_name.strip(),
        role="STUDENT",
        work_type="NONE",
        occupation_type="STUDENT",
        mobile_number=clean_mobile,
        department=payload.department,
        password_hash=_hash_pw(payload.password),
        email_verified=True,
        mobile_verified=True,
        admin_approved=True,
    )
    db.add(user)
    db.add(
        LoginSessionLog(
            user_email=clean_email,
            full_name=user.full_name,
            role="STUDENT",
            occupation_type="STUDENT",
            department=user.department,
            mobile_number=user.mobile_number,
            portal_origin="CAMPUS_PORTAL",
        )
    )
    db.commit()
    db.refresh(user)
    token = _sign_token(user.email, user.role, user.full_name, "NONE")
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "email": user.email,
            "role": user.role,
            "work_type": "NONE",
            "occupation_type": "STUDENT",
            "name": user.full_name,
            "mobile_number": user.mobile_number,
            "department": user.department,
            "email_verified": user.email_verified,
            "mobile_verified": user.mobile_verified,
        },
    }


@router.post("/auth/login", response_model=dict)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    clean_email = payload.email.strip().lower()
    db_user = db.query(AppUser).filter(AppUser.email == clean_email).first()
    if db_user:
        if db_user.password_hash != _hash_pw(payload.password):
            raise HTTPException(status_code=401, detail="Invalid campus credentials.")
        occ = db_user.occupation_type or (db_user.work_type if db_user.role == "WORKER" else db_user.role)
        db.add(
            LoginSessionLog(
                user_email=db_user.email,
                full_name=db_user.full_name,
                role=db_user.role,
                occupation_type=occ,
                department=db_user.department,
                mobile_number=db_user.mobile_number,
                portal_origin=payload.portal_origin,
            )
        )
        db.commit()
        token = _sign_token(db_user.email, db_user.role, db_user.full_name, db_user.work_type)
        return {
            "access_token": token,
            "token_type": "bearer",
            "user": {
                "email": db_user.email,
                "role": db_user.role,
                "work_type": db_user.work_type,
                "occupation_type": occ,
                "name": db_user.full_name,
                "mobile_number": db_user.mobile_number,
                "department": db_user.department,
                "email_verified": db_user.email_verified,
                "mobile_verified": db_user.mobile_verified,
            },
        }

    user = DEMO_USERS.get(clean_email)
    if not user or user["password"] != payload.password:
        raise HTTPException(status_code=401, detail="Invalid campus credentials.")
    occ = user.get("occupation_type", user["role"])
    db.add(
        LoginSessionLog(
            user_email=clean_email,
            full_name=user["name"],
            role=user["role"],
            occupation_type=occ,
            department=user["department"],
            mobile_number="",
            portal_origin=payload.portal_origin,
        )
    )
    db.commit()
    token = _sign_token(clean_email, user["role"], user["name"], user.get("work_type", "NONE"))
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "email": clean_email,
            "role": user["role"],
            "work_type": user.get("work_type", "NONE"),
            "occupation_type": occ,
            "name": user["name"],
            "department": user["department"],
            "email_verified": True,
            "mobile_verified": True,
        },
    }


@router.get("/admin/login-stats", response_model=dict)
def get_admin_login_stats(db: Session = Depends(get_db)):
    logs = db.query(LoginSessionLog).order_by(LoginSessionLog.logged_in_at.desc()).limit(100).all()
    users = db.query(AppUser).order_by(AppUser.created_at.desc()).all()

    occ_counts: dict[str, int] = {}
    role_counts: dict[str, int] = {}
    unique_emails: set[str] = set()
    for l in logs:
        unique_emails.add(l.user_email)
        occ_counts[l.occupation_type] = occ_counts.get(l.occupation_type, 0) + 1
        role_counts[l.role] = role_counts.get(l.role, 0) + 1

    registered_by_occ: dict[str, int] = {}
    for u in users:
        occ = u.occupation_type or (u.work_type if u.role == "WORKER" else u.role)
        registered_by_occ[occ] = registered_by_occ.get(occ, 0) + 1

    return {
        "total_logins": len(logs),
        "unique_users_logged_in": len(unique_emails),
        "total_registered_accounts": len(users),
        "occupation_breakdown": [
            {"occupation": k, "label": k.replace("_", " ").title(), "login_count": v}
            for k, v in sorted(occ_counts.items(), key=lambda x: x[1], reverse=True)
        ],
        "role_breakdown": [
            {"role": k, "count": v}
            for k, v in sorted(role_counts.items(), key=lambda x: x[1], reverse=True)
        ],
        "registered_by_occupation": [
            {"occupation": k, "label": k.replace("_", " ").title(), "accounts": v}
            for k, v in sorted(registered_by_occ.items(), key=lambda x: x[1], reverse=True)
        ],
        "recent_sessions": [
            {
                "id": l.id,
                "user_email": l.user_email,
                "full_name": l.full_name,
                "role": l.role,
                "occupation_type": l.occupation_type,
                "occupation_label": l.occupation_type.replace("_", " ").title(),
                "department": l.department,
                "mobile_number": l.mobile_number,
                "portal_origin": l.portal_origin,
                "logged_in_at": l.logged_in_at.isoformat(),
            }
            for l in logs[:25]
        ],
    }


class OtpGatewayConfigRequest(BaseModel):
    smtp_host: str = "smtp.gmail.com"
    smtp_port: str = "587"
    smtp_user: str = ""
    smtp_password: str = ""
    fast2sms_api_key: str = ""
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_from_number: str = ""
    otp_strict_live: bool = False


@router.get("/admin/otp-config", response_model=dict)
def read_otp_gateway_config():
    return get_otp_gateway_status()


@router.post("/admin/otp-config", response_model=dict)
def update_otp_gateway_config(payload: OtpGatewayConfigRequest):
    updates = {
        "SMTP_HOST": payload.smtp_host,
        "SMTP_PORT": payload.smtp_port,
        "SMTP_USER": payload.smtp_user,
        "SMTP_PASSWORD": payload.smtp_password,
        "SMTP_FROM_EMAIL": payload.smtp_user,
        "SMTP_USE_TLS": "true",
        "FAST2SMS_API_KEY": payload.fast2sms_api_key,
        "TWILIO_ACCOUNT_SID": payload.twilio_account_sid,
        "TWILIO_AUTH_TOKEN": payload.twilio_auth_token,
        "TWILIO_FROM_NUMBER": payload.twilio_from_number,
        "OTP_STRICT_LIVE": "true" if payload.otp_strict_live else "false",
    }
    return save_otp_gateway_config(updates)


@router.get("/auth/me", response_model=dict)
def get_me(authorization: str | None = Header(default=None)):
    if not authorization or not authorization.startswith("Bearer "):
        return {"authenticated": False, "role": "GUEST", "name": "Guest Viewer"}
    parsed = _verify_token(authorization.removeprefix("Bearer ").strip())
    if not parsed:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    return {"authenticated": True, **parsed}


@router.get("/emergency/incidents", response_model=dict)
def get_emergency_campus_map(db: Session = Depends(get_db)):
    tanks = db.query(WaterTank).all()
    bins = db.query(WasteBin).all()
    alerts = db.query(Alert).order_by(Alert.created_at.desc()).limit(20).all()
    complaints = db.query(CitizenComplaint).order_by(CitizenComplaint.created_at.desc()).limit(15).all()

    markers = []
    for t in tanks:
        pct = round((t.current_volume_liters / max(1.0, t.capacity_liters)) * 100.0, 1)
        color = "red" if (pct <= 22 or not t.supply_active or t.is_overflowing) else ("orange" if t.is_leaking else "blue")
        markers.append(
            {
                "id": t.id,
                "name": t.name,
                "kind": "WATER",
                "x": t.x,
                "z": t.z,
                "status_color": color,
                "summary": f"{pct}% ({t.current_volume_liters:,.0f} L)" + (f" · SUSPECTED LEAK {t.leakage_rate_lpm} L/m" if t.is_leaking else ""),
                "nearby_buildings": [t.zone],
                "team": "SVCE Plumbing Rapid Response Team",
            }
        )
    for b in bins:
        color = "red" if (b.is_overflowing or b.fill_percentage >= 95) else ("orange" if b.fill_percentage >= 75 else "green")
        markers.append(
            {
                "id": b.id,
                "name": b.name,
                "kind": "WASTE",
                "x": b.x,
                "z": b.z,
                "status_color": color,
                "summary": f"{b.fill_percentage}% ({b.waste_type}) · {b.suggested_priority}",
                "nearby_buildings": [b.location_label],
                "team": "SVCE EV Sanitation Crew",
            }
        )

    timeline = [
        {
            "id": f"AL-{a.id}",
            "title": a.title,
            "description": a.description,
            "severity": a.severity,
            "category": a.category,
            "entity_id": a.entity_id,
            "status": a.status,
            "team": "SVCE Plumbing Rapid Response" if a.category == "WATER" else "SVCE EV Sanitation Crew",
            "data_source": a.data_source,
            "timestamp": a.created_at.isoformat(),
        }
        for a in alerts
    ]
    for c in complaints[:6]:
        timeline.append(
            {
                "id": c.tracking_code,
                "title": f"Campus Report: {c.category.replace('_', ' ')} ({c.priority})",
                "description": f"{c.location_text} — {c.description}",
                "severity": "CRITICAL" if c.priority == "CRITICAL" else "WARNING",
                "category": "COMPLAINT",
                "entity_id": c.tracking_code,
                "status": c.status,
                "team": c.assigned_team or "SVCE Facilities Desk",
                "data_source": c.data_source,
                "timestamp": c.created_at.isoformat(),
            }
        )
    timeline.sort(key=lambda item: item["timestamp"], reverse=True)

    return {
        "markers": markers,
        "timeline": timeline[:20],
        "summary": {
            "critical_nodes": sum(1 for m in markers if m["status_color"] == "red"),
            "warning_nodes": sum(1 for m in markers if m["status_color"] == "orange"),
            "healthy_nodes": sum(1 for m in markers if m["status_color"] in ("green", "blue")),
        },
    }


def _compute_sustainability_metrics(db: Session) -> dict:
    tanks = db.query(WaterTank).all()
    bins = db.query(WasteBin).all()
    complaints = db.query(CitizenComplaint).all()
    logs = db.query(WasteCollectionLog).all()

    total_cap = sum(t.capacity_liters for t in tanks)
    total_vol = sum(t.current_volume_liters for t in tanks)
    total_leak = sum(t.leakage_rate_lpm for t in tanks if t.is_leaking)
    leaking_cnt = sum(1 for t in tanks if t.is_leaking)
    overflow_bins = sum(1 for b in bins if b.is_overflowing or b.fill_percentage >= 95.0)
    recyclable_bins = [b for b in bins if b.waste_type in ("DRY", "RECYCLABLE")]
    resolved_complaints = sum(1 for c in complaints if c.status in ("RESOLVED", "VERIFIED"))

    water_eff = round(min(100.0, max(30.0, (total_vol / max(1.0, total_cap)) * 115.0)), 1)
    waste_mgmt = round(max(25.0, 96.0 - overflow_bins * 16.0 - (sum(b.fill_percentage for b in bins) / max(1, len(bins))) * 0.25), 1)
    recycling = round(min(100.0, 55.0 + (len(recyclable_bins) / max(1, len(bins))) * 45.0 + min(15.0, len(logs) * 1.5)), 1)
    leakage_prev = round(max(20.0, 98.0 - leaking_cnt * 18.0 - total_leak * 0.45), 1)
    rainwater_harv = 84.0  # Based on SVCE 5,400 m2 solar/roof catchment + TANK-03 rainwater tank
    complaint_res = round((resolved_complaints / max(1, len(complaints))) * 100.0, 1)

    overall = round(
        water_eff * 0.22
        + waste_mgmt * 0.18
        + recycling * 0.16
        + leakage_prev * 0.18
        + rainwater_harv * 0.14
        + complaint_res * 0.12,
        1,
    )

    return {
        "overall_score": overall,
        "categories": [
            {
                "name": "Water Efficiency",
                "score": water_eff,
                "weight_pct": 22,
                "formula": "min(100, (Current Reserve / Total Capacity) x 115)",
                "detail": f"{total_vol:,.0f} / {total_cap:,.0f} L across {len(tanks)} tanks",
            },
            {
                "name": "Waste Management",
                "score": waste_mgmt,
                "weight_pct": 18,
                "formula": "96 - (Overflowing Bins x 16) - (Avg Fill % x 0.25)",
                "detail": f"{overflow_bins} overflowing bin(s) across {len(bins)} pods",
            },
            {
                "name": "Recycling",
                "score": recycling,
                "weight_pct": 16,
                "formula": "55 + (Segregated Dry/Recyclable Ratio x 45) + Collection Bonus",
                "detail": f"{len(recyclable_bins)} segregated recyclable/dry pods active",
            },
            {
                "name": "Leakage Prevention",
                "score": leakage_prev,
                "weight_pct": 18,
                "formula": "98 - (Leaking Tanks x 18) - (Total Leak L/min x 0.45)",
                "detail": f"{leaking_cnt} suspected leak(s) ({total_leak:.1f} L/min)",
            },
            {
                "name": "Rainwater Harvesting",
                "score": rainwater_harv,
                "weight_pct": 14,
                "formula": "5,400 m2 SVCE roof catchment linked to TANK-03 rainwater storage",
                "detail": "Active rooftop solar/rainwater catchment infrastructure",
            },
            {
                "name": "Complaint Resolution",
                "score": complaint_res,
                "weight_pct": 12,
                "formula": "(Verified + Resolved Complaints / Total Complaints) x 100",
                "detail": f"{resolved_complaints} of {len(complaints)} reports verified/resolved",
            },
        ],
    }


@router.get("/sustainability/breakdown", response_model=dict)
def get_sustainability_breakdown(db: Session = Depends(get_db)):
    metrics = _compute_sustainability_metrics(db)
    champions = db.query(GreenChampion).all()
    dept_points: dict[str, int] = {}
    for ch in champions:
        dept_points[ch.department] = dept_points.get(ch.department, 0) + ch.green_points

    departments = [
        {"department": "CSE", "score": round(min(98.0, 74.0 + dept_points.get("CSE", 0) * 0.03), 1), "green_points": dept_points.get("CSE", 0)},
        {"department": "ECE", "score": round(min(98.0, 72.0 + dept_points.get("ECE", 0) * 0.03), 1), "green_points": dept_points.get("ECE", 0)},
        {"department": "Civil", "score": round(min(98.0, 75.0 + dept_points.get("Civil", 0) * 0.03), 1), "green_points": dept_points.get("Civil", 0)},
        {"department": "CSE (AI)", "score": round(min(98.0, 73.0 + dept_points.get("CSE (AI)", 0) * 0.03), 1), "green_points": dept_points.get("CSE (AI)", 0)},
        {"department": "ISE", "score": round(min(98.0, 70.0 + dept_points.get("ISE", 0) * 0.03), 1), "green_points": dept_points.get("ISE", 0)},
    ]

    history = [
        {"period": "Week -4", "score": round(max(40.0, metrics["overall_score"] - 6.8), 1)},
        {"period": "Week -3", "score": round(max(40.0, metrics["overall_score"] - 4.5), 1)},
        {"period": "Week -2", "score": round(max(40.0, metrics["overall_score"] - 2.1), 1)},
        {"period": "Week -1", "score": round(max(40.0, metrics["overall_score"] - 0.9), 1)},
        {"period": "Current", "score": metrics["overall_score"]},
    ]

    recommendations = [
        "Seal suspected leakage on TANK-04 Courtyard Underground Sump to recover +14 pts in Leakage Prevention.",
        "Dispatch EV pickup to Amphitheatre Wet Waste Hub (BIN-03) to eliminate overflow penalty.",
        "Expand rainwater capture from East & North Wing roofs into TANK-03 during monsoon events.",
    ]

    return {
        **metrics,
        "history": history,
        "departments": sorted(departments, key=lambda d: d["score"], reverse=True),
        "recommendations": recommendations,
        "data_source": "DERIVED_FROM_SIMULATED_AND_VERIFIED_METRICS",
    }


@router.post("/finance/calculate", response_model=dict)
def calculate_financials(payload: FinanceCalcRequest, db: Session = Depends(get_db)):
    tanks = db.query(WaterTank).all()
    leak_lpm = sum(t.leakage_rate_lpm for t in tanks if t.is_leaking)
    daily_leak_liters = leak_lpm * 1440.0
    monthly_water_wastage_cost = round((daily_leak_liters * 30.0 / 1000.0) * payload.water_cost_per_1000l_inr, 2)

    monthly_waste_collection_cost = round(payload.trips_per_week * 4.33 * payload.collection_cost_per_trip_inr, 2)
    route_opt_savings_monthly = round(monthly_waste_collection_cost * 0.216, 2)  # 21.6% OR-Tools route optimization saving
    rainwater_savings_monthly = round(((5400.0 * 42.0 * 0.82 * 4) / 1000.0) * payload.water_cost_per_1000l_inr, 2)

    total_monthly_savings = round(monthly_water_wastage_cost + route_opt_savings_monthly + rainwater_savings_monthly, 2)
    annual_savings = round(total_monthly_savings * 12.0, 2)
    roi_pct = round((annual_savings / max(1.0, payload.proposed_upgrade_cost_inr)) * 100.0, 1)
    payback_months = round(payload.proposed_upgrade_cost_inr / max(1.0, total_monthly_savings), 1)

    return {
        "assumptions": payload.model_dump(),
        "daily_suspected_leak_liters": round(daily_leak_liters, 0),
        "monthly_water_wastage_cost_inr": monthly_water_wastage_cost,
        "monthly_waste_collection_cost_inr": monthly_waste_collection_cost,
        "monthly_route_optimization_savings_inr": route_opt_savings_monthly,
        "monthly_rainwater_savings_inr": rainwater_savings_monthly,
        "potential_monthly_savings_inr": total_monthly_savings,
        "estimated_annual_savings_inr": annual_savings,
        "roi_pct": roi_pct,
        "payback_months": payback_months,
        "disclaimer": "Estimated financial projections derived from configurable cost rates and simulated telemetry.",
    }


@router.get("/champions", response_model=dict)
def list_green_champions(db: Session = Depends(get_db)):
    rows = db.query(GreenChampion).order_by(GreenChampion.green_points.desc()).all()
    dept_totals: dict[str, int] = {}
    profiles = []
    for r in rows:
        dept_totals[r.department] = dept_totals.get(r.department, 0) + r.green_points
        profiles.append(
            {
                "id": r.id,
                "student_name": r.student_name,
                "usn": r.usn,
                "department": r.department,
                "green_points": r.green_points,
                "badges": json.loads(r.badges_json or "[]"),
                "valid_reports_count": r.valid_reports_count,
                "false_reports_count": r.false_reports_count,
                "water_saved_liters": r.water_saved_liters,
                "waste_sorted_kg": r.waste_sorted_kg,
            }
        )

    dept_board = sorted(
        [{"department": d, "total_points": pts} for d, pts in dept_totals.items()],
        key=lambda x: x["total_points"],
        reverse=True,
    )
    challenges = [
        {"title": "Zero-Overflow Courtyard Challenge", "reward_pts": 80, "target": "Keep Amphitheatre & Canteen bins below 85% all week"},
        {"title": "SVCE Leak-Spotter Sprint", "reward_pts": 100, "target": "Report verified valve/pipe seepage via QR complaint code"},
        {"title": "Plastic-Free Lab Week", "reward_pts": 60, "target": "Log 15+ kg segregated dry/recyclable waste"},
    ]
    return {"profiles": profiles, "department_leaderboard": dept_board, "monthly_challenges": challenges}


@router.post("/champions/award", response_model=dict)
def award_green_points(payload: ChampionAwardRequest, db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    champ = db.query(GreenChampion).filter(GreenChampion.usn == payload.usn.strip().upper()).first()
    if champ:
        last = champ.last_award_at.replace(tzinfo=timezone.utc) if champ.last_award_at.tzinfo is None else champ.last_award_at
        if payload.activity_type != "FALSE_REPORT_PENALTY" and (now - last) < timedelta(seconds=20):
            raise HTTPException(
                status_code=429,
                detail="Anti-spam cooldown active: wait 20 seconds before awarding points again to the same USN.",
            )
    else:
        champ = GreenChampion(
            student_name=payload.student_name,
            usn=payload.usn.strip().upper(),
            department=payload.department,
            green_points=0,
            badges_json="[]",
        )
        db.add(champ)

    badges = set(json.loads(champ.badges_json or "[]"))
    if payload.activity_type == "FALSE_REPORT_PENALTY":
        champ.false_reports_count += 1
        champ.green_points = max(0, champ.green_points - 30)
        msg = f"Anti-spam penalty applied (-30 pts) to {champ.student_name} for false complaint."
    else:
        champ.green_points += payload.points
        if payload.activity_type == "VERIFIED_REPORT":
            champ.valid_reports_count += 1
            badges.add("Leak Spotter")
        elif payload.activity_type == "WATER_SAVING":
            champ.water_saved_liters += 150.0
            badges.add("Water Guardian")
        elif payload.activity_type == "WASTE_SEGREGATION":
            champ.waste_sorted_kg += 12.0
            badges.add("Zero-Waste Hero")
        elif payload.activity_type == "RAINWATER_DRIVE":
            badges.add("Rainwater Pioneer")
        msg = f"Awarded +{payload.points} Green Points to {champ.student_name}."

    champ.badges_json = json.dumps(sorted(badges))
    champ.last_award_at = now
    db.commit()
    return {"message": msg, "green_points": champ.green_points, "badges": sorted(badges)}


@router.get("/campuses", response_model=list[dict])
def list_campuses(db: Session = Depends(get_db)):
    rows = db.query(CampusProfile).order_by(CampusProfile.is_default.desc(), CampusProfile.name.asc()).all()
    return [
        {
            "id": r.id,
            "name": r.name,
            "city": r.city,
            "students_count": r.students_count,
            "roof_area_m2": r.roof_area_m2,
            "water_capacity_liters": r.water_capacity_liters,
            "sustainability_score": r.sustainability_score,
            "is_default": r.is_default,
        }
        for r in rows
    ]


@router.post("/campuses", response_model=dict)
def register_campus(payload: CampusCreateRequest, db: Session = Depends(get_db)):
    cid = payload.id.strip().upper()
    if db.query(CampusProfile).filter(CampusProfile.id == cid).first():
        raise HTTPException(status_code=400, detail=f"Campus {cid} already exists.")
    item = CampusProfile(
        id=cid,
        name=payload.name,
        city=payload.city,
        students_count=payload.students_count,
        roof_area_m2=payload.roof_area_m2,
        water_capacity_liters=payload.water_capacity_liters,
        sustainability_score=74.0,
        is_default=False,
    )
    db.add(item)
    db.commit()
    return {"id": item.id, "name": item.name, "city": item.city, "sustainability_score": item.sustainability_score}


@router.get("/reports/pdf")
def generate_sustainability_pdf(
    period: str = "weekly",
    start_date: str = "",
    end_date: str = "",
    db: Session = Depends(get_db),
):
    tanks = db.query(WaterTank).all()
    bins = db.query(WasteBin).all()
    preds = db.query(Prediction).order_by(Prediction.created_at.desc()).limit(6).all()
    sust = _compute_sustainability_metrics(db)

    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4)
    styles = getSampleStyleSheet()
    story = []

    story.append(Paragraph("AQUACITY AI — SVCE Bengaluru Sustainability Report", styles["Title"]))
    story.append(
        Paragraph(
            f"Report Period: {period.upper()} | Range: {start_date or 'Last 7 Days'} to {end_date or 'Today'} | "
            f"Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}",
            styles["Normal"],
        )
    )
    story.append(Spacer(1, 12))
    story.append(
        Paragraph(
            "<i>Disclaimer: Sensor metrics originate from VIRTUAL_IOT_SIMULATOR; predictions carry confidence bounds and require human review.</i>",
            styles["Normal"],
        )
    )
    story.append(Spacer(1, 14))

    total_cap = sum(t.capacity_liters for t in tanks)
    total_vol = sum(t.current_volume_liters for t in tanks)
    total_cons = sum(t.consumption_rate_lpm for t in tanks)
    total_leak = sum(t.leakage_rate_lpm for t in tanks if t.is_leaking)
    rain_est = round(5400.0 * 38.0 * 0.82, 0)

    summary_rows = [
        ["Metric", "Value (Simulated / Derived)"],
        ["Overall Campus Sustainability Score", f"{sust['overall_score']} / 100"],
        ["Total Water Capacity", f"{total_cap:,.0f} L"],
        ["Current Water Availability", f"{total_vol:,.0f} L ({(total_vol / max(1.0, total_cap)) * 100:.1f}%)"],
        ["Campus Water Consumption", f"{total_cons:.1f} L/min"],
        ["Estimated Suspected Leakage", f"{total_leak:.1f} L/min"],
        ["Rainwater Harvest Potential (38mm storm)", f"{rain_est:,.0f} L"],
        ["Smart Waste Bins Monitored", f"{len(bins)} bins (Avg {sum(b.fill_percentage for b in bins)/max(1, len(bins)):.1f}% fill)"],
    ]
    t_summary = Table(summary_rows, colWidths=[240, 240])
    t_summary.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0c4a6e")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(t_summary)
    story.append(Spacer(1, 14))

    story.append(Paragraph("Sustainability Category Breakdown", styles["Heading2"]))
    cat_rows = [["Category", "Score", "Formula / Basis"]]
    for c in sust["categories"]:
        cat_rows.append([c["name"], f"{c['score']}/100", c["detail"]])
    t_cats = Table(cat_rows, colWidths=[150, 80, 250])
    t_cats.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(t_cats)
    story.append(Spacer(1, 14))

    story.append(Paragraph("Recent AI Predictions & Recommendations", styles["Heading2"]))
    for p in preds[:4]:
        story.append(Paragraph(f"• [{p.entity_id}] {p.summary} (Conf: {p.confidence_score:.0%})", styles["Normal"]))
    story.append(Spacer(1, 8))
    story.append(Paragraph("• Inspect suspected leak on TANK-04 Courtyard Underground Sump.", styles["Normal"]))
    story.append(Paragraph("• Dispatch EV truck to priority bin BIN-03 (Amphitheatre & Canteen).", styles["Normal"]))

    doc.build(story)
    buf.seek(0)
    filename = f"svce_aquacity_sustainability_{period}.pdf"
    return StreamingResponse(
        buf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
