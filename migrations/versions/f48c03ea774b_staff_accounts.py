"""Add individual staff accounts."""

import sqlalchemy as sa
from alembic import op

revision = "f48c03ea774b"
down_revision = "a018180e4064"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "staff_accounts",
        sa.Column("username", sa.String(64), primary_key=True),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("role", sa.String(16), nullable=False),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.Column("version", sa.String(40), nullable=False),
        sa.CheckConstraint("role IN ('admin','editor','moderator')", name="staff_role"),
    )


def downgrade():
    op.drop_table("staff_accounts")
