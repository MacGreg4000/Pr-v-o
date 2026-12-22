-- Rappels par e-mail : jamais envoyés sans accord de l'entreprise, et chacun peut les couper pour soi.
ALTER TABLE companies
  ADD COLUMN reminders_enabled  BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN reminders_external BOOLEAN NOT NULL DEFAULT false;  -- aussi aux personnes sans compte
ALTER TABLE organization_members ADD COLUMN reminders BOOLEAN NOT NULL DEFAULT true;

-- Ce qui a déjà été rappelé, à qui. Une ligne = une raison d'écrire ; elle ne sert qu'une fois.
CREATE TABLE reminders_sent (
  organization_id UUID NOT NULL REFERENCES organizations(id),
  recipient       TEXT NOT NULL,          -- identifiant de la personne, ou adresse sans compte ; '' = passage du jour
  key             TEXT NOT NULL,
  sent_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, recipient, key)
);
ALTER TABLE reminders_sent ENABLE ROW LEVEL SECURITY;
ALTER TABLE reminders_sent FORCE ROW LEVEL SECURITY;
CREATE POLICY org_isolation ON reminders_sent USING (organization_id = current_org()) WITH CHECK (organization_id = current_org());
GRANT SELECT, INSERT, DELETE ON reminders_sent TO preveo_app;

-- Le passage quotidien n'agit au nom de personne : il ne reçoit que les identifiants à parcourir.
CREATE FUNCTION organizations_to_remind() RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT DISTINCT c.organization_id FROM companies c JOIN organizations o ON o.id = c.organization_id
  WHERE c.reminders_enabled AND c.deleted_at IS NULL AND o.deleted_at IS NULL
$$;
REVOKE ALL ON FUNCTION organizations_to_remind() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION organizations_to_remind() TO preveo_app;
