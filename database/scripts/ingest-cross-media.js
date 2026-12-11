
const { createPool } = require("./db");
const { insertMediaIfNew } = require("./media");
const { getTagByNameAndCategory } = require("./tags");
const { assignTag } = require("./mediaTags");
const { generateCandidates } = require("./adapters/candidateGenerator");
const { classifyCandidate } = require("./tagThreshold");

const tmdb = require("./adapters/tmdb");
const openLibrary = require("./adapters/openlibrary");

const LIMIT = 20;

async function fetchJson(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new Error(`Provider request failed: ${response.status}`);
  }

  return response.json();
}

// Television series
async function fetchTV() {
  const apiKey = process.env.TMDB_API_KEY;

  if (!apiKey) {
    throw new Error("TMDB_API_KEY is required.");
  }

  const url = new URL(
    "https://api.themoviedb.org/3/discover/tv"
  );

  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("sort_by", "popularity.desc");
  url.searchParams.set("page", "1");

  const response = await tmdb.fetchWithRetry(url.toString());
  const data = await response.json();

  if (!Array.isArray(data.results)) {
    throw new Error("Invalid TMDB television response.");
  }

  return data.results.slice(0, LIMIT).map((raw) => {
    const normalized = tmdb.normalizeRecord({
      ...raw,
      title: raw.name,
      release_date: raw.first_air_date,
    });

    if (!normalized.valid) return null;

    return {
      media: {
        ...normalized.media,
        mediaType: "tv_series",

        // Movie and TV identifiers can overlap.
        externalSource: "tmdb",
        externalId: `tv:${normalized.media.externalId}`,
      },
      tags: normalized.tagNames.map((name) => ({
        name,
        category: "genre",
      })),
    };
  }).filter(Boolean);
}

// Books
async function fetchBooks() {
  const url = new URL(
    "https://openlibrary.org/search.json"
  );

  url.searchParams.set(
    "q",
    "subject:fantasy OR subject:science_fiction OR subject:mystery"
  );

  url.searchParams.set(
    "fields",
    "key,title,first_publish_year,cover_i,subject"
  );

  url.searchParams.set("limit", String(LIMIT));

  const response = await openLibrary.fetchWithRetry(
    url.toString()
  );

  const data = await response.json();

  if (!Array.isArray(data.docs)) {
    throw new Error("Invalid Open Library response.");
  }

  return data.docs.slice(0, LIMIT).map((raw) => {
    const normalized = openLibrary.normalizeRecord(raw);

    if (!normalized.valid) return null;

    return {
      media: normalized.media,
      tags: normalized.tagCategories,
    };
  }).filter(Boolean);
}

// Music albums and podcasts
async function fetchITunes(mediaType) {
  const isMusic = mediaType === "music";

  const url = new URL(
    "https://itunes.apple.com/search"
  );

  url.searchParams.set(
    "term",
    isMusic ? "popular music" : "science"
  );

  url.searchParams.set(
    "media",
    isMusic ? "music" : "podcast"
  );

  url.searchParams.set(
    "entity",
    isMusic ? "album" : "podcast"
  );

  url.searchParams.set("country", "US");
  url.searchParams.set("limit", String(LIMIT));

  const data = await fetchJson(url);

  if (!Array.isArray(data.results)) {
    throw new Error("Invalid iTunes response.");
  }

  return data.results.slice(0, LIMIT).map((raw) => {
    const id = isMusic
      ? raw.collectionId
      : raw.trackId || raw.collectionId;

    const title = isMusic
      ? raw.collectionName
      : raw.trackName || raw.collectionName;

    if (!id || !title) return null;

    const parsedDate = new Date(raw.releaseDate);

    const releaseDate = Number.isNaN(parsedDate.getTime())
      ? null
      : parsedDate.toISOString().slice(0, 10);

    return {
      media: {
        title: title.trim(),
        mediaType,
        externalSource: "itunes",
        externalId: `${mediaType}:${id}`,
        description: raw.artistName
          ? `By ${raw.artistName}`
          : null,
        releaseDate,

        // Artwork omitted until provider usage
        // requirements are verified.
        coverImageUrl: null,
      },

      // Do not invent genre mappings.
      tags: [],
    };
  }).filter(Boolean);
}

// Shared transactional ingestion
async function importRecords(pool, records) {
  const metrics = {
    fetched: records.length,
    inserted: 0,
    skipped: 0,
    failed: 0,
  };

  for (const record of records) {
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const inserted = await insertMediaIfNew(
        client,
        record.media
      );

      if (!inserted) {
        await client.query("ROLLBACK");
        metrics.skipped += 1;
        continue;
      }

      // Provider-supplied tags
      for (const candidate of record.tags || []) {
        const tag = await getTagByNameAndCategory(
          client,
          candidate.name,
          candidate.category
        );

        if (!tag) continue;

        await assignTag(client, {
          mediaId: inserted.id,
          tagId: tag.id,
          confidence: 1.0,
          source: "external",
          status: "approved",
        });
      }

      // Inferred era tags
      for (const candidate of generateCandidates(record.media)) {
        const tag = await getTagByNameAndCategory(
          client,
          candidate.name,
          candidate.category
        );

        if (!tag) continue;

        const decision = classifyCandidate(
          candidate.confidence
        );

        await assignTag(client, {
          mediaId: inserted.id,
          tagId: tag.id,
          confidence: candidate.confidence,
          source: decision.source,
          status: decision.status,
        });
      }

      await client.query("COMMIT");

      metrics.inserted += 1;

      console.log(
        `Imported #${inserted.id}: ${inserted.title}`
      );
    } catch (error) {
      await client.query("ROLLBACK");

      metrics.failed += 1;

      console.error(
        `Import failed for "${record.media.title}":`,
        error.message
      );
    } finally {
      client.release();
    }
  }

  return metrics;
}

const providers = {
  tv: fetchTV,
  books: fetchBooks,
  music: () => fetchITunes("music"),
  podcasts: () => fetchITunes("podcast"),
};

async function main() {
  const category = process.argv[2];
  const dryRun = process.argv.includes("--dry-run");

  if (!Object.hasOwn(providers, category)) {
    throw new Error(
      "Usage: node ingest-cross-media.js " +
      "<tv|books|music|podcasts> [--dry-run]"
    );
  }

  const records = await providers[category]();

  console.log(`Normalized ${records.length} records.`);

  // Preview provider data without database writes.
  if (dryRun) {
    console.table(
      records.map(({ media, tags }) => ({
        title: media.title,
        type: media.mediaType,
        tags: tags.map((tag) => tag.name).join(", "),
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
  fetchTV,
  fetchBooks,
  fetchITunes,
  importRecords,
};
