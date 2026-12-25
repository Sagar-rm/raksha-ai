"""Add emergency_type and priority to sos_requests

Revision ID: 9a528e3db799
Revises: 12abb989f4ba
Create Date: 2026-12-16 08:16:22.188784

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '9a528e3db799'
down_revision: Union[str, Sequence[str], None] = '12abb989f4ba'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add emergency_type and priority columns to sos_requests table."""
    op.add_column('sos_requests', sa.Column('emergency_type', sa.String(), nullable=True))
    op.add_column('sos_requests', sa.Column('priority', sa.Integer(), nullable=True))


def downgrade() -> None:
    """Remove emergency_type and priority columns from sos_requests table."""
    op.drop_column('sos_requests', 'priority')
    op.drop_column('sos_requests', 'emergency_type')