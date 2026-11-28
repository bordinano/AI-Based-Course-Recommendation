from collections import defaultdict
from math import isclose
from typing import Optional

from sqlalchemy.orm import Session, joinedload

from app.models.academic_program import AcademicProgram
from app.models.assessment_attempt import AssessmentAttempt
from app.models.assessment_result import (
    AssessmentResult,
    RecommendedProgram,
    RecommendedSchool,
)
from app.models.interest import Interest
from app.models.school import School
from app.models.school_program import SchoolProgram
from app.models.scoring_matrix import (
    CareerWeight,
    InterestWeight,
    ProgramAptitudeWeight,
    RecommendationComponentWeight,
    ScoringMatrixVersion,
)
from app.models.student import Student
from app.models.student_interest import StudentInterest
from app.models.skill_category import SkillCategory
from app.services.scoring import (
    calculate_aptitude_scores,
    calculate_career_scores,
    calculate_interest_scores,
    get_active_matrix_version,
)
from app.services.explanation import (
    ProvisionalRankingError,
    generate_recommendation_explanations,
    rank_programs_provisionally,
)


class RecommendationConfigurationError(RuntimeError):
    """Raised when scoring, ranking, or recommendation data is unavailable."""


def _load_component_weights(
    db: Session, matrix_version_id: int
) -> dict[str, float]:
    rows = (
        db.query(RecommendationComponentWeight)
        .filter(RecommendationComponentWeight.matrix_version_id == matrix_version_id)
        .all()
    )
    weights = {row.component: row.weight for row in rows}

    if not {"aptitude", "interest"}.issubset(weights):
        raise RecommendationConfigurationError(
            "The active scoring matrix needs counselor-approved aptitude and interest weights."
        )
    if any(weight < 0 or weight > 1 for weight in weights.values()) or not isclose(
        sum(weights.values()), 1.0, rel_tol=0.0, abs_tol=1e-6
    ):
        raise RecommendationConfigurationError(
            "The active scoring matrix component weights must be between 0 and 1 and sum to 1."
        )
    return weights


def _component_mapping_rows(db: Session, matrix_version_id: int):
    aptitude_rows = (
        db.query(ProgramAptitudeWeight)
        .filter(ProgramAptitudeWeight.matrix_version_id == matrix_version_id)
        .all()
    )
    interest_rows = (
        db.query(InterestWeight)
        .filter(InterestWeight.matrix_version_id == matrix_version_id)
        .all()
    )
    career_rows = (
        db.query(CareerWeight)
        .filter(CareerWeight.matrix_version_id == matrix_version_id)
        .all()
    )

    aptitude_by_program = defaultdict(list)
    interest_by_program = defaultdict(list)
    career_by_program = defaultdict(list)
    for row in aptitude_rows:
        aptitude_by_program[row.academic_program_id].append(row)
    for row in interest_rows:
        interest_by_program[row.academic_program_id].append(row)
    for row in career_rows:
        career_by_program[row.academic_program_id].append(row)

    return aptitude_by_program, interest_by_program, career_by_program


def _weighted_aptitude_score(
    aptitude_scores: dict[int, float], mappings: list[ProgramAptitudeWeight]
) -> float | None:
    mapped = [
        (aptitude_scores[row.skill_category_id], row.weight)
        for row in mappings
        if row.skill_category_id in aptitude_scores and row.weight > 0
    ]
    total_weight = sum(weight for _, weight in mapped)
    if not mapped or total_weight <= 0:
        return None
    return round(sum(score * weight for score, weight in mapped) / total_weight, 2)


def _weighted_interest_score(
    selected_interest_ids: set[int], mappings: list[InterestWeight]
) -> float | None:
    total_weight = sum(row.weight for row in mappings)
    if total_weight <= 0:
        return None
    matched_weight = sum(
        row.weight for row in mappings if row.interest_id in selected_interest_ids
    )
    return round(100 * matched_weight / total_weight, 2)


