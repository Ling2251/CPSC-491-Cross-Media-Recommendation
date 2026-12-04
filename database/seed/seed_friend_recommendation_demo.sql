-- Add preference data for the local live demo:
-- requester: user 1 ("demo users")
-- eligible candidate: user 4 ("test 2")
-- Existing friendships and other user data are left untouched.
BEGIN;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM users
        WHERE id = 1 AND name = 'demo users'
          AND UPPER(account_state) = 'ACTIVE'
    ) OR NOT EXISTS (
        SELECT 1 FROM users
        WHERE id = 4 AND name = 'test 2'
          AND UPPER(account_state) = 'ACTIVE'
    ) THEN
        RAISE EXCEPTION
            'Expected active demo accounts (1: demo users, 4: test 2) were not found; no demo data was seeded';
    END IF;

    IF (
        SELECT count(*)
        FROM media
        WHERE (title, lower(media_type)) IN (
            ('Arrival', 'movie'),
            ('Stranger Things', 'tv_series'),
            ('The Hobbit', 'book'),
            ('Serial: Season One', 'podcast'),
            ('Journey', 'game')
        )
    ) <> 5 THEN
        RAISE EXCEPTION
            'Expected five demo media items were not found; no demo data was seeded';
    END IF;

    IF (
        SELECT count(*)
        FROM tag_taxonomy
        WHERE (name, category) IN (
            ('Sci-Fi', 'genre'),
            ('Intense', 'mood'),
            ('Space', 'setting'),
            ('Mystery', 'genre'),
            ('Dark', 'mood'),
            ('Small Town', 'setting'),
            ('Fantasy', 'genre'),
            ('Friendship', 'theme'),
            ('Uplifting', 'mood'),
            ('Unreliable Narrator', 'trope'),
            ('Action', 'genre'),
            ('Survival', 'theme')
        )
    ) <> 12 THEN
        RAISE EXCEPTION
            'Required preference tags are missing; seed the tag taxonomy first';
    END IF;
END
$$;

WITH demo_tags(title, media_type, tag_name, tag_category) AS (
    VALUES
        ('Arrival', 'movie', 'Sci-Fi', 'genre'),
        ('Arrival', 'movie', 'Intense', 'mood'),
        ('Arrival', 'movie', 'Space', 'setting'),
        ('Stranger Things', 'tv_series', 'Sci-Fi', 'genre'),
        ('Stranger Things', 'tv_series', 'Mystery', 'genre'),
        ('Stranger Things', 'tv_series', 'Dark', 'mood'),
        ('Stranger Things', 'tv_series', 'Small Town', 'setting'),
        ('The Hobbit', 'book', 'Fantasy', 'genre'),
        ('The Hobbit', 'book', 'Friendship', 'theme'),
        ('The Hobbit', 'book', 'Uplifting', 'mood'),
        ('Serial: Season One', 'podcast', 'Mystery', 'genre'),
        ('Serial: Season One', 'podcast', 'Unreliable Narrator', 'trope'),
        ('Serial: Season One', 'podcast', 'Intense', 'mood'),
        ('Journey', 'game', 'Action', 'genre'),
        ('Journey', 'game', 'Survival', 'theme'),
        ('Journey', 'game', 'Uplifting', 'mood')
)
INSERT INTO media_tags (media_id, tag_id, confidence, source, status)
SELECT m.id, t.id, 0.95, 'manual', 'approved'
FROM demo_tags d
JOIN media m
  ON m.title = d.title AND lower(m.media_type) = d.media_type
JOIN tag_taxonomy t
  ON t.name = d.tag_name AND t.category = d.tag_category
ON CONFLICT (media_id, tag_id) DO NOTHING;

WITH demo_interactions(user_id, title, media_type, interaction_type, rating) AS (
    VALUES
        (1, 'Arrival', 'movie', 'rated', 5),
        (1, 'The Hobbit', 'book', 'rated', 5),
        (1, 'Serial: Season One', 'podcast', 'consumed', NULL::integer),
        (1, 'Journey', 'game', 'saved', NULL::integer),
        (4, 'Stranger Things', 'tv_series', 'rated', 5),
        (4, 'The Hobbit', 'book', 'consumed', NULL::integer),
        (4, 'Serial: Season One', 'podcast', 'rated', 4),
        (4, 'Journey', 'game', 'saved', NULL::integer)
)
INSERT INTO user_media_interactions (user_id, media_id, interaction_type, rating)
SELECT d.user_id, m.id, d.interaction_type, d.rating
FROM demo_interactions d
JOIN media m
  ON m.title = d.title AND lower(m.media_type) = d.media_type
ON CONFLICT (user_id, media_id, interaction_type) DO NOTHING;

COMMIT;
