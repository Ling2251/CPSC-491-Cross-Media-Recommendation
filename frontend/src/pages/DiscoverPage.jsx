
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { mediaApi } from "../services/mediaApi";
import "./DiscoverPage.css";

const CATEGORIES = [
  "All",
  "Movies",
  "Books",
  "Music",
  "TV",
  "Podcasts",
  "Games",
];

const MEDIA_CATEGORIES = {
  movie: "Movies",
  book: "Books",
  music: "Music",
  tv_series: "TV",
  podcast: "Podcasts",
  game: "Games",
};

const MEDIA_TONES = {
  movie: "film",
  book: "book",
  music: "music",
  tv_series: "ocean",
  podcast: "podcast",
  game: "film",
};

const FAVORITES_KEY = "crossmedia-favorites";

// Convert database records into Discover card data.
function toDiscoverItem(item) {
  return {
    id: item.id,
    title: item.title,
    category: MEDIA_CATEGORIES[item.media_type] || "Other",
    note: item.description || "Explore this title",
    image: item.cover_image_url || null,
    creator: item.release_date
      ? String(item.release_date).slice(0, 4)
      : "Release date unavailable",
    tone: MEDIA_TONES[item.media_type] || "film",
    externalSource: item.external_source,
  };
}

function readFavorites() {
  try {
    const storedFavorites = JSON.parse(
      localStorage.getItem(FAVORITES_KEY) || "[]"
    );

    return Array.isArray(storedFavorites)
      ? storedFavorites
      : [];
  } catch {
    return [];
  }
}

