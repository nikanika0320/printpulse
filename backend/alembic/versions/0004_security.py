"""add security fields: 2FA, account lockout, audit ip

Revision ID: 0004
Revises: 0003
Create Date: 2026-06-22 00:00:00.000000
"""
from alembic import op
import sqlalchemy as sa

revision = '0004'
down_revision = '0003'
branch_labels = None
depends_on = None


def upgrade():
    # 2FA fields
    op.add_column('users', sa.Column('totp_secret', sa.String(64), nullable=True))
    op.add_column('users', sa.Column('totp_enabled', sa.Boolean(), nullable=False, server_default='false'))

    # Account lockout
    op.add_column('users', sa.Column('failed_login_attempts', sa.Integer(), nullable=False, server_default='0'))
    op.add_column('users', sa.Column('locked_until', sa.DateTime(timezone=True), nullable=True))

    # Enrich audit logs with IP + user agent
    op.add_column('audit_logs', sa.Column('ip_address', sa.String(45), nullable=True))
    op.add_column('audit_logs', sa.Column('user_agent', sa.String(255), nullable=True))


def downgrade():
    op.drop_column('users', 'totp_secret')
    op.drop_column('users', 'totp_enabled')
    op.drop_column('users', 'failed_login_attempts')
    op.drop_column('users', 'locked_until')
    op.drop_column('audit_logs', 'ip_address')
    op.drop_column('audit_logs', 'user_agent')
