-- بداية تهيئة الاختبارات دون حذف الأسئلة والمحاولات السابقة
BEGIN;
SET LOCAL lock_timeout='5s';
SELECT pg_advisory_xact_lock(62019049);
CREATE TABLE IF NOT EXISTS tests (
 id serial PRIMARY KEY,title varchar(200) NOT NULL,description text,level varchar(24) NOT NULL,
 subject varchar(32) NOT NULL DEFAULT 'aqeedah',created_by_user_id integer,created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE tests ADD COLUMN IF NOT EXISTS subject varchar(32) NOT NULL DEFAULT 'aqeedah',
 ADD COLUMN IF NOT EXISTS created_by_user_id integer,ADD COLUMN IF NOT EXISTS description text,
 ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
CREATE TABLE IF NOT EXISTS test_questions(
 id serial PRIMARY KEY,test_id integer NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
 prompt text NOT NULL,options jsonb NOT NULL,correct_index integer NOT NULL,explanation text,"order" integer NOT NULL DEFAULT 0
);
ALTER TABLE test_questions ADD COLUMN IF NOT EXISTS explanation text,ADD COLUMN IF NOT EXISTS "order" integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS test_attempts(
 id serial PRIMARY KEY,test_id integer NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
 user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,score integer NOT NULL,total_questions integer NOT NULL,completed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS test_questions_test_idx ON test_questions(test_id);
CREATE INDEX IF NOT EXISTS test_attempts_user_idx ON test_attempts(user_id);
CREATE INDEX IF NOT EXISTS test_attempts_test_idx ON test_attempts(test_id);
COMMIT;
-- نهاية التهيئة
