from sqlalchemy import Column, Integer, String, Float, DateTime, Text, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base


class SOSRequest(Base):
    __tablename__ = "sos_requests"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=False, index=True)
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    message = Column(Text, nullable=True)
    emergency_type = Column(String, nullable=True)  # medical | fire | flood | earthquake | crime | other
    priority = Column(Integer, nullable=True)  # 1=critical, 2=high, 3=medium, 4=low
    status = Column(String, default="active", nullable=False)  # active | acknowledged | responding | resolved | cancelled | failed
    assigned_team_id = Column(Integer, ForeignKey("rescue_teams.id", ondelete="SET NULL"), nullable=True, index=True)
    claimed_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    claimed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    resolved_at = Column(DateTime, nullable=True)
    acknowledged_at = Column(DateTime, nullable=True)
    acknowledged_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    dispatched_at = Column(DateTime, nullable=True)
    dispatched_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    failure_reason = Column(Text, nullable=True)
    cancelled_at = Column(DateTime, nullable=True)

    # Relationships
    user = relationship("User", back_populates="sos_requests", foreign_keys=[user_id])
    claimer = relationship("User", back_populates="claimed_sos", foreign_keys=[claimed_by])
    acknowledger = relationship("User", back_populates="acknowledged_sos", foreign_keys=[acknowledged_by])
    dispatcher = relationship("User", back_populates="dispatched_sos", foreign_keys=[dispatched_by])
    assigned_team = relationship("RescueTeam", back_populates="sos_requests", foreign_keys=[assigned_team_id])