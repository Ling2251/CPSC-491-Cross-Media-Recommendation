const assert = require("assert");
const { performance } = require("perf_hooks");
const { createPool } = require("./db");
const { getEligibleMediaProfile } = require("./mediaTags");

const FIXTURE_COUNT = Number(
  process.env.PERFORMANCE_FIXTURE_COUNT || 5000
);

const TAGS_PER_MEDIA = Number(
  process.env.PERFORMANCE_TAGS_PER_MEDIA || 5
);

const ITERATIONS = Number(
  process.env.PERFORMANCE_ITERATIONS || 10
);

const TEMP_INDEX_NAME = "idx_cpsc491_190_temp_media_status";

function average(values) {
  return (
    values.reduce((sum, value) => sum + value, 0) /
    values.length
  );
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 0) {
    return (sorted[middle - 1] + sorted[middle]) / 2;
  }

  return sorted[middle];
}

async function measure(operation) {
  // Warm up once so startup noise does not define the baseline.
  await operation();

  const durations = [];

  for (let index = 0; index < ITERATIONS; index += 1) {
    const startedAt = performance.now();

    await operation();

    durations.push(performance.now() - startedAt);
  }

  return {
    averageMs: average(durations),
    medianMs: median(durations),
    minMs: Math.min(...durations),
    maxMs: Math.max(...durations),
  };
}

function printResult(label, result) {
  console.log(label);
  console.log(`  Average: ${result.averageMs.toFixed(2)} ms`);
  console.log(`  Median:  ${result.medianMs.toFixed(2)} ms`);
  console.log(`  Min:     ${result.minMs.toFixed(2)} ms`);
  console.log(`  Max:     ${result.maxMs.toFixed(2)} ms`);
}

function percentChange(before, after) {
  if (before === 0) {
    return 0;
  }

  return ((before - after) / before) * 100;
}

async function main() {
  assert.ok(
    FIXTURE_COUNT > 0,
    "PERFORMANCE_FIXTURE_COUNT must be greater than 0"
  );

  assert.ok(
    TAGS_PER_MEDIA > 0,
    "PERFORMANCE_TAGS_PER_MEDIA must be greater than 0"
  );

  assert.ok(
    ITERATIONS > 0,
    "PERFORMANCE_ITERATIONS must be greater than 0"
  );

  const pool = createPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    console.log("CPSC491-190 Query Performance Baseline");
    console.log(
      `Dataset: ${FIXTURE_COUNT} media rows, ` +
        `${TAGS_PER_MEDIA} approved tags per media item`
    );

    /*
     * Create temporary benchmark tags.
     */
    const tags = await client.query(
      `INSERT INTO tag_taxonomy
         (name, category)
       SELECT
         '__CPSC491_190_Tag_' || series || '__',
         'genre'
       FROM generate_series(1, $1) AS g(series)
       RETURNING id`,
      [TAGS_PER_MEDIA]
    );

    assert.strictEqual(
      tags.rows.length,
      TAGS_PER_MEDIA,
      "expected benchmark tags to be created"
    );

    /*
     * Create temporary benchmark media.
     */
    const mediaRows = await client.query(
      `INSERT INTO media
         (
           title,
           media_type,
           external_source,
           external_id
         )
       SELECT
         '__CPSC491_190_Media_' || series || '__',
         CASE
           WHEN series % 2 = 0 THEN 'movie'
           ELSE 'book'
         END,
         'cpsc491-190-performance',
         series::text
       FROM generate_series(1, $1) AS g(series)
       RETURNING id`,
      [FIXTURE_COUNT]
    );

    assert.strictEqual(
      mediaRows.rows.length,
      FIXTURE_COUNT,
      "expected benchmark media rows to be created"
    );

    /*
     * Use a media item near the middle of the generated dataset.
     */
    const benchmarkMediaId =
      mediaRows.rows[Math.floor(mediaRows.rows.length / 2)].id;

    /*
     * Assign every benchmark tag to every benchmark media item.
     *
     * Example:
     * 5000 media x 5 tags = 25,000 media_tags rows.
     */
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
         m.id,
         t.id,
         0.95,
         'auto',
         'approved'
       FROM media m
       CROSS JOIN tag_taxonomy t
       WHERE
         m.external_source = 'cpsc491-190-performance'
         AND t.name LIKE '__CPSC491_190_Tag_%__'`
    );

    /*
     * Verify the real application query works correctly before
     * benchmarking it.
     */
    const profile = await getEligibleMediaProfile(
      client,
      benchmarkMediaId
    );

    assert.ok(
      profile,
      "expected benchmark media profile to exist"
    );

    assert.strictEqual(
      profile.tags.length,
      TAGS_PER_MEDIA,
      "expected benchmark media to contain all approved test tags"
    );



    await client.query("ANALYZE media_tags");
    /*
     * Measure the unified media-plus-approved-tags query before
     * creating the temporary composite index.
     */
    console.log("");
    console.log("Measuring before temporary index...");

    const before = await measure(() =>
      getEligibleMediaProfile(client, benchmarkMediaId)
    );

    printResult("Before index:", before);

    /*
     * Create the index only inside this transaction.
     *
     * The final ROLLBACK removes it, so this does not change
     * Supabase or permanently modify the CI database schema.
     */
    await client.query(
      `CREATE INDEX ${TEMP_INDEX_NAME}
       ON media_tags (media_id, status)`
    );

    /*
     * Refresh PostgreSQL planner statistics after the fixture data
     * and temporary index have been created.
     */
    await client.query("ANALYZE media_tags");

    /*
     * Run the exact same application query after the index change.
     */
    console.log("");
    console.log("Measuring after temporary index...");

    const after = await measure(() =>
      getEligibleMediaProfile(client, benchmarkMediaId)
    );

    printResult("After index:", after);

    const averageChange = percentChange(
      before.averageMs,
      after.averageMs
    );

    const medianChange = percentChange(
      before.medianMs,
      after.medianMs
    );

    console.log("");
    console.log("Before/after comparison:");

    console.log(
      `  Average latency change: ${averageChange.toFixed(2)}%`
    );

    console.log(
      `  Median latency change:  ${medianChange.toFixed(2)}%`
    );

    console.log("");
    console.log(
      "PASS  CPSC491-190 query performance baseline"
    );

    console.log(
      `RESULT  ` +
        `before avg=${before.averageMs.toFixed(2)}ms ` +
        `median=${before.medianMs.toFixed(2)}ms | ` +
        `after avg=${after.averageMs.toFixed(2)}ms ` +
        `median=${after.medianMs.toFixed(2)}ms`
    );
  } finally {
    try {
      /*
       * Removes:
       * - benchmark media
       * - benchmark tags
       * - benchmark media_tags
       * - temporary index
       */
      await client.query("ROLLBACK");
    } finally {
      client.release();
      await pool.end();
    }
  }
}

main().catch((error) => {
  console.error(
    "FAIL  CPSC491-190 query performance baseline"
  );

  console.error(error);

  process.exit(1);
});