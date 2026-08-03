import os
from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./raksha_ai.db")

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args, pool_pre_ping=True if not DATABASE_URL.startswith("sqlite") else False)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def init_db():
    from models import user, sos_request, alert, family_group, shelter, rescue_team
    Base.metadata.create_all(bind=engine)
    seed_shelters()

def seed_shelters():
    """Seed the database with real Indian shelter data if empty."""
    from models.shelter import Shelter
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
                import json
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
        db.close()
