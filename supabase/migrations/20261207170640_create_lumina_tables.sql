/*
# Lumina tables: books, quotes, challenge themes and preferences

1. New Tables
- `books` — one row per book in a user's shelf: title, author, cover_url, pages, genre,
  status ("unread" | "reading" | "finished"), current_page, challenge_tags (text array of
  theme ids), created_at, updated_at.
- `quotes` — saved quotes tied to a book: book_id (fk to books, cascade delete),
  book_title (denormalized copy for display), text, page, tags (text array),
  favorite (boolean), created_at.
- `challenge_themes` — user-created custom themes: id (text pk, "custom-<uuid>" style),
  name, accent color, created_at.
- `challenge_prefs` — one row per user: which theme id is featured on the dashboard.
- `google_books_cache` — cached Google Books/Open Library search results so repeated
  searches are fast: query (pk), provider, payload (jsonb), created_at.

2. Security
- RLS enabled on all four user tables.
- Owner-scoped CRUD policies for `authenticated` on books, quotes, challenge_themes,
  challenge_prefs (auth.uid() = user_id; quotes scoped via book ownership or own user_id).
- challenge_prefs id IS the user id.
- Grants: SELECT/INSERT/UPDATE/DELETE for authenticated on user tables;
  SELECT/INSERT on google_books_cache (anon + authenticated) for search caching.

3. Notes
- user_id defaults to auth.uid() so client inserts can omit it.
- book_title on quotes is denormalized like the old backend did; it is kept in sync by
  the frontend when needed and is NOT auto-updated by triggers for simplicity.
*/

CREATE TABLE IF NOT EXISTS books (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  author text NOT NULL,
  cover_url text,
  pages integer NOT NULL DEFAULT 0 CHECK (pages >= 0),
  genre text NOT NULL DEFAULT 'Ficção',
  status text NOT NULL DEFAULT 'unread' CHECK (status IN ('unread', 'reading', 'finished')),
  current_page integer NOT NULL DEFAULT 0 CHECK (current_page >= 0),
  challenge_tags text[] NOT NULL DEFAULT '{}',
  rating integer CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  book_id uuid NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  book_title text NOT NULL,
  text text NOT NULL,
  page integer,
  tags text[] NOT NULL DEFAULT '{}',
  favorite boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS challenge_themes (
  id text PRIMARY KEY,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  accent text NOT NULL DEFAULT '#6C3CE9',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS challenge_prefs (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  featured_id text NOT NULL DEFAULT 'latino-americana'
);

CREATE TABLE IF NOT EXISTS google_books_cache (
  query text PRIMARY KEY,
  provider text NOT NULL,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE books ENABLE ROW LEVEL SECURITY;
ALTER TABLE quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE challenge_themes ENABLE ROW LEVEL SECURITY;
ALTER TABLE challenge_prefs ENABLE ROW LEVEL SECURITY;
ALTER TABLE google_books_cache ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON books TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON quotes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON challenge_themes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON challenge_prefs TO authenticated;
GRANT SELECT, INSERT ON google_books_cache TO anon, authenticated;

-- books: owner-scoped CRUD
DROP POLICY IF EXISTS "select_own_books" ON books;
CREATE POLICY "select_own_books" ON books FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_books" ON books;
CREATE POLICY "insert_own_books" ON books FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_books" ON books;
CREATE POLICY "update_own_books" ON books FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_books" ON books;
CREATE POLICY "delete_own_books" ON books FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- quotes: owner-scoped CRUD (cascade delete handles book removal)
DROP POLICY IF EXISTS "select_own_quotes" ON quotes;
CREATE POLICY "select_own_quotes" ON quotes FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_quotes" ON quotes;
CREATE POLICY "insert_own_quotes" ON quotes FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_quotes" ON quotes;
CREATE POLICY "update_own_quotes" ON quotes FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_quotes" ON quotes;
CREATE POLICY "delete_own_quotes" ON quotes FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- challenge_themes: owner-scoped CRUD
DROP POLICY IF EXISTS "select_own_challenge_themes" ON challenge_themes;
CREATE POLICY "select_own_challenge_themes" ON challenge_themes FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_challenge_themes" ON challenge_themes;
CREATE POLICY "insert_own_challenge_themes" ON challenge_themes FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_challenge_themes" ON challenge_themes;
CREATE POLICY "update_own_challenge_themes" ON challenge_themes FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_challenge_themes" ON challenge_themes;
CREATE POLICY "delete_own_challenge_themes" ON challenge_themes FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- challenge_prefs: owner-scoped CRUD
DROP POLICY IF EXISTS "select_own_challenge_prefs" ON challenge_prefs;
CREATE POLICY "select_own_challenge_prefs" ON challenge_prefs FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_challenge_prefs" ON challenge_prefs;
CREATE POLICY "insert_own_challenge_prefs" ON challenge_prefs FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_challenge_prefs" ON challenge_prefs;
CREATE POLICY "update_own_challenge_prefs" ON challenge_prefs FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_challenge_prefs" ON challenge_prefs;
CREATE POLICY "delete_own_challenge_prefs" ON challenge_prefs FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- google_books_cache: shared, any signed-in or anon visitor can read/write cache rows
DROP POLICY IF EXISTS "select_google_books_cache" ON google_books_cache;
CREATE POLICY "select_google_books_cache" ON google_books_cache FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "insert_google_books_cache" ON google_books_cache;
CREATE POLICY "insert_google_books_cache" ON google_books_cache FOR INSERT
TO anon, authenticated WITH CHECK (true);

CREATE INDEX IF NOT EXISTS books_user_status_idx ON books (user_id, status);
CREATE INDEX IF NOT EXISTS quotes_user_idx ON quotes (user_id, created_at DESC);
