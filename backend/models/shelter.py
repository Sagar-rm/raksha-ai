from sqlalchemy import Column, Integer, String, Float, Text
from database import Base

class Shelter(Base):
    __tablename__ = "shelters"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    address = Column(String)
    lat = Column(Float)
    lng = Column(Float)
    capacity = Column(Integer)
    occupancy = Column(Integer, default=0)
    facilities = Column(Text)  # JSON list
    contact = Column(String)
    status = Column(String, default="open")
    agency = Column(String, nullable=True)
