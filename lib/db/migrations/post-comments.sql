-- بداية تجهيز التعليقات. لا نغيّر الصفوف أو الجداول القائمة.
BEGIN;
SET LOCAL lock_timeout = '5s';
SELECT pg_advisory_xact_lock(62019047);
CREATE TABLE IF NOT EXISTS post_comments (
  id serial PRIMARY KEY,
  post_id integer NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS post_comments_post_idx ON post_comments(post_id);
CREATE INDEX IF NOT EXISTS post_comments_created_idx ON post_comments(created_at);
COMMIT;
-- نهاية تجهيز التعليقات
