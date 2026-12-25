from sqlalchemy import Column, Integer, String, Float, ForeignKey
from sqlalchemy.orm import relationship
from database import Base


class RescueTeam(Base):
    __tablename__ = "rescue_teams"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    agency = Column(String, nullable=False)
    members = Column(Integer, default=0, nullable=False)
    lat = Column(Float, nullable=True)
    lng = Column(Float, nullable=True)
    status = Column(String, default="standby", nullable=False)
    current_task = Column(String, nullable=True)

    # Relationships
    sos_requests = relationship("SOSRequest", back_populates="assigned_team", foreign_keys="SOSRequest.assigned_team_id")
    responder_assignments = relationship("ResponderTeam", back_populates="team", cascade="all, delete-orphan")