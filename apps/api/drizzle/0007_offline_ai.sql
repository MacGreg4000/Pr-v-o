-- Un appareil envoie ses modifications l'une après l'autre : les siennes ne sont jamais en conflit entre elles.
ALTER TABLE row_revisions ADD COLUMN client_id UUID;

-- IA externe (MCP, module 15). Désactivée tant qu'un administrateur ne l'active pas.
ALTER TABLE companies ADD COLUMN ai_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE companies ADD COLUMN ai_share_names BOOLEAN NOT NULL DEFAULT false;

-- Applications d'IA qui se sont présentées. Aucun secret : la protection vient de PKCE et de l'accord de la personne.
CREATE TABLE ai_clients (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  redirect_uris TEXT[] NOT NULL CHECK (cardinality(redirect_uris) BETWEEN 1 AND 10),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Comme « sessions » : lue par le hash d'un jeton, avant de connaître l'entreprise, donc sans RLS.
CREATE TABLE ai_connections (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  user_id         UUID NOT NULL,
  client_id       UUID NOT NULL REFERENCES ai_clients(id),
  can_propose     BOOLEAN NOT NULL DEFAULT false,
  redirect_uri    TEXT NOT NULL,
  resource        TEXT,
  code_hash       TEXT UNIQUE,
  code_challenge  TEXT,
  code_expires_at TIMESTAMPTZ,
  access_hash     TEXT UNIQUE,
  access_expires_at TIMESTAMPTZ,
  refresh_hash    TEXT UNIQUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at    TIMESTAMPTZ,
  expires_at      TIMESTAMPTZ NOT NULL DEFAULT now() + interval '90 days',
  revoked_at      TIMESTAMPTZ,
  FOREIGN KEY (organization_id, user_id) REFERENCES organization_members (organization_id, user_id)
);
CREATE INDEX ai_connections_user_idx ON ai_connections (user_id);

-- Ce qu'une IA propose. Rien n'est créé avant la décision d'une personne.
CREATE TABLE proposals (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  company_id      UUID NOT NULL,
  site_id         UUID,
  user_id         UUID NOT NULL REFERENCES users(id),   -- la personne au nom de qui l'IA a écrit
  connection_id   UUID REFERENCES ai_connections(id),
  kind            TEXT NOT NULL CHECK (kind IN ('finding','action','deadline','visit_summary')),
  payload         JSONB NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  source          TEXT,
  status          TEXT NOT NULL DEFAULT 'to_sort' CHECK (status IN ('to_sort','accepted','rejected')),
  resolved_by     UUID REFERENCES users(id),
  resolved_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (organization_id, company_id) REFERENCES companies (organization_id, id),
  FOREIGN KEY (organization_id, company_id, site_id) REFERENCES sites (organization_id, company_id, id)
);
CREATE INDEX proposals_todo_idx ON proposals (company_id) WHERE status = 'to_sort';
ALTER TABLE proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE proposals FORCE ROW LEVEL SECURITY;
CREATE POLICY org_isolation ON proposals USING (organization_id = current_org()) WITH CHECK (organization_id = current_org());

GRANT SELECT, INSERT ON ai_clients TO preveo_app;
GRANT SELECT, INSERT, UPDATE ON ai_connections, proposals TO preveo_app;
