import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import {
  aiRecommendationApi,
  getStoredToken,
  userIdFromToken,
} from "../../services/aiRecommendationApi";
import "./AiRecommendationsPage.css";

// Genre names must match tag_taxonomy names (category 'genre') in the database.
const GENRES = ["Action", "Animation", "Comedy", "Drama", "Horror", "Romance", "Sci-Fi", "Thriller"];
const LANGUAGES = ["English", "French", "German", "Japanese", "Korean", "Spanish"];
const CONTENT_TYPES = [
  { value: "movie", label: "Movies" },
  { value: "tv_series", label: "TV Series" },
  { value: "book", label: "Books" },
  { value: "podcast", label: "Podcasts" },
];
const MEDIA_TYPE_LABELS = {
  movie: "Movie",
  tv_series: "TV Series",
  book: "Book",
  podcast: "Podcast",
};
const DEFAULT_PREFERENCES = {
  favorite_genres: [],
  preferred_languages: [],
  content_types: ["movie", "tv_series"],
  rating_threshold: 0,
  discovery_interest: true,
};

function toggleValue(list, value) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === "true";
const DEMO_USER_ID = 1;

function RecommendationCard({ item }) {
  const [failedCoverUrl, setFailedCoverUrl] = useState(null);

  const mediaType = MEDIA_TYPE_LABELS[item.media_type];
  const releaseYear = item.release_date?.slice(0, 4);
  const metadata = [mediaType, releaseYear]
    .filter(Boolean)
    .join(" · ");

  const hasCover =
    item.cover_image_url &&
    failedCoverUrl !== item.cover_image_url;

  return (
    <li className="ai-result-card">
      <div className="ai-cover">
        {hasCover ? (
          <img
            src={item.cover_image_url}
            alt={`Cover for ${item.title}`}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setFailedCoverUrl(item.cover_image_url)}
          />
        ) : (
          <div className="ai-cover-placeholder">
            <span>{mediaType || "Media"}</span>
            <span>Cover unavailable</span>
          </div>
        )}
      </div>

      <div className="ai-card-content">
        <h3>{item.title}</h3>

        {metadata && (
          <p className="ai-card-meta">{metadata}</p>
        )}

        <p className="ai-card-meta">
          {item.average_rating != null
            ? `Community rating: ${item.average_rating.toFixed(1)}/5`
            : "Not yet rated"}
        </p>

        <p className="ai-description">
          {item.description?.trim() ||
            "No description available."}
        </p>

        <div className="ai-card-reason">
          <span className="ai-reason-label">
            Why we recommend this
          </span>
          <p>{item.reason}</p>
        </div>

        <span className="ai-score">
          Match score: {item.score}
        </span>
      </div>
    </li>
  );
}

