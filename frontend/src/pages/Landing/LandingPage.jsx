
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { persistAuthToken } from "../../services/authSession";
import "../Signup.css";

const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3001";

export default function LandingPage({ onLogin }) {
  const location = useLocation();
  const navigate = useNavigate();

  const [form, setForm] = useState(() => ({
    username: location.state?.email || "",
    password: "",
  }));

  const [message, setMessage] = useState(() =>
    location.state?.signupSuccess
      ? "Your account is ready. Log in to continue."
      : ""
  );
  const [loading, setLoading] = useState(false);

  const updateForm = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setMessage("");

    const email = form.username.trim();

    if (!email || !form.password) {
      setMessage("Please enter your email and password.");
      return;
    }

    // ==========================================
    // BACKEND AUTHENTICATION
    // ==========================================

    setLoading(true);

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/auth/login`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email,
            password: form.password,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message || "Login failed.");
        return;
      }

      if (!data.token || !data.user) {
        setMessage(
          "Login response is missing authentication information."
        );
        return;
      }

      if (typeof onLogin !== "function") {
        setMessage("Login configuration error.");
        return;
      }

      persistAuthToken(data.token, true);

      // Update App.jsx authentication state.
      onLogin(data.user);

      // Clear password from form state.
      setForm((previous) => ({
        ...previous,
        password: "",
      }));

      // Navigate to the authenticated dashboard.
      navigate("/dashboard");
    } catch (error) {
      console.error("Login error:", error);

      setMessage(
        "Could not connect to the server. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="signup-page">
      <section className="signup-panel">
        <p className="signup-eyebrow">WELCOME BACK TO CROSSMEDIA</p>
        <h1>Log in to your account</h1>
        <p className="signup-description">
          Pick up where you left off and discover more of what you love.
        </p>
        <form onSubmit={handleSubmit}>
          <div className="signup-field">
            <label htmlFor="login-username">Email</label>
            <input id="login-username" name="username" type="email"
              autoComplete="email" value={form.username} onChange={updateForm}
              disabled={loading} required />
          </div>
          <div className="signup-field">
            <label htmlFor="auth-password">Password</label>
            <input id="auth-password" name="password" type="password"
              autoComplete="current-password" value={form.password} onChange={updateForm}
              disabled={loading} required />
          </div>
          <button type="submit" disabled={loading}>
            {loading ? "Logging in..." : "Log In"}
          </button>
        </form>
        {message && <p className="signup-message" role="status">{message}</p>}
        <p className="signup-login-prompt">
          Don't have an account? <Link to="/signup">Sign up</Link>
        </p>
        <Link className="signup-back-link" to="/discover">← Back to Discover</Link>
      </section>
    </main>
  );
}
