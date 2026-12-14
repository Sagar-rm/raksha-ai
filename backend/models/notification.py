from sqlalchemy import Column, Integer, String, DateTime, Text, Boolean, ForeignKey
from sqlalchemy.sql import func
from database import Base


class NotificationPreference(Base):
    __tablename__ = "notification_preferences"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, unique=True, index=True)
    email_enabled = Column(Boolean, default=True)
    sms_enabled = Column(Boolean, default=False)
    push_enabled = Column(Boolean, default=True)
    sos_alerts = Column(Boolean, default=True)
    disaster_alerts = Column(Boolean, default=True)
    family_checkins = Column(Boolean, default=True)
    marketing = Column(Boolean, default=False)
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())


class Notification(Base):
    __tablename__ = "notifications"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, index=True)
    type = Column(String)  # sos, alert, checkin, system
    channel = Column(String)  # sms, push, in_app, email
    provider = Column(String, nullable=True)  # twilio, fcm, demo
    recipient = Column(String)
    subject = Column(String, nullable=True)
    body = Column(Text)
    status = Column(String, default="pending")  # pending | sent | failed | unavailable
    provider_message_id = Column(String, nullable=True)
    error_message = Column(Text, nullable=True)
    sent_at = Column(DateTime, nullable=True)
    read_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
