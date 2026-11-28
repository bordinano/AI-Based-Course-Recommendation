# Backend setup

The backend is a FastAPI service backed by PostgreSQL. From this folder, create a virtual environment, install `requirements.txt`, copy `.env.example` to `.env`, then start PostgreSQL and apply migrations with `alembic upgrade head`. Start the API with `python run.py`; it listens on port 8000.

## Recommendation data

When a counselor-approved matrix is active, the API uses that validated, program-specific scoring. When no approved matrix is active, the API uses Gemini to provide a clearly labeled provisional ranking from the student's six skill scores, interests, career preference, and active program descriptions. Provisional results are exploratory guidance, not counselor-validated recommendations or admissions predictions. Gemini access requires `AI_API_KEY`, `AI_BASE_URL`, and `AI_MODEL` in `.env`.

The importer accepts a JSON file whose weights and mappings must come from the approved capstone methodology; it does not provide defaults.

Before importing a matrix, populate the program, skill category, and interest tables with the approved project data. Every active program needs at least one aptitude mapping and one interest mapping. Component weights must include `aptitude` and `interest` and sum to 1. If the `career` component is positive, every active program needs a career mapping too. Use exact existing names for programs, categories, and interests.

Example structure (replace the illustrative entries with the counselor-approved values):

```json
{
  "version": "approved-v1",
  "approved_by": "Counselor name",
  "description": "Approval date and methodology reference",
  "component_weights": {
    "aptitude": 0.6,
    "interest": 0.4,
    "career": 0
  },
  "program_aptitude_weights": [
    { "program": "Program name", "category": "Skill category", "weight": 1 }
  ],
  "interest_weights": [
    { "program": "Program name", "interest": "Interest name", "weight": 1 }
  ],
  "career_weights": []
}
```

Import with `python scripts/import_scoring_matrix.py path/to/approved-matrix.json`. A successful import activates the new matrix and deactivates the previous one. The legacy `scripts/seed_matrix.py` is intentionally disabled because its former values were placeholders.

Custom “Other” interests are stored but not scored until they receive approved mappings. School recommendations use active schools and their program links; verify those records before using them. No distance score is applied.

## Optional AI explanations

The backend uses Gemini's OpenAI-compatible Chat Completions endpoint. Set `AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai`, `AI_MODEL=gemini-3.1-flash-lite`, and `AI_API_KEY` to a Gemini API key. In validated mode, AI only writes explanations for already-calculated scores; in provisional mode, Gemini also ranks programs and this is labeled in the result.
