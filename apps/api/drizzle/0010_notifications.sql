-- La clochette : ce qui a été signalé à chaque personne, avec ou sans e-mail.
CREATE TABLE notifications (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  user_id         UUID NOT NULL REFERENCES users(id),
  title           TEXT NOT NULL,
  detail          TEXT NOT NULL,
  path            TEXT NOT NULL CHECK (path LIKE '/%' AND path NOT LIKE '//%'),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at         TIMESTAMPTZ
);
CREATE INDEX notifications_user_idx ON notifications (organization_id, user_id, created_at DESC);
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications FORCE ROW LEVEL SECURITY;
CREATE POLICY org_isolation ON notifications USING (organization_id = current_org()) WITH CHECK (organization_id = current_org());

-- Un appareil qui accepte les notifications. Lié à la session : se déconnecter suffit à les arrêter.
CREATE TABLE push_subscriptions (
  session_id UUID PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
  endpoint   TEXT NOT NULL UNIQUE,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications, push_subscriptions TO preveo_app;

-- La clochette sert à toutes les entreprises ; organizations_to_remind() reste réservée aux e-mails.
CREATE FUNCTION active_organizations() RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT DISTINCT c.organization_id FROM companies c JOIN organizations o ON o.id = c.organization_id WHERE c.deleted_at IS NULL AND o.deleted_at IS NULL
$$;
REVOKE ALL ON FUNCTION active_organizations() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION active_organizations() TO preveo_app;
