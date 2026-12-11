
import {
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";

import {
  MemoryRouter,
  Route,
  Routes,
} from "react-router-dom";

import {
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";

import DiscoverPage from "./DiscoverPage";
import { mediaApi } from "../services/mediaApi";

// Prevent tests from depending on Express, Supabase,
// or external media providers.
vi.mock("../services/mediaApi", () => ({
  mediaApi: {
    listMedia: vi.fn(),
  },
}));

const MOCK_MEDIA = [
  {
    id: 54,
    title: "Interstellar",
    media_type: "movie",
    description: "A journey beyond the stars",
    release_date: "2014-11-07",
    cover_image_url: "https://example.com/interstellar.jpg",
    external_source: "tmdb",
  },
  {
    id: 101,
    title: "The Midnight Library",
    media_type: "book",
    description: "One library. Infinite possibilities.",
    release_date: "2020-01-01",
    cover_image_url: "https://example.com/book.jpg",
    external_source: "openlibrary",
  },
  {
    id: 162,
    title: "Grand Theft Auto V",
    media_type: "game",
    description: "An open-world action game.",
    release_date: "2013-09-17",
    cover_image_url: "https://example.com/game.jpg",
    external_source: "rawg",
  },
];

function renderPage(isAuthenticated = false) {
  return render(
    <MemoryRouter>
      <DiscoverPage isAuthenticated={isAuthenticated} />
    </MemoryRouter>
  );
}

async function waitForCatalog() {
  await screen.findByRole("button", {
    name: "Add Interstellar to favorites",
  });
}

describe("DiscoverPage", () => {
  beforeEach(() => {
    localStorage.clear();

    vi.resetAllMocks();

    mediaApi.listMedia.mockResolvedValue(MOCK_MEDIA);
  });

  test("loads media asynchronously from the API", async () => {
    renderPage();

    expect(
      screen.getByText("Loading media...")
    ).toBeInTheDocument();

    await waitForCatalog();

    expect(mediaApi.listMedia).toHaveBeenCalled();

    expect(
      screen.getAllByRole("heading", {
        name: "Interstellar",
      })
    ).toHaveLength(2);

    expect(
      screen.queryByText("Loading media...")
    ).not.toBeInTheDocument();
  });

  test("filters media by category", async () => {
    renderPage();

    await waitForCatalog();

    fireEvent.click(
      screen.getByRole("button", { name: "Books" })
    );

    expect(
      screen.getAllByRole("heading", {
        name: "The Midnight Library",
      })
    ).toHaveLength(2);

    expect(
      screen.queryByRole("heading", {
        name: "Interstellar",
      })
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: "Books" })
    ).toHaveAttribute("aria-pressed", "true");
  });

  test("prompts guests and routes them to signup from the favorite button", async () => {
    render(
      <MemoryRouter initialEntries={["/discover"]}>
        <Routes>
          <Route
            path="/discover"
            element={
              <DiscoverPage isAuthenticated={false} />
            }
          />

          <Route
            path="/signup"
            element={<p>Signup destination</p>}
          />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Add Interstellar to favorites",
      })
    );

    const prompt = screen.getByRole("dialog");

    expect(
      within(prompt).getByText(
        /Sign in or create an account/
      )
    ).toBeInTheDocument();

    fireEvent.click(
      within(prompt).getByRole("button", {
        name: "Create an account",
      })
    );

    expect(
      await screen.findByText("Signup destination")
    ).toBeInTheDocument();
  });

  test("saves and removes favorites for signed-in users", async () => {
    renderPage(true);

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Add Interstellar to favorites",
      })
    );

    await waitFor(() => {
      expect(
        localStorage.getItem("crossmedia-favorites")
      ).toBe(JSON.stringify([54]));
    });

    const removeButton = screen.getByRole("button", {
      name: "Remove Interstellar from favorites",
    });

    expect(removeButton).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    fireEvent.click(removeButton);

    await waitFor(() => {
      expect(
        localStorage.getItem("crossmedia-favorites")
      ).toBe("[]");
    });
  });

  test("filters games using the Games category", async () => {
    renderPage();

    await waitForCatalog();

    fireEvent.click(
      screen.getByRole("button", { name: "Games" })
    );

    expect(
      screen.getAllByRole("heading", {
        name: "Grand Theft Auto V",
      })
    ).toHaveLength(2);

    expect(
      screen.queryByRole("heading", {
        name: "Interstellar",
      })
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: "Games" })
    ).toHaveAttribute("aria-pressed", "true");
  });

  test("displays an empty catalog message", async () => {
    mediaApi.listMedia.mockResolvedValue([]);

    renderPage();

    expect(
      await screen.findByRole("heading", {
        name: "No media available",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        /The media catalog is currently empty/
      )
    ).toBeInTheDocument();
  });

  test("displays an empty category and allows returning to all media", async () => {
    renderPage();

    await waitForCatalog();

    fireEvent.click(
      screen.getByRole("button", { name: "Podcasts" })
    );

    expect(
      screen.getByRole("heading", {
        name: "No media available",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        /No titles are available in Podcasts/
      )
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Show all media",
      })
    );

    expect(
      screen.getByRole("button", {
        name: "Add Interstellar to favorites",
      })
    ).toBeInTheDocument();
  });

  test("displays API errors and successfully retries loading", async () => {
    mediaApi.listMedia
      .mockRejectedValueOnce(
        new Error("Could not load media.")
      )
      .mockResolvedValueOnce(MOCK_MEDIA);

    renderPage();

    const alert = await screen.findByRole("alert");

    expect(alert).toHaveTextContent(
      "Could not load media."
    );

    fireEvent.click(
      within(alert).getByRole("button", {
        name: "Try again",
      })
    );

    await waitForCatalog();

    expect(mediaApi.listMedia).toHaveBeenCalledTimes(2);

    expect(
      screen.queryByRole("alert")
    ).not.toBeInTheDocument();
  });

  test("rejects malformed API responses", async () => {
    mediaApi.listMedia.mockResolvedValue({
      unexpected: true,
    });

    renderPage();

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Invalid media response.");
  });

  test("restores saved favorites using database media IDs", async () => {
    localStorage.setItem(
      "crossmedia-favorites",
      JSON.stringify([54])
    );

    renderPage(true);

    expect(
      await screen.findByRole("button", {
        name: "Remove Interstellar from favorites",
      })
    ).toHaveAttribute("aria-pressed", "true");
  });
});
