from sqlalchemy.orm import Session
from collections import defaultdict

from app.models.assessment_attempt import AssessmentAttempt
from app.models.student_response import StudentResponse
from app.models.assessment_question import AssessmentQuestion
from app.models.answer_option import AnswerOption
from app.models.skill_category import SkillCategory


def calculate_aptitude_scores(db: Session, attempt_id: int) -> dict[int, float]:
    """
    Calculate normalized aptitude scores (0-100) for each skill category.

    Scoring: Likert 1-5 per question, 10 questions per category
    Raw score range: 10-50 per category
    Normalized: ((raw - 10) / 40) * 100 = 0-100
    """
    # Get all responses for this attempt with answer option scores
    responses = (
        db.query(StudentResponse, AnswerOption.score, AssessmentQuestion.category_id)
        .join(AnswerOption, StudentResponse.answer_option_id == AnswerOption.id)
        .join(AssessmentQuestion, StudentResponse.question_id == AssessmentQuestion.id)
        .filter(StudentResponse.attempt_id == attempt_id)
        .all()
    )

    # Sum scores by category
    category_scores: dict[int, int] = defaultdict(int)
    category_question_counts: dict[int, int] = defaultdict(int)

    for response, score, category_id in responses:
        category_scores[category_id] += score
        category_question_counts[category_id] += 1

    # Normalize to 0-100
    normalized_scores = {}
    for category_id, raw_score in category_scores.items():
        num_questions = category_question_counts[category_id]
        if num_questions > 0:
            # Raw range: num_questions * 1 to num_questions * 5
            min_raw = num_questions * 1
            max_raw = num_questions * 5
            if max_raw > min_raw:
                normalized = ((raw_score - min_raw) / (max_raw - min_raw)) * 100
            else:
                normalized = 50.0  # Default if only 1 question
            normalized_scores[category_id] = round(normalized, 2)
        else:
            normalized_scores[category_id] = 0.0

    # Ensure all categories have a score (0 if no responses)
    all_categories = db.query(SkillCategory.id).all()
    for (cat_id,) in all_categories:
        if cat_id not in normalized_scores:
            normalized_scores[cat_id] = 0.0

    return normalized_scores


def get_active_matrix_version(db: Session):
    """Get the active counselor-approved scoring matrix, if one exists."""
    from app.models.scoring_matrix import ScoringMatrixVersion

    return (
        db.query(ScoringMatrixVersion)
        .filter(
            ScoringMatrixVersion.is_active.is_(True),
            ScoringMatrixVersion.is_approved.is_(True),
        )
        .first()
    )


def calculate_interest_scores(
    db: Session,
    student_id: int,
    matrix_version_id: int,
) -> dict[int, float]:
    """
    Calculate interest compatibility scores for each academic program.
    Returns dict of program_id -> normalized score (0-100).
    """
    from app.models.student_interest import StudentInterest
    from app.models.scoring_matrix import InterestWeight
    from app.models.academic_program import AcademicProgram

    """Score explicit student interests against counselor mappings.

    "Other" free-text entries are deliberately excluded until a counselor
    maps them; they must not create a fabricated compatibility bonus.
    """
    from collections import defaultdict

    student_interests = db.query(StudentInterest).filter(
        StudentInterest.student_id == student_id
    ).all()

    interest_ids = {
        si.interest_id for si in student_interests if si.interest_id is not None
    }

    # Get interest weights for this matrix version
    weights = db.query(InterestWeight).filter(
        InterestWeight.matrix_version_id == matrix_version_id
    ).all()

    matched_weights: dict[int, float] = defaultdict(float)
    total_weights: dict[int, float] = defaultdict(float)
    for weight in weights:
        total_weights[weight.academic_program_id] += weight.weight
        if weight.interest_id in interest_ids:
            matched_weights[weight.academic_program_id] += weight.weight

    # Return direct weighted coverage for each active program. This preserves
    # the meaning of a zero match and avoids ranking by sample-dependent min/max.
    all_programs = db.query(AcademicProgram.id).filter(AcademicProgram.is_active == True).all()
    program_scores: dict[int, float] = {}
    for (pid,) in all_programs:
        denominator = total_weights.get(pid, 0.0)
        program_scores[pid] = (
            round(100 * matched_weights.get(pid, 0.0) / denominator, 2)
            if denominator > 0
            else 0.0
        )

    return program_scores


def calculate_career_scores(
    db: Session,
    student_id: int,
    matrix_version_id: int,
) -> dict[int, float]:
    """Score a preferred career using explicit counselor mappings only."""
    from app.models.student import Student
    from app.models.scoring_matrix import CareerWeight
    from app.models.academic_program import AcademicProgram

    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        return {}

    preferred_career = student.preferred_career

    # Get career weights for this matrix version
    weights = db.query(CareerWeight).filter(
        CareerWeight.matrix_version_id == matrix_version_id
    ).all()

    if not preferred_career:
        return {}

    preferred_key = preferred_career.strip().casefold()
    matched_weights: dict[int, float] = defaultdict(float)
    total_weights: dict[int, float] = defaultdict(float)
    for weight in weights:
        total_weights[weight.academic_program_id] += weight.weight
        if weight.career_name.strip().casefold() == preferred_key:
            matched_weights[weight.academic_program_id] += weight.weight

    all_programs = db.query(AcademicProgram.id).filter(AcademicProgram.is_active == True).all()
    program_scores: dict[int, float] = {}
    for (pid,) in all_programs:
        denominator = total_weights.get(pid, 0.0)
        if denominator > 0:
            program_scores[pid] = round(
                100 * matched_weights.get(pid, 0.0) / denominator, 2
            )

    return program_scores
