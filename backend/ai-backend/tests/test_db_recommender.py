from datetime import date

from app.db_store import CandidateMedia
from app.preferences import PreferenceInput
from app.services.db_recommender import rank_candidates


def _candidate(media_id, title, genres, media_type="movie"):
    return CandidateMedia(
        media_id=media_id,
        title=title,
        media_type=media_type,
        genres=genres,
    )


def _preferences(genres):
    return PreferenceInput(
        favorite_genres=genres,
        preferred_languages=["English"],
        content_types=["movie", "tv_series", "book", "podcast"],
    )


def test_more_matching_genres_rank_higher():
    candidates = [
        _candidate(1, "Drama Movie", ["Drama"]),
        _candidate(2, "Action Drama", ["Action", "Drama"]),
    ]

    results = rank_candidates(
        candidates,
        _preferences(["Action", "Drama"]),
        top_n=5,
    )

    assert [r.media_id for r in results] == [2, 1]
    assert [r.score for r in results] == [4.0, 2.0]


def test_unmatched_media_is_excluded():
    candidates = [
        _candidate(1, "Drama Movie", ["Drama"]),
        _candidate(2, "Comedy Movie", ["Comedy"]),
    ]

    results = rank_candidates(
        candidates,
        _preferences(["Drama"]),
        top_n=5,
    )

    assert [r.media_id for r in results] == [1]


def test_empty_catalog_returns_empty_list():
    results = rank_candidates(
        [],
        _preferences(["Drama"]),
        top_n=5,
    )

    assert results == []


def test_equal_scores_are_ordered_by_media_id():
    candidates = [
        _candidate(5, "Second Movie", ["Drama"]),
        _candidate(2, "First Movie", ["Drama"]),
    ]

    results = rank_candidates(
        candidates,
        _preferences(["Drama"]),
        top_n=5,
    )

    assert [r.media_id for r in results] == [2, 5]


def test_top_n_limits_recommendations():
    candidates = [
        _candidate(1, "First Movie", ["Drama"]),
        _candidate(2, "Second Movie", ["Drama"]),
        _candidate(3, "Third Movie", ["Drama"]),
    ]

    results = rank_candidates(
        candidates,
        _preferences(["Drama"]),
        top_n=2,
    )

    assert len(results) == 2
    assert [r.media_id for r in results] == [1, 2]


def test_duplicate_genres_do_not_inflate_score():
    candidates = [
        _candidate(1, "Drama Movie", ["Drama", "Drama"]),
    ]

    results = rank_candidates(
        candidates,
        _preferences(["Drama", "Drama"]),
        top_n=5,
    )

    assert results[0].score == 2.0


def test_reason_lists_matching_genres_in_sorted_order():
    candidates = [
        _candidate(1, "Action Drama", ["Drama", "Action"]),
    ]

    results = rank_candidates(
        candidates,
        _preferences(["Drama", "Action"]),
        top_n=5,
    )

    assert results[0].reason == "matches your genres (Action, Drama)"


def test_genre_matching_is_case_insensitive():
    candidates = [
        _candidate(1, "Drama Movie", ["drama"]),
    ]

    results = rank_candidates(
        candidates,
        _preferences(["Drama"]),
        top_n=5,
    )

    assert len(results) == 1
    assert results[0].score == 2.0
    assert results[0].reason == "matches your genres (Drama)"


def test_genre_matching_ignores_extra_whitespace():
    candidates = [
        _candidate(1, "Action Movie", [" Action "]),
    ]

    results = rank_candidates(
        candidates,
        _preferences(["Action"]),
        top_n=5,
    )

    assert len(results) == 1
    assert results[0].score == 2.0


def test_recommendation_includes_media_metadata():
    candidates = [
        CandidateMedia(
            media_id=1,
            title="Example Movie",
            media_type="movie",
            genres=["Drama"],
            description="An example movie description.",
            cover_image_url="https://example.com/cover.jpg",
            release_date=date(2024, 6, 15),
        )
    ]

    results = rank_candidates(
        candidates,
        _preferences(["Drama"]),
        top_n=5,
    )

    assert len(results) == 1

    recommendation = results[0]

    assert recommendation.media_type == "movie"
    assert recommendation.description == "An example movie description."
    assert recommendation.cover_image_url == "https://example.com/cover.jpg"
    assert recommendation.release_date == date(2024, 6, 15)
    assert recommendation.score == 2.0

    payload = recommendation.model_dump(mode="json")
    assert payload["release_date"] == "2024-06-15"


def test_recommendation_handles_missing_metadata():
    candidates = [
        _candidate(1, "Drama Movie", ["Drama"]),
    ]

    results = rank_candidates(
        candidates,
        _preferences(["Drama"]),
        top_n=5,
    )

    assert len(results) == 1

    recommendation = results[0]

    assert recommendation.title == "Drama Movie"
    assert recommendation.media_type == "movie"
    assert recommendation.description is None
    assert recommendation.cover_image_url is None
    assert recommendation.release_date is None
    assert recommendation.score == 2.0


def test_minimum_rating_excludes_low_rated_media():
    candidates = [
        CandidateMedia(1, "High Rated Movie", "movie",
                      ["Drama"], average_rating=4.5),
        CandidateMedia(2, "Low Rated Movie", "movie",
                      ["Drama"], average_rating=3.5),
    ]

    preferences = _preferences(["Drama"])
    preferences.rating_threshold = 4.0

    results = rank_candidates(candidates, preferences, top_n=5)

    assert [r.media_id for r in results] == [1]
    assert results[0].average_rating == 4.5

def test_rating_equal_to_threshold_is_included():
  candidates = [
      CandidateMedia(1, "Drama Movie", "movie",
                    ["Drama"], average_rating=4.0),
  ]

  preferences = _preferences(["Drama"])
  preferences.rating_threshold = 4.0

  results = rank_candidates(candidates, preferences, top_n=5)

  assert len(results) == 1
  assert results[0].average_rating == 4.0


def test_unrated_media_remains_eligible():
  candidates = [
      CandidateMedia(1, "Unrated Movie", "movie",
                    ["Drama"], average_rating=None),
  ]

  preferences = _preferences(["Drama"])
  preferences.rating_threshold = 4.0

  results = rank_candidates(candidates, preferences, top_n=5)

  assert len(results) == 1
  assert results[0].average_rating is None
