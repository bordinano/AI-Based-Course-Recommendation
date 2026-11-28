from sqlalchemy.orm import Session

from app.models.skill_category import SkillCategory
from app.models.assessment_question import AssessmentQuestion
from app.models.answer_option import AnswerOption

QUESTIONS_PER_CATEGORY = 5


def get_active_assessment_questions(db: Session) -> list[AssessmentQuestion]:
    """Return up to five active questions per skill category in stable order."""
    questions = (
        db.query(AssessmentQuestion)
        .filter(AssessmentQuestion.is_active.is_(True))
        .order_by(AssessmentQuestion.category_id, AssessmentQuestion.id)
        .all()
    )
    counts: dict[int, int] = {}
    selected = []
    for question in questions:
        count = counts.get(question.category_id, 0)
        if count < QUESTIONS_PER_CATEGORY:
            selected.append(question)
            counts[question.category_id] = count + 1
    return selected


def get_assessment_questions(db: Session) -> list[SkillCategory]:
    """Return active skill categories with five questions and Likert options."""
    answer_options = db.query(AnswerOption).order_by(AnswerOption.score).all()
    questions_by_category: dict[int, list[AssessmentQuestion]] = {}
    for question in get_active_assessment_questions(db):
        questions_by_category.setdefault(question.category_id, []).append(question)

    categories = (
        db.query(SkillCategory)
        .filter(SkillCategory.id.in_(questions_by_category))
        .order_by(SkillCategory.id)
        .all()
    )

    for category in categories:
        category.questions = questions_by_category[category.id]
        for question in category.questions:
            question.answer_options = answer_options

    return categories
