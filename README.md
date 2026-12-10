# CPSC-491 Cross-Media Recommendation

A cross-media recommendation and social application. The development
stack includes a React frontend, a Node/Express application API, a FastAPI
Friend Recommendation service, a FastAPI AI Recommendation service,
and PostgreSQL.

The application supports both local PostgreSQL development and a shared
PostgreSQL database hosted on Supabase for group integration testing.

## Requirements

- Node.js and npm
- Python 3
- PostgreSQL 14+

## First-time setup

### 1. Install dependencies

From the repository root:

```sh
npm install --prefix frontend
npm install --prefix backend
python3 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements.txt
```

On Windows, use `backend\.venv\Scripts\python.exe` instead of
`backend/.venv/bin/python`.

### 2. Configure PostgreSQL and the shared JWT secret

Create a local database named `cross_media_recommendation`, then create
`backend/.env` with your local PostgreSQL connection settings and a
`JWT_SECRET` of at least 32 characters. For example:

```dotenv
PGHOST=localhost
PGPORT=5432
PGUSER=postgres
PGPASSWORD=your-local-postgres-password
PGDATABASE=cross_media_recommendation
JWT_SECRET=replace-with-a-long-random-secret
```

Keep `backend/.env` local; do not commit credentials.

The Express API, Friend Recommendation API, and AI Recommendation API
must use the **same** `JWT_SECRET` within each development environment
to issue and verify authentication tokens.

The AI Recommendation API requires `JWT_SECRET` to be loaded into its
runtime environment before startup.

You can use `DATABASE_URL` instead of the `PG*` variables to connect
to a hosted PostgreSQL database such as Supabase.

### 3. Create the database schema and reference tags

With PostgreSQL running and your local `psql` connection configured:

```sh
createdb cross_media_recommendation
for f in database/migrations/*.sql; do
  psql -d cross_media_recommendation -f "$f"
done
psql -d cross_media_recommendation -f database/seed/seed_initial_tags.sql
```

If the database already exists, do not recreate it. See
[database/README.md](./database/README.md) for migration and seed details.

## Run the full application

Start PostgreSQL, then start each application service in its own terminal from
the repository root:

**Terminal 1 — Node/Express application API** (authentication, friends, media,
activities, and other application endpoints):

```sh
npm run dev --prefix backend
```

Runs at `http://localhost:3001`.

**Terminal 2 — Friend Recommendation API**:

```sh
cd backend
.venv/bin/python -m uvicorn app.friend_recommendation.http_app:app --reload
```

Runs at `http://localhost:8000`; its API documentation is at
`http://localhost:8000/docs`.

**Terminal 3 — AI Recommendation API**:

```sh
cd backend/ai-backend
.venv/bin/python -m uvicorn app.main:app --reload --port 8001
```

On Windows PowerShell:

```powershell
cd backend/ai-backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8001
```

Complete the AI backend dependency and environment setup described below
before starting this service.

Runs at `http://localhost:8001`; its API documentation is at
`http://localhost:8001/docs`.

**Terminal 4 — React frontend**:

```sh
npm run dev --prefix frontend
```

Open the Vite URL printed in the terminal (normally
`http://localhost:5173`). Stop each service with `Ctrl+C`.

### Default application ports

| Service | Port |
| --- | --- |
| React frontend | 5173 |
| Node/Express API | 3001 |
| Friend Recommendation API | 8000 |
| AI Recommendation API | 8001 |

The Friend Recommendation API and AI Recommendation API use separate
ports so both services can run simultaneously.

The frontend uses these default API URLs. To override them, create a
local `frontend/.env.local` file:

```dotenv
VITE_API_URL=http://localhost:3001
VITE_RECOMMENDATION_API_URL=http://localhost:8000
VITE_AI_API_URL=http://localhost:8001
```

Restart Vite after changing frontend environment variables.
Do not commit local environment configuration files.

### Quick Friend Suggestions preview

`npm run dev:friends` starts the frontend and Friend Recommendation API
together. It does **not** start PostgreSQL or the Node/Express API, so it is
suitable for the unauthenticated sample preview, not the complete
login/friend-request flow. Install the dependencies above first.

For authenticated Friend Suggestions, PostgreSQL must be running, the Node API
must be started, and the database needs active users with interactions on media
that have approved tags. The no-login suggestions preview uses sample profiles
and does not require the database.

The prepared live-demo seed at
`database/seed/seed_friend_recommendation_demo.sql` is for the existing local
demo accounts and catalog only; it expects active user 1 (`demo users`), user 4
(`test 2`), and the listed media and tags to exist. It does not create accounts
or catalog items. See [database/README.md](./database/README.md).

## Standalone AI Recommendation prototype

`backend/ai-backend` is a separate FastAPI application configured to use
port 8001. The Friend Recommendation API remains on port 8000.

Both recommendation services can run simultaneously using their
respective ports.

For first-time AI backend setup:

```sh
cd backend/ai-backend
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m uvicorn app.main:app --reload --port 8001
```

Its API documentation is available at `http://localhost:8001/docs`.

The frontend connects to this service on port 8001 by default.
The `VITE_AI_API_URL` environment variable can override this URL
when needed.

Before starting the AI backend, configure `JWT_SECRET` and `DATABASE_URL`
in its runtime environment to enable authenticated, database-backed
recommendations.

See [backend/ai-backend/README.md](./backend/ai-backend/README.md)
for its endpoints, data modes, and tests.

## Run tests

```sh
# Frontend
npm run test:run --prefix frontend

# Node/Express backend
node --test backend/tests/*.test.js

# Friend Recommendation Python backend
cd backend
.venv/bin/python -m pytest tests -q
```

For the standalone AI Recommendation tests, install that component's
requirements as above, then run `.venv/bin/python -m pytest tests -q` from
`backend/ai-backend`.

## More documentation

- [Frontend setup and testing](./frontend/README.md)
- [Database schema, migrations, and seed data](./database/README.md)
- [Standalone AI Recommendation backend](./backend/ai-backend/README.md)
