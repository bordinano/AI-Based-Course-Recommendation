import logging
import json
import time

import httpx

from app.config import settings

logger = logging.getLogger(__name__)


class ProvisionalRankingError(RuntimeError):
    """Raised when the configured AI provider cannot provide a provisional ranking."""


def _parse_json_response(content: str):
    content = content.strip()
    if content.startswith("```"):
        content = content.split("\n", 1)[-1].rsplit("```", 1)[0].strip()
    try:
        return json.loads(content)
    except json.JSONDecodeError:
        start = content.find("[")
        end = content.rfind("]")
        if start < 0 or end < start:
            raise
        return json.loads(content[start : end + 1])


def _fallback_explanation(
    program_name: str,
    aptitude_score: float,
    interest_score: float,
    career_score: float | None,
    matched_aptitudes: list[str],
    matched_interests: list[str],
    other_interests: list[str],
) -> str:
    reasons = []
    if matched_aptitudes:
        reasons.append(f"aptitude strengths in {', '.join(matched_aptitudes)}")
    reasons.append(
        f"selected interests ({interest_score:.0f}% mapped compatibility)"
        if matched_interests
        else f"a {interest_score:.0f}% mapped compatibility with selected interests"
    )
    if career_score is not None:
        reasons.append(f"preferred career alignment ({career_score:.0f}%)")
    explanation = (
        f"{program_name} ranks highly based on "
        f"{aptitude_score:.0f}% aptitude compatibility and "
        + ", and ".join(reasons)
        + "."
    )
    if other_interests:
        explanation += (
            " Your custom interests were recorded but not scored because they "
            "do not yet have counselor-approved mappings."
        )
    return explanation


def generate_recommendation_explanations(recommendations: list[dict]) -> list[str]:
    """Explain a result set with at most one bounded AI request."""
    fallbacks = [
        _fallback_explanation(
            item["program_name"],
            item["aptitude_score"],
            item["interest_score"],
            item["career_score"],
            item["matched_aptitudes"],
            item["matched_interests"],
            item["other_interests"],
        )
        for item in recommendations
    ]
    if not recommendations or not settings.AI_API_KEY:
        return fallbacks

    facts = [
        {
            "index": index,
            "program": item["program_name"],
            "aptitude_matches": item["matched_aptitudes"],
            "interest_matches": item["matched_interests"],
            "custom_interests_unmapped": bool(item["other_interests"]),
            "aptitude_compatibility": item["aptitude_score"],
            "interest_compatibility": item["interest_score"],
            "career_compatibility": item["career_score"],
        }
        for index, item in enumerate(recommendations)
    ]
    try:
        response = httpx.post(
            f"{settings.AI_BASE_URL.rstrip('/')}/chat/completions",
            headers={"Authorization": f"Bearer {settings.AI_API_KEY}"},
            json={
                "model": settings.AI_MODEL,
                "temperature": 0,
                "max_tokens": min(500, 100 * len(recommendations)),
                "messages": [
                    {
                        "role": "system",
                        "content": (
                            "For each supplied item, write one concise supportive explanation "
                            "using only its facts. Do not invent program details or change scores. "
                            "Do not include numbers. If custom interests are unmapped, say they "
                            "were recorded but not used in scoring. Return only a JSON array of "
                            "objects with integer index and string explanation fields."
                        ),
                    },
                    {"role": "user", "content": json.dumps(facts)},
                ],
            },
            timeout=4.0,
        )
        response.raise_for_status()
        content = response.json()["choices"][0]["message"]["content"]
        generated = _parse_json_response(content)
        if not isinstance(generated, list):
            return fallbacks

        explanations = fallbacks[:]
        for item in generated:
            if not isinstance(item, dict):
                continue
            index = item.get("index")
            explanation = item.get("explanation")
            if (
                isinstance(index, int)
                and 0 <= index < len(explanations)
                and isinstance(explanation, str)
                and explanation.strip()
                and not any(character.isdigit() for character in explanation)
                and len(explanation) <= 1000
            ):
                explanations[index] = explanation.strip()
        return explanations
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError, AttributeError):
        logger.exception("Batch AI explanation failed; using factual fallbacks")
        return fallbacks


