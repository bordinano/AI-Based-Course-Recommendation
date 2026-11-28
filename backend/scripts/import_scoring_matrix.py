#!/usr/bin/env python
"""Import a counselor-approved scoring matrix from a JSON file."""

import json
import sys
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy import select

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.database import SessionLocal
from app.models import (
    AcademicProgram,
    CareerWeight,
    Interest,
    InterestWeight,
    ProgramAptitudeWeight,
    RecommendationComponentWeight,
    ScoringMatrixVersion,
    SkillCategory,
)


def _weight(value, label: str, allow_zero: bool = False) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"{label} must be a number")
    result = float(value)
    if result < 0 or (result == 0 and not allow_zero):
        raise ValueError(f"{label} must be {'non-negative' if allow_zero else 'greater than zero'}")
    return result


def _resolve(mapping: dict[str, int], name: str, kind: str) -> int:
    normalized = name.strip()
    try:
        return mapping[normalized]
    except KeyError as exc:
        raise ValueError(f"Unknown {kind}: {normalized}") from exc


def import_matrix(db, payload: dict) -> ScoringMatrixVersion:
    version = str(payload.get("version", "")).strip()
    approved_by = str(payload.get("approved_by", "")).strip()
    description = str(payload.get("description", "")).strip()
    component_data = payload.get("component_weights")
    aptitude_data = payload.get("program_aptitude_weights")
    interest_data = payload.get("interest_weights")
    career_data = payload.get("career_weights", [])

    if not version or not approved_by:
        raise ValueError("Provide a matrix version and counselor name in approved_by")
    if not isinstance(component_data, dict):
        raise ValueError("component_weights must be a JSON object")
    if not isinstance(aptitude_data, list) or not isinstance(interest_data, list):
        raise ValueError("Program aptitude and interest mappings must be JSON arrays")
    if not isinstance(career_data, list):
        raise ValueError("career_weights must be a JSON array when provided")

    component_weights = {
        str(component).strip(): _weight(weight, f"{component} component weight", allow_zero=True)
        for component, weight in component_data.items()
    }
    if not {"aptitude", "interest"}.issubset(component_weights):
        raise ValueError("component_weights must include aptitude and interest")
    if set(component_weights) - {"aptitude", "interest", "career"}:
        raise ValueError("Only aptitude, interest, and career component weights are supported")
    if abs(sum(component_weights.values()) - 1.0) > 1e-6:
        raise ValueError("Counselor-approved component weights must sum to 1")

    programs = {
        name: program_id
        for program_id, name in db.execute(
            select(AcademicProgram.id, AcademicProgram.name).where(
                AcademicProgram.is_active.is_(True)
            )
        ).all()
    }
    categories = {
        name: category_id
        for category_id, name in db.execute(
            select(SkillCategory.id, SkillCategory.name)
        ).all()
    }
    interests = {
        name: interest_id
        for interest_id, name in db.execute(select(Interest.id, Interest.name)).all()
    }
    if not programs or not categories or not interests:
        raise ValueError("Seed active programs, skill categories, and interests first")

    aptitude_rows = []
    aptitude_programs = set()
    for row in aptitude_data:
        program_id = _resolve(programs, row.get("program", ""), "program")
        category_id = _resolve(categories, row.get("category", ""), "aptitude category")
        aptitude_rows.append(
            (program_id, category_id, _weight(row.get("weight"), "aptitude mapping weight"))
        )
        aptitude_programs.add(program_id)

    interest_rows = []
    interest_programs = set()
    for row in interest_data:
        program_id = _resolve(programs, row.get("program", ""), "program")
        interest_id = _resolve(interests, row.get("interest", ""), "interest")
        interest_rows.append(
            (program_id, interest_id, _weight(row.get("weight"), "interest mapping weight"))
        )
        interest_programs.add(program_id)

    career_rows = []
    career_programs = set()
    for row in career_data:
        program_id = _resolve(programs, row.get("program", ""), "program")
        career_name = str(row.get("career", "")).strip()
        if not career_name:
            raise ValueError("Each career mapping needs a career name")
        career_rows.append(
            (program_id, career_name, _weight(row.get("weight"), "career mapping weight"))
        )
        career_programs.add(program_id)

    missing_aptitude = set(programs.values()) - aptitude_programs
    missing_interest = set(programs.values()) - interest_programs
    if missing_aptitude or missing_interest:
        missing_names = [
            name
            for name, program_id in programs.items()
            if program_id in missing_aptitude or program_id in missing_interest
        ]
        raise ValueError(
            "Every active program needs aptitude and interest mappings; incomplete: "
            + ", ".join(missing_names)
        )
    if component_weights.get("career", 0) > 0 and set(programs.values()) - career_programs:
        raise ValueError("A positive career component weight requires career mappings for every active program")

    if db.query(ScoringMatrixVersion.id).filter_by(version=version).first():
        raise ValueError(f"Matrix version already exists: {version}")

    db.query(ScoringMatrixVersion).filter(
        ScoringMatrixVersion.is_active.is_(True)
    ).update({ScoringMatrixVersion.is_active: False}, synchronize_session=False)

    matrix = ScoringMatrixVersion(
        version=version,
        description=description or None,
        is_active=True,
        is_approved=True,
        approved_by=approved_by,
        approved_at=datetime.now(UTC),
    )
    db.add(matrix)
    db.flush()

    db.add_all(
        RecommendationComponentWeight(
            matrix_version_id=matrix.id,
            component=component,
            weight=weight,
        )
        for component, weight in component_weights.items()
    )
    db.add_all(
        ProgramAptitudeWeight(
            matrix_version_id=matrix.id,
            academic_program_id=program_id,
            skill_category_id=category_id,
            weight=weight,
        )
        for program_id, category_id, weight in aptitude_rows
    )
    db.add_all(
        InterestWeight(
            matrix_version_id=matrix.id,
            academic_program_id=program_id,
            interest_id=interest_id,
            weight=weight,
        )
        for program_id, interest_id, weight in interest_rows
    )
    db.add_all(
        CareerWeight(
            matrix_version_id=matrix.id,
            academic_program_id=program_id,
            career_name=career_name,
            weight=weight,
        )
        for program_id, career_name, weight in career_rows
    )
    db.flush()
    return matrix


def main() -> int:
    if len(sys.argv) != 2:
        print("Usage: python scripts/import_scoring_matrix.py <approved-matrix.json>")
        return 2

    matrix_path = Path(sys.argv[1])
    try:
        payload = json.loads(matrix_path.read_text(encoding="utf-8"))
        with SessionLocal.begin() as db:
            matrix = import_matrix(db, payload)
            print(f"Activated counselor-approved scoring matrix {matrix.version}")
    except (OSError, json.JSONDecodeError, ValueError) as exc:
        print(f"Could not import scoring matrix: {exc}")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
