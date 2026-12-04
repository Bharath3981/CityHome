-- Refresh tokens. Only the SHA-256 hash is stored. A token is used once; using an old one again revokes its family.
CREATE TABLE auth_session (
  token_hash text PRIMARY KEY,
  family_id  uuid NOT NULL,
  user_id    uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_session_family_idx ON auth_session(family_id);
CREATE INDEX auth_session_user_idx ON auth_session(user_id);
