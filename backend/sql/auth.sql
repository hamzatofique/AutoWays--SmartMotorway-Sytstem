-- AutoWays Day 5: login accounts (table #30). Run after schema.sql.
-- Passwords are NEVER stored: only a bcrypt hash.
CREATE TABLE IF NOT EXISTS App_User (
  user_id       SERIAL PRIMARY KEY,
  username      VARCHAR(40)  NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  full_name     VARCHAR(80)  NOT NULL,
  role          VARCHAR(20)  NOT NULL
    CHECK (role IN ('admin','supervisor','dispatcher','motorist')),
  motorist_id   INT UNIQUE REFERENCES Motorist(motorist_id) ON DELETE CASCADE,
  is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  -- a motorist account must point to a motorist; other roles must not
  CHECK ((role = 'motorist') = (motorist_id IS NOT NULL))
);