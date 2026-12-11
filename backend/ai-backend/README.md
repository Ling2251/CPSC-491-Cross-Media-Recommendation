# AI Recommendation Backend

A FastAPI-based recommendation system with multi-source data collection and user preference management.

**Sprint 1** establishes the foundation with dummy data generation, validation, and a simple top-N baseline recommender.

**Sprint 2** extends this with a public-data ingestion pipeline, collecting TV series and book data from public APIs without requiring authentication.

**Sprint 3** adds user preference management with an onboarding flow, survey-based preference collection, and integration with the recommendation engine.

## Setup

### Create Virtual Environment

```bash
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
```

### Install Dependencies

```bash
pip install -r requirements.txt
```

## Running the Server

Start the FastAPI development server:

```bash
uvicorn app.main:app --reload --port 8001
```

The server runs on `http://127.0.0.1:8001`

### Interactive API Documentation

Visit `http://127.0.0.1:8001/docs` to explore and test endpoints with Swagger UI.

## Endpoints

### Health Check
- `GET /health` - Check server status and data validation results

### Data Generation
- `GET /generate` - Verify dummy data was generated successfully

### Recommendations
- `GET /recommend/{user_id}` - Get top-N recommendations for a user
  - Query param: `top_n` (default: 5)

## Running Tests

```bash
pytest -q
```

For verbose output:

```bash
pytest -v
```

## Continuous Integration

This project uses GitHub Actions to automatically run the backend test suite on every push and pull request.

### CI Workflow

The CI workflow (`.github/workflows/ci.yml`) performs the following steps:

1. **Trigger**: Runs on `push` to main/AI-Recommendation branches and on pull requests
2. **Environment**: Sets up Python 3.12 on Ubuntu
3. **Install**: Installs dependencies from `requirements.txt`
4. **Test**: Runs the full test suite with `pytest ai-backend/tests -v`

The full backend test suite must pass before code can be merged.

### Local Test Execution

To run tests locally before pushing:

```bash
# Run all tests (quiet mode)
pytest ai-backend/tests -q

# Run with verbose output
pytest ai-backend/tests -v

# Run specific test file
pytest ai-backend/tests/test_generator.py -v

# Run with coverage
pytest ai-backend/tests --cov=ai-backend/app
```

## Data Generated for Sprint 1

- **50 dummy users** with random genre/language preferences
- **100 media items** (movies, TV series, books, podcasts) with metadata
- **750 randomized ratings** (1–5 scale) with timestamps
- **Data validation** ensuring schema integrity

## Baseline Recommender

The simple top-N recommender:
1. Excludes media the user has already rated
2. Scores unrated media based on:
   - Genre match with user preferences (+2.0)
   - Language match with user preferences (+1.0)
   - Media popularity score (0–10)
3. Returns top N recommendations with explanations

## Architecture

```
ai-backend/
├── app/
│   ├── __init__.py
│   ├── main.py              # FastAPI app and endpoints
│   ├── models.py            # Pydantic data models (with provenance fields)
│   ├── preferences.py       # Preference and survey schemas (Sprint 3)
│   └── services/
│       ├── generator.py     # Dummy data generation (Sprint 1)
│       ├── validator.py     # Data validation
│       ├── recommender.py   # Baseline recommendation logic
│       ├── public_data.py   # Public API data collection (Sprint 2)
│       ├── preference_manager.py  # In-memory preference storage (Sprint 3)
│       └── onboarding.py    # Onboarding flow and survey (Sprint 3)
├── scripts/
│   └── collect_public_data.py  # CLI for public data collection
├── tests/
│   ├── __init__.py
│   ├── test_generator.py    # Tests for data generation
│   ├── test_validator.py    # Tests for data validation
│   ├── test_recommender.py  # Tests for recommendation logic
│   ├── test_public_data.py  # Tests for public data collection (Sprint 2)
│   └── test_preferences.py  # Tests for preferences and onboarding (Sprint 3)
├── data/
│   └── sample_public_media.json  # Sample collected data (Sprint 2)
├── requirements.txt
└── README.md
```

## Example Usage

```bash
# Check server health
curl http://127.0.0.1:8001/health

# Generate dummy data
curl http://127.0.0.1:8001/generate

# Get recommendations for user 1 (requires authentication)
curl -H "Authorization: Bearer YOUR_TOKEN" \
  "http://127.0.0.1:8001/recommend/1?top_n=5"
```

## Sprint 2: Public Data Collection Pipeline

Sprint 2 extends the recommendation backend with a small public-data ingestion pipeline. The pipeline currently collects two media types without requiring API keys:

- **TV series:** TVMaze Search API
- **Books:** Open Library Search API

The collector normalizes both sources into the existing `Media` schema used by the recommendation backend. Sprint 2 also adds provenance fields so each normalized record can be traced to its source.

### Run the collector

From `ai-backend/`:

```bash
python scripts/collect_public_data.py
```

Optional arguments:

```bash
python scripts/collect_public_data.py \
  --tv-query "star trek" \
  --book-query "science fiction" \
  --per-source 10 \
  --output data/sample_public_media.json
```

The script:

