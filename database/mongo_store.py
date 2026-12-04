from datetime import datetime, timezone
import logging
import os
from typing import Any
from urllib.parse import urlparse

from pymongo import MongoClient, ReplaceOne
from sqlalchemy import event, inspect

logger = logging.getLogger("aquacity.mongodb")

RAW_MONGODB_URI = os.getenv("MONGODB_URI", "mongodb://localhost:27017/").strip()
MONGODB_DB_NAME = os.getenv("MONGODB_DB_NAME", "aquacity_db").strip() or "aquacity_db"


def _normalize_mongo_uri(raw: str) -> tuple[str, str | None]:
    """Normalize local MongoDB Compass URIs and guard accidental HTTP port strings."""
    cleaned = (raw or "mongodb://localhost:27017/").strip()
    note = None
    if cleaned.startswith("mongodb://http://") or cleaned.startswith("mongodb://https://"):
        cleaned = "mongodb://localhost:27017/"
        note = (
            "Detected http://localhost:5173 (Vite UI port) inside MONGODB_URI; "
            "using active local MongoDB Compass server at mongodb://localhost:27017/."
        )
    elif ":5173" in cleaned and "27017" not in cleaned:
        cleaned = "mongodb://localhost:27017/"
        note = "Normalized port 5173 (Vite UI) to MongoDB default port 27017 for MongoDB Compass."
    return cleaned, note


ACTIVE_MONGODB_URI, URI_NORMALIZATION_NOTE = _normalize_mongo_uri(RAW_MONGODB_URI)
_mongo_client: MongoClient | None = None
_last_mongo_error: str | None = None


def get_mongo_db():
    global _mongo_client, _last_mongo_error
    try:
        if _mongo_client is None:
            _mongo_client = MongoClient(ACTIVE_MONGODB_URI, serverSelectionTimeoutMS=1500)
        _mongo_client.admin.command("ping")
        _last_mongo_error = None
        return _mongo_client[MONGODB_DB_NAME]
    except Exception as exc:
        _last_mongo_error = f"{exc.__class__.__name__}: {exc}"
        return None


def _row_to_mongo_doc(obj: Any) -> dict[str, Any]:
    mapper = inspect(obj.__class__)
    doc: dict[str, Any] = {}
    for col in mapper.columns:
        val = getattr(obj, col.key)
        if isinstance(val, datetime):
            doc[col.key] = val.isoformat()
        else:
            doc[col.key] = val
    # Use primary key as deterministic Mongo _id when single primary key exists
    pk_cols = mapper.primary_key
    if len(pk_cols) == 1:
        doc["_id"] = doc[pk_cols[0].key]
    return doc


def sync_model_to_mongo(db_session, model_cls) -> int:
    mdb = get_mongo_db()
    if mdb is None:
        return 0
    table_name = model_cls.__tablename__
    rows = db_session.query(model_cls).all()
    coll = mdb[table_name]
    mapper = inspect(model_cls)
    pk_key = mapper.primary_key[0].key

    if not rows:
        coll.delete_many({})
        return 0

    ops = []
    live_ids = []
    for row in rows:
        doc = _row_to_mongo_doc(row)
        live_ids.append(doc["_id"])
        ops.append(ReplaceOne({"_id": doc["_id"]}, doc, upsert=True))

    if ops:
        coll.bulk_write(ops, ordered=False)
    coll.delete_many({"_id": {"$nin": live_ids}})
    return len(ops)


def sync_all_collections_to_mongo(db_session) -> dict[str, int]:
    from database.models import (
        AgentExecution,
        Alert,
        AppUser,
        ApprovalRequest,
        CampusProfile,
        CampusResource,
        CitizenComplaint,
        GreenChampion,
        LoginSessionLog,
        OtpVerification,
        Prediction,
        ResourceBooking,
        TelemetryRecord,
        WasteBin,
        WasteClassificationLog,
        WasteCollectionLog,
        WaterTank,
        WorkNotification,
    )

    models = [
        WaterTank,
        WasteBin,
        WasteCollectionLog,
        TelemetryRecord,
        Alert,
        Prediction,
        AgentExecution,
        ApprovalRequest,
        CitizenComplaint,
        CampusResource,
        ResourceBooking,
        WorkNotification,
        AppUser,
        LoginSessionLog,
        OtpVerification,
        CampusProfile,
        GreenChampion,
        WasteClassificationLog,
    ]
    counts: dict[str, int] = {}
    for m in models:
        try:
            counts[m.__tablename__] = sync_model_to_mongo(db_session, m)
        except Exception as exc:
            logger.debug("Mongo sync skipped for %s: %s", m.__tablename__, exc)
    return counts


def install_mongo_commit_hooks(session_factory) -> None:
    """Automatically mirror SQLAlchemy committed table changes into MongoDB Compass live."""

    @event.listens_for(session_factory, "after_flush")
    def _track_dirty(session, flush_context):
        dirty = session.info.setdefault("mongo_dirty_models", set())
        for obj in list(session.new) + list(session.dirty) + list(session.deleted):
            if hasattr(obj.__class__, "__tablename__"):
                dirty.add(obj.__class__)

    @event.listens_for(session_factory, "after_commit")
    def _flush_to_mongo(session):
        dirty = session.info.pop("mongo_dirty_models", set())
        if not dirty or get_mongo_db() is None:
            return
        check_session = session_factory()
        try:
            for model_cls in dirty:
                try:
                    sync_model_to_mongo(check_session, model_cls)
                except Exception as exc:
                    logger.debug("Mongo hook sync warning (%s): %s", model_cls.__tablename__, exc)
        finally:
            check_session.close()


def mongo_status() -> dict[str, Any]:
    mdb = get_mongo_db()
    parsed = urlparse(ACTIVE_MONGODB_URI)
    host_display = f"mongodb://{parsed.hostname or 'localhost'}:{parsed.port or 27017}/{MONGODB_DB_NAME}"
    if mdb is None:
        return {
            "connected": False,
            "uri": host_display,
            "database": MONGODB_DB_NAME,
            "note": URI_NORMALIZATION_NOTE or _last_mongo_error or "MongoDB unreachable; using local relational fallback.",
            "collections": {},
        }
    try:
        names = sorted(mdb.list_collection_names())
        counts = {name: mdb[name].count_documents({}) for name in names}
        return {
            "connected": True,
            "uri": host_display,
            "compass_connection_string": f"mongodb://{parsed.hostname or 'localhost'}:{parsed.port or 27017}/",
            "database": MONGODB_DB_NAME,
            "note": URI_NORMALIZATION_NOTE or f"Connected live to MongoDB Compass ({MONGODB_DB_NAME})",
            "collections": counts,
            "total_documents": sum(counts.values()),
            "checked_at": datetime.now(timezone.utc).isoformat(),
        }
    except Exception as exc:
        return {"connected": False, "uri": host_display, "database": MONGODB_DB_NAME, "note": str(exc), "collections": {}}
