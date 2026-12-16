
// Generate deterministic candidate tags from normalized media metadata.
// Candidates are classified by tagThreshold before persistence.

const ERA_BY_DECADE = {
  1980: "1980s",
  1990: "1990s",
  2000: "2000s",
  2010: "2010s",
};

const ERA_CONFIDENCE = 0.95;

function eraTagForYear(year) {
  if (!Number.isFinite(year)) return null;

  const decade = Math.floor(year / 10) * 10;

  if (decade >= 2020) return "Contemporary";

  return ERA_BY_DECADE[decade] || null;
}

function generateCandidates(media) {
  const candidates = [];

  if (media && media.releaseDate) {
    // Provider release dates are calendar dates.
    // Use UTC to prevent local timezone offsets from
    // incorrectly shifting January 1 into the previous year.
    const year = new Date(
      media.releaseDate
    ).getUTCFullYear();

    const eraTag = eraTagForYear(year);

    if (eraTag) {
      candidates.push({
        name: eraTag,
        category: "era",
        confidence: ERA_CONFIDENCE,
      });
    }
  }

  return candidates;
}

module.exports = {
  ERA_CONFIDENCE,
  eraTagForYear,
  generateCandidates,
};
