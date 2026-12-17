import { readAuthToken } from "./authSession";

const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3001";

async function apiRequest(
  path,
  { method = "GET", body, authenticated = false } = {}
) {
  const headers = {};

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (authenticated) {
    const token = readAuthToken();

    if (!token) {
      throw new Error("Please log in to continue.");
    }

    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    ...(body !== undefined
      ? { body: JSON.stringify(body) }
      : {}),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok || data.success === false) {
    throw new Error(
      data.message || "Media request failed."
    );
  }

  return data;
}

export const mediaApi = {
  async listMedia({ mediaType, tag } = {}) {
    const params = new URLSearchParams();

    if (mediaType) params.set("mediaType", mediaType);
    if (tag) params.set("tag", tag);

    const query = params.toString();

    const data = await apiRequest(
      `/api/media${query ? `?${query}` : ""}`
    );

    return data.media;
  },

  async getMediaById(mediaId) {
    const data = await apiRequest(
      `/api/media/${mediaId}`
    );

    return data.media;
  },

  async saveRating(mediaId, rating) {
    return apiRequest("/api/media-interactions/rating", {
      method: "POST",
      authenticated: true,
      body: {
        mediaId: Number(mediaId),
        rating: Number(rating),
      },
    });
  },

  async saveWatchlist(mediaId) {
    return apiRequest("/api/media-interactions/watchlist", {
      method: "POST",
      authenticated: true,
      body: {
        mediaId: Number(mediaId),
      },
    });
  },

  async createReview(mediaId, content) {
    return apiRequest("/api/reviews", {
      method: "POST",
      authenticated: true,
      body: {
        mediaId: Number(mediaId),
        content: content.trim(),
      },
    });
  },
};
