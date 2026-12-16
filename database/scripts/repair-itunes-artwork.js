
const { createPool } = require("./db");

const sleep = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

async function fetchArtwork(record) {
  const externalId = String(record.external_id);

  const match = externalId.match(
    /^(music|podcast):(\d+)$/
  );

  if (!match || match[1] !== record.media_type) {
    return null;
  }

  const providerId = match[2];

  const params = new URLSearchParams({
    id: providerId,
    country: "US",
    entity:
      record.media_type === "music"
        ? "album"
        : "podcast",
  });

  const response = await fetch(
    `https://itunes.apple.com/lookup?${params}`,
    {
      signal: AbortSignal.timeout(15000),
    }
  );

  if (!response.ok) {
    throw new Error(`iTunes HTTP ${response.status}`);
  }

  const data = await response.json();

  if (!Array.isArray(data.results)) {
    return null;
  }

  const item = data.results.find((result) => {
    const id =
      record.media_type === "music"
        ? result.collectionId
        : result.trackId || result.collectionId;

    return String(id) === providerId;
  });

  if (!item) return null;

  const artwork =
    item.artworkUrl100 ||
    item.artworkUrl60 ||
    null;

  if (!artwork) return null;

  const url = new URL(artwork);

  if (
    url.protocol !== "https:" ||
    !url.hostname.endsWith(".mzstatic.com")
  ) {
    return null;
  }

  return url.toString();
}

async function main() {
  const apply = process.argv.includes("--apply");
  const pool = createPool();

  const metrics = {
    checked: 0,
    found: 0,
    updated: 0,
    unavailable: 0,
    failed: 0,
  };

  try {
    const { rows } = await pool.query(`
      SELECT id, title, media_type, external_id
      FROM media
      WHERE external_source = 'itunes'
        AND media_type IN ('music', 'podcast')
        AND (
          cover_image_url IS NULL
          OR cover_image_url = ''
        )
      ORDER BY id
    `);

    console.log(
      apply
        ? "Applying artwork updates."
        : "Preview mode. No database writes."
    );

    for (const record of rows) {
      metrics.checked += 1;

      try {
        const artwork = await fetchArtwork(record);

        if (!artwork) {
          metrics.unavailable += 1;

          console.log(
            `Artwork unavailable: ${record.title}`
          );
        } else {
          metrics.found += 1;

          if (apply) {
            const result = await pool.query(
              `UPDATE media
               SET cover_image_url = $1
               WHERE id = $2
                 AND external_source = 'itunes'
                 AND external_id = $3
                 AND (
                   cover_image_url IS NULL
                   OR cover_image_url = ''
                 )`,
              [
                artwork,
                record.id,
                record.external_id,
              ]
            );

            metrics.updated += result.rowCount;
          }

          console.log(
            `${apply ? "Processed" : "Found"}: ` +
            record.title
          );
        }
      } catch (error) {
        metrics.failed += 1;

        console.error(
          `Failed: ${record.title}: ${error.message}`
        );
      }

      // Keep requests below the provider's
      // approximate 20-request-per-minute limit.
      await sleep(3500);
    }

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

module.exports = { fetchArtwork };