def _weighted_career_score(
    preferred_career: str | None, mappings: list[CareerWeight]
) -> float | None:
    if not preferred_career or not mappings:
        return None
    total_weight = sum(row.weight for row in mappings)
    if total_weight <= 0:
        return None
    career_key = preferred_career.strip().casefold()
    matched_weight = sum(
        row.weight
        for row in mappings
        if row.career_name.strip().casefold() == career_key
    )
    return round(100 * matched_weight / total_weight, 2)


def _hybrid_score(
    component_weights: dict[str, float],
    aptitude_score: float,
    interest_score: float,
    career_score: float | None,
) -> float:
    scores = {"aptitude": aptitude_score, "interest": interest_score}
    if career_score is not None:
        scores["career"] = career_score

    applicable_weight = sum(component_weights[key] for key in scores)
    if applicable_weight <= 0:
        raise RecommendationConfigurationError(
            "No approved recommendation weights apply to this student profile."
        )

    return round(
        sum(scores[key] * component_weights[key] for key in scores)
        / applicable_weight,
        2,
    )


def generate_recommendations(
    db: Session,
    attempt_id: int,
    top_n: int = 5,
) -> AssessmentResult:
    """Rank programs with validated scoring or clearly labeled provisional AI guidance."""
    attempt = db.query(AssessmentAttempt).filter(AssessmentAttempt.id == attempt_id).first()
    if not attempt:
        raise ValueError("Attempt not found")
    if attempt.status != "completed":
        raise ValueError("Attempt not completed")

    existing_result = (
        db.query(AssessmentResult)
        .filter(AssessmentResult.attempt_id == attempt_id)
        .first()
    )
    if existing_result:
        return existing_result

    student = db.query(Student).filter(Student.id == attempt.student_id).first()
    if not student:
        raise ValueError("Student not found")

    matrix_version = get_active_matrix_version(db)
    provisional_mode = matrix_version is None
    if provisional_mode:
        matrix_version = (
            db.query(ScoringMatrixVersion)
            .filter(ScoringMatrixVersion.version == "nvidia-provisional-v1")
            .first()
        )
        if not matrix_version:
            matrix_version = ScoringMatrixVersion(
                version="nvidia-provisional-v1",
                description="Provisional AI ranking; not counselor validated.",
                is_active=False,
                is_approved=False,
            )
            db.add(matrix_version)
            db.flush()

        component_weights = {}
        aptitude_by_program, interest_by_program, career_by_program = {}, {}, {}
    else:
        component_weights = _load_component_weights(db, matrix_version.id)
        aptitude_by_program, interest_by_program, career_by_program = _component_mapping_rows(
            db, matrix_version.id
        )

    aptitude_scores = calculate_aptitude_scores(db, attempt_id)
    interest_scores = (
        calculate_interest_scores(db, student.id, matrix_version.id)
        if not provisional_mode
        else {}
    )
    career_scores = (
        calculate_career_scores(db, student.id, matrix_version.id)
        if not provisional_mode
        else {}
    )

    student_interest_rows = (
        db.query(StudentInterest)
        .filter(StudentInterest.student_id == student.id)
        .all()
    )
    selected_interest_ids = {
        row.interest_id for row in student_interest_rows if row.interest_id is not None
    }
    other_interests = [
        row.other_interest.strip()
        for row in student_interest_rows
        if row.other_interest and row.other_interest.strip()
    ]
    matched_interest_names = [
        name
        for (name,) in db.query(Interest.name)
        .filter(Interest.id.in_(selected_interest_ids))
        .order_by(Interest.name)
        .all()
    ] if selected_interest_ids else []

    category_names = {
        category.id: category.name
        for category in db.query(SkillCategory).all()
    }
    active_programs = (
        db.query(AcademicProgram)
        .filter(AcademicProgram.is_active.is_(True))
        .order_by(AcademicProgram.id)
        .all()
    )

    scored_programs = []
    if provisional_mode:
        aptitude_profile = [
            {"name": category_names[category_id], "score": score}
            for category_id, score in aptitude_scores.items()
            if category_id in category_names
        ]
        try:
            provisional_rows = rank_programs_provisionally(
                aptitude_profile=aptitude_profile,
                interests=matched_interest_names + other_interests,
                preferred_career=student.preferred_career,
                programs=[
                    {
                        "program_id": program.id,
                        "name": program.name,
                        "degree_level": program.degree_level,
                        "description": program.description,
                    }
                    for program in active_programs
                ],
                top_n=top_n,
            )
        except ProvisionalRankingError as exc:
            raise RecommendationConfigurationError(str(exc)) from exc

        programs_by_id = {program.id: program for program in active_programs}
        for row in provisional_rows:
            program = programs_by_id.get(row["program_id"])
            if not program:
                continue
            row["program"] = program
            row["aptitude"] = row["aptitude_fit"]
            row["interest"] = row["interest_fit"]
            row["career"] = row["career_fit"]
            row["final"] = row["fit_score"]
            scored_programs.append(row)
    else:
        for program in active_programs:
            aptitude_mappings = aptitude_by_program.get(program.id, [])
            interest_mappings = interest_by_program.get(program.id, [])
            aptitude_score = _weighted_aptitude_score(aptitude_scores, aptitude_mappings)
            interest_score = _weighted_interest_score(selected_interest_ids, interest_mappings)

            # Programs without either counselor-approved aptitude or interest
            # mappings are not eligible for a ranked recommendation.
            if aptitude_score is None or interest_score is None:
                continue

            career_score = _weighted_career_score(
                student.preferred_career,
                career_by_program.get(program.id, []),
            )
            final_score = _hybrid_score(
                component_weights, aptitude_score, interest_score, career_score
            )
            matched_aptitudes = [
                category_names[row.skill_category_id]
                for row in aptitude_mappings
                if row.skill_category_id in category_names
                and aptitude_scores.get(row.skill_category_id, 0) > 0
            ]
            scored_programs.append(
                {
                    "program": program,
                    "aptitude": aptitude_score,
                    "interest": interest_score,
                    "career": career_score,
                    "final": final_score,
                    "matched_aptitudes": matched_aptitudes,
                }
            )

    if not scored_programs:
        raise RecommendationConfigurationError(
            "The active matrix has no active programs with both aptitude and interest mappings."
        )

    if not provisional_mode:
        scored_programs.sort(key=lambda row: (-row["final"], row["program"].id))
    selected_programs = scored_programs[: max(1, top_n)]
    result = AssessmentResult(
        attempt_id=attempt.id,
        matrix_version_id=matrix_version.id,
        aptitude_scores={str(key): value for key, value in aptitude_scores.items()},
        interest_scores={str(key): value for key, value in interest_scores.items()},
        career_scores={str(key): value for key, value in career_scores.items()},
        final_scores={str(row["program"].id): row["final"] for row in scored_programs},
    )
    db.add(result)
    db.flush()

    explanation_inputs = [
        {
            "program_name": row["program"].name,
            "aptitude_score": row["aptitude"],
            "interest_score": row["interest"],
            "career_score": row["career"],
            "matched_aptitudes": row["matched_aptitudes"],
            "matched_interests": matched_interest_names,
            "other_interests": other_interests,
        }
        for row in selected_programs
    ]
    explanations = (
        [row["explanation"] for row in selected_programs]
        if provisional_mode
        else generate_recommendation_explanations(explanation_inputs)
    )

    for rank, (row, explanation) in enumerate(zip(selected_programs, explanations), 1):
        program = row["program"]
        db.add(
            RecommendedProgram(
                result_id=result.id,
                academic_program_id=program.id,
                compatibility_score=row["final"],
                rank=rank,
                aptitude_component=row["aptitude"],
                interest_component=row["interest"],
                career_component=row["career"],
                explanation=explanation,
            )
        )

    selected_program_ids = [row["program"].id for row in selected_programs]
    school_programs = (
        db.query(SchoolProgram, School)
        .join(School, School.id == SchoolProgram.school_id)
        .filter(
            SchoolProgram.program_id.in_(selected_program_ids),
            School.is_active.is_(True),
        )
        .all()
    )
    for school_program, school in school_programs:
        db.add(
            RecommendedSchool(
                result_id=result.id,
                school_id=school.id,
                program_id=school_program.program_id,
                is_public=school.institution_type == "Public",
            )
        )

    db.commit()
    db.refresh(result)
    return result


