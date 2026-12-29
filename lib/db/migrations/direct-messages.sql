BEGIN;
SET LOCAL lock_timeout = '5s';
SELECT pg_advisory_xact_lock(62019046);
-- بداية الرسائل الخاصة. فصل سجل الإخوة عن سجل الأخوات حتى بعد تصحيح بيانات الحساب.
CREATE TABLE IF NOT EXISTS direct_messages (
 id serial PRIMARY KEY,
 sender_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 recipient_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 section varchar(16) NOT NULL CHECK (section IN ('male','female')),
 content text NOT NULL CHECK (char_length(btrim(content)) BETWEEN 1 AND 1000),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (sender_id <> recipient_id)
);
CREATE INDEX IF NOT EXISTS dm_outbox ON direct_messages(sender_id,section,recipient_id,id DESC);
CREATE INDEX IF NOT EXISTS dm_inbox ON direct_messages(recipient_id,section,sender_id,id DESC);
-- نهاية الرسائل الخاصة
COMMIT;
