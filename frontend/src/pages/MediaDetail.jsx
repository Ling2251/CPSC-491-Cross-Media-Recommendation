import { readAuthToken } from "../services/authSession";

import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { mediaApi } from "../services/mediaApi";
import "./Media.css";

function formatMediaType(type) {
  const labels = {
    movie: "Movie",
    book: "Book",
    music: "Music",
    tv_series: "TV",
    podcast: "Podcast",
    game: "Game",
  };

  return labels[type] || type;
}

function MediaInteractions({ media }) {
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState("");
  const [saved, setSaved] = useState(false);

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const isAuthenticated = Boolean(
    readAuthToken()
  );

  async function runAction(action) {
    if (busy) return;

    setBusy(true);
    setMessage("");
    setError("");

    try {
      await action();
    } catch (err) {
      setError(err.message || "Unable to save interaction.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRating() {
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      setError("Choose a rating between 1 and 5.");
      return;
    }

    await runAction(async () => {
      const result = await mediaApi.saveRating(
        media.id,
        rating
      );

      setMessage(result.message || "Rating saved.");
    });
  }

  async function handleWatchlist() {
    await runAction(async () => {
      const result = await mediaApi.saveWatchlist(
        media.id
      );

      setSaved(true);

      setMessage(
        result.message || "Added to your watchlist."
      );
    });
  }

  async function handleReview(event) {
    event.preventDefault();

    const content = review.trim();

    if (!content || content.length > 2000) {
      setError(
        "Review must contain between 1 and 2000 characters."
      );
      return;
    }

    await runAction(async () => {
      await mediaApi.createReview(media.id, content);

      setReview("");
      setMessage("Review submitted successfully.");
    });
  }

  if (!isAuthenticated) {
    return (
      <section className="media-tags-section">
        <h2>Rate and Review</h2>

        <p className="media-description">
          Log in to rate, review, or save this media.
        </p>

        <Link className="media-back" to="/login">
          Log in →
        </Link>
      </section>
    );
  }

  return (
    <>
      <section
        className="media-tags-section"
        aria-label="Media rating"
      >
        <h2>Rate this media</h2>

        <div
          style={{
            display: "flex",
            gap: "8px",
            marginBottom: "16px",
          }}
        >
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              disabled={busy}
              aria-label={`Rate ${value} out of 5`}
              aria-pressed={rating === value}
              onClick={() => setRating(value)}
              style={{
                background: "transparent",
                border: "none",
                color:
                  value <= rating
                    ? "#ed6227"
                    : "#777777",
                fontSize: "32px",
                cursor: busy ? "wait" : "pointer",
              }}
            >
              ★
            </button>
          ))}
        </div>

        <p className="media-description">
          {rating ? `${rating}/5 stars` : "Select a rating"}
        </p>

        <button
          className="media-action-button"
          type="button"
          disabled={busy || rating === 0}
          onClick={handleRating}
        >
          Save Rating
        </button>
      </section>

      <section className="media-tags-section">
        <h2>Watchlist</h2>

        <button
          className="media-action-button"
          type="button"
          disabled={busy || saved}
          onClick={handleWatchlist}
        >
          {saved
            ? "Added to Watchlist"
            : "Add to Watchlist"}
        </button>
      </section>

      <section className="media-tags-section">
        <h2>Write a Review</h2>

        <form onSubmit={handleReview}>
          <textarea
            aria-label="Review content"
            className="media-review-input"
            placeholder={`Share your thoughts about ${media.title}...`}
            value={review}
            maxLength={2000}
            rows={5}
            disabled={busy}
            onChange={(event) =>
              setReview(event.target.value)
            }
          />

          <p className="media-description">
            {review.length}/2000 characters
          </p>

          <button
            className="media-action-button"
            type="submit"
            disabled={busy || !review.trim()}
          >
            Submit Review
          </button>
        </form>
      </section>

      {busy && <p role="status">Saving...</p>}

      {message && (
        <p role="status" style={{ color: "#82d9a0" }}>
          {message}
        </p>
      )}

      {error && (
        <p role="alert" style={{ color: "#ff8c8c" }}>
          {error}
        </p>
      )}
    </>
  );
}

function MediaDetail() {
  const { id } = useParams();

  const [media, setMedia] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      setMedia(null);

      try {
        const result = await mediaApi.getMediaById(id);

        if (active) {
          setMedia(result);
        }
      } catch (err) {
        if (active) {
          setError(err.message);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <main className="media-page">
        <div className="media-container">
          <div className="media-status">
            Loading media...
          </div>
        </div>
      </main>
    );
  }

  if (error || !media) {
    return (
      <main className="media-page">
        <div className="media-container">
          <Link className="media-back" to="/media">
            ← Back to catalog
          </Link>

          <div className="media-status error" role="alert">
            {error || "Media not found."}
          </div>
        </div>
      </main>
    );
  }

  const tags = Array.isArray(media.tags)
    ? media.tags
    : [];

  return (
    <main className="media-page">
      <div className="media-container">
        <Link className="media-back" to="/media">
          ← Back to catalog
        </Link>

        <article className="media-detail-card">
          <header className="media-header">
            <p className="media-eyebrow">
              Media details
            </p>

            <h1>{media.title}</h1>
          </header>

          {media.cover_image_url && (
            <img
              key={media.cover_image_url}
              src={media.cover_image_url}
              alt={`Cover artwork for ${media.title}`}
              style={{
                width: "100%",
                maxWidth: "320px",
                maxHeight: "420px",
                objectFit: "contain",
                borderRadius: "12px",
                marginBottom: "24px",
              }}
              onError={(event) => {
                event.currentTarget.hidden = true;
              }}
            />
          )}

          <div className="media-detail-meta">
            <span className="media-meta-pill">
              {formatMediaType(media.media_type)}
            </span>

            {media.release_date && (
              <span className="media-meta-pill">
                Released{" "}
                {String(media.release_date).slice(0, 10)}
              </span>
            )}
          </div>

          {media.description && (
            <p className="media-description">
              {media.description}
            </p>
          )}

          <section className="media-tags-section">
            <h2>Approved Tags</h2>

            {tags.length === 0 ? (
              <p className="media-description">
                No approved tags yet.
              </p>
            ) : (
              <ul className="media-tags">
                {tags.map((tag) => (
                  <li className="media-tag" key={tag.id}>
                    {tag.name}

                    <span className="media-tag-category">
                      · {tag.category}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <MediaInteractions
            key={media.id}
            media={media}
          />

          <section
            className="media-tags-section"
            aria-label="Community discussion"
          >
            <h2>Community Discussion</h2>

            <p className="media-description">
              Share your thoughts about {media.title}
              {" "}with other users.
            </p>

            <Link
              className="media-back"
              to={`/media-forum/${media.id}`}
            >
              Join Discussion →
            </Link>
          </section>
        </article>
      </div>
    </main>
  );
}

export default MediaDetail;
