from sqlalchemy import Column, Integer, String, Float, DateTime, Text
from sqlalchemy.sql import func
from database import Base

class FamilyGroup(Base):
    __tablename__ = "family_groups"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    join_code = Column(String, unique=True, index=True)
    created_by = Column(Integer, nullable=True)
    created_at = Column(DateTime, server_default=func.now())

class FamilyMember(Base):
    __tablename__ = "family_members"
    id = Column(Integer, primary_key=True, index=True)
    group_id = Column(Integer, index=True)
    user_id = Column(Integer, nullable=True)
    name = Column(String)
    status = Column(String, default="safe")  # safe | at-risk | sos
    lat = Column(Float, nullable=True)
    lng = Column(Float, nullable=True)
    location_name = Column(String, nullable=True)
    last_checkin = Column(DateTime, nullable=True)
    location_sharing_consent = Column(Integer, default=0)  # 0 = not consented, 1 = consented
