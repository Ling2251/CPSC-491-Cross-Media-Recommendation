import { Link, NavLink } from "react-router-dom";
import "./AppHeader.css";

const NAV_ITEMS = [
  { label: "Dashboard", to: "/dashboard" },
  { label: "Discover", to: "/discover" },
  { label: "Media Catalog", to: "/media" },
  { label: "Friends", to: "/friends" },
  { label: "Suggestions", to: "/suggestions" },
  { label: "Activity", to: "/activity-feed" },
  { label: "AI Recommendations", to: "/ai-recommendations" },
];

export default function AppHeader({ onLogout, showProfile = false }) {
  return (
    <header className="auth-navbar">
      <Link className="auth-logo" to="/dashboard">
        CrossMedia
      </Link>

      <nav className="auth-nav" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => (
          <NavLink
            end={item.to !== "/media"}
            key={item.label}
            to={item.to}
          >
            {item.label}
          </NavLink>
        ))}
        {showProfile && <NavLink to="/profile" className="auth-profile-link">My Profile</NavLink>}
        <button className="auth-logout" onClick={onLogout} type="button">
          Log Out
        </button>
      </nav>
    </header>
  );
}
