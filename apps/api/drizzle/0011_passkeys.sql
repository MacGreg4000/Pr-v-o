-- Clés d'accès : connexion par Face ID, empreinte ou code de l'appareil. Le serveur ne garde que la clé publique.
CREATE TABLE passkeys (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  credential_id TEXT NOT NULL UNIQUE,
  public_key    BYTEA NOT NULL,
  counter       BIGINT NOT NULL DEFAULT 0,   -- toujours 0 chez Apple ; ailleurs, un retour en arrière trahit une copie
  transports    TEXT[] NOT NULL DEFAULT '{}',
  label         TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at  TIMESTAMPTZ
);
CREATE INDEX passkeys_user_idx ON passkeys (user_id);

-- Question posée à l'appareil : effacée dès la première réponse, donc jamais rejouable.
CREATE TABLE passkey_challenges (
  challenge  TEXT PRIMARY KEY,
  session_id UUID REFERENCES sessions(id) ON DELETE CASCADE,   -- vide : connexion ; sinon, activation dans cette session
  expires_at TIMESTAMPTZ NOT NULL
);
GRANT SELECT, INSERT, UPDATE, DELETE ON passkeys TO preveo_app;
GRANT SELECT, INSERT, DELETE ON passkey_challenges TO preveo_app;
