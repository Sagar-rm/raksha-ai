from sqlalchemy import Column, Integer, String, Float, DateTime, Text
from sqlalchemy.sql import func
from database import Base


class Alert(Base):
    __tablename__ = "alerts"
    id = Column(Integer, primary_key=True, index=True)
    disaster_type = Column(String, nullable=False)
    severity = Column(String, nullable=False)
    location_name = Column(String, nullable=False)
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    onset_time = Column(DateTime, nullable=False)
    expires_at = Column(DateTime, nullable=True)
    resolved_at = Column(DateTime, nullable=True)
    description = Column(Text, nullable=True)
    status = Column(String, default="active", nullable=False)  # active | expired | resolved
    source = Column(String, nullable=False)  # IMD | OpenWeatherMap | USGS | admin | demo
    affected_population = Column(Integer, nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)