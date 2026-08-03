from sqlalchemy import Column, Integer, String, Float, DateTime, Text
from sqlalchemy.sql import func
from database import Base

class SOSRequest(Base):
    __tablename__ = "sos_requests"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, nullable=True)
    lat = Column(Float)
    lng = Column(Float)
    message = Column(Text, nullable=True)
    status = Column(String, default="active")  # active | responding | resolved
    assigned_team_id = Column(Integer, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    resolved_at = Column(DateTime, nullable=True)
