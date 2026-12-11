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
  };

  return labels[type] || type;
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

  if (error) {
    return (
      <main className="media-page">
        <div className="media-container">
          <div className="media-status error">
            Error: {error}
          </div>
        </div>
      </main>
    );
  }

  if (!media) {
    return (
      <main className="media-page">
        <div className="media-container">
          <div className="media-status">
            Media not found.
          </div>
        </div>
      </main>
    );
  }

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

          <div className="media-detail-meta">
            <span className="media-meta-pill">
              {formatMediaType(media.media_type)}
            </span>

            {media.release_date && (
              <span className="media-meta-pill">
                Released {media.release_date.slice(0, 10)}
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

            {media.tags.length === 0 ? (
              <p className="media-description">
                No approved tags yet.
              </p>
            ) : (
              <ul className="media-tags">
                {media.tags.map((tag) => (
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
        </article>
      </div>
    </main>
  );
}

export default MediaDetail;