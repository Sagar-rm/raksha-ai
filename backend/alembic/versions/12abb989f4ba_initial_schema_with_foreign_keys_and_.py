"""Initial schema with foreign keys and constraints

Revision ID: 12abb989f4ba
Revises: 
Create Date: 2026-12-16 00:55:20.467242

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '12abb989f4ba'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create initial schema with all tables, foreign keys, and constraints."""
    
    # Create users table first (referenced by many tables)
    op.create_table(
        'users',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('phone', sa.String(), nullable=True),
        sa.Column('email', sa.String(), nullable=True),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('password_hash', sa.String(), nullable=True),
        sa.Column('role', sa.String(), nullable=False, server_default='citizen'),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default='1'),
        sa.Column('is_approved', sa.Boolean(), nullable=False, server_default='1'),
        sa.Column('approved_by', sa.Integer(), nullable=True),
        sa.Column('approved_at', sa.DateTime(), nullable=True),
        sa.Column('language', sa.String(), nullable=False, server_default='en'),
        sa.Column('lat', sa.Float(), nullable=True),
        sa.Column('lng', sa.Float(), nullable=True),
        sa.Column('family_group_id', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
        sa.PrimaryKeyConstraint('id', name='pk_users'),
        sa.UniqueConstraint('phone', name='uq_users_phone'),
        sa.UniqueConstraint('email', name='uq_users_email'),
    )
    op.create_index('ix_users_id', 'users', ['id'], unique=False)
    op.create_index('ix_users_phone', 'users', ['phone'], unique=True)
    op.create_index('ix_users_email', 'users', ['email'], unique=True)
    
    # Create rescue_teams (referenced by sos_requests and responder_teams)
    op.create_table(
        'rescue_teams',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('agency', sa.String(), nullable=False),
        sa.Column('members', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('lat', sa.Float(), nullable=True),
        sa.Column('lng', sa.Float(), nullable=True),
        sa.Column('status', sa.String(), nullable=False, server_default='standby'),
        sa.Column('current_task', sa.String(), nullable=True),
        sa.PrimaryKeyConstraint('id', name='pk_rescue_teams'),
    )
    op.create_index('ix_rescue_teams_id', 'rescue_teams', ['id'], unique=False)
    
    # Create family_groups (referenced by family_members and users)
    op.create_table(
        'family_groups',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('join_code', sa.String(), nullable=False),
        sa.Column('created_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
        sa.PrimaryKeyConstraint('id', name='pk_family_groups'),
        sa.UniqueConstraint('join_code', name='uq_family_groups_join_code'),
        sa.ForeignKeyConstraint(['created_by'], ['users.id'], name='fk_family_groups_created_by_users', ondelete='SET NULL'),
    )
    op.create_index('ix_family_groups_id', 'family_groups', ['id'], unique=False)
    op.create_index('ix_family_groups_join_code', 'family_groups', ['join_code'], unique=True)
    
    # Create alerts (no foreign keys)
    op.create_table(
        'alerts',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('disaster_type', sa.String(), nullable=False),
        sa.Column('severity', sa.String(), nullable=False),
        sa.Column('location_name', sa.String(), nullable=False),
        sa.Column('lat', sa.Float(), nullable=False),
        sa.Column('lng', sa.Float(), nullable=False),
        sa.Column('onset_time', sa.DateTime(), nullable=False),
        sa.Column('expires_at', sa.DateTime(), nullable=True),
        sa.Column('resolved_at', sa.DateTime(), nullable=True),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('status', sa.String(), nullable=False, server_default='active'),
        sa.Column('source', sa.String(), nullable=False),
        sa.Column('affected_population', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
        sa.PrimaryKeyConstraint('id', name='pk_alerts'),
    )
    op.create_index('ix_alerts_id', 'alerts', ['id'], unique=False)
    
    # Create shelters (no foreign keys)
    op.create_table(
        'shelters',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('address', sa.String(), nullable=False),
        sa.Column('lat', sa.Float(), nullable=False),
        sa.Column('lng', sa.Float(), nullable=False),
        sa.Column('capacity', sa.Integer(), nullable=False),
        sa.Column('occupancy', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('facilities', sa.Text(), nullable=True),
        sa.Column('contact', sa.String(), nullable=True),
        sa.Column('status', sa.String(), nullable=False, server_default='open'),
        sa.Column('agency', sa.String(), nullable=True),
        sa.PrimaryKeyConstraint('id', name='pk_shelters'),
    )
    op.create_index('ix_shelters_id', 'shelters', ['id'], unique=False)
    
    # Create sos_requests (references users and rescue_teams)
    op.create_table(
        'sos_requests',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('lat', sa.Float(), nullable=False),
        sa.Column('lng', sa.Float(), nullable=False),
        sa.Column('message', sa.Text(), nullable=True),
        sa.Column('status', sa.String(), nullable=False, server_default='active'),
        sa.Column('assigned_team_id', sa.Integer(), nullable=True),
        sa.Column('claimed_by', sa.Integer(), nullable=True),
        sa.Column('claimed_at', sa.DateTime(), nullable=True),
        sa.Column('created_at', sa.DateTime(), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
        sa.Column('resolved_at', sa.DateTime(), nullable=True),
        sa.Column('acknowledged_at', sa.DateTime(), nullable=True),
        sa.Column('acknowledged_by', sa.Integer(), nullable=True),
        sa.Column('dispatched_at', sa.DateTime(), nullable=True),
        sa.Column('dispatched_by', sa.Integer(), nullable=True),
        sa.Column('failure_reason', sa.Text(), nullable=True),
        sa.Column('cancelled_at', sa.DateTime(), nullable=True),
        sa.PrimaryKeyConstraint('id', name='pk_sos_requests'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], name='fk_sos_requests_user_id_users', ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['assigned_team_id'], ['rescue_teams.id'], name='fk_sos_requests_assigned_team_id_rescue_teams', ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['claimed_by'], ['users.id'], name='fk_sos_requests_claimed_by_users', ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['acknowledged_by'], ['users.id'], name='fk_sos_requests_acknowledged_by_users', ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['dispatched_by'], ['users.id'], name='fk_sos_requests_dispatched_by_users', ondelete='SET NULL'),
    )
    op.create_index('ix_sos_requests_id', 'sos_requests', ['id'], unique=False)
    op.create_index('ix_sos_requests_user_id', 'sos_requests', ['user_id'], unique=False)
    op.create_index('ix_sos_requests_assigned_team_id', 'sos_requests', ['assigned_team_id'], unique=False)
    op.create_index('ix_sos_requests_claimed_by', 'sos_requests', ['claimed_by'], unique=False)
    
    # Create family_members (references family_groups and users)
    op.create_table(
        'family_members',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('group_id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=True),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('status', sa.String(), nullable=False, server_default='safe'),
        sa.Column('lat', sa.Float(), nullable=True),
        sa.Column('lng', sa.Float(), nullable=True),
        sa.Column('location_name', sa.String(), nullable=True),
        sa.Column('last_checkin', sa.DateTime(), nullable=True),
        sa.Column('location_sharing_consent', sa.Integer(), nullable=False, server_default='0'),
        sa.PrimaryKeyConstraint('id', name='pk_family_members'),
        sa.ForeignKeyConstraint(['group_id'], ['family_groups.id'], name='fk_family_members_group_id_family_groups', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], name='fk_family_members_user_id_users', ondelete='SET NULL'),
    )
    op.create_index('ix_family_members_id', 'family_members', ['id'], unique=False)
    op.create_index('ix_family_members_group_id', 'family_members', ['group_id'], unique=False)
    op.create_index('ix_family_members_user_id', 'family_members', ['user_id'], unique=False)
    
    # Create responder_teams (references users and rescue_teams)
    op.create_table(
        'responder_teams',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('responder_id', sa.Integer(), nullable=False),
        sa.Column('team_id', sa.Integer(), nullable=False),
        sa.Column('assigned_by', sa.Integer(), nullable=True),
        sa.Column('assigned_at', sa.DateTime(), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
        sa.Column('is_active', sa.Integer(), nullable=False, server_default='1'),
        sa.PrimaryKeyConstraint('id', name='pk_responder_teams'),
        sa.UniqueConstraint('responder_id', 'team_id', name='uq_responder_team'),
        sa.ForeignKeyConstraint(['responder_id'], ['users.id'], name='fk_responder_teams_responder_id_users', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['team_id'], ['rescue_teams.id'], name='fk_responder_teams_team_id_rescue_teams', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['assigned_by'], ['users.id'], name='fk_responder_teams_assigned_by_users', ondelete='SET NULL'),
    )
    op.create_index('ix_responder_teams_id', 'responder_teams', ['id'], unique=False)
    op.create_index('ix_responder_teams_responder_id', 'responder_teams', ['responder_id'], unique=False)
    op.create_index('ix_responder_teams_team_id', 'responder_teams', ['team_id'], unique=False)
    
    # Create audit_logs (references users)
    op.create_table(
        'audit_logs',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=True),
        sa.Column('user_role', sa.String(), nullable=True),
        sa.Column('action', sa.String(), nullable=False),
        sa.Column('entity_type', sa.String(), nullable=True),
        sa.Column('entity_id', sa.String(), nullable=True),
        sa.Column('details', sa.Text(), nullable=True),
        sa.Column('ip_address', sa.String(), nullable=True),
        sa.Column('created_at', sa.DateTime(), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
        sa.PrimaryKeyConstraint('id', name='pk_audit_logs'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], name='fk_audit_logs_user_id_users', ondelete='SET NULL'),
    )
    op.create_index('ix_audit_logs_id', 'audit_logs', ['id'], unique=False)
    op.create_index('ix_audit_logs_user_id', 'audit_logs', ['user_id'], unique=False)
    op.create_index('ix_audit_logs_action', 'audit_logs', ['action'], unique=False)
    
    # Create notification_preferences (references users)
    op.create_table(
        'notification_preferences',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('email_enabled', sa.Boolean(), nullable=False, server_default='1'),
        sa.Column('sms_enabled', sa.Boolean(), nullable=False, server_default='0'),
        sa.Column('push_enabled', sa.Boolean(), nullable=False, server_default='1'),
        sa.Column('sos_alerts', sa.Boolean(), nullable=False, server_default='1'),
        sa.Column('disaster_alerts', sa.Boolean(), nullable=False, server_default='1'),
        sa.Column('family_checkins', sa.Boolean(), nullable=False, server_default='1'),
        sa.Column('marketing', sa.Boolean(), nullable=False, server_default='0'),
        sa.Column('created_at', sa.DateTime(), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
        sa.Column('updated_at', sa.DateTime(), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
        sa.PrimaryKeyConstraint('id', name='pk_notification_preferences'),
        sa.UniqueConstraint('user_id', name='uq_notification_preferences_user_id'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], name='fk_notification_preferences_user_id_users', ondelete='CASCADE'),
    )
    op.create_index('ix_notification_preferences_id', 'notification_preferences', ['id'], unique=False)
    op.create_index('ix_notification_preferences_user_id', 'notification_preferences', ['user_id'], unique=True)
    
    # Create notifications (references users)
    op.create_table(
        'notifications',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('type', sa.String(), nullable=False),
        sa.Column('channel', sa.String(), nullable=False),
        sa.Column('provider', sa.String(), nullable=True),
        sa.Column('recipient', sa.String(), nullable=False),
        sa.Column('subject', sa.String(), nullable=True),
        sa.Column('body', sa.Text(), nullable=False),
        sa.Column('status', sa.String(), nullable=False, server_default='pending'),
        sa.Column('provider_message_id', sa.String(), nullable=True),
        sa.Column('error_message', sa.Text(), nullable=True),
        sa.Column('sent_at', sa.DateTime(), nullable=True),
        sa.Column('read_at', sa.DateTime(), nullable=True),
        sa.Column('created_at', sa.DateTime(), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
        sa.PrimaryKeyConstraint('id', name='pk_notifications'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], name='fk_notifications_user_id_users', ondelete='CASCADE'),
    )
    op.create_index('ix_notifications_id', 'notifications', ['id'], unique=False)
    op.create_index('ix_notifications_user_id', 'notifications', ['user_id'], unique=False)
    
    # Add foreign keys that reference tables created after users
    # Use batch mode for SQLite compatibility
    with op.batch_alter_table('users') as batch_op:
        batch_op.create_foreign_key('fk_users_family_group_id_family_groups', 'family_groups', ['family_group_id'], ['id'], ondelete='SET NULL')
        batch_op.create_foreign_key('fk_users_approved_by_users', 'users', ['approved_by'], ['id'], ondelete='SET NULL')


def downgrade() -> None:
    """Drop all tables."""
    # Drop foreign keys first (using batch mode for SQLite)
    with op.batch_alter_table('users') as batch_op:
        batch_op.drop_constraint('fk_users_family_group_id_family_groups', type_='foreignkey')
        batch_op.drop_constraint('fk_users_approved_by_users', type_='foreignkey')
    
    # Drop tables in reverse dependency order
    op.drop_table('notifications')
    op.drop_table('notification_preferences')
    op.drop_table('audit_logs')
    op.drop_table('responder_teams')
    op.drop_table('family_members')
    op.drop_table('sos_requests')
    op.drop_table('shelters')
    op.drop_table('alerts')
    op.drop_table('family_groups')
    op.drop_table('rescue_teams')
    op.drop_table('users')