function AiRecommendationsPage() {
  const [token] = useState(() => (DEMO_MODE ? null : getStoredToken()));
  const [userId] = useState(() =>
    DEMO_MODE ? DEMO_USER_ID : userIdFromToken(getStoredToken())
  );
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const [recommendations, setRecommendations] = useState([]);
  const [hasSavedPreferences, setHasSavedPreferences] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadRecommendations() {
    const data = await aiRecommendationApi.getRecommendations(userId, token);
    setRecommendations(data.recommendations);
  }

  useEffect(() => {
    if (userId === null) {
      return;
    }

    let cancelled = false;
    async function load() {
      setBusy(true);
      try {
        const saved = await aiRecommendationApi.getPreferences(userId, token);
        if (cancelled) return;

        setPreferences({
          ...saved,
          rating_threshold: Math.min(
            5,
            Math.max(0, Math.round(saved.rating_threshold))
          ),
        });

        setHasSavedPreferences(true);
        await loadRecommendations();
      } catch (error) {
        if (cancelled) return;
        if (error.status !== 404) {
          setMessage(error.message);
        }
      } finally {
        if (!cancelled) setBusy(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
    // loadRecommendations reads only userId and token, which are listed below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, userId]);

  async function handleSubmit(event) {
    event.preventDefault();

    if (preferences.favorite_genres.length === 0) {
      setMessage("Choose at least one genre.");
      return;
    }
    if (preferences.preferred_languages.length === 0) {
      setMessage("Choose at least one language.");
      return;
    }
    if (preferences.content_types.length === 0) {
      setMessage("Choose at least one content type.");
      return;
    }

    setBusy(true);
    setMessage("");
    try {
      const saved = await aiRecommendationApi.savePreferences(userId, preferences, token);
      setPreferences(saved);
      setHasSavedPreferences(true);
      await loadRecommendations();
      setMessage("Preferences saved.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  if (userId === null) {
    return (
      <main className="ai-page">
        <h1>AI Recommendations</h1>
        <p>Log in to see recommendations based on your preferences.</p>
        <Link to="/login">Go to login</Link>
      </main>
    );
  }

  return (
    <main className="ai-page">
      <header className="ai-hero">
        <p className="ai-eyebrow">Your next favorite thing</p>
        <h1>AI Recommendations</h1>
        <p className="ai-subtitle">
          Discover movies, TV series, books, and podcasts based on your favorite genres and content types.
        </p>
      </header>

      <form className="ai-preferences" onSubmit={handleSubmit}>
        <fieldset disabled={busy}>
          <legend>Favorite genres</legend>
          {GENRES.map((genre) => (
            <label key={genre}>
              <input
                type="checkbox"
                checked={preferences.favorite_genres.includes(genre)}
                onChange={() =>
                  setPreferences((prev) => ({
                    ...prev,
                    favorite_genres: toggleValue(prev.favorite_genres, genre),
                  }))
                }
              />
              {genre}
            </label>
          ))}
        </fieldset>

        <fieldset disabled={busy}>
          <legend>Languages</legend>
          {LANGUAGES.map((language) => (
            <label key={language}>
              <input
                type="checkbox"
                checked={preferences.preferred_languages.includes(language)}
                onChange={() =>
                  setPreferences((prev) => ({
                    ...prev,
                    preferred_languages: toggleValue(prev.preferred_languages, language),
                  }))
                }
              />
              {language}
            </label>
          ))}
          <p className="ai-note">Languages are saved now and will affect ranking once media has language data.</p>
        </fieldset>

        <fieldset disabled={busy}>
          <legend>Content types</legend>
          {CONTENT_TYPES.map((type) => (
            <label key={type.value}>
              <input
                type="checkbox"
                checked={preferences.content_types.includes(type.value)}
                onChange={() =>
                  setPreferences((prev) => ({
                    ...prev,
                    content_types: toggleValue(prev.content_types, type.value),
                  }))
                }
              />
              {type.label}
            </label>
          ))}
        </fieldset>

        <label className="ai-field">
          Minimum rating (out of 5)
          <input
            type="number"
            disabled={busy}
            min="0"
            max="5"
            step="1"
            value={preferences.rating_threshold}
            onChange={(event) =>
              setPreferences((prev) => ({ ...prev, rating_threshold: Number(event.target.value) }))
            }
          />
        </label>

        <p className="ai-note">
          Select 0 for no minimum rating.
          Unrated media may still appear in your recommendations.
        </p>

        <label className="ai-field">
          <input
            type="checkbox"
            disabled={busy}
            checked={preferences.discovery_interest}
            onChange={(event) =>
              setPreferences((prev) => ({ ...prev, discovery_interest: event.target.checked }))
            }
          />
          Open to discovering new content
        </label>

        <button type="submit" disabled={busy}>
          {busy ? "Please wait..." : "Save preferences"}
        </button>
      </form>

      {message && <p role="status" className="ai-message">{message}</p>}

      <section className="ai-results-section" aria-label="Recommendations">
        <h2>Recommended for you</h2>
        {busy && <p>Loading...</p>}
        {!busy && !hasSavedPreferences && <p>Save your preferences to see recommendations.</p>}
        {!busy && hasSavedPreferences && recommendations.length === 0 && (
          <p>
            No matches yet. Try selecting more genres,
            content types, or lowering your minimum rating.
          </p>
        )}
        <ol className="ai-results">
          {recommendations.map((item) => (
            <RecommendationCard
              key={item.media_id}
              item={item}
            />
          ))}
        </ol>
      </section>
    </main>
  );
}

export default AiRecommendationsPage;
