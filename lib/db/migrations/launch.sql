-- بداية الترقية، تُنفّذ كوحدة واحدة ولا تغيّر بيانات الأعضاء الموجودة.
BEGIN;
SET LOCAL lock_timeout='5s';
SELECT pg_advisory_xact_lock(62019048);
CREATE TABLE IF NOT EXISTS member_blocks (
 owner_id int REFERENCES users(id) ON DELETE CASCADE,
 peer_id int REFERENCES users(id) ON DELETE CASCADE,
 PRIMARY KEY(owner_id,peer_id),CHECK(owner_id<>peer_id)
);
CREATE INDEX IF NOT EXISTS member_blocks_reverse ON member_blocks(peer_id,owner_id);
CREATE TABLE IF NOT EXISTS saved_posts (
 owner_id int REFERENCES users(id) ON DELETE CASCADE,
 post_id int REFERENCES posts(id) ON DELETE CASCADE,
 saved_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(owner_id,post_id)
);
CREATE INDEX IF NOT EXISTS saved_posts_post ON saved_posts(post_id);
CREATE TABLE IF NOT EXISTS community_cases (
 id serial PRIMARY KEY, reporter int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('post','comment','user','deletion')),
 target int NOT NULL, reason varchar(800) NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 decision text CHECK(decision IN ('dismiss','resolve','review','cancel')),
 reviewer int REFERENCES users(id) ON DELETE SET NULL, reviewed_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS case_pending ON community_cases(reporter,kind,target) WHERE decision IS NULL OR decision='review';
CREATE INDEX IF NOT EXISTS cases_queue ON community_cases(id) WHERE decision IS NULL OR decision='review';
CREATE TABLE IF NOT EXISTS moderated_comments (
 comment_id int PRIMARY KEY REFERENCES post_comments(id) ON DELETE CASCADE,
 reviewer int REFERENCES users(id) ON DELETE SET NULL, hidden_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS member_preferences (
 user_id int PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 badge varchar(16) CHECK(badge IN ('scholar','official')),seen_at timestamptz,active_on date
);
CREATE TABLE IF NOT EXISTS site_counts(day date PRIMARY KEY, visits bigint NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS launch_comment_time ON post_comments(post_id,created_at DESC);
CREATE INDEX IF NOT EXISTS launch_incoming_time ON direct_messages(recipient_id,created_at DESC);
COMMIT;
-- نهاية جداول الإطلاق
