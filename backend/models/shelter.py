from sqlalchemy import Column, Integer, String, Float, Text
from database import Base


class Shelter(Base):
    __tablename__ = "shelters"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    address = Column(String, nullable=False)
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    capacity = Column(Integer, nullable=False)
    occupancy = Column(Integer, default=0, nullable=False)
    facilities = Column(Text, nullable=True)  # JSON list
    contact = Column(String, nullable=True)
    status = Column(String, default="open", nullable=False)
    agency = Column(String, nullable=True)