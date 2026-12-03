-- Demo-ready media rows for presentations/dry runs. Real, loadable cover
-- images and a few approved tags per item, so the catalog/detail pages
-- have something worth showing instead of placeholder example.com URLs.
-- Safe to re-run: skips any title that already exists for that type.

INSERT INTO media (title, media_type, external_source, external_id, description, release_date, cover_image_url)
VALUES
  ('Dune', 'book', 'openlibrary', 'OL893415W',
   'A desert planet, a noble family''s downfall, and a prophecy that reshapes an empire.',
   '1965-06-01',
   'https://images.unsplash.com/photo-1547036967-23d11aacaee0?auto=format&fit=crop&w=800&q=85'),

  ('The Hobbit', 'book', 'openlibrary', 'OL45883W',
   'A reluctant hobbit is swept into a quest to reclaim a mountain kingdom from a dragon.',
   '1937-09-21',
   'https://images.unsplash.com/photo-1518744946-a79b7f8c3c89?auto=format&fit=crop&w=800&q=85'),

  ('Project Hail Mary', 'book', 'openlibrary', 'OL28171461W',
   'A lone astronaut wakes up with no memory and the fate of humanity riding on what he figures out next.',
   '2021-05-04',
   'https://images.unsplash.com/photo-1465101162946-4377e57745c3?auto=format&fit=crop&w=800&q=85'),

  ('The Matrix', 'movie', 'tmdb', '603',
   'A hacker discovers that the world he knows is a simulated reality.',
   '1999-03-31',
   'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=800&q=85'),

  ('Interstellar', 'movie', 'tmdb', '157336',
   'A team of explorers travel through a wormhole in search of a new home for humanity.',
   '2014-11-07',
   'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?auto=format&fit=crop&w=800&q=85'),

  ('Everything Everywhere All at Once', 'movie', 'tmdb', '545611',
   'An overwhelmed laundromat owner is swept into an adventure across the multiverse.',
   '2022-03-25',
   'https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=800&q=85')
ON CONFLICT (external_source, external_id) DO NOTHING;

-- Approved tags, 2-3 per item, pulled from the existing seeded taxonomy.
INSERT INTO media_tags (media_id, tag_id, confidence, source, status)
SELECT m.id, t.id, 0.95, 'manual', 'approved'
FROM media m
JOIN tag_taxonomy t ON (
  (m.title = 'Dune' AND t.name IN ('Sci-Fi', 'Space', 'Chosen One'))
  OR (m.title = 'The Hobbit' AND t.name IN ('Fantasy', 'Found Family'))
  OR (m.title = 'Project Hail Mary' AND t.name IN ('Sci-Fi', 'Contemporary'))
  OR (m.title = 'The Matrix' AND t.name IN ('Sci-Fi', 'Urban'))
  OR (m.title = 'Interstellar' AND t.name IN ('Sci-Fi', 'Space'))
  OR (m.title = 'Everything Everywhere All at Once' AND t.name IN ('Comedy', 'Drama'))
)
ON CONFLICT (media_id, tag_id) DO UPDATE SET status = 'approved', confidence = 0.95;
