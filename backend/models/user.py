from sqlalchemy import Column, Integer, String, Float, DateTime, Boolean
from sqlalchemy.sql import func
from database import Base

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
    approved_by = Column(Integer, nullable=True)  # Admin user ID who approved
    approved_at = Column(DateTime, nullable=True)  # Timestamp of approval
    language = Column(String, default="en")
    lat = Column(Float, nullable=True)
    lng = Column(Float, nullable=True)
    family_group_id = Column(Integer, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
