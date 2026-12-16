import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Profile from "./Profile";

const user = { name: "Demo User", email: "demo@example.com", created_at: "2026-12-01T00:00:00Z" };
const movie = { id: 7, title: "Example Movie", rating: 5, media_type: "movie", release_date: "2020-01-01" };
function respond(data, status = 200) { return { ok: status === 200, status, json: async () => data }; }
function setup(movies = [movie]) {
  fetch.mockImplementation(async url => url.endsWith("/api/profile") ? respond({ user }) : respond({ ratings: movies }));
  const logout = vi.fn();
  render(<MemoryRouter><Profile onLogout={logout} /></MemoryRouter>);
  return logout;
}

describe("Profile", () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); sessionStorage.setItem("token", "session-token"); vi.stubGlobal("fetch", vi.fn()); });
  afterEach(() => { vi.unstubAllGlobals(); sessionStorage.clear(); localStorage.clear(); });
  it("renders authenticated account and ratings using session storage", async () => {
    setup();
    expect(await screen.findByText("Demo User")).toBeInTheDocument();
    expect(screen.getByText("DU")).toBeInTheDocument();
    expect(screen.getByText("Member since December 2026")).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: /Example Movie/ })).toHaveAttribute("href", "/media/7");
    expect(screen.getByText("1 item")).toBeInTheDocument();
    expect(fetch.mock.calls.every(([, options]) => options.headers.Authorization === "Bearer session-token")).toBe(true);
  });
  it("shows an empty collection without redundant logout", async () => {
    setup([]);
    expect(await screen.findByText("No ratings yet")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /log out/i })).not.toBeInTheDocument();
  });
  it("filters across media categories and computes rating statistics", async () => {
    setup([movie, { id: 8, title: "Example Book", media_type: "book", rating: 1 }, { id: 9, title: "Example Album", media_type: "music", rating: 2 }]);
    expect(await screen.findByText("3 items")).toBeInTheDocument();
    expect(screen.getByText("2.7")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Books" }));
    expect(screen.getByRole("link", { name: /Example Book/ })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "1 out of 5 stars" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Example Movie/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "TV" }));
    expect(screen.getByText("No tv ratings yet")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(screen.getByRole("link", { name: /Example Album/ })).toBeInTheDocument();
  });
  it("shows an error and retry for failed requests", async () => {
    fetch.mockResolvedValue(respond({}, 500));
    render(<MemoryRouter><Profile onLogout={vi.fn()} /></MemoryRouter>);
    expect(await screen.findByText("Unable to load your ratings.")).toBeInTheDocument();
    fetch.mockImplementation(async url => url.endsWith("/api/profile") ? respond({ user }) : respond({ ratings: [] }));
    fireEvent.click(screen.getAllByRole("button", { name: "Try again" })[0]);
    expect(await screen.findByText("No ratings yet")).toBeInTheDocument();
  });
  it("shows session expiry without exposing account data", async () => {
    fetch.mockResolvedValue(respond({}, 401));
    render(<MemoryRouter><Profile onLogout={vi.fn()} /></MemoryRouter>);
    expect(await screen.findByText(/session has expired/)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "My Ratings" })).not.toBeInTheDocument();
  });
});
