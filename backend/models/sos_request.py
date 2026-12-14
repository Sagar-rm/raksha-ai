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
    status = Column(String, default="active")  # active | acknowledged | responding | resolved | cancelled | failed
    assigned_team_id = Column(Integer, nullable=True)
    claimed_by = Column(Integer, nullable=True)  # Responder who claimed ownership
    claimed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    resolved_at = Column(DateTime, nullable=True)
    acknowledged_at = Column(DateTime, nullable=True)
    acknowledged_by = Column(Integer, nullable=True)
    dispatched_at = Column(DateTime, nullable=True)
    dispatched_by = Column(Integer, nullable=True)
    failure_reason = Column(Text, nullable=True)
