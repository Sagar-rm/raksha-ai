from sqlalchemy import Column, Integer, String, Float, DateTime, Boolean, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base


def rejected_ids(db):
    """Existing decision records distinguish inactive pending and rejected accounts."""
    from models.audit_log import AuditLog
    return {int(row[0]) for row in db.query(AuditLog.entity_id).filter_by(
        action="responder_reject", entity_type="user") if str(row[0]).isdigit()}


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    phone = Column(String, unique=True, index=True, nullable=True)
    email = Column(String, unique=True, index=True, nullable=True)
    name = Column(String)
    password_hash = Column(String, nullable=True)
    role = Column(String, default="citizen")  # citizen | responder | admin
    is_active = Column(Boolean, default=True)
    is_approved = Column(Boolean, default=True)  # False = pending admin approval (responders)
    approved_by = Column(Integer, ForeignKey("users.id"), nullable=True)  # Admin user ID who approved
    approved_at = Column(DateTime, nullable=True)  # Timestamp of approval
    language = Column(String, default="en")
    lat = Column(Float, nullable=True)
    lng = Column(Float, nullable=True)
    location_accuracy = Column(Float, nullable=True)
    location_updated_at = Column(DateTime, nullable=True)
    is_tracking = Column(Boolean, default=False)
    family_group_id = Column(Integer, ForeignKey("family_groups.id"), nullable=True)
    created_at = Column(DateTime, server_default=func.now())

    # Relationships
    sos_requests = relationship("SOSRequest", back_populates="user", foreign_keys="SOSRequest.user_id")
    claimed_sos = relationship("SOSRequest", back_populates="claimer", foreign_keys="SOSRequest.claimed_by")
    acknowledged_sos = relationship("SOSRequest", back_populates="acknowledger", foreign_keys="SOSRequest.acknowledged_by")
    dispatched_sos = relationship("SOSRequest", back_populates="dispatcher", foreign_keys="SOSRequest.dispatched_by")
    assigned_teams = relationship("ResponderTeam", back_populates="responder", foreign_keys="ResponderTeam.responder_id")
    team_assignments = relationship("ResponderTeam", back_populates="assigner", foreign_keys="ResponderTeam.assigned_by")
    approved_users = relationship("User", back_populates="approver", foreign_keys="User.approved_by")
    approver = relationship("User", back_populates="approved_users", remote_side=[id], foreign_keys="User.approved_by")
    created_family_groups = relationship("FamilyGroup", back_populates="creator", foreign_keys="FamilyGroup.created_by")
    family_memberships = relationship("FamilyMember", back_populates="user")
    audit_logs = relationship("AuditLog", back_populates="user")
    notification_preferences = relationship("NotificationPreference", back_populates="user", uselist=False)
    notifications = relationship("Notification", back_populates="user")
