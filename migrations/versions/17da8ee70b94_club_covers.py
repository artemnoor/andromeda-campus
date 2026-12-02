"""Store uploaded club covers with the catalog."""

import sqlalchemy as sa
from alembic import op

revision = "17da8ee70b94"
down_revision = "f48c03ea774b"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "club_covers",
        sa.Column("organization", sa.String(100), primary_key=True),
        sa.Column("content", sa.LargeBinary(), nullable=False),
        sa.ForeignKeyConstraint(["organization"], ["organizations.slug"], ondelete="CASCADE"),
    )


def downgrade():
    op.drop_table("club_covers")
