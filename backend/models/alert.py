from sqlalchemy import Column, Integer, String, Float, DateTime, Text
from sqlalchemy.sql import func
from database import Base

class Alert(Base):
    __tablename__ = "alerts"
    id = Column(Integer, primary_key=True, index=True)
    disaster_type = Column(String)
    severity = Column(String)
    location_name = Column(String)
    lat = Column(Float)
    lng = Column(Float)
    onset_time = Column(DateTime)
    expires_at = Column(DateTime, nullable=True)
    resolved_at = Column(DateTime, nullable=True)
    description = Column(Text)
    status = Column(String, default="active")  # active | expired | resolved
    source = Column(String)  # IMD | OpenWeatherMap | USGS | admin | demo
    affected_population = Column(Integer, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
