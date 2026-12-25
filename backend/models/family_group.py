from sqlalchemy import Column, Integer, String, Float, DateTime, Text, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base


class FamilyGroup(Base):
    __tablename__ = "family_groups"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    join_code = Column(String, unique=True, index=True, nullable=False)
    created_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)

    # Relationships
    creator = relationship("User", back_populates="created_family_groups", foreign_keys=[created_by])
    members = relationship("FamilyMember", back_populates="group", cascade="all, delete-orphan")


class FamilyMember(Base):
    __tablename__ = "family_members"
    id = Column(Integer, primary_key=True, index=True)
    group_id = Column(Integer, ForeignKey("family_groups.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    name = Column(String, nullable=False)
    status = Column(String, default="safe", nullable=False)  # safe | at-risk | sos
    lat = Column(Float, nullable=True)
    lng = Column(Float, nullable=True)
    location_name = Column(String, nullable=True)
    last_checkin = Column(DateTime, nullable=True)
    location_sharing_consent = Column(Integer, default=0, nullable=False)  # 0 = not consented, 1 = consented

    # Relationships
    group = relationship("FamilyGroup", back_populates="members")
    user = relationship("User", back_populates="family_memberships")