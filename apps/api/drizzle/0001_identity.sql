-- Rôle applicatif. Le mot de passe et LOGIN sont posés par migrate.ts depuis l'environnement.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'preveo_app') THEN
    CREATE ROLE preveo_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
END $$;

CREATE FUNCTION current_org() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT NULLIF(current_setting('app.organization_id', true), '')::uuid $$;
CREATE FUNCTION current_app_user() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT NULLIF(current_setting('app.user_id', true), '')::uuid $$;

-- Livres du Code du bien-être au travail (I à X) : classement et filtre communs à tout.
CREATE FUNCTION is_code_books(b text[]) RETURNS boolean LANGUAGE sql IMMUTABLE AS
  $$ SELECT b <@ ARRAY['I','II','III','IV','V','VI','VII','VIII','IX','X'] AND array_position(b, NULL) IS NULL $$;

CREATE FUNCTION touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;

CREATE TABLE users (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email          TEXT NOT NULL,
  password_hash  TEXT NOT NULL,
  full_name      TEXT NOT NULL DEFAULT '',
  training_level TEXT CHECK (training_level IN ('I','II','BASE')),
  locale         TEXT NOT NULL DEFAULT 'fr' CHECK (locale IN ('fr','nl','de','en')),
  is_active      BOOLEAN NOT NULL DEFAULT true,
  last_login_at  TIMESTAMPTZ,
  -- Code à 6 chiffres (TOTP). Secret chiffré par l'API avec AUTH_ENCRYPTION_KEY.
  totp_secret_enc  BYTEA,
  totp_enabled_at  TIMESTAMPTZ,
  totp_last_step   BIGINT,                       -- refuse un code déjà utilisé
  recovery_hashes  TEXT[] NOT NULL DEFAULT '{}', -- codes de secours, hash seulement
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at     TIMESTAMPTZ,
  CHECK (totp_enabled_at IS NULL OR totp_secret_enc IS NOT NULL)
);
CREATE UNIQUE INDEX users_email_uq ON users (lower(email)) WHERE deleted_at IS NULL;

