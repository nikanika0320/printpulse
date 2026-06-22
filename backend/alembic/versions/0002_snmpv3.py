"""add snmpv3 fields

Revision ID: 0002
Revises: 0001
Create Date: 2024-01-02 00:00:00.000000
"""
from alembic import op
import sqlalchemy as sa

revision = '0002'
down_revision = '0001'
branch_labels = None
depends_on = None

def upgrade():
    op.add_column('printers', sa.Column('snmp_v3_username', sa.String(255), nullable=True))
    op.add_column('printers', sa.Column('snmp_v3_auth_protocol', sa.String(20), nullable=True))
    op.add_column('printers', sa.Column('snmp_v3_auth_password', sa.String(255), nullable=True))
    op.add_column('printers', sa.Column('snmp_v3_priv_protocol', sa.String(20), nullable=True))
    op.add_column('printers', sa.Column('snmp_v3_priv_password', sa.String(255), nullable=True))
    op.add_column('printers', sa.Column('snmp_v3_context_name', sa.String(255), nullable=True))

def downgrade():
    op.drop_column('printers', 'snmp_v3_context_name')
    op.drop_column('printers', 'snmp_v3_priv_password')
    op.drop_column('printers', 'snmp_v3_priv_protocol')
    op.drop_column('printers', 'snmp_v3_auth_password')
    op.drop_column('printers', 'snmp_v3_auth_protocol')
    op.drop_column('printers', 'snmp_v3_username')
