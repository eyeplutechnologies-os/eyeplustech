-- Eyeplus website database (PostgreSQL 12+, UTF-8)
-- Create the role and database once (see README); the server applies this file on every start,
-- so every statement is safe to run repeatedly.

CREATE TABLE IF NOT EXISTS admins (
  id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email         VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- One row per edited piece of text. Missing rows fall back to the text built into the site.
CREATE TABLE IF NOT EXISTS content (
  k          VARCHAR(80)  PRIMARY KEY,
  value      TEXT         NOT NULL,
  updated_by VARCHAR(190),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS content_set_updated_at ON content;
CREATE TRIGGER content_set_updated_at BEFORE UPDATE ON content
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS enquiries (
  id         INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       VARCHAR(120) NOT NULL,
  email      VARCHAR(190) NOT NULL,
  interest   VARCHAR(120) NOT NULL DEFAULT '',
  message    TEXT         NOT NULL,
  is_read    BOOLEAN      NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_enq_created ON enquiries (created_at);

-- Anonymous interaction events. No IP address or personal data is stored.
CREATE TABLE IF NOT EXISTS events (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  type       VARCHAR(24)  NOT NULL,
  label      VARCHAR(120) NOT NULL DEFAULT '',
  path       VARCHAR(160) NOT NULL DEFAULT '',
  visitor    VARCHAR(32)  NOT NULL,
  session    VARCHAR(32)  NOT NULL,
  ref        VARCHAR(120) NOT NULL DEFAULT '',
  device     VARCHAR(12)  NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ev_created      ON events (created_at);
CREATE INDEX IF NOT EXISTS idx_ev_type_created ON events (type, created_at);
