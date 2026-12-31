-- Additive, isolated schema; apply only to the verified education database.
BEGIN;
CREATE SCHEMA IF NOT EXISTS linda_school;
CREATE TABLE IF NOT EXISTS linda_school.accounts (
  id uuid PRIMARY KEY,
  username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_][a-z0-9_.-]{2,39}$'),
  nickname text NOT NULL CHECK (char_length(nickname) BETWEEN 1 AND 40),
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('parent', 'child')),
  parent_id uuid,
  parent_role text NOT NULL DEFAULT 'parent' CHECK (parent_role = 'parent'),
  learning_level text CHECK (learning_level IN ('early', 'primary', 'middle')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, role),
  CHECK ((role = 'parent' AND parent_id IS NULL AND learning_level IS NULL)
      OR (role = 'child' AND parent_id IS NOT NULL AND learning_level IS NOT NULL)),
  FOREIGN KEY (parent_id, parent_role) REFERENCES linda_school.accounts(id, role) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS linda_school_accounts_parent_idx ON linda_school.accounts(parent_id);
CREATE TABLE IF NOT EXISTS linda_school.sessions (
  token_hash text PRIMARY KEY CHECK (char_length(token_hash) = 64),
  account_id uuid NOT NULL REFERENCES linda_school.accounts(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS linda_school_sessions_expiry_idx ON linda_school.sessions(expires_at);
CREATE INDEX IF NOT EXISTS linda_school_sessions_account_idx ON linda_school.sessions(account_id);
CREATE TABLE IF NOT EXISTS linda_school.login_buckets (
  bucket_key text PRIMARY KEY,
  window_start timestamptz NOT NULL,
  attempts integer NOT NULL CHECK (attempts >= 1)
);
CREATE TABLE IF NOT EXISTS linda_school.lesson_attempts (
  child_id uuid NOT NULL,
  child_role text NOT NULL DEFAULT 'child' CHECK (child_role = 'child'),
  attempt_id uuid NOT NULL,
  lesson_id text NOT NULL CHECK (char_length(lesson_id) BETWEEN 1 AND 80),
  correct integer NOT NULL CHECK (correct >= 0),
  total integer NOT NULL CHECK (total BETWEEN 1 AND 20 AND correct <= total),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (child_id, attempt_id),
  FOREIGN KEY (child_id, child_role) REFERENCES linda_school.accounts(id, role) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS linda_school_attempts_child_lesson_idx ON linda_school.lesson_attempts(child_id, lesson_id);
COMMIT;
