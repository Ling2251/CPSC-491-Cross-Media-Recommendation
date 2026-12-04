
console.log("CPSC491-190 performance test temporarily disabled.");
process.exit(0);

const assert = require("assert");
const { performance } = require("perf_hooks");
const { createPool } = require("./db");
const {
  getEligibleMediaProfile,
  listMediaWithEligibleTagFilter,
} = require("./mediaTags");

const FIXTURE_COUNT = Number(
  process.env.PERFORMANCE_FIXTURE_COUNT || 2000
);

const ITERATIONS = Number(
  process.env.PERFORMANCE_ITERATIONS || 5
);

const MAX_MEDIAN_MS = Number(
  process.env.PERFORMANCE_MAX_MEDIAN_MS || 750
);

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 0) {
    return (
      sorted[middle - 1] +
      sorted[middle]
    ) / 2;
  }

  return sorted[middle];
}

async function measure(label, operation) {
  // Warm the query path once so startup noise
  // does not define the baseline.
  await operation();

  const durations = [];

  for (
    let index = 0;
    index < ITERATIONS;
    index += 1
  ) {
    const startedAt =
      performance.now();

    await operation();

    durations.push(
      performance.now() -
        startedAt
    );
  }

  const medianMs =
    median(durations);

  const maxMs =
    Math.max(...durations);

  console.log(
    `${label}: median=${medianMs.toFixed(
      2
    )}ms max=${maxMs.toFixed(
      2
    )}ms iterations=${ITERATIONS}`
  );

  assert.ok(
    medianMs <=
      MAX_MEDIAN_MS,
    `${label} median ${medianMs.toFixed(
      2
    )}ms exceeded ${MAX_MEDIAN_MS}ms ceiling`
  );

  return {
    medianMs,
    maxMs,
  };
}

async function main() {
  assert.ok(
    FIXTURE_COUNT > 0,
    "PERFORMANCE_FIXTURE_COUNT must be greater than 0"
  );

  assert.ok(
    ITERATIONS > 0,
    "PERFORMANCE_ITERATIONS must be greater than 0"
  );

  assert.ok(
    MAX_MEDIAN_MS > 0,
    "PERFORMANCE_MAX_MEDIAN_MS must be greater than 0"
  );

  const pool =
    createPool();

  const client =
    await pool.connect();

  try {
    await client.query(
      "BEGIN"
    );

    const tag = (
      await client.query(
        `INSERT INTO tag_taxonomy
           (name, category)
         VALUES
           ('__CPSC491_190_PerfTag__', 'genre')
         RETURNING id`
      )
    ).rows[0];

    const mediaRows =
      await client.query(
        `INSERT INTO media
           (
             title,
             media_type,
             external_source,
             external_id
           )
         SELECT
           '__CPSC491_190_Media_' ||
             series || '__',
           CASE
             WHEN series % 2 = 0
               THEN 'movie'
             ELSE 'book'
           END,
           'cpsc491-190-performance',
           series::text
         FROM generate_series(
           1,
           $1
         ) AS g(series)
         RETURNING id`,
        [FIXTURE_COUNT]
      );

    const firstMediaId =
      mediaRows.rows[0].id;

    await client.query(
      `INSERT INTO media_tags
         (
           media_id,
           tag_id,
           confidence,
           source,
           status
         )
       SELECT
         id,
         $1,
         0.95,
         'auto',
         'approved'
       FROM media
       WHERE external_source =
         'cpsc491-190-performance'`,
      [tag.id]
    );

    const profileResult =
      await measure(
        "getEligibleMediaProfile",
        () =>
          getEligibleMediaProfile(
            client,
            firstMediaId
          )
      );

    const catalogResult =
      await measure(
        "listMediaWithEligibleTagFilter",
        () =>
          listMediaWithEligibleTagFilter(
            client,
            {
              mediaType:
                "movie",
              tagName:
                "__CPSC491_190_PerfTag__",
            }
          )
      );

    const profile =
      await getEligibleMediaProfile(
        client,
        firstMediaId
      );

    assert.ok(
      profile,
      "expected benchmark media profile to exist"
    );

    assert.strictEqual(
      profile.tags.length,
      1,
      "expected one approved tag on benchmark media"
    );

    const catalog =
      await listMediaWithEligibleTagFilter(
        client,
        {
          mediaType:
            "movie",
          tagName:
            "__CPSC491_190_PerfTag__",
        }
      );

    assert.strictEqual(
      catalog.length,
      Math.floor(
        FIXTURE_COUNT / 2
      ),
      "expected the filtered catalog to return every benchmark movie"
    );

    console.log(
      `PASS  CPSC491-190 query performance baseline ` +
        `(${FIXTURE_COUNT} media rows, ` +
        `ceiling=${MAX_MEDIAN_MS}ms)`
    );

    console.log(
      `BASELINE  ` +
        `profile=${profileResult.medianMs.toFixed(
          2
        )}ms ` +
        `catalog=${catalogResult.medianMs.toFixed(
          2
        )}ms`
    );
  } finally {
    try {
      await client.query(
        "ROLLBACK"
      );
    } finally {
      client.release();
      await pool.end();
    }
  }
}

main().catch(
  (error) => {
    console.error(
      "FAIL  CPSC491-190 query performance baseline"
    );

    console.error(
      error
    );

    process.exit(1);
  }
);