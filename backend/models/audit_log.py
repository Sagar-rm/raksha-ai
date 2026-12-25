from sqlalchemy import Column, Integer, String, DateTime, Text, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    user_role = Column(String, nullable=True)
    action = Column(String, index=True, nullable=False)  # sos_create, sos_resolve, sos_assign, alert_create, user_create, etc.
    entity_type = Column(String, nullable=True)  # sos_request, alert, user, shelter, rescue_team
    entity_id = Column(String, nullable=True)
    details = Column(Text, nullable=True)  # JSON string of changed fields
    ip_address = Column(String, nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)

    # Relationships
    user = relationship("User", back_populates="audit_logs")