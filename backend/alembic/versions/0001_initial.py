"""initial schema

Revision ID: 0001
Revises: 
Create Date: 2024-01-01 00:00:00.000000
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = '0001'
down_revision = None
branch_labels = None
depends_on = None

def upgrade():
    op.create_table('users',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('email', sa.String(255), nullable=False),
        sa.Column('full_name', sa.String(255), nullable=True),
        sa.Column('hashed_pwd', sa.String(255), nullable=False),
        sa.Column('role', sa.String(50), nullable=False, server_default='operator'),
        sa.Column('is_active', sa.Boolean(), nullable=True, server_default='true'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()')),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('email')
    )
    op.create_index('ix_users_email', 'users', ['email'])

    op.create_table('printer_groups',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('location', sa.String(255), nullable=True),
        sa.Column('department', sa.String(255), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()')),
        sa.PrimaryKeyConstraint('id')
    )

    op.create_table('printers',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('ip_address', sa.String(50), nullable=False),
        sa.Column('brand', sa.String(50), nullable=False),
        sa.Column('model', sa.String(255), nullable=True),
        sa.Column('group_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('snmp_community', sa.String(100), nullable=True, server_default='public'),
        sa.Column('snmp_version', sa.SmallInteger(), nullable=True, server_default='2'),
        sa.Column('poll_interval', sa.Integer(), nullable=True, server_default='60'),
        sa.Column('is_active', sa.Boolean(), nullable=True, server_default='true'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()')),
        sa.Column('last_seen', sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(['group_id'], ['printer_groups.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('ip_address')
    )

    op.create_table('printer_status',
        sa.Column('printer_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('status', sa.String(50), nullable=False),
        sa.Column('status_msg', sa.String(500), nullable=True),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()')),
        sa.ForeignKeyConstraint(['printer_id'], ['printers.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('printer_id')
    )

    op.create_table('toner_readings',
        sa.Column('id', sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column('printer_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('cartridge', sa.String(50), nullable=False),
        sa.Column('level_pct', sa.SmallInteger(), nullable=False),
        sa.Column('recorded_at', sa.DateTime(timezone=True), server_default=sa.text('now()')),
        sa.ForeignKeyConstraint(['printer_id'], ['printers.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_toner_printer', 'toner_readings', ['printer_id', 'recorded_at'])

    op.create_table('toner_predictions',
        sa.Column('printer_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('cartridge', sa.String(50), nullable=False),
        sa.Column('daily_usage_pct', sa.Float(), nullable=True),
        sa.Column('days_remaining', sa.Float(), nullable=True),
        sa.Column('depletion_date', sa.Date(), nullable=True),
        sa.Column('computed_at', sa.DateTime(timezone=True), server_default=sa.text('now()')),
        sa.ForeignKeyConstraint(['printer_id'], ['printers.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('printer_id', 'cartridge')
    )

    op.create_table('printer_events',
        sa.Column('id', sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column('printer_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('event_type', sa.String(100), nullable=False),
        sa.Column('severity', sa.String(20), nullable=False),
        sa.Column('message', sa.String(1000), nullable=True),
        sa.Column('occurred_at', sa.DateTime(timezone=True), server_default=sa.text('now()')),
        sa.Column('resolved_at', sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(['printer_id'], ['printers.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_events_printer', 'printer_events', ['printer_id', 'occurred_at'])

    op.create_table('alert_rules',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('rule_type', sa.String(100), nullable=False),
        sa.Column('threshold', sa.Integer(), nullable=True),
        sa.Column('applies_to', sa.String(50), nullable=True, server_default='all'),
        sa.Column('printer_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('channels', postgresql.JSONB(), nullable=True, server_default='[]'),
        sa.Column('throttle_mins', sa.Integer(), nullable=True, server_default='60'),
        sa.Column('is_active', sa.Boolean(), nullable=True, server_default='true'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()')),
        sa.ForeignKeyConstraint(['printer_id'], ['printers.id']),
        sa.PrimaryKeyConstraint('id')
    )

    op.create_table('alert_log',
        sa.Column('id', sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column('rule_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('printer_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('channel', sa.String(50), nullable=True),
        sa.Column('sent_at', sa.DateTime(timezone=True), server_default=sa.text('now()')),
        sa.ForeignKeyConstraint(['printer_id'], ['printers.id']),
        sa.ForeignKeyConstraint(['rule_id'], ['alert_rules.id']),
        sa.PrimaryKeyConstraint('id')
    )

    op.create_table('notification_channels',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('channel', sa.String(50), nullable=False),
        sa.Column('config', postgresql.JSONB(), nullable=False),
        sa.Column('is_active', sa.Boolean(), nullable=True, server_default='true'),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()')),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('channel')
    )

def downgrade():
    op.drop_table('notification_channels')
    op.drop_table('alert_log')
    op.drop_table('alert_rules')
    op.drop_index('ix_events_printer', 'printer_events')
    op.drop_table('printer_events')
    op.drop_table('toner_predictions')
    op.drop_index('ix_toner_printer', 'toner_readings')
    op.drop_table('toner_readings')
    op.drop_table('printer_status')
    op.drop_table('printers')
    op.drop_table('printer_groups')
    op.drop_index('ix_users_email', 'users')
    op.drop_table('users')
