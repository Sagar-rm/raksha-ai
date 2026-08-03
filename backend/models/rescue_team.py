from sqlalchemy import Column, Integer, String, Float
from database import Base

class RescueTeam(Base):
    __tablename__ = "rescue_teams"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    agency = Column(String)
    members = Column(Integer, default=0)
    lat = Column(Float, nullable=True)
    lng = Column(Float, nullable=True)
    status = Column(String, default="standby")
    current_task = Column(String, nullable=True)
