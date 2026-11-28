from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.skill_category import SkillCategory
    from app.models.interest import Interest
    from app.models.academic_program import AcademicProgram


class ScoringMatrixVersion(Base):
    __tablename__ = "scoring_matrix_versions"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True,
    )

    version: Mapped[str] = mapped_column(
        String(50),
        unique=True,
        nullable=False,
    )

    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False,
    )

    is_approved: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False,
    )

    approved_by: Mapped[str | None] = mapped_column(String(150), nullable=True)

    approved_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    aptitude_weights: Mapped[list["AptitudeWeight"]] = relationship(
        "AptitudeWeight",
        back_populates="matrix_version",
        cascade="all, delete-orphan",
    )

    interest_weights: Mapped[list["InterestWeight"]] = relationship(
        "InterestWeight",
        back_populates="matrix_version",
        cascade="all, delete-orphan",
    )

    career_weights: Mapped[list["CareerWeight"]] = relationship(
        "CareerWeight",
        back_populates="matrix_version",
        cascade="all, delete-orphan",
    )

    program_aptitude_weights: Mapped[list["ProgramAptitudeWeight"]] = relationship(
        "ProgramAptitudeWeight",
        back_populates="matrix_version",
        cascade="all, delete-orphan",
    )

    component_weights: Mapped[list["RecommendationComponentWeight"]] = relationship(
        "RecommendationComponentWeight",
        back_populates="matrix_version",
        cascade="all, delete-orphan",
    )

    assessment_results: Mapped[list["AssessmentResult"]] = relationship(
        "AssessmentResult",
        back_populates="matrix_version",
    )


class AptitudeWeight(Base):
    __tablename__ = "aptitude_weights"

    __table_args__ = (
        UniqueConstraint(
            "matrix_version_id",
            "skill_category_id",
            name="uq_aptitude_weight_matrix_category",
        ),
    )

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True,
    )

    matrix_version_id: Mapped[int] = mapped_column(
        ForeignKey("scoring_matrix_versions.id", ondelete="CASCADE"),
        nullable=False,
    )

    skill_category_id: Mapped[int] = mapped_column(
        ForeignKey("skill_categories.id", ondelete="RESTRICT"),
        nullable=False,
    )

    weight: Mapped[float] = mapped_column(
        Float,
        nullable=False,
    )

    matrix_version: Mapped["ScoringMatrixVersion"] = relationship(
        "ScoringMatrixVersion",
        back_populates="aptitude_weights",
    )

    skill_category: Mapped["SkillCategory"] = relationship(
        "SkillCategory",
    )


class ProgramAptitudeWeight(Base):
    __tablename__ = "program_aptitude_weights"

    __table_args__ = (
        UniqueConstraint(
            "matrix_version_id",
            "skill_category_id",
            "academic_program_id",
            name="uq_program_aptitude_weight_matrix_category_program",
        ),
        CheckConstraint("weight > 0", name="ck_program_aptitude_weight_positive"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    matrix_version_id: Mapped[int] = mapped_column(
        ForeignKey("scoring_matrix_versions.id", ondelete="CASCADE"), nullable=False
    )
    skill_category_id: Mapped[int] = mapped_column(
        ForeignKey("skill_categories.id", ondelete="RESTRICT"), nullable=False
    )
    academic_program_id: Mapped[int] = mapped_column(
        ForeignKey("academic_programs.id", ondelete="RESTRICT"), nullable=False
    )
    weight: Mapped[float] = mapped_column(Float, nullable=False)

    matrix_version: Mapped["ScoringMatrixVersion"] = relationship(
        "ScoringMatrixVersion", back_populates="program_aptitude_weights"
    )
    skill_category: Mapped["SkillCategory"] = relationship("SkillCategory")
    academic_program: Mapped["AcademicProgram"] = relationship("AcademicProgram")


class RecommendationComponentWeight(Base):
    __tablename__ = "recommendation_component_weights"

    __table_args__ = (
        UniqueConstraint(
            "matrix_version_id", "component", name="uq_matrix_component_weight"
        ),
        CheckConstraint(
            "component IN ('aptitude', 'interest', 'career')",
            name="ck_recommendation_component_name",
        ),
        CheckConstraint(
            "weight >= 0 AND weight <= 1",
            name="ck_recommendation_component_weight_range",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    matrix_version_id: Mapped[int] = mapped_column(
        ForeignKey("scoring_matrix_versions.id", ondelete="CASCADE"), nullable=False
    )
    component: Mapped[str] = mapped_column(String(20), nullable=False)
    weight: Mapped[float] = mapped_column(Float, nullable=False)

    matrix_version: Mapped["ScoringMatrixVersion"] = relationship(
        "ScoringMatrixVersion", back_populates="component_weights"
    )


class InterestWeight(Base):
    __tablename__ = "interest_weights"

    __table_args__ = (
        UniqueConstraint(
            "matrix_version_id",
            "interest_id",
            "academic_program_id",
            name="uq_interest_weight_matrix_interest_program",
        ),
    )

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True,
    )

    matrix_version_id: Mapped[int] = mapped_column(
        ForeignKey("scoring_matrix_versions.id", ondelete="CASCADE"),
        nullable=False,
    )

    interest_id: Mapped[int] = mapped_column(
        ForeignKey("interests.id", ondelete="RESTRICT"),
        nullable=False,
    )

    academic_program_id: Mapped[int] = mapped_column(
        ForeignKey("academic_programs.id", ondelete="RESTRICT"),
        nullable=False,
    )

    weight: Mapped[float] = mapped_column(
        Float,
        nullable=False,
    )

    matrix_version: Mapped["ScoringMatrixVersion"] = relationship(
        "ScoringMatrixVersion",
        back_populates="interest_weights",
    )

    interest: Mapped["Interest"] = relationship("Interest")

    academic_program: Mapped["AcademicProgram"] = relationship("AcademicProgram")


class CareerWeight(Base):
    __tablename__ = "career_weights"

    __table_args__ = (
        UniqueConstraint(
            "matrix_version_id",
            "career_name",
            "academic_program_id",
            name="uq_career_weight_matrix_career_program",
        ),
    )

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True,
    )

    matrix_version_id: Mapped[int] = mapped_column(
        ForeignKey("scoring_matrix_versions.id", ondelete="CASCADE"),
        nullable=False,
    )

    career_name: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
    )

    academic_program_id: Mapped[int] = mapped_column(
        ForeignKey("academic_programs.id", ondelete="RESTRICT"),
        nullable=False,
    )

    weight: Mapped[float] = mapped_column(
        Float,
        nullable=False,
    )

    matrix_version: Mapped["ScoringMatrixVersion"] = relationship(
        "ScoringMatrixVersion",
        back_populates="career_weights",
    )

    academic_program: Mapped["AcademicProgram"] = relationship("AcademicProgram")
