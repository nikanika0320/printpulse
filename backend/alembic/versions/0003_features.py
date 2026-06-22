"""add features: printer notes, alert_threshold, page_count, toner_replacements, audit_logs

Revision ID: 0003
Revises: 0002
Create Date: 2024-01-03 00:00:00.000000
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = '0003'
down_revision = '0002'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('printers', sa.Column('notes', sa.Text(), nullable=True))
    op.add_column('printers', sa.Column('alert_threshold', sa.Integer(), nullable=True))
    op.add_column('printers', sa.Column('page_count', sa.BigInteger(), server_default='0', nullable=False))
    op.add_column('printers', sa.Column('page_count_updated_at', sa.DateTime(timezone=True), nullable=True))

    op.create_table(
        'toner_replacements',
        sa.Column('id', sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column('printer_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('cartridge', sa.String(50), nullable=False),
        sa.Column('replaced_by', sa.String(255), nullable=True),
        sa.Column('replaced_at', sa.DateTime(timezone=True), server_default=sa.text('now()')),
        sa.Column('notes', sa.String(500), nullable=True),
        sa.ForeignKeyConstraint(['printer_id'], ['printers.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_toner_replacements_printer_id', 'toner_replacements', ['printer_id'])

    op.create_table(
        'audit_logs',
        sa.Column('id', sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column('user_email', sa.String(255), nullable=True),
        sa.Column('action', sa.String(100), nullable=False),
        sa.Column('resource_type', sa.String(50), nullable=True),
        sa.Column('resource_name', sa.String(255), nullable=True),
        sa.Column('details', sa.String(500), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()')),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_audit_logs_created_at', 'audit_logs', ['created_at'])


def downgrade():
    op.drop_index('ix_audit_logs_created_at', 'audit_logs')
    op.drop_table('audit_logs')
    op.drop_index('ix_toner_replacements_printer_id', 'toner_replacements')
    op.drop_table('toner_replacements')
    op.drop_column('printers', 'page_count_updated_at')
    op.drop_column('printers', 'page_count')
    op.drop_column('printers', 'alert_threshold')
    op.drop_column('printers', 'notes')
