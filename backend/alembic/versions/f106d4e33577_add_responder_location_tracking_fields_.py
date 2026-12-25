"""Add responder location tracking fields to users

Revision ID: f106d4e33577
Revises: 9a528e3db799
Create Date: 2026-12-16 08:27:18.394390

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'f106d4e33577'
down_revision: Union[str, Sequence[str], None] = '9a528e3db799'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add responder location tracking fields to users table."""
    op.add_column('users', sa.Column('location_accuracy', sa.Float(), nullable=True))
    op.add_column('users', sa.Column('location_updated_at', sa.DateTime(), nullable=True))
    op.add_column('users', sa.Column('is_tracking', sa.Boolean(), nullable=True, server_default='0'))


def downgrade() -> None:
    """Remove responder location tracking fields from users table."""
    op.drop_column('users', 'is_tracking')
    op.drop_column('users', 'location_updated_at')
    op.drop_column('users', 'location_accuracy')