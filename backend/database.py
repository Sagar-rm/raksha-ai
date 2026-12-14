import os
import json
from sqlalchemy import create_engine, text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./raksha_ai.db")

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(
    DATABASE_URL,
    connect_args=connect_args,
    pool_pre_ping=True if not DATABASE_URL.startswith("sqlite") else False,
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _column_exists(db, table: str, column: str) -> bool:
    if DATABASE_URL.startswith("sqlite"):
        row = db.execute(text(f"PRAGMA table_info({table})")).fetchall()
        return any(col[1] == column for col in row)
    row = db.execute(
        text(
            "SELECT 1 FROM information_schema.columns WHERE table_name=:t AND column_name=:c"
        ),
        {"t": table, "c": column},
    ).fetchone()
    return row is not None


def _migrate_sqlite_users(db):
    """Add auth columns to existing users table without touching data."""
    additions = [
        ("password_hash", "VARCHAR"),
        ("email", "VARCHAR"),
        ("role", "VARCHAR DEFAULT 'citizen'"),
        ("is_active", "BOOLEAN DEFAULT 1"),
    ]
    for column, coltype in additions:
        if not _column_exists(db, "users", column):
            db.execute(text(f"ALTER TABLE users ADD COLUMN {column} {coltype}"))


def _migrate_sqlite_sos_requests(db):
    """Add cancelled_at / failure / claim columns if missing."""
    additions = [
        ("cancelled_at", "DATETIME"),
        ("failure_reason", "VARCHAR"),
        ("acknowledged_at", "DATETIME"),
        ("acknowledged_by", "INTEGER"),
        ("dispatched_at", "DATETIME"),
        ("dispatched_by", "INTEGER"),
        ("claimed_by", "INTEGER"),
        ("claimed_at", "DATETIME"),
    ]
    for column, coltype in additions:
        if not _column_exists(db, "sos_requests", column):
            db.execute(text(f"ALTER TABLE sos_requests ADD COLUMN {column} {coltype}"))


def _migrate_sqlite_alerts(db):
    """Add expires_at / resolved_at columns if missing."""
    additions = [
        ("expires_at", "DATETIME"),
        ("resolved_at", "DATETIME"),
    ]
    for column, coltype in additions:
        if not _column_exists(db, "alerts", column):
            db.execute(text(f"ALTER TABLE alerts ADD COLUMN {column} {coltype}"))


def _migrate_sqlite_family_members(db):
    """Add location_sharing_consent column if missing."""
    if not _column_exists(db, "family_members", "location_sharing_consent"):
        db.execute(text("ALTER TABLE family_members ADD COLUMN location_sharing_consent INTEGER DEFAULT 0"))


def _migrate_sqlite_notifications(db):
    """Add read_at column if missing."""
    if not _column_exists(db, "notifications", "read_at"):
        db.execute(text("ALTER TABLE notifications ADD COLUMN read_at DATETIME"))


def _migrate_sqlite_responder_teams(db):
    """Create responder_teams association table if missing (idempotent)."""
    if DATABASE_URL.startswith("sqlite"):
        # Check if table exists
        row = db.execute(text("SELECT 1 FROM sqlite_master WHERE type='table' AND name='responder_teams'")).fetchone()
        if not row:
            db.execute(text("""
                CREATE TABLE responder_teams (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    responder_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    team_id INTEGER NOT NULL REFERENCES rescue_teams(id) ON DELETE CASCADE,
                    assigned_by INTEGER REFERENCES users(id),
                    assigned_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    is_active INTEGER DEFAULT 1,
                    UNIQUE(responder_id, team_id)
                )
            """))
            db.execute(text("CREATE INDEX ix_responder_teams_responder_id ON responder_teams(responder_id)"))
            db.execute(text("CREATE INDEX ix_responder_teams_team_id ON responder_teams(team_id)"))
            db.commit()


def _migrate_sqlite_users_approval(db):
    """Add responder approval columns to users table if missing."""
    additions = [
        ("is_approved", "BOOLEAN DEFAULT 1"),
        ("approved_by", "INTEGER"),
        ("approved_at", "DATETIME"),
    ]
    for column, coltype in additions:
        if not _column_exists(db, "users", column):
            db.execute(text(f"ALTER TABLE users ADD COLUMN {column} {coltype}"))


def _seed_rescue_teams(db):
    from models.rescue_team import RescueTeam
    if db.query(RescueTeam).count() == 0:
        teams = [
            {"name": "NDRF Alpha", "agency": "NDRF", "members": 25, "lat": 26.18, "lng": 91.72, "status": "standby", "current_task": None},
            {"name": "NDRF Bravo", "agency": "NDRF", "members": 30, "lat": 26.10, "lng": 91.80, "status": "standby", "current_task": None},
            {"name": "SDRF Unit 4", "agency": "SDRF Assam", "members": 18, "lat": 26.20, "lng": 91.65, "status": "standby", "current_task": None},
            {"name": "IAF Rescue Wing", "agency": "Indian Air Force", "members": 12, "lat": 19.85, "lng": 86.40, "status": "standby", "current_task": None},
            {"name": "Navy Flood Relief", "agency": "Indian Navy", "members": 40, "lat": 26.05, "lng": 91.90, "status": "standby", "current_task": None},
        ]
        for t in teams:
            db.add(RescueTeam(**t))
        db.commit()


def init_db():
    from models import user, sos_request, alert, family_group, shelter, rescue_team, responder_team, audit_log, notification
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        # Safe, non-destructive migrations for existing SQLite databases
        if DATABASE_URL.startswith("sqlite"):
            _migrate_sqlite_users(db)
            _migrate_sqlite_users_approval(db)
            _migrate_sqlite_sos_requests(db)
            _migrate_sqlite_alerts(db)
            _migrate_sqlite_family_members(db)
            _migrate_sqlite_notifications(db)
            _migrate_sqlite_responder_teams(db)
        _seed_rescue_teams(db)
        seed_shelters(db)
        seed_alerts(db)
    finally:
        db.close()


def seed_shelters(db=None):
    """Seed the database with real Indian shelter data if empty."""
    from models.shelter import Shelter
    own_session = db is None
    if own_session:
        db = SessionLocal()
    try:
        if db.query(Shelter).count() == 0:
            shelters_data = [
                {"name": "Kendriya Vidyalaya Shelter", "address": "Kamla Nehru Nagar, Guwahati, Assam", "lat": 26.1445, "lng": 91.7362, "capacity": 500, "occupancy": 217, "facilities": ["food", "medical", "toilets", "electricity", "charging"], "contact": "0361-2345678", "status": "open", "agency": "NDRF"},
                {"name": "Indira Gandhi Stadium", "address": "I.P. Estate, New Delhi", "lat": 28.6215, "lng": 77.2450, "capacity": 2000, "occupancy": 340, "facilities": ["food", "medical", "toilets", "electricity", "charging", "bedding"], "contact": "011-23456789", "status": "open", "agency": "Delhi Disaster Mgmt."},
                {"name": "Nehru Indoor Stadium", "address": "Periamet, Chennai, Tamil Nadu", "lat": 13.0700, "lng": 80.2800, "capacity": 1500, "occupancy": 456, "facilities": ["food", "medical", "toilets", "electricity", "charging", "bedding"], "contact": "044-25345678", "status": "open", "agency": "TN SDMA"},
                {"name": "Sardar Patel Stadium", "address": "Navrangpura, Ahmedabad, Gujarat", "lat": 23.0395, "lng": 72.5638, "capacity": 1200, "occupancy": 200, "facilities": ["food", "medical", "toilets", "electricity", "charging", "bedding", "wheelchair"], "contact": "079-26345678", "status": "open", "agency": "GSDMA"},
                {"name": "Rabindra Sadan Hall", "address": "Kolkata, West Bengal", "lat": 22.5354, "lng": 88.3495, "capacity": 800, "occupancy": 112, "facilities": ["food", "medical", "toilets", "electricity", "charging", "wheelchair"], "contact": "033-22345678", "status": "open", "agency": "NDRF"},
                {"name": "Shivaji Park Shelter", "address": "Dadar, Mumbai, Maharashtra", "lat": 19.0281, "lng": 72.8387, "capacity": 1000, "occupancy": 430, "facilities": ["food", "medical", "toilets", "electricity", "charging", "bedding", "wheelchair"], "contact": "022-24345678", "status": "open", "agency": "NDRF Mumbai"},
                {"name": "Kalinga Stadium Shelter", "address": "Bhubaneswar, Odisha", "lat": 20.2700, "lng": 85.8400, "capacity": 1500, "occupancy": 320, "facilities": ["food", "medical", "toilets", "electricity", "charging", "bedding", "wheelchair"], "contact": "0674-2543678", "status": "open", "agency": "OSDMA"},
                {"name": "Barabati Stadium Relief", "address": "Cuttack, Odisha", "lat": 20.4625, "lng": 85.8830, "capacity": 900, "occupancy": 680, "facilities": ["food", "medical", "toilets", "electricity", "charging", "bedding"], "contact": "0671-2345678", "status": "open", "agency": "OSDMA"},
            ]
            for s in shelters_data:
                db.add(Shelter(
                    name=s["name"], address=s["address"], lat=s["lat"], lng=s["lng"],
                    capacity=s["capacity"], occupancy=s["occupancy"],
                    facilities=json.dumps(s["facilities"]),
                    contact=s["contact"], status=s["status"], agency=s.get("agency", "")
                ))
            db.commit()
    except Exception:
        db.rollback()
    finally:
        if own_session:
            db.close()


def seed_alerts(db=None):
    """Seed the database with demo alerts if empty.

    These are clearly marked as demo/source 'demo' and are NOT presented
    as verified live emergency warnings.
    """
    from models.alert import Alert
    from datetime import datetime, timezone, timedelta

    own_session = db is None
    if own_session:
        db = SessionLocal()
    try:
        if db.query(Alert).count() == 0:
            now = datetime.now(timezone.utc)
            alerts_data = [
                {
                    "disaster_type": "flood",
                    "severity": "critical",
                    "location_name": "Guwahati, Assam",
                    "lat": 26.1445, "lng": 91.7362,
                    "onset_time": now - timedelta(hours=31),
                    "expires_at": now + timedelta(hours=72),
                    "description": "Severe flooding due to continuous rainfall. Water levels rising rapidly in Brahmaputra River.",
                    "status": "active",
                    "source": "demo",
                    "affected_population": 2400000,
                },
                {
                    "disaster_type": "cyclone",
                    "severity": "high",
                    "location_name": "Bay of Bengal → Odisha Coast",
                    "lat": 19.8, "lng": 86.5,
                    "onset_time": now + timedelta(hours=18),
                    "expires_at": now + timedelta(hours=48),
                    "description": "Category 3 cyclone approaching Odisha coast. Expected landfall in 18 hours. Wind speeds 120 km/h.",
                    "status": "active",
                    "source": "demo",
                    "affected_population": 8500000,
                },
                {
                    "disaster_type": "heatwave",
                    "severity": "moderate",
                    "location_name": "Rajasthan & Gujarat",
                    "lat": 26.9, "lng": 75.8,
                    "onset_time": now - timedelta(hours=48),
                    "expires_at": now + timedelta(hours=24),
                    "description": "Temperatures exceeding 47°C across western Rajasthan. Heat index dangerously high.",
                    "status": "active",
                    "source": "demo",
                    "affected_population": 15000000,
                },
            ]
            for a in alerts_data:
                db.add(Alert(**a))
            db.commit()
    except Exception:
        db.rollback()
    finally:
        if own_session:
            db.close()
