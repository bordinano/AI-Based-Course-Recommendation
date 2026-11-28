"""require approved, program-specific recommendation mappings

Revision ID: 8e1a16c4d902
Revises: 79f9850f08d6
Create Date: 2026-11-28
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "8e1a16c4d902"
down_revision: Union[str, Sequence[str], None] = "79f9850f08d6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "scoring_matrix_versions",
        sa.Column("is_approved", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    op.add_column(
        "scoring_matrix_versions",
        sa.Column("approved_by", sa.String(length=150), nullable=True),
    )
    op.add_column(
        "scoring_matrix_versions",
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
    )

    op.create_table(
        "program_aptitude_weights",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("matrix_version_id", sa.Integer(), nullable=False),
        sa.Column("skill_category_id", sa.Integer(), nullable=False),
        sa.Column("academic_program_id", sa.Integer(), nullable=False),
        sa.Column("weight", sa.Float(), nullable=False),
        sa.CheckConstraint("weight > 0", name="ck_program_aptitude_weight_positive"),
        sa.ForeignKeyConstraint(
            ["academic_program_id"], ["academic_programs.id"], ondelete="RESTRICT"
        ),
        sa.ForeignKeyConstraint(
            ["matrix_version_id"], ["scoring_matrix_versions.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["skill_category_id"], ["skill_categories.id"], ondelete="RESTRICT"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "matrix_version_id",
            "skill_category_id",
            "academic_program_id",
            name="uq_program_aptitude_weight_matrix_category_program",
        ),
    )
    op.create_index(
        op.f("ix_program_aptitude_weights_id"),
        "program_aptitude_weights",
        ["id"],
        unique=False,
    )

    op.create_table(
        "recommendation_component_weights",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("matrix_version_id", sa.Integer(), nullable=False),
        sa.Column("component", sa.String(length=20), nullable=False),
        sa.Column("weight", sa.Float(), nullable=False),
        sa.CheckConstraint(
            "component IN ('aptitude', 'interest', 'career')",
            name="ck_recommendation_component_name",
        ),
        sa.CheckConstraint(
            "weight >= 0 AND weight <= 1",
            name="ck_recommendation_component_weight_range",
        ),
        sa.ForeignKeyConstraint(
            ["matrix_version_id"], ["scoring_matrix_versions.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "matrix_version_id", "component", name="uq_matrix_component_weight"
        ),
    )
    op.create_index(
        op.f("ix_recommendation_component_weights_id"),
        "recommendation_component_weights",
        ["id"],
        unique=False,
    )

    op.alter_column(
        "recommended_programs",
        "career_component",
        existing_type=sa.Float(),
        nullable=True,
    )


def downgrade() -> None:
    op.alter_column(
        "recommended_programs",
        "career_component",
        existing_type=sa.Float(),
        nullable=False,
    )
    op.drop_index(
        op.f("ix_recommendation_component_weights_id"),
        table_name="recommendation_component_weights",
    )
    op.drop_table("recommendation_component_weights")
    op.drop_index(
        op.f("ix_program_aptitude_weights_id"),
        table_name="program_aptitude_weights",
    )
    op.drop_table("program_aptitude_weights")
    op.drop_column("scoring_matrix_versions", "approved_at")
    op.drop_column("scoring_matrix_versions", "approved_by")
    op.drop_column("scoring_matrix_versions", "is_approved")
