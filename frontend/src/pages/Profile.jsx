import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { readAuthToken } from "../services/authSession";
import "./Profile.css";

const API = import.meta.env.VITE_API_URL || "http://localhost:3001";

async function getAccountData(path, signal) {
  const token = readAuthToken();
  if (!token) throw Object.assign(new Error("Please log in again."), { status: 401 });
  const response = await fetch(`${API}${path}`, {
    headers: { Authorization: `Bearer ${token}` }, signal,
  });
  if (!response.ok) throw Object.assign(new Error("Unable to load your profile."), { status: response.status });
  return response.json();
}

const TYPES = [
  ["all", "All"], ["movie", "Movies"], ["book", "Books"],
  ["music", "Music"], ["tv_series", "TV"], ["podcast", "Podcasts"],
];
const LABELS = { movie: "Movie", book: "Book", music: "Music", tv_series: "TV", podcast: "Podcast" };

function MediaCard({ movie }) {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <li>
      <Link className="profile-movie" to={`/media/${movie.id}`}>
        <div className="profile-poster">
          {movie.cover_image_url && !imageFailed ? (
            <img src={movie.cover_image_url} alt="" loading="lazy" onError={() => setImageFailed(true)} />
          ) : <span aria-hidden="true">No artwork</span>}
        </div>
        <h3>{movie.title}</h3>
        <p>{movie.release_date ? `${String(movie.release_date).slice(0, 4)} · ` : ""}{LABELS[movie.media_type] || movie.media_type}</p>
        <span className="profile-rating" role="img" aria-label={`${movie.rating} out of 5 stars`}>
          <span aria-hidden="true" className="profile-rating-filled">{"★".repeat(Number(movie.rating))}</span>
          <span aria-hidden="true" className="profile-rating-empty">{"☆".repeat(5 - Number(movie.rating))}</span>
        </span>
      </Link>
    </li>
  );
}

export default function Profile({ onLogout }) {
  const [filter, setFilter] = useState("all");
  const [attempt, setAttempt] = useState(0);
  const [account, setAccount] = useState(null);
  const [movies, setMovies] = useState(null);
  const [error, setError] = useState(false);
  const [movieError, setMovieError] = useState(false);
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    function fail(err, setter) {
      if (!active) return;
      if (err.status === 401) setExpired(true);
      else setter(true);
    }
    getAccountData("/api/profile", controller.signal).then(data => {
      if (!data.user) throw new Error("Missing profile");
      if (active) setAccount(data.user);
    }).catch(err => fail(err, setError));
    getAccountData("/api/media-interactions/ratings", controller.signal).then(data => {
      if (!Array.isArray(data.ratings)) throw new Error("Missing ratings");
      if (active) setMovies(data.ratings);
    }).catch(err => fail(err, setMovieError));
    return () => { active = false; controller.abort(); };
  }, [attempt]);

  function retry() {
    setError(false); setMovieError(false); setAccount(null); setMovies(null);
    setAttempt(value => value + 1);
  }

  const initials = account?.name?.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => Array.from(part)[0].toUpperCase()).join("") || "?";
  const date = account?.created_at ? new Date(account.created_at) : null;
  const memberSince = date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }) : null;

  const visible = movies?.filter(item => filter === "all" || item.media_type === filter) || [];
  const typeCount = movies ? new Set(movies.map(item => item.media_type)).size : 0;
  const average = movies?.length ? (movies.reduce((sum, item) => sum + Number(item.rating), 0) / movies.length).toFixed(1) : "—";

  return (
    <main className="profile-page">
      <div className="profile-container">
      <p className="profile-eyebrow">Your account</p>
      <h1>My Profile</h1>
      {expired ? <div className="profile-state" role="alert"><p>Your session has expired. Please log in again.</p><button onClick={onLogout}>Log out</button></div> : <>
        <section className="profile-account" aria-label="Account information" aria-busy={!account && !error}>
          {error ? <div role="alert" className="profile-state"><p>Unable to load your account information.</p><button onClick={retry}>Try again</button></div> : !account ? <p role="status">Loading your profile…</p> : <>
            <div className="profile-identity-row"><div className="profile-avatar" aria-hidden="true">{initials}</div>
            <div className="profile-identity">
              <h2>{account.name || "Your account"}</h2>
              <p>{account.email}</p>
              {memberSince && <p className="profile-member">Member since {memberSince}</p>}
            </div></div>
            <dl className="profile-stats" aria-label="Rated media statistics">
              <div><dt>Media rated</dt><dd>{movies === null ? "—" : movies.length}</dd></div>
              <div><dt>Media types</dt><dd>{movies === null ? "—" : typeCount}</dd></div>
              <div><dt>Average rating</dt><dd>{average}</dd></div>
            </dl>
          </>}
        </section>
        <section className="profile-liked" aria-labelledby="profile-liked-heading" aria-busy={movies === null && !movieError}>
          <div className="profile-section-heading"><h2 id="profile-liked-heading">My Ratings</h2>{movies !== null && <span aria-live="polite">{visible.length} {visible.length === 1 ? "item" : "items"}</span>}</div>
          <p className="profile-description">Explore the media you have rated across CrossMedia.</p>
          <div className="profile-filters" role="group" aria-label="Filter ratings by media type">
            {TYPES.map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
          </div>
          {movieError ? <div role="alert" className="profile-state"><p>Unable to load your ratings.</p><button onClick={retry}>Try again</button></div> : movies === null ? <p role="status" className="profile-state">Loading ratings…</p> : visible.length === 0 ? <div className="profile-state"><h3>{filter === "all" ? "No ratings yet" : `No ${TYPES.find(([value]) => value === filter)[1].toLowerCase()} ratings yet`}</h3><p>Media you rate will appear here.</p><Link to="/media">Browse Media Catalog</Link></div> : <ul className="profile-movies">{visible.map(movie => <MediaCard key={movie.id} movie={movie} />)}</ul>}
        </section>
      </>}
      </div>
    </main>
  );
}
