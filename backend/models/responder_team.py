"""Responder-Team association model for authorization."""
from sqlalchemy import Column, Integer, ForeignKey, DateTime, UniqueConstraint
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base


class ResponderTeam(Base):
    """Many-to-many association between responders and rescue teams they are authorized to operate."""
    __tablename__ = "responder_teams"
    id = Column(Integer, primary_key=True, index=True)
    responder_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    team_id = Column(Integer, ForeignKey("rescue_teams.id", ondelete="CASCADE"), nullable=False, index=True)
    assigned_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)  # Admin who assigned
    assigned_at = Column(DateTime, server_default=func.now(), nullable=False)
    is_active = Column(Integer, default=1, nullable=False)  # 1 = active, 0 = revoked

    # Relationships
    responder = relationship("User", back_populates="assigned_teams", foreign_keys=[responder_id])
    team = relationship("RescueTeam", back_populates="responder_assignments", foreign_keys=[team_id])
    assigner = relationship("User", back_populates="team_assignments", foreign_keys=[assigned_by])

    __table_args__ = (
        UniqueConstraint('responder_id', 'team_id', name='uq_responder_team'),
    )