-- Sessions révocables (téléphone perdu, départ d'un collaborateur). Seul le hash du jeton est stocké.
CREATE TABLE sessions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash   TEXT NOT NULL UNIQUE,
  client_kind  TEXT NOT NULL CHECK (client_kind IN ('web','native')),
  is_shared_device BOOLEAN NOT NULL DEFAULT false,
  mfa_at       TIMESTAMPTZ,               -- dernier code validé
  device_label TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at   TIMESTAMPTZ NOT NULL,
  revoked_at   TIMESTAMPTZ
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

-- Liens d'invitation et de réinitialisation, à usage unique. Seul le hash est stocké.
CREATE TABLE auth_tokens (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose    TEXT NOT NULL CHECK (purpose IN ('invitation','password_reset')),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE organizations (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  require_mfa BOOLEAN NOT NULL DEFAULT false,   -- code obligatoire pour tous (toujours pour admin)
  name       TEXT NOT NULL CHECK (length(trim(name)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE organization_members (
  organization_id UUID NOT NULL REFERENCES organizations(id),
  user_id         UUID NOT NULL REFERENCES users(id),
  -- admin : gère les membres ; editor : lit et écrit (SIPP) ; contributor : lit, et agit sur ses actions ; reader : lit
  role            TEXT NOT NULL DEFAULT 'reader' CHECK (role IN ('admin','editor','contributor','reader')),
  scope           TEXT NOT NULL DEFAULT 'all' CHECK (scope IN ('all','assigned')),
  -- +1 à chaque changement de droits : l'appareil recharge alors tout son périmètre
  access_version  INTEGER NOT NULL DEFAULT 1,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at      TIMESTAMPTZ,
  PRIMARY KEY (organization_id, user_id)
);
CREATE INDEX organization_members_user_idx ON organization_members (user_id);

-- Blocs choisis par chaque personne. Sans ligne : vue par défaut du rôle.
-- Le serveur ignore tout bloc que le rôle n'autorise pas.
CREATE TABLE dashboard_preferences (
  organization_id UUID NOT NULL,
  user_id         UUID NOT NULL,
  blocks          JSONB NOT NULL CHECK (jsonb_typeof(blocks) = 'array'),  -- [{ "key", "visible" }]
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, user_id),
  FOREIGN KEY (organization_id, user_id) REFERENCES organization_members (organization_id, user_id)
);

CREATE TABLE sync_counters (
  organization_id UUID PRIMARY KEY REFERENCES organizations(id),
  last_version    BIGINT NOT NULL DEFAULT 0
);

-- Le verrou sur la ligne du compteur est tenu jusqu'au COMMIT : les versions sont visibles dans l'ordre.
CREATE FUNCTION bump_sync() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO sync_counters AS c (organization_id, last_version) VALUES (NEW.organization_id, 1)
  ON CONFLICT (organization_id) DO UPDATE SET last_version = c.last_version + 1
  RETURNING last_version INTO NEW.sync_version;
  NEW.updated_at := now();
  IF TG_OP = 'UPDATE' THEN NEW.revision := OLD.revision + 1; ELSE NEW.revision := 1; END IF;
  RETURN NEW;
END $$;

CREATE TABLE companies (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id         UUID NOT NULL REFERENCES organizations(id),
  name                    TEXT NOT NULL CHECK (length(trim(name)) > 0),
  bce_number              TEXT CHECK (bce_number ~ '^[01][0-9]{3}\.[0-9]{3}\.[0-9]{3}$'),
  -- Le Code connaît 4 groupes (art. II.1-2). C+ / C- est notre convention :
  -- C+ = un CP du SIPP a le niveau I ou II ; C- = aucun (art. II.1-10 §2, II.3-55 §1er, II.3-56).
  group_code              TEXT CHECK (group_code IN ('A','B','C+','C-','D')),
  sepp_tariff_group       SMALLINT CHECK (sepp_tariff_group > 0),
  fiscal_year_start_month SMALLINT NOT NULL DEFAULT 1 CHECK (fiscal_year_start_month BETWEEN 1 AND 12),
  sector                  TEXT,
  nace_code               TEXT,
  employee_count          INTEGER CHECK (employee_count >= 0),
  has_cppt                BOOLEAN NOT NULL DEFAULT false,
  consultation_body       TEXT NOT NULL DEFAULT 'direct' CHECK (consultation_body IN ('cppt','union_delegation','direct')),
  sepp_name               TEXT,
  sepp_contract_date      DATE,
  -- Identité affichée dans l'app et sur tous les documents
  legal_form              TEXT,
  street                  TEXT,
  postal_code             TEXT,
  city                    TEXT,
  country                 TEXT NOT NULL DEFAULT 'BE',
  phone                   TEXT,
  email                   TEXT CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  website                 TEXT CHECK (website ~ '^https://'),
  logo_media_id           UUID,          -- clé étrangère ajoutée après media_files
  brand_color             TEXT CHECK (brand_color ~ '^#[0-9a-f]{6}$'),  -- NULL = thème de l'app
  document_footer         TEXT CHECK (length(document_footer) <= 300),
  escalate_after_days     SMALLINT CHECK (escalate_after_days BETWEEN 1 AND 90),  -- NULL = pas de remontée
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  UNIQUE (organization_id, id),
  CHECK (has_cppt = (consultation_body = 'cppt'))
);

-- Qui est conseiller en prévention, et à quel titre. Le CP du SIPP a un contrat de travail ou un statut public (art. II.1-18).
CREATE TABLE prevention_advisers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  company_id      UUID NOT NULL,
  user_id         UUID REFERENCES users(id),
  full_name       TEXT NOT NULL CHECK (length(trim(full_name)) > 0),
  capacity        TEXT NOT NULL CHECK (capacity IN
                    ('internal','employer','joint_internal_service','sepp')),
  leads_service   BOOLEAN NOT NULL DEFAULT false,
  training_level  TEXT CHECK (training_level IN ('I','II','BASE')),
  committee_agreed_on DATE,          -- accord préalable du Comité (art. II.1-19)
  started_on      DATE,
  ended_on        DATE,
  anonymized_at   TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  FOREIGN KEY (organization_id, company_id) REFERENCES companies (organization_id, id),
  CHECK (NOT leads_service OR capacity IN ('internal','employer','joint_internal_service')),
  CHECK (ended_on IS NULL OR started_on IS NULL OR ended_on >= started_on)
);

CREATE TABLE sites (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  company_id      UUID NOT NULL,
  name            TEXT NOT NULL CHECK (length(trim(name)) > 0),
  site_type       TEXT NOT NULL DEFAULT 'bureau'
                  CHECK (site_type IN ('bureau','entrepot','atelier','commerce','chantier','autre')),
  street          TEXT,
  postal_code     TEXT,
  city            TEXT,
  country         TEXT NOT NULL DEFAULT 'BE',
  contact_name    TEXT,
  contact_phone   TEXT,
  contact_email   TEXT,
  notes           TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  UNIQUE (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id) REFERENCES companies (organization_id, id),
  CHECK (country <> 'BE' OR postal_code IS NULL OR postal_code ~ '^[1-9][0-9]{3}$')
);

-- Accès des membres dont le scope est 'assigned' : toute l'entreprise (site_id NULL) ou un seul site.
CREATE TABLE access_grants (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  user_id         UUID NOT NULL,
  company_id      UUID NOT NULL,
  site_id         UUID,
  permission      TEXT NOT NULL DEFAULT 'read' CHECK (permission IN ('read','write')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at      TIMESTAMPTZ,
  FOREIGN KEY (organization_id, user_id) REFERENCES organization_members (organization_id, user_id),
  FOREIGN KEY (organization_id, company_id) REFERENCES companies (organization_id, id),
  FOREIGN KEY (organization_id, company_id, site_id) REFERENCES sites (organization_id, company_id, id)
);
CREATE UNIQUE INDEX access_grants_uq ON access_grants (user_id, company_id, site_id) NULLS NOT DISTINCT
  WHERE revoked_at IS NULL;

-- Hiérarchie : un arbre de services et d'équipes, chacun avec son responsable.
CREATE TABLE org_units (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  company_id      UUID NOT NULL,
  parent_id       UUID,                     -- NULL = sommet (direction)
  name            TEXT NOT NULL CHECK (length(trim(name)) > 0),
  kind            TEXT NOT NULL DEFAULT 'team' CHECK (kind IN ('management','department','team','sipp')),
  manager_user_id UUID,
  manager_name    TEXT,                     -- responsable sans compte
  site_id         UUID,
  sort_order      INTEGER NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  UNIQUE (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id) REFERENCES companies (organization_id, id),
  FOREIGN KEY (organization_id, company_id, parent_id) REFERENCES org_units (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, site_id) REFERENCES sites (organization_id, company_id, id),
  FOREIGN KEY (organization_id, manager_user_id) REFERENCES organization_members (organization_id, user_id)
);
CREATE UNIQUE INDEX org_units_root_uq ON org_units (company_id) WHERE parent_id IS NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX org_units_sipp_uq ON org_units (company_id) WHERE kind = 'sipp' AND deleted_at IS NULL;

CREATE TABLE org_unit_members (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  company_id      UUID NOT NULL,
  unit_id         UUID NOT NULL,
  user_id         UUID NOT NULL,
  job_title       TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  FOREIGN KEY (organization_id, company_id, unit_id) REFERENCES org_units (organization_id, company_id, id),
  FOREIGN KEY (organization_id, user_id) REFERENCES organization_members (organization_id, user_id)
);
CREATE UNIQUE INDEX org_unit_members_uq ON org_unit_members (company_id, user_id) WHERE deleted_at IS NULL;

-- Interdit les boucles (A au-dessus de B, lui-même au-dessus de A), même en cas de déplacements simultanés.
CREATE FUNCTION check_org_unit_tree() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.company_id::text, 0));
  IF NEW.parent_id IS NOT NULL AND EXISTS (
    WITH RECURSIVE up(id, parent_id) AS (
      SELECT u.id, u.parent_id FROM org_units u WHERE u.id = NEW.parent_id
      UNION SELECT u.id, u.parent_id FROM org_units u JOIN up ON u.id = up.parent_id)
    SELECT 1 FROM up WHERE id = NEW.id)
  THEN RAISE EXCEPTION 'org_unit_cycle' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER org_units_tree BEFORE INSERT OR UPDATE OF parent_id ON org_units
  FOR EACH ROW EXECUTE FUNCTION check_org_unit_tree();

-- Toutes les personnes placées sous un responsable, à tous les niveaux.
CREATE FUNCTION managed_users(p_company uuid, p_manager uuid) RETURNS TABLE (user_id uuid) LANGUAGE sql STABLE AS $$
  WITH RECURSIVE down(id) AS (
    SELECT id FROM org_units WHERE company_id = p_company AND manager_user_id = p_manager AND deleted_at IS NULL
    UNION SELECT u.id FROM org_units u JOIN down d ON u.parent_id = d.id WHERE u.deleted_at IS NULL)
  SELECT m.user_id FROM org_unit_members m JOIN down d ON d.id = m.unit_id WHERE m.deleted_at IS NULL AND m.user_id <> p_manager
  UNION
  SELECT u.manager_user_id FROM org_units u JOIN down d ON d.id = u.id
  WHERE u.manager_user_id IS NOT NULL AND u.manager_user_id <> p_manager
$$;
