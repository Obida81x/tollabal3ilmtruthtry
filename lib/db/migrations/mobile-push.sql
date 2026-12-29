-- بداية ربط الجهاز بالجلسة. حذف الجلسة يلغي الاشتراك تلقائيا.
CREATE TABLE IF NOT EXISTS mobile_push (
  session_id integer PRIMARY KEY REFERENCES user_tokens(id) ON DELETE CASCADE,
  device_token text UNIQUE NOT NULL CHECK(length(device_token) BETWEEN 32 AND 512)
);
-- نهاية الاشتراكات
