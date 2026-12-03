import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { mediaApi } from "../services/mediaApi";
import "./MediaCatalog.css";

const TYPE_FILTERS = [
  { label: "All", value: "" },
  { label: "Movies", value: "movie" },
  { label: "Books", value: "book" },
];

const FALLBACK_ART =
  "https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&w=800&q=85";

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
        if (active) setMedia(results);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }

    load();

    return () => {
      active = false;
    };
  }, [mediaType]);

  return (
    <div className="media-catalog-page">
      <div className="media-catalog-header">
        <h1>Media Catalog</h1>

        <div className="media-catalog-type-filter" role="group" aria-label="Filter by media type">
          {TYPE_FILTERS.map((filter) => (
            <button
              key={filter.value || "all"}
              type="button"
              aria-pressed={mediaType === filter.value}
              className={mediaType === filter.value ? "is-active" : ""}
              onClick={() => setMediaType(filter.value)}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      {loading && <p className="media-catalog-state">Loading media...</p>}
      {error && <p className="media-catalog-state">Error: {error}</p>}

      {!loading && !error && media.length === 0 && (
        <p className="media-catalog-state">No media found.</p>
      )}

      {!loading && !error && media.length > 0 && (
        <div className="media-catalog-grid">
          {media.map((item) => (
            <Link
              className="media-catalog-card"
              key={item.id}
              to={`/media/${item.id}`}
            >
              <div className="media-catalog-art">
                <img
                  alt=""
                  loading="lazy"
                  src={item.cover_image_url || FALLBACK_ART}
                />
                <span className="media-catalog-art-shade" />
                <span className="media-catalog-type-badge">
                  {item.media_type}
                </span>
              </div>
              <div className="media-catalog-card-info">
                <h3>{item.title}</h3>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default MediaCatalog;
