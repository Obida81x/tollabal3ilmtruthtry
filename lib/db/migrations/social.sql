-- بداية الترقية الإضافية للقصص والرسائل
BEGIN;
SET LOCAL lock_timeout='5s';
SELECT pg_advisory_xact_lock(62019049);
ALTER TABLE stories ADD COLUMN IF NOT EXISTS audio_url text;
CREATE TABLE IF NOT EXISTS story_views (
 story_id int REFERENCES stories(id) ON DELETE CASCADE,
 viewer_id int REFERENCES users(id) ON DELETE CASCADE,
 viewed_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(story_id,viewer_id)
);
CREATE TABLE IF NOT EXISTS pinned_groups (
 owner_id int REFERENCES users(id) ON DELETE CASCADE,
 group_id int REFERENCES chat_groups(id) ON DELETE CASCADE,
 pinned_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(owner_id,group_id)
);
CREATE TABLE IF NOT EXISTS room_assets (
 id uuid PRIMARY KEY, owner_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 src text NOT NULL, secret text NOT NULL, mime text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS asset_id uuid;
ALTER TABLE direct_messages ADD COLUMN IF NOT EXISTS asset_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS chat_asset ON chat_messages(asset_id) WHERE asset_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS direct_asset ON direct_messages(asset_id) WHERE asset_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS group_incoming ON chat_messages(group_id,created_at DESC);
COMMIT;
-- نهاية الترقية
