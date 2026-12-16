
const { createPool } = require("./db");
const { importRecords } = require("./ingest-cross-media");

const LIMIT = 20;

// Only map genres supported by the existing taxonomy.
const GENRE_MAP = {
  Action: "Action",
};

async function fetchGames() {
  const apiKey = process.env.RAWG_API_KEY;

  if (!apiKey) {
    throw new Error("RAWG_API_KEY is required.");
  }

  const params = new URLSearchParams({
    key: apiKey,
    page_size: String(LIMIT),
    ordering: "-added",
  });

  const response = await fetch(
    `https://api.rawg.io/api/games?${params}`,
    {
      signal: AbortSignal.timeout(15000),
    }
  );

  if (!response.ok) {
    throw new Error(`RAWG HTTP ${response.status}`);
  }

  const data = await response.json();

  if (!Array.isArray(data.results)) {
    throw new Error("Invalid RAWG response.");
  }

  return data.results
    .map(normalizeGame)
    .filter(Boolean);
}

function normalizeGame(raw) {
  if (!raw?.id || typeof raw.name !== "string") {
    return null;
  }

  const title = raw.name.trim();

  if (!title) return null;

  const tags = [
    ...new Set(
      (raw.genres || [])
        .map((genre) => GENRE_MAP[genre.name])
        .filter(Boolean)
    ),
  ].map((name) => ({
    name,
    category: "genre",
  }));

  return {
    media: {
      title,
      mediaType: "game",
      externalSource: "rawg",
      externalId: String(raw.id),
      description: null,
      releaseDate: raw.released || null,
      coverImageUrl: raw.background_image || null,
    },
    tags,
  };
}

async function main() {
  const records = await fetchGames();

  console.log(`Normalized ${records.length} games.`);

  if (process.argv.includes("--dry-run")) {
    console.table(
      records.map(({ media, tags }) => ({
        title: media.title,
        type: media.mediaType,
        genres: tags.map((tag) => tag.name).join(", "),
        hasCover: Boolean(media.coverImageUrl),
      }))
    );

    return;
  }

  const pool = createPool();

  try {
    const metrics = await importRecords(pool, records);

    console.table(metrics);

    if (metrics.failed > 0) {
      process.exitCode = 1;
    }
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = {
  fetchGames,
  normalizeGame,
};
