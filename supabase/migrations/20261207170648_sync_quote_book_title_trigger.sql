/*
# Book-to-quote cascade helper + rating column

1. Modified Tables
- `quotes`: adds `book_id`-based cascade already in place; no change.
- `books`: rating column already added in the previous migration; this migration adds
  the `quote_book_title_sync` trigger so renaming a book keeps its quotes' denormalized
  `book_title` in sync.

2. Functions
- `sync_quote_book_title()` — SECURITY DEFINER trigger function that updates
  quotes.book_title whenever a book's title changes. Runs as the table owner, no
  grants needed for direct calls.

3. Security
- The trigger function is not callable directly by anon/authenticated (REVOKE EXECUTE
  FROM PUBLIC, anon); it runs via trigger ownership.
*/

CREATE OR REPLACE FUNCTION sync_quote_book_title()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE quotes SET book_title = NEW.title WHERE book_id = NEW.id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS quote_book_title_sync ON books;
CREATE TRIGGER quote_book_title_sync
AFTER UPDATE OF title ON books
FOR EACH ROW
EXECUTE FUNCTION sync_quote_book_title();

REVOKE EXECUTE ON FUNCTION sync_quote_book_title() FROM PUBLIC, anon;
