# AI-Based Course and School Recommendation System

A student-centered academic program and school recommendation system for
upcoming first-year university students in Muntinlupa City.

## Technology Stack

- Frontend: Next.js and React, using JSX
- Backend: Python and FastAPI
- Database: PostgreSQL
- ORM: SQLAlchemy
- Migrations: Alembic
- Containerization: Docker

## Project Structure

- `frontend/`: Student-facing Next.js application
- `backend/app/routes/`: FastAPI route modules and route registry
- `backend/app/services/`: Assessment, scoring, recommendation, and email logic
- `backend/app/models/`: SQLAlchemy database models
- `backend/migrations/`: Alembic migration history

## Development

Use npm for the frontend. From `frontend/`, run `npm ci` once and then
`npm run dev` to start the site at `http://localhost:3000`.

The backend database can be started from `backend/` with
`docker compose up -d`. Configure `backend/.env` from `.env.example`, install
`backend/requirements.txt`, apply migrations with `alembic upgrade head`, and
start the API from `backend/` with `python run.py` (default port 8000).

