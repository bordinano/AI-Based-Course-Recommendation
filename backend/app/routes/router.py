from fastapi import APIRouter

from app.routes import assessment, attempt, interest, result, student

api_router = APIRouter()
api_router.include_router(student.router)
api_router.include_router(interest.router)
api_router.include_router(assessment.router)
api_router.include_router(attempt.router)
api_router.include_router(result.router)
