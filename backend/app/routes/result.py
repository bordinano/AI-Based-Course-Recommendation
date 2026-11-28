from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from pydantic import BaseModel, EmailStr

from app.database import get_db
from app.schemas.result import AssessmentResultResponse
from app.services.recommendation import (
    RecommendationConfigurationError,
    generate_recommendations,
    get_recommendation_results,
)
from app.services.email import send_results_email as send_email_service
from app.models.assessment_attempt import AssessmentAttempt
from app.models.student import Student


router = APIRouter(
    prefix="/assessment",
    tags=["Assessment Results"],
)


class SendResultsRequest(BaseModel):
    email: EmailStr


def _get_or_generate_results(
    db: Session,
    attempt_id: int,
    school_type_filter: str | None = None,
) -> dict:
    attempt = (
        db.query(AssessmentAttempt)
        .filter(AssessmentAttempt.id == attempt_id)
        .first()
    )
    if not attempt:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Assessment attempt not found",
        )
    if attempt.status != "completed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Complete the assessment before requesting recommendations",
        )

    results = get_recommendation_results(db, attempt_id, school_type_filter)
    if results is None:
        try:
            generate_recommendations(db, attempt_id)
        except RecommendationConfigurationError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=str(exc),
            ) from exc
        results = get_recommendation_results(db, attempt_id, school_type_filter)
    if results is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Recommendations could not be generated",
        )
    return results


@router.get(
    "/attempts/{attempt_id}/results",
    response_model=AssessmentResultResponse,
)
def get_assessment_results(
    attempt_id: int,
    school_type: str | None = Query(None, pattern="^(Public|Private)$"),
    db: Session = Depends(get_db),
):
    """
    Get recommendation results for a completed assessment attempt.

    Optional query parameter:
    - school_type: Filter schools by "Public" or "Private"
    """
    return _get_or_generate_results(db, attempt_id, school_type)


@router.post(
    "/attempts/{attempt_id}/send-results",
    status_code=status.HTTP_200_OK,
)
def send_results_email(
    attempt_id: int,
    request: SendResultsRequest,
    db: Session = Depends(get_db),
):
    """
    Send assessment results to the provided email address.
    """
    # Verify the attempt exists and has results
    results = _get_or_generate_results(db, attempt_id)

    # Get student name for personalized email
    attempt = db.query(AssessmentAttempt).filter(AssessmentAttempt.id == attempt_id).first()
    student_name = "Student"
    if attempt:
        student = db.query(Student).filter(Student.id == attempt.student_id).first()
        if student:
            student_name = student.full_name

    # Send email
    success = send_email_service(request.email, student_name, results)

    if not success:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to send email. Please check email configuration."
        )

    return {"message": "Results sent successfully", "email": request.email}
