"""Mark clubs with confirmed first-visit instructions."""

import sqlalchemy as sa
from alembic import op

revision = "af2712bc6f09"
down_revision = "17da8ee70b94"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "organizations", sa.Column("first_visit", sa.Boolean(), nullable=False, server_default=sa.false())
    )


def downgrade():
    op.drop_column("organizations", "first_visit")