function DiscoverPage({
  isAuthenticated,
  checkingSession = false,
}) {
  const navigate = useNavigate();

  const [activeCategory, setActiveCategory] = useState("All");
  const [favorites, setFavorites] = useState(readFavorites);
  const [selectedMedia, setSelectedMedia] = useState(null);

  const [media, setMedia] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  // Retrieve the shared media catalog through Express.
  useEffect(() => {
    let cancelled = false;

    async function loadMedia() {
      setLoading(true);
      setError("");

      try {
        const records = await mediaApi.listMedia();

        if (!Array.isArray(records)) {
          throw new Error("Invalid media response.");
        }

        if (!cancelled) {
          setMedia(records.map(toDiscoverItem));
        }
      } catch (loadError) {
        if (!cancelled) {
          setMedia([]);
          setError(
            loadError.message || "Could not load media."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadMedia();

    return () => {
      cancelled = true;
    };
  }, [retryCount]);

  // Filter media using the selected category.
  const visibleMedia =
    activeCategory === "All"
      ? media
      : media.filter(
          (item) => item.category === activeCategory
        );

  const containsTmdbMedia = media.some(
    (item) => item.externalSource === "tmdb"
  );

  function toggleFavorite(item) {
    if (checkingSession) return;

    if (!isAuthenticated) {
      setSelectedMedia(item);
      return;
    }

    setFavorites((currentFavorites) =>
      currentFavorites.includes(item.id)
        ? currentFavorites.filter((id) => id !== item.id)
        : [...currentFavorites, item.id]
    );
  }

  // Preserve existing browser-local favorites.
  useEffect(() => {
    try {
      localStorage.setItem(
        FAVORITES_KEY,
        JSON.stringify(favorites)
      );
    } catch (storageError) {
      console.error(
        "Could not save favorites:",
        storageError
      );
    }
  }, [favorites]);

  return (
    <main className="discover-page">
      <header className="discover-header">
        {!isAuthenticated && (
          <div className="discover-topbar">
            <div className="discover-brand">
              <span
                className="discover-brand-mark"
                aria-hidden="true"
              >
                ✦
              </span>
              <span>CrossMedia</span>
            </div>

            {!checkingSession && (
              <nav
                className="discover-auth-actions"
                aria-label="Account navigation"
              >
                <Link
                  className="discover-header-login"
                  to="/login"
                >
                  Log In
                </Link>

                <Link
                  className="discover-header-signup"
                  to="/signup"
                >
                  Sign Up
                </Link>
              </nav>
            )}
          </div>
        )}

        <div className="discover-hero">
          <p className="discover-eyebrow">
            YOUR NEXT FAVORITE THING
          </p>

          <h1>
            Find your next <span>obsession.</span>
          </h1>

          <p className="discover-intro">
            Stories, sounds, and worlds worth getting lost
            in — picked for curious people like you.
          </p>
        </div>
      </header>

      <section
        className="discover-content"
        aria-label="Discover media"
      >
        <div className="discover-section-heading">
          <div>
            <p className="discover-kicker">
              A LITTLE BIT OF EVERYTHING
            </p>

            <h2>Explore the good stuff</h2>
          </div>

          <nav
            className="discover-categories"
            aria-label="Filter by media type"
          >
            {CATEGORIES.map((category) => (
              <button
                aria-pressed={activeCategory === category}
                className={
                  activeCategory === category
                    ? "is-active"
                    : ""
                }
                key={category}
                onClick={() => setActiveCategory(category)}
                type="button"
              >
                {category}
              </button>
            ))}
          </nav>
        </div>

        {/* Loading state */}
        {loading && (
          <p role="status">
            Loading media...
          </p>
        )}

        {/* API error state */}
        {!loading && error && (
          <div role="alert">
            <p>{error}</p>

            <button
              type="button"
              className="discover-login-button"
              onClick={() =>
                setRetryCount((count) => count + 1)
              }
            >
              Try again
            </button>
          </div>
        )}

        {/* Empty catalog or category */}
        {!loading &&
          !error &&
          visibleMedia.length === 0 && (
            <div role="status">
              <h3>No media available</h3>

              <p>
                {media.length === 0
                  ? "The media catalog is currently empty. Check back later."
                  : `No titles are available in ${activeCategory}. Try another category.`}
              </p>

              {activeCategory !== "All" &&
                media.length > 0 && (
                  <button
                    type="button"
                    className="discover-login-button"
                    onClick={() =>
                      setActiveCategory("All")
                    }
                  >
                    Show all media
                  </button>
                )}
            </div>
          )}

        {/* Database-backed media cards */}
        {!loading && !error && (
          <div className="discover-grid">
            {visibleMedia.map((item, index) => {
              const isFavorite =
                favorites.includes(item.id);

              return (
                <article
                  className="discover-card"
                  key={item.id}
                  style={{
                    "--card-order": Math.min(index, 10),
                  }}
                >
                  <div
                    className={`discover-art discover-art-${item.tone}`}
                  >
                    {item.image && (
                      <img
                        alt=""
                        loading="lazy"
                        src={item.image}
                        onError={(event) => {
                          event.currentTarget.hidden = true;
                        }}
                      />
                    )}

                    <span className="discover-art-shade" />

                    <span className="discover-category">
                      {item.category}
                    </span>

                    <button
                      aria-label={
                        isFavorite
                          ? `Remove ${item.title} from favorites`
                          : `Add ${item.title} to favorites`
                      }
                      aria-pressed={
                        isAuthenticated
                          ? isFavorite
                          : undefined
                      }
                      className={`discover-favorite${
                        isFavorite ? " is-saved" : ""
                      }`}
                      disabled={checkingSession}
                      onClick={() => toggleFavorite(item)}
                      type="button"
                    >
                      {isFavorite ? "✓" : "+"}
                    </button>

                    <div className="discover-art-title">
                      <span>
                        {item.note.length > 100
                          ? `${item.note.slice(0, 100)}...`
                          : item.note}
                      </span>

                      <h3>{item.title}</h3>
                    </div>
                  </div>

                  <div className="discover-card-info">
                    <h3>
                      <Link
                        to={`/media/${item.id}`}
                        style={{
                          color: "inherit",
                          textDecoration: "none",
                        }}
                      >
                        {item.title}
                      </Link>
                    </h3>

                    <p>
                      {item.category} · {item.creator}
                    </p>

                    <Link to={`/media/${item.id}`}>
                      View details
                    </Link>

                    {isAuthenticated && (
                      <>
                        {" · "}
                        <Link
                          to={`/media-forum/${item.id}`}
                        >
                          Discussion
                        </Link>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* TMDB attribution */}
        {containsTmdbMedia && (
          <footer
            style={{
              marginTop: "32px",
              fontSize: "12px",
              opacity: 0.8,
            }}
          >
            <a
              href="https://www.themoviedb.org/"
              target="_blank"
              rel="noopener noreferrer"
            >
              The Movie Database (TMDB)
            </a>

            <p>
              This product uses the TMDB API but is not
              endorsed or certified by TMDB.
            </p>
          </footer>
        )}
      </section>

      {/* Existing guest authentication prompt */}
      {selectedMedia && (
        <div
          className="discover-modal-backdrop"
          onClick={() => setSelectedMedia(null)}
        >
          <section
            aria-labelledby="discover-signin-title"
            aria-modal="true"
            className="discover-signin-modal"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <button
              aria-label="Close sign-in prompt"
              className="discover-modal-close"
              onClick={() => setSelectedMedia(null)}
              type="button"
            >
              ×
            </button>

            <span
              className="discover-modal-icon"
              aria-hidden="true"
            >
              ＋
            </span>

            <p className="discover-kicker">
              SAVE IT FOR LATER
            </p>

            <h2 id="discover-signin-title">
              Make it a favorite.
            </h2>

            <p>
              Sign in or create an account to add{" "}
              <strong>{selectedMedia.title}</strong>
              {" "}to your collection.
            </p>

            <button
              className="discover-signup-button"
              onClick={() =>
                navigate("/signup", {
                  state: {
                    mediaTitle: selectedMedia.title,
                  },
                })
              }
              type="button"
            >
              Create an account
            </button>

            <button
              className="discover-login-button"
              onClick={() => navigate("/login")}
              type="button"
            >
              I already have an account
            </button>
          </section>
        </div>
      )}
    </main>
  );
}

export default DiscoverPage;