1. Requests a small number of records from each public source.
2. Retries temporary HTTP failures with bounded exponential backoff.
3. Normalizes source-specific fields into the internal `Media` schema.
4. Adds provenance fields (`source`, `source_id`, `source_url`, `retrieved_at`).
5. Validates the normalized records with the existing `DataValidator`.
6. Writes a small JSON dataset for Sprint 2 evidence.

### Normalized fields

Each output record contains:

- `media_id`: deterministic internal integer ID derived from source + source ID
- `title`
- `media_type`
- `genres`
- `languages`
- `popularity_score` (0-10)
- `source`
- `source_id`
- `source_url`
- `retrieved_at`

### Source behavior and limits

**TVMaze**

- Public JSON API; no API key is required for the search endpoint.
- The API documents rate limiting and recommends backing off and retrying after HTTP 429 responses.
- This pipeline keeps requests intentionally small and implements bounded retry behavior.

**Open Library**

- Public Search API; no API key is required.
- Open Library asks clients to use the API rather than scrape HTML and recommends identifying applications with a `User-Agent` for regular use.
- The pipeline requests only the fields needed for normalization and uses a small `limit` instead of bulk downloading.

### Tests

Run the entire backend suite:

```bash
pytest tests -v
```

The Sprint 2 public-data tests mock external HTTP responses, so CI does not depend on TVMaze or Open Library being reachable during a test run.

## Sprint 3: User Preference System & Onboarding

Sprint 3 introduces a comprehensive preference management system for collecting user preferences through an intuitive onboarding flow.

### Preference Schema

Users define preferences with the following contract:

```python
PreferenceInput(
    favorite_genres: List[str],        # At least one genre required
    preferred_languages: List[str],    # At least one language required
    content_types: List[str],          # Movies, TV series, books, podcasts
    rating_threshold: float = 5.0,     # Minimum acceptable rating (0-10)
    discovery_interest: bool = True    # Open to discovering new content
)
```

### Onboarding Flow

The onboarding system guides users through preference collection:

1. **Welcome** - Brief introduction to the system
2. **Survey** - Multi-question preference survey with various question types
3. **Summary** - Review preferences before confirmation
4. **Complete** - Preferences saved and recommendations ready

### Survey System

The system generates a 5-question survey covering:

1. Favorite genres (multi-choice)
2. Preferred languages (multi-choice)
3. Content types (multi-choice)
4. Minimum rating threshold (rating scale)
5. Discovery interest (yes/no)

### Preference Integration

Not yet integrated. `PreferenceManager` stores preferences in memory, and the recommender does not read them yet. Connecting saved preferences to recommendations is the next Sprint 3 step.

### Testing

Sprint 3 tests:

```bash
pytest ai-backend/tests/test_preferences.py -v
```

Tests verify:
- Preference validation and constraints
- Preference CRUD operations
- Onboarding flow state management
- Survey generation
- Onboarding completion
- Preference updates and in-memory persistence
- Schema boundaries (rating threshold, genre and language limits)
- Repeated onboarding completion overwrites saved preferences

## Future Sprints

- **Sprint 3**: Preference schema and onboarding (done); connect preferences to recommender (pending)
- **Sprint 4**: Collaborative filtering and hybrid models
- **Sprint 5**: Feedback loop and model retraining
- **Sprint 6**: Deployment and frontend integration

## Authentication (Sprint 4, SOC 2 CC6.1)

Personalized recommendations require a JWT issued by the User Profile backend (backend/server.js, backend/routes/auth.js).

- Send the token as Authorization: Bearer <token> on GET /recommend/{user_id}.
- The token must be HS256-signed with the shared JWT_SECRET, unexpired, and carry exp and an integer userId claim.
- A missing, malformed, expired, or wrongly signed token returns 401.
- A valid token for a different user returns 403. The URL user ID is never trusted on its own.
- If JWT_SECRET is not set, protected endpoints return 500 and deny access.

Set JWT_SECRET in your environment, for example in a local .env file that is not committed. Use the same value as the Node backend. Never commit the real value.

/health and /generate stay public. /generate only returns generated dummy data.

Tests set a throwaway secret through tests/conftest.py, so no real secret is needed to run them.

## Saved preferences and the recommendation page

With DATABASE_URL set, the backend stores each user's preferences in the user_preferences table and serves recommendations from the database. Without it, the original in-memory dummy data is used.

- GET /preferences/{user_id}: returns the saved preferences (404 if none, 503 if the database is not configured or unreachable).
- PUT /preferences/{user_id}: saves preferences after validation. Both endpoints require the owner's JWT, as /recommend does.
- Recommendations rank media by genres (2 points per matched genre). Rated and consumed media are excluded. Only the selected content types are considered.
- Languages are stored but do not affect ranking yet, because media has no language data.

Environment variables:

- DATABASE_URL: PostgreSQL connection string. Never commit a real value.
- AI_CORS_ORIGINS: comma-separated frontend origins (default http://localhost:5173).
- TEST_DATABASE_URL: used only by the database tests. Without it those tests are skipped. CI provides a PostgreSQL service.

The frontend page is at /ai-recommendations in frontend/. It reads the login token from localStorage and calls the backend at VITE_AI_API_URL (default http://localhost:8001).
