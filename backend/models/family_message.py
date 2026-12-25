"""Family chat message model for persistent, multi-user family messaging."""
from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, Index
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base


class FamilyMessage(Base):
    """A chat message sent by a family group member.

    Messages are persisted to the database and synchronized across all
    members of the group. Access is restricted to group members only.
    """
    __tablename__ = "family_messages"
    __table_args__ = (
        Index("ix_family_messages_group_created", "group_id", "created_at"),
    )

    id = Column(Integer, primary_key=True, index=True)
    group_id = Column(
        Integer, ForeignKey("family_groups.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )
    sender_id = Column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True, index=True,
    )
    sender_name = Column(String, nullable=False)
    message = Column(Text, nullable=False)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)

    # Relationships
    group = relationship("FamilyGroup")
    sender = relationship("User", foreign_keys=[sender_id])
