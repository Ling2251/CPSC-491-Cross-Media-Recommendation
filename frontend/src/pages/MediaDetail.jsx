import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { mediaApi } from "../services/mediaApi";
import "./MediaDetail.css";

const FALLBACK_ART =
  "https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&w=800&q=85";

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
        if (active) setMedia(result);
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
  }, [id]);

  if (loading) {
    return (
      <div className="media-detail-page">
        <p className="media-detail-state">Loading media...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="media-detail-page">
        <p className="media-detail-state">Error: {error}</p>
      </div>
    );
  }

  if (!media) {
    return (
      <div className="media-detail-page">
        <p className="media-detail-state">Media not found.</p>
      </div>
    );
  }

  return (
    <div className="media-detail-page">
      <Link className="media-detail-back" to="/media">
        ← Back to catalog
      </Link>

      <div className="media-detail-hero">
        <img alt="" src={media.cover_image_url || FALLBACK_ART} />
        <span className="media-detail-hero-shade" />
        <div className="media-detail-hero-content">
          <span className="media-detail-type-badge">{media.media_type}</span>
          <h1>{media.title}</h1>
          {media.release_date && (
            <p className="media-detail-release">
              Released {media.release_date.slice(0, 10)}
            </p>
          )}
        </div>
      </div>

      <div className="media-detail-content">
        {media.description && (
          <p className="media-detail-description">{media.description}</p>
        )}

        <h2>Tags</h2>
        {media.tags.length === 0 ? (
          <p className="media-detail-no-tags">No approved tags yet.</p>
        ) : (
          <div className="media-detail-tags">
            {media.tags.map((tag) => (
              <span key={tag.id}>{tag.name}</span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default MediaDetail;
