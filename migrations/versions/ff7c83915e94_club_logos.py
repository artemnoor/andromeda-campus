"""Store club logos independently of cover images."""

import sqlalchemy as sa
from alembic import op

revision = "ff7c83915e94"
down_revision = "af2712bc6f09"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "club_logos",
        sa.Column("organization", sa.String(100), primary_key=True),
        sa.Column("content", sa.LargeBinary, nullable=True),
        sa.ForeignKeyConstraint(["organization"], ["organizations.slug"], ondelete="CASCADE"),
    )


def downgrade():
    op.drop_table("club_logos")
