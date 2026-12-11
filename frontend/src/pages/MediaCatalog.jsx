import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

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

function MediaCatalog() {
  const [media, setMedia] = useState([]);
  const [mediaType, setMediaType] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const results = await mediaApi.listMedia({
          mediaType: mediaType || undefined,
        });

        if (active) {
          setMedia(results);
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
  }, [mediaType]);

  return (
    <main className="media-page">
      <div className="media-container">
        <header className="media-header">
          <p className="media-eyebrow">Browse your collection</p>
          <h1>Media Catalog</h1>
          <p>
            Explore movies, books, music, television, and podcasts
            stored across the recommendation system.
          </p>
        </header>

        <section className="media-toolbar">
          <div className="media-filter">
            <label htmlFor="media-type">Media type</label>

            <select
              id="media-type"
              value={mediaType}
              onChange={(e) => setMediaType(e.target.value)}
            >
              <option value="">All media</option>
              <option value="movie">Movies</option>
              <option value="book">Books</option>
              <option value="music">Music</option>
              <option value="tv_series">TV</option>
              <option value="podcast">Podcasts</option>
            </select>
          </div>

          {!loading && !error && (
            <p className="media-count">
              {media.length} {media.length === 1 ? "item" : "items"}
            </p>
          )}
        </section>

        {loading && (
          <div className="media-status">
            Loading media...
          </div>
        )}

        {error && (
          <div className="media-status error">
            Error: {error}
          </div>
        )}

        {!loading && !error && media.length === 0 && (
          <div className="media-status">
            No media found for this category.
          </div>
        )}

        {!loading && !error && media.length > 0 && (
          <section className="media-grid">
            {media.map((item) => (
              <Link
                className="media-card"
                key={item.id}
                to={`/media/${item.id}`}
              >
                <span className="media-type-badge">
                  {formatMediaType(item.media_type)}
                </span>

                <h2>{item.title}</h2>

                <span className="media-card-action">
                  View details →
                </span>
              </Link>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}

export default MediaCatalog;