def rank_programs_provisionally(
    aptitude_profile: list[dict],
    interests: list[str],
    preferred_career: str | None,
    programs: list[dict],
    top_n: int = 5,
) -> list[dict]:
    """Ask the configured AI provider for a provisional ranking over supplied programs."""
    if not settings.AI_API_KEY:
        raise ProvisionalRankingError(
            "Provisional recommendations need an AI provider API key in backend .env."
        )
    if not programs:
        raise ProvisionalRankingError("No active academic programs are available to rank.")

    request_data = {
        "student_profile": {
            "aptitude_scores_0_to_100": aptitude_profile,
            "selected_interests": interests,
            "preferred_career": preferred_career,
        },
        "programs": [
            {
                "program_id": program["program_id"],
                "name": program["name"],
                "degree_level": program["degree_level"],
                "description": (program["description"] or "")[:400],
            }
            for program in programs
        ],
        "return_count": min(top_n, len(programs)),
    }
    try:
        request_body = {
            "model": settings.AI_MODEL,
            "temperature": 0,
            "reasoning_effort": "low",
            "max_tokens": min(1000, 200 * min(top_n, len(programs))),
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "Rank the supplied academic programs for exploratory guidance only. "
                        "Use only the student's supplied skill scores, interests, career preference, "
                        "and the supplied program names/descriptions. Do not invent programs, "
                        "admissions facts, outcomes, or prerequisites. Return up to the requested "
                        "number of distinct programs, best fit first. For each, return program_id, "
                        "fit_score (number 0-100), aptitude_fit (number 0-100), interest_fit "
                        "(number 0-100), career_fit (number 0-100 or null), matched_aptitudes "
                        "(array of supplied skill names), and explanation (one or two factual "
                        "sentences). Return only a JSON array. This is provisional AI guidance, "
                        "not a validated assessment or admissions prediction."
                    ),
                },
                {"role": "user", "content": json.dumps(request_data)},
            ],
        }
        response = None
        for retry_index in range(2):
            response = httpx.post(
                f"{settings.AI_BASE_URL.rstrip('/')}/chat/completions",
                headers={"Authorization": f"Bearer {settings.AI_API_KEY}"},
                json=request_body,
                timeout=httpx.Timeout(25.0, connect=5.0),
            )
            if response.status_code not in (502, 503, 504) or retry_index == 1:
                break
            logger.warning("AI provider returned HTTP %s; retrying once", response.status_code)
            time.sleep(1)
        response.raise_for_status()
        content = response.json()["choices"][0]["message"]["content"]
        generated = _parse_json_response(content)
        if isinstance(generated, dict):
            generated = generated.get(
                "recommendations",
                generated.get("recommended_programs", generated.get("results", generated.get("programs"))),
            )
        if not isinstance(generated, list):
            raise ValueError("AI provider returned an invalid ranking format")

        allowed_programs = {program["program_id"] for program in programs}
        ranked = []
        seen_ids = set()
        for item in generated:
            if not isinstance(item, dict):
                continue
            program_id = item.get("program_id")
            score = item.get("fit_score")
            if isinstance(program_id, str) and program_id.strip().isdigit():
                program_id = int(program_id.strip())
            if isinstance(score, str):
                score = score.strip().removesuffix("%").strip()
                try:
                    score = float(score)
                except ValueError:
                    continue
            if (
                isinstance(program_id, bool)
                or not isinstance(program_id, int)
                or program_id not in allowed_programs
                or program_id in seen_ids
                or isinstance(score, bool)
                or not isinstance(score, (int, float))
                or not 0 <= score <= 100
            ):
                continue
            seen_ids.add(program_id)
            aptitude_fit = item.get("aptitude_fit", 0)
            interest_fit = item.get("interest_fit", 0)
            career_fit = item.get("career_fit")
            try:
                if isinstance(aptitude_fit, str):
                    aptitude_fit = float(aptitude_fit.strip().removesuffix("%"))
                if isinstance(interest_fit, str):
                    interest_fit = float(interest_fit.strip().removesuffix("%"))
                if isinstance(career_fit, str):
                    career_fit = float(career_fit.strip().removesuffix("%"))
            except ValueError:
                continue
            if (
                isinstance(aptitude_fit, bool)
                or not isinstance(aptitude_fit, (int, float))
                or not 0 <= aptitude_fit <= 100
                or isinstance(interest_fit, bool)
                or not isinstance(interest_fit, (int, float))
                or not 0 <= interest_fit <= 100
                or career_fit is not None
                and (
                    isinstance(career_fit, bool)
                    or not isinstance(career_fit, (int, float))
                    or not 0 <= career_fit <= 100
                )
            ):
                continue
            explanation = item.get("explanation")
            if not isinstance(explanation, str) or not explanation.strip():
                continue
            allowed_skills = {entry["name"] for entry in aptitude_profile}
            matched_aptitudes = item.get("matched_aptitudes", [])
            if not isinstance(matched_aptitudes, list):
                matched_aptitudes = []
            ranked.append(
                {
                    "program_id": program_id,
                    "fit_score": round(float(score), 2),
                    "aptitude_fit": round(float(aptitude_fit), 2),
                    "interest_fit": round(float(interest_fit), 2),
                    "career_fit": round(float(career_fit), 2) if career_fit is not None else None,
                    "matched_aptitudes": [
                        skill for skill in matched_aptitudes
                        if isinstance(skill, str) and skill in allowed_skills
                    ],
                    "explanation": explanation.strip()[:1000],
                }
            )
        if not ranked:
            raise ValueError("AI provider did not return any valid program matches")
        ranked.sort(key=lambda item: -item["fit_score"])
        return ranked[:top_n]
    except httpx.TimeoutException as exc:
        logger.warning("AI provisional ranking timed out")
        raise ProvisionalRankingError(
            "The AI provider took too long to return course matches. Please try again."
        ) from exc
    except httpx.HTTPStatusError as exc:
        status_code = exc.response.status_code
        logger.warning("AI provisional ranking returned HTTP %s", status_code)
        if status_code in (401, 403):
            message = "The AI provider rejected the API key. Check AI_API_KEY in backend .env, then restart the backend."
        elif status_code == 404:
            message = "The AI provider could not find the configured model. Check AI_MODEL in backend .env."
        elif status_code == 410:
            message = "The configured AI model endpoint is no longer available. Check AI_MODEL in backend .env, then restart the backend."
        elif status_code == 429:
            message = "The AI provider rate limit or API quota was reached. Please wait and try again."
        elif status_code in (502, 503, 504):
            message = "The AI provider is temporarily unavailable. Your assessment is saved; retry course matches shortly."
        else:
            message = f"The AI provider returned an error (HTTP {status_code}). Please try again."
        raise ProvisionalRankingError(message) from exc
    except httpx.HTTPError as exc:
        logger.warning("AI provisional ranking connection failed: %s", type(exc).__name__)
        raise ProvisionalRankingError(
            "The backend could not connect to the AI provider. Check your connection and AI_BASE_URL, then try again."
        ) from exc
    except (KeyError, IndexError, TypeError, ValueError, AttributeError) as exc:
        logger.warning("AI provisional ranking returned an unsupported response: %s", type(exc).__name__)
        raise ProvisionalRankingError(
            "The AI provider returned an unreadable course ranking. Please try again."
        ) from exc
