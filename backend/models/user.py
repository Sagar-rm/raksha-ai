from sqlalchemy import Column, Integer, String, Float, DateTime
from sqlalchemy.sql import func
from database import Base

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    phone = Column(String, unique=True, index=True)
    name = Column(String)
    language = Column(String, default="en")
    lat = Column(Float, nullable=True)
    lng = Column(Float, nullable=True)
    family_group_id = Column(Integer, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
