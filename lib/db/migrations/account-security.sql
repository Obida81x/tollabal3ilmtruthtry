-- بداية ترقية الحماية: تُطبّق قبل تشغيل الخادم الجديد، ولا تعدّل حسابات الأعضاء.
BEGIN;
SET LOCAL lock_timeout = '5s';
SELECT pg_advisory_xact_lock(62019045);
CREATE TABLE IF NOT EXISTS auth_limits (
  bucket varchar(64) PRIMARY KEY,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_limits_expiry ON auth_limits (expires_at);
ALTER TABLE password_resets ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0;
ALTER TABLE email_changes ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0;
COMMIT;
-- نهاية الترقية. ينتهي مفعول رموز كلمة المرور القديمة عند اعتماد التحقق الجديد.
