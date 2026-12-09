import { beforeEach, describe, expect, test, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { friendshipApi } from "../services/friendshipApi";
import { friendRecommendationApi } from "../services/friendRecommendationApi";
import FriendSuggestionsPage from "./FriendSuggestionsPage";

vi.mock("../services/friendshipApi", () => ({
  friendshipApi: {
    getFriends: vi.fn(),
    getIncomingRequests: vi.fn(),
    getOutgoingRequests: vi.fn(),
    sendRequest: vi.fn(),
  },
}));

vi.mock("../services/friendRecommendationApi", () => ({
  friendRecommendationApi: {
    getRecommendations: vi.fn(),
  },
}));

const suggestions = [
  {
    user_id: 2,
    username: "Sarah777",
    similarity_score: 0.92,
    scores: { video: 0.9, audio: 0, text: 0.8 },
    media_types: ["movies", "books"],
    shared_tags: ["sci-fi"],
  },
  {
    user_id: 3,
    username: "LoFiLuna",
    similarity_score: 0.65,
    scores: { video: 0, audio: 0.7, text: 0.4 },
    media_types: ["music", "books"],
    shared_tags: ["jazz", "chill"],
  },
  {
    user_id: 4,
    username: "BookishBen",
    similarity_score: 0.58,
    scores: { video: 0, audio: 0, text: 0.6 },
    media_types: ["books"],
    shared_tags: ["fantasy", "sci-fi"],
  },
];

function renderPage(props = {}) {
  return render(
    <MemoryRouter>
      <FriendSuggestionsPage {...props} />
    </MemoryRouter>
  );
}

describe("FriendSuggestionsPage", () => {
  beforeEach(() => {
    localStorage.setItem("token", "test-token");
    friendRecommendationApi.getRecommendations.mockResolvedValue({
      userId: 1,
      recommendations: suggestions,
    });
    friendshipApi.getFriends.mockResolvedValue([]);
    friendshipApi.getIncomingRequests.mockResolvedValue([
      {
        id: 1,
        requesterId: 2,
        receiverId: 1,
        status: "PENDING",
      },
    ]);
    friendshipApi.getOutgoingRequests.mockResolvedValue([]);
    friendshipApi.sendRequest.mockResolvedValue({
      message: "Friend request sent.",
    });
  });

  test("loads API recommendations and excludes users with pending requests", async () => {
    renderPage({ userId: 1 });

    expect(
      screen.getByRole("heading", { name: "Friend Suggestions" })
    ).toBeInTheDocument();
    expect(await screen.findByText("LoFiLuna")).toBeInTheDocument();
    expect(screen.getByText("BookishBen")).toBeInTheDocument();
    expect(screen.queryByText("Sarah777")).not.toBeInTheDocument();
    expect(friendRecommendationApi.getRecommendations).toHaveBeenCalledOnce();
    expect(friendshipApi.getFriends).toHaveBeenCalledOnce();
  });

  test("links to the canonical Friends route", async () => {
    renderPage({ userId: 1 });

    await screen.findByText("LoFiLuna");

    expect(
      screen.getByRole("link", { name: "Manage Friends" })
    ).toHaveAttribute("href", "/friends");
  });

  test("shows recommendation cards in descending similarity order", async () => {
    renderPage({ userId: 1 });

    const region = await screen.findByRole("region", {
      name: "Recommended users",
    });
    const recommendationNames = region.querySelectorAll(".fr-username");

    expect(
      Array.from(recommendationNames, (heading) => heading.textContent)
    ).toEqual(["LoFiLuna", "BookishBen"]);
  });

  test("filters recommendations by media category", async () => {
    renderPage({ userId: 1 });
    await screen.findByText("LoFiLuna");

    fireEvent.click(screen.getByRole("button", { name: "Music" }));

    expect(screen.getByText("LoFiLuna")).toBeInTheDocument();
    expect(screen.queryByText("BookishBen")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Music" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    fireEvent.click(screen.getByRole("button", { name: "Movies" }));
    expect(
      screen.getByRole("heading", { name: "No matches in this category" })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(screen.getByText("BookishBen")).toBeInTheDocument();
  });

  test("sends a friend request through the friendship API", async () => {
    renderPage({ userId: 1 });
    const lunaName = await screen.findByText("LoFiLuna");
    const card = lunaName.closest("article");

    fireEvent.click(
      within(card).getByRole("button", { name: "Add LoFiLuna as a friend" })
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Friend request sent."
    );
    expect(friendshipApi.sendRequest).toHaveBeenCalledWith(3);
    expect(screen.queryByText("LoFiLuna")).not.toBeInTheDocument();
  });

  test("opens and closes a suggested user's profile", async () => {
    renderPage({ userId: 1 });

    const lunaCard = (await screen.findByText("LoFiLuna")).closest("article");
    fireEvent.click(
      within(lunaCard).getByRole("button", { name: "View LoFiLuna's profile" })
    );

    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "LoFiLuna" })
    ).toBeInTheDocument();
    expect(within(dialog).getByText("jazz")).toBeInTheDocument();
    expect(within(dialog).getByText("70%")).toBeInTheDocument();
    expect(
      within(dialog).getByText(/hasn’t added a bio yet/)
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("progressbar", { name: "Music match" })
    ).toHaveAttribute("aria-valuenow", "70");

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Close profile" })
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("refreshes recommendations from the API", async () => {
    renderPage({ userId: 1 });
    await screen.findByText("LoFiLuna");
    friendRecommendationApi.getRecommendations.mockResolvedValueOnce({
      userId: 1,
      recommendations: [],
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Refresh Recommendations" })
    );

    expect(
      await screen.findByRole("heading", { name: "You’re all caught up" })
    ).toBeInTheDocument();
    expect(friendRecommendationApi.getRecommendations).toHaveBeenCalledTimes(2);
  });

  test("surfaces API errors instead of showing mock recommendations", async () => {
    friendRecommendationApi.getRecommendations.mockRejectedValueOnce(
      new Error("Recommendation service unavailable.")
    );

    renderPage({ userId: 1 });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Recommendation service unavailable."
    );
    expect(screen.queryByText("LoFiLuna")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "We couldn’t load your suggestions",
      })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "You’re all caught up" })
    ).not.toBeInTheDocument();
  });

  test("shows recommendations to guests without loading friendship data", async () => {
    localStorage.removeItem("token");
    renderPage();

    expect(await screen.findByText("LoFiLuna")).toBeInTheDocument();
    expect(screen.getByText(/Guest preview as user #1/)).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: /View .*'s profile/ }).length
    ).toBeGreaterThan(0);
    expect(
      screen.queryByRole("button", { name: /Add .* as a friend/ })
    ).not.toBeInTheDocument();
    expect(friendshipApi.getFriends).not.toHaveBeenCalled();
  });

  test("closes the profile preview with Escape", async () => {
    renderPage({ userId: 1 });

    const lunaCard = (await screen.findByText("LoFiLuna")).closest("article");
    fireEvent.click(
      within(lunaCard).getByRole("button", { name: "View LoFiLuna's profile" })
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("keeps a suggestion visible and reports a failed friend request", async () => {
    friendshipApi.sendRequest.mockRejectedValueOnce(
      new Error("Friend request failed.")
    );
    renderPage({ userId: 1 });

    const lunaCard = (await screen.findByText("LoFiLuna")).closest("article");
    fireEvent.click(
      within(lunaCard).getByRole("button", { name: "Add LoFiLuna as a friend" })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Friend request failed."
    );
    expect(screen.getByText("LoFiLuna")).toBeInTheDocument();
    expect(
      within(lunaCard).getByRole("button", { name: "Add LoFiLuna as a friend" })
    ).toBeEnabled();
  });

  test("provides feedback for a zero-percent match", async () => {
    friendRecommendationApi.getRecommendations.mockResolvedValueOnce({
      userId: 1,
      recommendations: [
        {
          user_id: 5,
          username: "Lily",
          similarity_score: 0,
          scores: { video: 0, audio: 0, text: 0 },
          media_types: [],
          shared_tags: [],
        },
      ],
    });
  
    renderPage({ userId: 1 });
  
    const card = (await screen.findByText("Lily"))
      .closest("article");
  
    expect(
      within(card).getByText("0% match")
    ).toBeInTheDocument();
  
    expect(
      within(card).getByText("No shared interests identified yet")
    ).toBeInTheDocument();
  
    expect(
      within(card).getByText(/A 0% match may indicate/)
    ).toBeInTheDocument();
  });

  test("handles missing shared-interest data", async () => {
    friendRecommendationApi.getRecommendations.mockResolvedValueOnce({
      userId: 1,
      recommendations: [
        {
          user_id: 5,
          username: "MissingTagsUser",
          similarity_score: 0.5,
          scores: { video: 0.5, audio: 0, text: 0 },
          media_types: ["movies"],
        },
      ],
    });
  
    renderPage({ userId: 1 });
  
    const card = (await screen.findByText("MissingTagsUser"))
      .closest("article");
  
    expect(
      within(card).getByText("50% match")
    ).toBeInTheDocument();
  
    expect(
      within(card).getByText("No shared interests identified yet")
    ).toBeInTheDocument();
  
    expect(
      within(card).queryByText(/A 0% match may indicate/)
    ).not.toBeInTheDocument();
  });

  test("preserves shared-interest tags for positive matches", async () => {
    renderPage({ userId: 1 });
  
    const card = (await screen.findByText("LoFiLuna"))
      .closest("article");
  
    expect(
      within(card).getByText("65% match")
    ).toBeInTheDocument();
  
    expect(
      within(card).getByText("jazz")
    ).toBeInTheDocument();
  
    expect(
      within(card).getByText("chill")
    ).toBeInTheDocument();
  
    expect(
      within(card).queryByText("No shared interests identified yet")
    ).not.toBeInTheDocument();
  });

  test("shows feedback in profiles without shared interests", async () => {
    friendRecommendationApi.getRecommendations.mockResolvedValueOnce({
      userId: 1,
      recommendations: [
        {
          user_id: 5,
          username: "Lily",
          similarity_score: 0,
          scores: { video: 0, audio: 0, text: 0 },
          media_types: [],
          shared_tags: [],
        },
      ],
    });
  
    renderPage({ userId: 1 });
  
    const card = (await screen.findByText("Lily"))
      .closest("article");
  
    fireEvent.click(
      within(card).getByRole("button", {
        name: "View Lily's profile",
      })
    );
  
    const dialog = screen.getByRole("dialog");
  
    expect(
      within(dialog).getByText(
        "No shared interests have been identified yet."
      )
    ).toBeInTheDocument();
  });

  

});
