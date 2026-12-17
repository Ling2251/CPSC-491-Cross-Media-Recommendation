from typing import List

from app.db_store import CandidateMedia
from app.models import Recommendation
from app.preferences import PreferenceInput

GENRE_MATCH_SCORE = 2.0


def rank_candidates(
    candidates: List[CandidateMedia], preferences: PreferenceInput, top_n: int
) -> List[Recommendation]:
    selected = {
        genre.strip().casefold(): genre.strip()
        for genre in preferences.favorite_genres
        if genre.strip()
    }

    scored = []
    for candidate in candidates:
        if (
            candidate.average_rating is not None
            and candidate.average_rating < preferences.rating_threshold
        ):
            continue

        candidate_genres = {
            genre.strip().casefold()
            for genre in candidate.genres
            if genre.strip()
        }

        matched_keys = selected.keys() & candidate_genres
        matched = sorted(selected[key] for key in matched_keys)

        if matched:
            scored.append((candidate, GENRE_MATCH_SCORE * len(matched), matched))

    scored.sort(key=lambda item: (-item[1], item[0].media_id))

    return [
        Recommendation(
            media_id=candidate.media_id,
            title=candidate.title,
            score=round(score, 2),
            reason=f"matches your genres ({', '.join(matched)})",
            media_type=candidate.media_type,
            description=candidate.description,
            cover_image_url=candidate.cover_image_url,
            release_date=candidate.release_date,
            average_rating=candidate.average_rating,
        )
        for candidate, score, matched in scored[:top_n]
    ]
