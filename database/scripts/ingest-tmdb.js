
const { createPool } = require("./db");
const { insertMediaIfNew } = require("./media");
const { getTagByNameAndCategory } = require("./tags");
const { assignTag } = require("./mediaTags");
const {
  normalizeRecord,
  fetchMoviePage,
} = require("./adapters/tmdb");
const {
  generateCandidates,
} = require("./adapters/candidateGenerator");
const { classifyCandidate } = require("./tagThreshold");

async function ingest({ pool, apiKey, maxPages = 3 }) {
  const metrics = {
    fetched: 0,
    inserted: 0,
    skipped: 0,
    rejected: 0,
    failed: 0,
  };

  const unmappedGenres = new Set();

  let page = 1;
  let totalPages = 1;

  while (page <= totalPages && page <= maxPages) {
    let data;

    try {
      data = await fetchMoviePage(apiKey, page);
    } catch (error) {
      console.error(
        `Page ${page} failed: ${error.message}`
      );

      metrics.failed += 1;
      page += 1;
      continue;
    }

    totalPages = data.total_pages || 1;

    for (const raw of data.results || []) {
      metrics.fetched += 1;

      const normalized = normalizeRecord(raw);

      if (!normalized.valid) {
        metrics.rejected += 1;

        console.warn(
          `Rejected record: ${normalized.errors.join(", ")}`
        );

        continue;
      }

      normalized.unmappedGenreIds.forEach((id) =>
        unmappedGenres.add(id)
      );

      // Use one transaction for each movie and its tags.
      const client = await pool.connect();

      try {
        await client.query("BEGIN");

        const inserted = await insertMediaIfNew(
          client,
          normalized.media
        );

        if (!inserted) {
          await client.query("ROLLBACK");

          metrics.skipped += 1;
          continue;
        }

        // Assign provider-supplied genre tags.
        for (const tagName of normalized.tagNames) {
          const tag = await getTagByNameAndCategory(
            client,
            tagName,
            "genre"
          );

          if (!tag) {
            throw new Error(
              `Required genre tag missing: ${tagName}`
            );
          }

          await assignTag(client, {
            mediaId: inserted.id,
            tagId: tag.id,
            confidence: 1.0,
            source: "external",
            status: "approved",
          });
        }

        // Generate inferred tags using existing thresholds.
        const candidates = generateCandidates(
          normalized.media
        );

        for (const candidate of candidates) {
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
          `[tmdb:${normalized.media.externalId}] ` +
          `Imported #${inserted.id} "${inserted.title}"`
        );
      } catch (error) {
        await client.query("ROLLBACK");

        metrics.failed += 1;

        console.error(
          `[tmdb:${normalized.media.externalId}] ` +
          `Import failed: ${error.message}`
        );
      } finally {
        client.release();
      }
    }

    page += 1;
  }

  return {
    metrics,
    unmappedGenres: Array.from(unmappedGenres),
  };
}

if (require.main === module) {
  const apiKey = process.env.TMDB_API_KEY;

  if (!apiKey) {
    console.error(
      "TMDB_API_KEY environment variable is required."
    );

    process.exit(1);
  }

  const maxPages = Number(
    process.env.TMDB_MAX_PAGES || 3
  );

  if (!Number.isInteger(maxPages) || maxPages < 1) {
    console.error(
      "TMDB_MAX_PAGES must be a positive integer."
    );

    process.exit(1);
  }

  const pool = createPool();

  ingest({ pool, apiKey, maxPages })
    .then(({ metrics, unmappedGenres }) => {
      console.log("--- TMDB ingestion metrics ---");
      console.table(metrics);

      if (unmappedGenres.length > 0) {
        console.log(
          "Unmapped TMDB genre IDs:",
          unmappedGenres
        );
      }

      if (metrics.failed > 0) {
        process.exitCode = 1;
      }
    })
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}

module.exports = { ingest };
