"""Add family_messages table for persistent family chat

Revision ID: a1b2c3d4e5f6
Revises: f106d4e33577
Create Date: 2026-12-25 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, Sequence[str], None] = 'f106d4e33577'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create family_messages table and indexes.

    Some already-created SQLite databases already contain family_messages from
    an earlier startup create_all(), while their alembic_version remains at
    f106d4e33577. Skip the table creation in that case so an upgrade does not
    fail or destroy existing chat messages.
    """
    inspector = sa.inspect(op.get_bind())
    existing_tables = set(inspector.get_table_names())
    if 'family_messages' not in existing_tables:
        op.create_table(
            'family_messages',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('group_id', sa.Integer(), nullable=False),
            sa.Column('sender_id', sa.Integer(), nullable=True),
            sa.Column('sender_name', sa.String(), nullable=False),
            sa.Column('message', sa.Text(), nullable=False),
            sa.Column('created_at', sa.DateTime(), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
            sa.ForeignKeyConstraint(['group_id'], ['family_groups.id'], name='fk_family_messages_group_id', ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['sender_id'], ['users.id'], name='fk_family_messages_sender_id', ondelete='SET NULL'),
            sa.PrimaryKeyConstraint('id', name='pk_family_messages'),
        )

    existing_indexes = {index['name'] for index in inspector.get_indexes('family_messages')}
    index_specs = [
        ('ix_family_messages_id', ['id']),
        ('ix_family_messages_group_id', ['group_id']),
        ('ix_family_messages_sender_id', ['sender_id']),
        ('ix_family_messages_group_created', ['group_id', 'created_at']),
    ]
    for index_name, columns in index_specs:
        if index_name not in existing_indexes:
            op.create_index(index_name, 'family_messages', columns, unique=False)


def downgrade() -> None:
    """Drop family_messages table."""
    op.drop_table('family_messages')