def get_recommendation_results(
    db: Session,
    attempt_id: int,
    school_type_filter: Optional[str] = None,
) -> dict | None:
    """Return persisted recommendations, filtering institutions by type."""
    result = (
        db.query(AssessmentResult)
        .options(joinedload(AssessmentResult.matrix_version))
        .filter(AssessmentResult.attempt_id == attempt_id)
        .first()
    )
    if not result:
        return None

    rec_programs = (
        db.query(RecommendedProgram)
        .options(joinedload(RecommendedProgram.academic_program))
        .filter(RecommendedProgram.result_id == result.id)
        .order_by(RecommendedProgram.rank)
        .all()
    )
    program_ids = [item.academic_program_id for item in rec_programs]
    aptitude_by_category = {
        int(category_id): float(score)
        for category_id, score in result.aptitude_scores.items()
    }
    category_names = {
        category_id: name
        for category_id, name in db.query(SkillCategory.id, SkillCategory.name).all()
    }
    matched_skills_by_program: dict[int, list[str]] = {}
    if result.matrix_version.is_approved and program_ids:
        mapped_rows = (
            db.query(ProgramAptitudeWeight, SkillCategory.name)
            .join(SkillCategory, SkillCategory.id == ProgramAptitudeWeight.skill_category_id)
            .filter(
                ProgramAptitudeWeight.matrix_version_id == result.matrix_version_id,
                ProgramAptitudeWeight.academic_program_id.in_(program_ids),
            )
            .all()
        )
        mapped_by_program: dict[int, list[tuple[float, str]]] = defaultdict(list)
        for mapping, category_name in mapped_rows:
            score = aptitude_by_category.get(mapping.skill_category_id, 0.0)
            mapped_by_program[mapping.academic_program_id].append(
                (score * mapping.weight, category_name)
            )
        matched_skills_by_program = {
            program_id: [
                name for _, name in sorted(skills, reverse=True)[:3]
            ]
            for program_id, skills in mapped_by_program.items()
        }
    else:
        strongest_skills = [
            category_names[category_id]
            for category_id, score in sorted(
                aptitude_by_category.items(), key=lambda item: item[1], reverse=True
            )
            if category_id in category_names
        ][:3]
        matched_skills_by_program = {
            program_id: strongest_skills for program_id in program_ids
        }

    programs_data = []
    for recommendation in rec_programs:
        program = recommendation.academic_program
        if not program:
            continue
        programs_data.append(
            {
                "academic_program_id": program.id,
                "program_name": program.name,
                "degree_level": program.degree_level,
                "description": program.description,
                "compatibility_score": recommendation.compatibility_score,
                "rank": recommendation.rank,
                "components": {
                    "aptitude": recommendation.aptitude_component,
                    "interest": recommendation.interest_component,
                    "career": recommendation.career_component,
                },
                "matched_skills": matched_skills_by_program.get(
                    program.id, []
                ),
                "explanation": recommendation.explanation,
            }
        )

    rec_schools = (
        db.query(RecommendedSchool)
        .options(
            joinedload(RecommendedSchool.school),
            joinedload(RecommendedSchool.program),
        )
        .filter(RecommendedSchool.result_id == result.id)
        .all()
    )
    schools_data = []
    for recommendation in rec_schools:
        school = recommendation.school
        program = recommendation.program
        if not school or not program:
            continue
        if school_type_filter and school.institution_type != school_type_filter:
            continue
        schools_data.append(
            {
                "school_id": school.id,
                "school_name": school.name,
                "institution_type": school.institution_type,
                "address": school.address,
                "website_url": school.website_url,
                "program_offered": program.name,
                "program_id": program.id,
            }
        )

    return {
        "attempt_id": result.attempt_id,
        "matrix_version": result.matrix_version.version,
        "recommendation_mode": (
            "provisional_ai" if not result.matrix_version.is_approved else "validated"
        ),
        "recommended_programs": programs_data,
        "recommended_schools": schools_data,
    }
