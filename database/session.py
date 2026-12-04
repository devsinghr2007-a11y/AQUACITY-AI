import logging
import os
from typing import Generator

from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

logger = logging.getLogger("aquacity.database")

DEFAULT_PG_URL = "postgresql+psycopg2://aquacity:aquacity_secret@localhost:5432/aquacity_db"
DEFAULT_SQLITE_URL = "sqlite:///./aquacity_local.db"


class Base(DeclarativeBase):
    pass


def _create_resilient_engine():
    configured_url = os.getenv("DATABASE_URL", DEFAULT_PG_URL)
    allow_fallback = os.getenv("ALLOW_SQLITE_FALLBACK", "true").lower() == "true"
    sqlite_url = os.getenv("SQLITE_FALLBACK_URL", DEFAULT_SQLITE_URL)

    if configured_url.startswith("postgresql"):
        try:
            pg_engine = create_engine(
                configured_url,
                pool_pre_ping=True,
                pool_size=10,
                max_overflow=20,
                connect_args={"connect_timeout": 2},
            )
            with pg_engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            logger.info("Connected to PostgreSQL database.")
            return pg_engine, "PostgreSQL", configured_url
        except Exception as exc:
            if not allow_fallback:
                raise RuntimeError(f"PostgreSQL connection failed and fallback disabled: {exc}") from exc
            logger.warning(
                "PostgreSQL unavailable (%s). Using local SQLite persistent store (%s) for software-only demo.",
                exc.__class__.__name__,
                sqlite_url,
            )

    connect_args = {"check_same_thread": False} if sqlite_url.startswith("sqlite") else {}
    local_engine = create_engine(sqlite_url, connect_args=connect_args, pool_pre_ping=True)
    engine_label = "SQLite (Local Persistent Fallback — PostgreSQL Ready)" if sqlite_url.startswith("sqlite") else "PostgreSQL"
    return local_engine, engine_label, sqlite_url


engine, ACTIVE_DB_BACKEND, ACTIVE_DB_URL = _create_resilient_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

from database.mongo_store import install_mongo_commit_hooks, mongo_status  # noqa: E402
install_mongo_commit_hooks(SessionLocal)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    import database.models  # noqa: F401
    Base.metadata.create_all(bind=engine)
    # Lightweight additive column migration for existing SQLite / PostgreSQL stores
    with engine.begin() as conn:
        for ddl in (
            "ALTER TABLE citizen_complaints ADD COLUMN priority VARCHAR(24) DEFAULT 'MEDIUM'",
            "ALTER TABLE citizen_complaints ADD COLUMN ai_recommendation TEXT",
            "ALTER TABLE citizen_complaints ADD COLUMN qr_location_code VARCHAR(64)",
            "ALTER TABLE citizen_complaints ADD COLUMN assigned_team VARCHAR(96)",
            "ALTER TABLE water_tanks ADD COLUMN auto_shutoff_triggered BOOLEAN DEFAULT 0",
            "ALTER TABLE app_users ADD COLUMN occupation_type VARCHAR(64) DEFAULT 'GENERAL'",
            "ALTER TABLE resource_bookings ADD COLUMN occupancy_state VARCHAR(32) DEFAULT 'SCHEDULED'",
        ):
            try:
                conn.execute(text(ddl))
            except Exception:
                pass


def db_status() -> dict:
    healthy = False
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        healthy = True
    except Exception:
        healthy = False
    mstat = mongo_status()
    backend_label = (
        f"MongoDB Compass ({mstat['database']}) + {ACTIVE_DB_BACKEND.split('(')[0].strip()}"
        if mstat.get("connected")
        else ACTIVE_DB_BACKEND
    )
    return {
        "backend": backend_label,
        "healthy": healthy,
        "postgres_configured": os.getenv("DATABASE_URL", DEFAULT_PG_URL).startswith("postgresql"),
        "using_fallback": ACTIVE_DB_URL.startswith("sqlite"),
        "mongodb": mstat,
    }
