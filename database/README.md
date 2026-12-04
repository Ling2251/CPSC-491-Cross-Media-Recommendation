# Database

PostgreSQL schema for the cross-media recommendation project.

## Structure

- `migrations/` — ordered, incremental SQL files that build up the schema. This is
  the source of truth; run them in filename order against a fresh database.
- `schema/schema.sql` — a combined snapshot of the current schema (the result of
  applying every migration in order), kept for quick reference and fast local setup.
- `seed/` — sample/reference data (e.g. the initial tag taxonomy) that isn't part of
  the schema itself but is useful for development and demos.
- `scripts/` — a small Node.js CRUD/query layer over the schema (`media.js`, `tags.js`,
  `mediaTags.js`), plus a migration runner, a demo script, and automated constraint tests.

## Setup

Requires PostgreSQL 14+.

```bash
createdb cross_media_recommendation

# Apply migrations in order
for f in database/migrations/*.sql; do
  psql -d cross_media_recommendation -f "$f"
done

# Or, for a quick local setup, apply the combined schema directly:
psql -d cross_media_recommendation -f database/schema/schema.sql

# Load reference/seed data
psql -d cross_media_recommendation -f database/seed/seed_initial_tags.sql

# Add approved tags and sample interactions for the Friend Recommendation
# live demo (expects active user 1 "demo users" and user 4 "test 2")
psql -d cross_media_recommendation -f database/seed/seed_friend_recommendation_demo.sql
```

### Using the migration runner and scripts instead

`scripts/` wraps the same steps in Node, and adds a CRUD layer, a demo, and
constraint tests:

```bash
cd database/scripts
npm install

# Applies any migration not yet recorded in schema_migrations
PGUSER=postgres PGPASSWORD=<password> PGDATABASE=cross_media_recommendation npm run migrate

# Loads reference/seed data (still plain SQL — see seed/ above)
PGPASSWORD=<password> psql -h localhost -U postgres -d cross_media_recommendation -f ../seed/seed_initial_tags.sql

# Inserts 3 sample media (movie/book/music) with tags, then prints each one back
# with its complete tag set — demonstrates the CRUD layer end to end. Safe to
# re-run: it deletes its own sample rows first.
PGUSER=postgres PGPASSWORD=<password> PGDATABASE=cross_media_recommendation npm run demo

# Automated constraint tests (uniqueness, FK cascade, CHECK constraints).
# Runs inside a transaction that's rolled back at the end, so it never
# leaves fixtures behind.
PGUSER=postgres PGPASSWORD=<password> PGDATABASE=cross_media_recommendation npm test
```

Connection settings come from the standard `PGHOST`/`PGPORT`/`PGUSER`/`PGPASSWORD`/`PGDATABASE`
environment variables (see `scripts/db.js`), defaulting to `localhost:5432`, user `postgres`,
database `cross_media_recommendation`.

The Friend Recommendation demo seed is additive and safe to re-run: it adds
approved tags and interactions for users 1 and 4, and does not change accounts,
existing interactions, or friendship requests. It checks that the expected demo
accounts, catalog media, and taxonomy tags exist before inserting anything.

## Schema overview

| Table          | Purpose                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------ |
| `media`        | A recommendable item (movie, book, show, game, music, etc.)                               |
| `tag_taxonomy` | Controlled vocabulary of tags (genre, mood, theme, era, style, pacing, trope, setting, instrumentation, audience) |
| `media_tags`   | Many-to-many join between `media` and `tag_taxonomy`, carrying `confidence`, `source` (`external`/`auto`/`manual`/`user`), and `status` (`approved`/`pending_review`/`rejected`) |
| `users` | App accounts used by authentication and friend recommendations |
| `user_media_interactions` | Per-user consumed, saved, and rated media; tags are resolved through `media_tags` and `tag_taxonomy` |
| `friendships` | Friend requests and accepted/declined relationships |
| `friend_similarity_scores` | Directional overall and per-media-type similarity scores with calculation timestamps and ranking indexes |

## Adding a new migration

Add a new file to `migrations/` numbered one higher than the last
(e.g. `0004_add_something.sql`), and update `schema/schema.sql` to reflect the
resulting current-state schema.

Migration `0004_create_friend_recommendation_tables.sql` adds the account,
interaction, and friendship tables. To apply it to an existing database, run
the migration runner from `database/scripts/`; it records applied migrations
and skips them on later runs. The backend currently connects to
`cross_media_recommendation` by default, as do the database scripts. Set
`PGDATABASE` consistently before running migrations or starting the backend
if you use a different database name.

Migration `0005_create_friend_similarity_scores.sql` adds persistent scores.
The Python `rank_candidates` function scores and orders candidate profiles;
`save_similarity_scores` upserts the ranked results and
`get_ranked_similarity_scores` retrieves stored results by descending overall
score.

Migration `0006_require_rated_interaction_rating.sql` tightens the interaction
rating constraint so a `rated` interaction must have a non-NULL rating from 1
through 5. Apply it through the migration runner to databases that already
applied migration 0004.

`recalculate_friend_recommendations(user_id)` is the database-backed workflow:
it builds profiles for all active users from their interactions and approved
tags, ranks every other active user for the requested user, persists the full
ranking (replacing that user's previous candidate set), and returns it.

The Python friend-preference loader in
`backend/app/friend_recommendation/database_service.py` reads each active
user's interactions and approved media tags from these tables. It uses
`DATABASE_URL` when set, or the standard `PGHOST`, `PGPORT`, `PGUSER`,
`PGPASSWORD`, and `PGDATABASE` variables; the defaults match the database
scripts. It maps catalog media types such as `movie`, `music`, and `book` to
the preference categories `video`, `audio`, and `text`.
