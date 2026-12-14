"""Responder-Team association model for authorization."""
from sqlalchemy import Column, Integer, ForeignKey, DateTime, UniqueConstraint
from sqlalchemy.sql import func
from database import Base


class ResponderTeam(Base):
    """Many-to-many association between responders and rescue teams they are authorized to operate."""
    __tablename__ = "responder_teams"
    id = Column(Integer, primary_key=True, index=True)
    responder_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    team_id = Column(Integer, ForeignKey("rescue_teams.id", ondelete="CASCADE"), nullable=False, index=True)
    assigned_by = Column(Integer, ForeignKey("users.id"), nullable=True)  # Admin who assigned
    assigned_at = Column(DateTime, server_default=func.now())
    is_active = Column(Integer, default=1)  # 1 = active, 0 = revoked

    __table_args__ = (
        UniqueConstraint('responder_id', 'team_id', name='uq_responder_team'),
    )
