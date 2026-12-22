# SCHEMA — Modèle de données : 5 migrations initiales

SQL PostgreSQL 16, exécutable dans l'ordre `0001` → `0006`. Exécuté sur `postgres:16-alpine` le 21/12/2026 avec les contrôles du §8 (non testés à ce stade : lien expiré, écritures simultanées). Le schéma Drizzle (`apps/api/src/db/schema/*.ts`) doit refléter ce SQL. Les raisons des choix sont dans `DECISIONS.md`.

## 1. Conventions

- **Deux niveaux d'isolation.** `organization_id` = l'entreprise abonnée. `company_id` = une entité juridique de cet abonné : une seule dans la plupart des cas, créée automatiquement et invisible à l'écran ; plusieurs pour un groupe. Toute table métier porte les deux.
- **Clés étrangères composites** `(organization_id, company_id, …)` : la base refuse un constat rattaché à la visite d'une autre entreprise.
- **RLS PostgreSQL** sur `organization_id`, en plus du filtrage de l'API. Sans contexte d'organisation, une requête ne renvoie rien.
- **`id` UUID fourni par l'appareil** à la création (il n'y a plus de `client_uuid`).
- **`revision`** : +1 à chaque modification d'une ligne, sert à détecter les conflits.
- **`sync_version`** : numéro croissant par organisation, sert de curseur de synchro. Ne jamais utiliser `updated_at` comme curseur.
- **Suppression douce** (`deleted_at`). Le rôle applicatif n'a pas le droit `DELETE` sur les tables métier.
- **Tableau global des inventaires** : la vue `inventory_overview`, jamais une copie. `security_invoker` y maintient le RLS.
- **Statuts calculés non stockés** : « en retard » se déduit de `due_date`.
- **Références légales** : seul le code est stocké (`I.2-6`) ; l'URL est résolue à l'affichage par `legal-refs.ts`.
- Énumérations en `TEXT` + `CHECK`. Noms en `snake_case`, tables au pluriel.

## 2. `0001_identity.sql` — comptes, organisations, entreprises, sites

```sql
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
  second_color            TEXT CHECK (second_color ~ '^#[0-9a-f]{6}$'),  -- NULL = choisie par l'app selon brand_color (migration 0008)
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
```

## 3. `0002_field.sql` — médias, checklists, visites, constats, rapports

```sql
-- L'objet lié est désigné par (entity_type, entity_id), vérifié par l'API.
CREATE TABLE media_files (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  company_id      UUID NOT NULL,
  entity_type     TEXT NOT NULL CHECK (entity_type IN
                    ('visit','finding','action','site','risk','plan','strategic_advice','report','signature',
                     'inventory_item','inspection','import','company')),
  entity_id       UUID NOT NULL,
  storage_key     TEXT,            -- clé opaque : disque aujourd'hui, stockage objet demain
  -- Pas de SVG : un SVG servi au navigateur peut contenir du script.
  mime_type       TEXT NOT NULL CHECK (mime_type IN ('image/jpeg','image/webp','image/png','application/pdf')),
  size_bytes      BIGINT CHECK (size_bytes BETWEEN 1 AND 52428800),
  sha256          TEXT CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  upload_status   TEXT NOT NULL DEFAULT 'pending' CHECK (upload_status IN ('pending','stored','failed','purged')),
  caption         TEXT,
  taken_at        TIMESTAMPTZ,
  anonymized_at   TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  UNIQUE (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id) REFERENCES companies (organization_id, id),
  CHECK (upload_status <> 'stored' OR (storage_key IS NOT NULL AND sha256 IS NOT NULL))
);
ALTER TABLE companies ADD FOREIGN KEY (organization_id, id, logo_media_id) REFERENCES media_files (organization_id, company_id, id);
CREATE INDEX media_files_entity_idx ON media_files (entity_type, entity_id);

-- Modèles fournis par l'éditeur : lecture seule, communs à toutes les organisations, téléchargés à part.
CREATE TABLE catalog_checklists (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code       TEXT NOT NULL,
  version    INTEGER NOT NULL CHECK (version > 0),
  locale     TEXT NOT NULL DEFAULT 'fr',
  usage      TEXT NOT NULL DEFAULT 'visit' CHECK (usage IN ('visit','inventory')),
  site_type  TEXT,
  inventory_type_code TEXT,
  name       TEXT NOT NULL,
  items      JSONB NOT NULL CHECK (jsonb_typeof(items) = 'array'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (code, version, locale)
);

-- Modèles propres à une organisation (company_id NULL = utilisable pour toutes ses entreprises).
CREATE TABLE checklist_templates (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  company_id      UUID,
  name            TEXT NOT NULL,
  usage           TEXT NOT NULL DEFAULT 'visit' CHECK (usage IN ('visit','inventory')),
  site_type       TEXT,
  inventory_type_code TEXT,        -- modèle de contrôle d'un type d'inventaire
  -- [{ "key", "label", "legal_ref_code", "code_books" }]
  items           JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(items) = 'array'),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  FOREIGN KEY (organization_id, company_id) REFERENCES companies (organization_id, id)
);

CREATE TABLE visits (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id    UUID NOT NULL,
  company_id         UUID NOT NULL,
  site_id            UUID NOT NULL,
  inspector_user_id  UUID NOT NULL REFERENCES users(id),
  imported_author_name TEXT,       -- visite importée : auteur d'origine
  -- annual_survey = enquête approfondie, au moins une fois par an (art. II.1-6 §1er 1° c)
  visit_kind         TEXT NOT NULL DEFAULT 'routine' CHECK (visit_kind IN
                       ('routine','annual_survey','follow_up','workstation','incident','sepp_visit')),
  previous_visit_id  UUID,
  visited_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  status             TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','completed','archived')),
  checklist_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,  -- copie des points au moment de la visite
  checklist_answers  JSONB NOT NULL DEFAULT '{}'::jsonb,  -- { "<key>": "ok"|"nok"|"na" }
  summary            TEXT,
  code_books   TEXT[] NOT NULL DEFAULT '{}' CHECK (is_code_books(code_books)),  -- livres touchés par la visite
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  UNIQUE (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, site_id) REFERENCES sites (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, previous_visit_id) REFERENCES visits (organization_id, company_id, id)
);
CREATE INDEX visits_site_idx ON visits (site_id, visited_at DESC);

CREATE TABLE findings (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  UUID NOT NULL,
  company_id       UUID NOT NULL,
  visit_id         UUID NOT NULL,
  carried_from_id  UUID,          -- constat encore ouvert repris de la visite précédente
  checklist_key    TEXT,
  title            TEXT NOT NULL CHECK (length(trim(title)) > 0),
  description      TEXT,
  severity         TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low','medium','high','critical')),
  code_books   TEXT[] NOT NULL DEFAULT '{}' CHECK (is_code_books(code_books)),
  legal_ref_code   TEXT,
  status           TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','action_planned','resolved','dismissed')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  UNIQUE (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, visit_id) REFERENCES visits (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, carried_from_id) REFERENCES findings (organization_id, company_id, id)
);
CREATE INDEX findings_visit_idx ON findings (visit_id);

-- Un rapport émis est figé. Corriger une visite produit la version suivante ; l'ancienne reste.
CREATE TABLE visit_reports (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id    UUID NOT NULL,
  company_id         UUID NOT NULL,
  visit_id           UUID NOT NULL,
  version            INTEGER NOT NULL CHECK (version > 0),
  pdf_media_id       UUID NOT NULL,
  issued_at          TIMESTAMPTZ NOT NULL,   -- heure de l'appareil
  signed_by_name     TEXT,
  signed_by_role     TEXT,
  signed_at          TIMESTAMPTZ,
  signature_media_id UUID,
  anonymized_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  FOREIGN KEY (organization_id, company_id, visit_id) REFERENCES visits (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, pdf_media_id) REFERENCES media_files (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, signature_media_id) REFERENCES media_files (organization_id, company_id, id),
  -- Signature complète ou absente ; l'anonymisation peut effacer le nom et garder la date.
  CHECK (anonymized_at IS NOT NULL
     OR (signature_media_id IS NULL AND signed_at IS NULL AND signed_by_name IS NULL)
     OR (signature_media_id IS NOT NULL AND signed_at IS NOT NULL
         AND signed_by_name IS NOT NULL AND length(trim(signed_by_name)) > 0))
);
CREATE INDEX visit_reports_visit_idx ON visit_reports (visit_id, version DESC);
```

Deux appareils hors ligne peuvent émettre la même `version` : il n'y a volontairement pas de contrainte unique. Le rapport courant est celui au `sync_version` le plus élevé, l'autre reste visible.

## 4. `0003_risks_inventory_actions.sql` — analyse des risques, avis stratégique, inventaires, actions

```sql
-- Avis stratégique du SEPP, groupes C et D sans CP de niveau I/II (art. II.3-56). Base du PGP (I.2-8 §1/1) et du PAA (I.2-9).
CREATE TABLE strategic_advices (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  company_id      UUID NOT NULL,
  sepp_name       TEXT,
  advised_on      DATE NOT NULL,
  sepp_visit_on   DATE,
  summary         TEXT,
  media_id        UUID,
  discussed_on    DATE,          -- discuté avec l'employeur et le Comité (art. II.3-56 §3)
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  UNIQUE (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id) REFERENCES companies (organization_id, id),
  FOREIGN KEY (organization_id, company_id, media_id) REFERENCES media_files (organization_id, company_id, id)
);

-- Art. I.2-6 : organisation, groupe de postes ou de fonctions, individu.
CREATE TABLE risk_assessments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  company_id      UUID NOT NULL,
  site_id         UUID,
  level           TEXT NOT NULL CHECK (level IN ('organization','function_group','individual')),
  subject         TEXT NOT NULL CHECK (length(trim(subject)) > 0),  -- poste ou fonction, jamais une donnée de santé
  code_books   TEXT[] NOT NULL DEFAULT '{}' CHECK (is_code_books(code_books)),
  method          TEXT NOT NULL DEFAULT 'kinney' CHECK (method IN ('kinney','qualitative','external')),
  assessed_on     DATE NOT NULL,
  author_name     TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','validated','superseded')),
  supersedes_id   UUID,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  UNIQUE (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id) REFERENCES companies (organization_id, id),
  FOREIGN KEY (organization_id, company_id, site_id) REFERENCES sites (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, supersedes_id) REFERENCES risk_assessments (organization_id, company_id, id)
);

CREATE TABLE risks (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id     UUID NOT NULL,
  company_id          UUID NOT NULL,
  assessment_id       UUID NOT NULL,
  strategic_advice_id UUID,        -- renseigné si le risque est une des 5 priorités du SEPP
  finding_id          UUID,        -- renseigné si le risque vient d'un constat de terrain
  wellbeing_domain    TEXT NOT NULL CHECK (wellbeing_domain IN
                        ('safety','health','psychosocial','ergonomics','hygiene','embellishment','environment')),
  hazard              TEXT NOT NULL CHECK (length(trim(hazard)) > 0),   -- 1° identification du danger
  risk_description    TEXT NOT NULL,                                    -- 2° définition du risque
  existing_measures   TEXT,
  probability         NUMERIC(5,2) CHECK (probability > 0),             -- 3° évaluation
  exposure            NUMERIC(5,2) CHECK (exposure > 0),
  severity            NUMERIC(6,2) CHECK (severity > 0),
  score               NUMERIC GENERATED ALWAYS AS (probability * exposure * severity) STORED,
  priority            TEXT NOT NULL CHECK (priority IN ('low','medium','high','urgent')),
  legal_ref_code      TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  UNIQUE (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, assessment_id) REFERENCES risk_assessments (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, strategic_advice_id) REFERENCES strategic_advices (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, finding_id) REFERENCES findings (organization_id, company_id, id)
);

-- Types d'inventaire de l'entreprise. Les types fournis sont créés avec l'entreprise (catalogue : MODULES_V1.md, module 8),
-- cochés ou non dans les Paramètres. L'entreprise peut en ajouter (is_custom).
CREATE TABLE inventory_types (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  company_id      UUID NOT NULL,
  code            TEXT NOT NULL CHECK (code ~ '^[A-Z][A-Z0-9_]*$'),
  label           TEXT NOT NULL CHECK (length(trim(label)) > 0),
  is_enabled      BOOLEAN NOT NULL DEFAULT false,
  is_custom       BOOLEAN NOT NULL DEFAULT false,
  -- [{ "key", "label", "type": "text"|"number"|"date"|"choice", "options"?, "required"? }]
  code_books   TEXT[] NOT NULL DEFAULT '{}' CHECK (is_code_books(code_books)),  -- livre(s) par défaut des éléments
  custom_fields   JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(custom_fields) = 'array'),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  UNIQUE (organization_id, company_id, id),
  UNIQUE (company_id, code),
  FOREIGN KEY (organization_id, company_id) REFERENCES companies (organization_id, id)
);

-- Un élément : une échelle, un produit, un extincteur…
CREATE TABLE inventory_items (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  company_id      UUID NOT NULL,
  type_id         UUID NOT NULL,
  site_id         UUID,
  internal_number TEXT,            -- numéro collé sur l'objet
  label           TEXT NOT NULL CHECK (length(trim(label)) > 0),
  location        TEXT,
  brand           TEXT,
  model           TEXT,
  serial_number   TEXT,
  manufactured_on DATE,
  commissioned_on DATE,
  expires_on      DATE,            -- péremption donnée par le fabricant (EPI, boîte de secours…)
  status          TEXT NOT NULL DEFAULT 'in_service' CHECK (status IN ('in_service','out_of_service','retired')),
  status_reason   TEXT,
  code_books   TEXT[] CHECK (is_code_books(code_books)),  -- NULL = ceux du type
  custom_values   JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(custom_values) = 'object'),
  notes           TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  UNIQUE (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id) REFERENCES companies (organization_id, id),
  FOREIGN KEY (organization_id, company_id, type_id) REFERENCES inventory_types (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, site_id) REFERENCES sites (organization_id, company_id, id)
);
CREATE INDEX inventory_items_type_idx ON inventory_items (type_id, site_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX inventory_items_number_uq ON inventory_items (type_id, internal_number)
  WHERE internal_number IS NOT NULL AND deleted_at IS NULL AND status <> 'retired';

-- Complément pour les produits dangereux (liste et localisation : annexe II.1-1, 5).
CREATE TABLE chemical_details (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  company_id      UUID NOT NULL,
  item_id         UUID NOT NULL,
  supplier        TEXT,
  cas_number      TEXT CHECK (cas_number ~ '^[0-9]{2,7}-[0-9]{2}-[0-9]$'),
  hazard_codes    TEXT[] NOT NULL DEFAULT '{}',   -- ['H225','H319'], recopiés de la FDS
  is_cmr          BOOLEAN,                        -- NULL = pas encore déterminé
  used_for        TEXT,
  max_quantity    NUMERIC(12,3) CHECK (max_quantity >= 0),
  quantity_unit   TEXT CHECK (quantity_unit IN ('L','kg','m3','piece')),
  sds_revision_on DATE,                           -- date de révision imprimée sur la FDS
  sds_received_on DATE,
  sds_language    TEXT,
  sds_media_id    UUID,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  UNIQUE (item_id),
  FOREIGN KEY (organization_id, company_id, item_id) REFERENCES inventory_items (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, sds_media_id) REFERENCES media_files (organization_id, company_id, id)
);

-- Contrôles attendus. Un élément peut en avoir plusieurs (levage : 12 mois et 3 mois).
-- periodicity_months NULL = à compléter : aucune date n'est inventée.
CREATE TABLE control_schedules (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  company_id      UUID NOT NULL,
  type_id         UUID NOT NULL,    -- règle du type…
  item_id         UUID,             -- …ou d'un élément précis, qui prime
  control_code    TEXT NOT NULL,    -- ex. 'PERIODIC', 'LIFTING_12M', 'LIFTING_3M', 'SDS_REVIEW'
  label           TEXT NOT NULL,
  performed_by    TEXT NOT NULL CHECK (performed_by IN ('internal','sect','approved_body','supplier','expert')),
  periodicity_months   SMALLINT CHECK (periodicity_months > 0),
  legal_max_months     SMALLINT CHECK (legal_max_months > 0),  -- copié du catalogue, jamais saisi
  basis           TEXT NOT NULL CHECK (basis IN ('legal','manufacturer','company')),
  legal_ref_code  TEXT,
  override_reason TEXT,             -- obligatoire au-delà de la limite légale
  reminder_days   SMALLINT NOT NULL DEFAULT 30 CHECK (reminder_days BETWEEN 0 AND 365),
  checklist_template_id UUID REFERENCES checklist_templates(id),
  is_active       BOOLEAN NOT NULL DEFAULT true,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  UNIQUE (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, type_id) REFERENCES inventory_types (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, item_id) REFERENCES inventory_items (organization_id, company_id, id),
  CHECK (legal_max_months IS NULL OR periodicity_months IS NULL OR periodicity_months <= legal_max_months
         OR length(trim(coalesce(override_reason,''))) > 0)
);
CREATE UNIQUE INDEX control_schedules_uq ON control_schedules (type_id, item_id, control_code) NULLS NOT DISTINCT
  WHERE deleted_at IS NULL;

-- Une tournée de contrôle = un rapport, pour un ou plusieurs éléments du même type.
CREATE TABLE inspections (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  company_id      UUID NOT NULL,
  type_id         UUID NOT NULL,
  site_id         UUID,
  control_code    TEXT NOT NULL,
  inspected_on    DATE NOT NULL,
  performed_by    TEXT NOT NULL CHECK (performed_by IN ('internal','sect','approved_body','supplier','expert')),
  inspector_name  TEXT,
  inspector_body  TEXT,             -- nom du SECT ou de l'organisme
  checklist_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(checklist_snapshot) = 'array'),
  summary         TEXT,
  code_books   TEXT[] NOT NULL DEFAULT '{}' CHECK (is_code_books(code_books)),  -- copiés du type à la création
  status          TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','issued')),
  origin          TEXT NOT NULL DEFAULT 'app' CHECK (origin IN ('app','external_report','import')),
  report_media_id UUID,             -- PDF généré par l'app, ou rapport reçu de l'organisme
  issued_at       TIMESTAMPTZ,
  supersedes_id   UUID,             -- correction d'un rapport émis
  anonymized_at   TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  UNIQUE (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id) REFERENCES companies (organization_id, id),
  FOREIGN KEY (organization_id, company_id, type_id) REFERENCES inventory_types (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, site_id) REFERENCES sites (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, report_media_id) REFERENCES media_files (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, supersedes_id) REFERENCES inspections (organization_id, company_id, id),
  -- Un import peut citer un ancien contrôle sans le PDF ; un rapport de l'app doit l'avoir.
  CHECK (status = 'draft' OR (issued_at IS NOT NULL AND (report_media_id IS NOT NULL OR origin = 'import')))
);
CREATE INDEX inspections_type_idx ON inspections (type_id, inspected_on DESC);

CREATE TABLE inspection_lines (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  company_id      UUID NOT NULL,
  inspection_id   UUID NOT NULL,
  item_id         UUID NOT NULL,
  answers         JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(answers) = 'object'), -- { "<key>": "ok"|"nok"|"na" }
  result          TEXT CHECK (result IN ('pass','pass_with_remarks','fail')),
  remarks         TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  UNIQUE (inspection_id, item_id),
  FOREIGN KEY (organization_id, company_id, inspection_id) REFERENCES inspections (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, item_id) REFERENCES inventory_items (organization_id, company_id, id)
);
CREATE INDEX inspection_lines_item_idx ON inspection_lines (item_id);

CREATE TABLE actions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  UUID NOT NULL,
  company_id       UUID NOT NULL,
  site_id          UUID,
  finding_id       UUID,
  risk_id          UUID,
  inventory_item_id UUID,
  title            TEXT NOT NULL CHECK (length(trim(title)) > 0),
  description      TEXT,
  code_books   TEXT[] NOT NULL DEFAULT '{}' CHECK (is_code_books(code_books)),
  -- Ordre légal des mesures (art. I.2-7)
  measure_type     TEXT CHECK (measure_type IN ('avoid_risk','avoid_harm','limit_harm')),
  legal_ref_code   TEXT,
  assignee_user_id UUID REFERENCES users(id),   -- responsable ayant un compte, sinon nom et e-mail
  assignee_name    TEXT,
  assignee_email   TEXT CHECK (assignee_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  due_date         DATE,
  priority         TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','urgent')),
  status           TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','done','cancelled')),
  closed_at        TIMESTAMPTZ,
  closure_note     TEXT,
  proof_media_id   UUID,
  last_reminder_at TIMESTAMPTZ,
  escalated_at     TIMESTAMPTZ,             -- signalée au responsable hiérarchique
  anonymized_at    TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  UNIQUE (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id) REFERENCES companies (organization_id, id),
  FOREIGN KEY (organization_id, company_id, site_id) REFERENCES sites (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, finding_id) REFERENCES findings (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, risk_id) REFERENCES risks (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, inventory_item_id) REFERENCES inventory_items (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, proof_media_id) REFERENCES media_files (organization_id, company_id, id),
  CHECK ((status IN ('done','cancelled')) = (closed_at IS NOT NULL))
);
CREATE INDEX actions_todo_idx ON actions (company_id, status, due_date) WHERE deleted_at IS NULL;
```

## 5. `0004_plans_deadlines.sql` — PGP, PAA, échéances

```sql
CREATE TABLE prevention_plans (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id     UUID NOT NULL,
  company_id          UUID NOT NULL,
  plan_type           TEXT NOT NULL CHECK (plan_type IN ('PGP','PAA')),
  parent_plan_id      UUID,       -- PAA → PGP sur lequel il se base (art. I.2-9)
  strategic_advice_id UUID,       -- PGP : I.2-8 §1/1 ; PAA : I.2-9
  start_year          INTEGER NOT NULL CHECK (start_year BETWEEN 2000 AND 2100),
  end_year            INTEGER NOT NULL,
  version             INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  title               TEXT,
  -- Rubriques rédigées (clés dans MODULES_V1.md, module 7)
  content             JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(content) = 'object'),
  -- Avis préalable, pas approbation (art. I.2-10)
  consultation_status TEXT NOT NULL DEFAULT 'draft' CHECK (consultation_status IN
                        ('draft','submitted_for_advice','advice_positive','advice_with_remarks',
                         'advice_negative','implemented_without_advice','not_applicable')),
  submitted_at        TIMESTAMPTZ,
  advice_received_at  TIMESTAMPTZ,
  advice_text         TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  UNIQUE (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id) REFERENCES companies (organization_id, id),
  FOREIGN KEY (organization_id, company_id, parent_plan_id) REFERENCES prevention_plans (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, strategic_advice_id) REFERENCES strategic_advices (organization_id, company_id, id),
  CHECK ((plan_type = 'PAA' AND end_year = start_year) OR (plan_type = 'PGP' AND end_year = start_year + 4)),
  CHECK (plan_type = 'PAA' OR parent_plan_id IS NULL),
  CHECK (advice_received_at IS NULL OR submitted_at IS NOT NULL)
);
CREATE UNIQUE INDEX prevention_plans_version_uq
  ON prevention_plans (company_id, plan_type, start_year, version) WHERE deleted_at IS NULL;

CREATE TABLE plan_items (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  UUID NOT NULL,
  company_id       UUID NOT NULL,
  plan_id          UUID NOT NULL,
  risk_id          UUID,
  action_id        UUID,
  objective        TEXT NOT NULL CHECK (length(trim(objective)) > 0),
  means            TEXT,
  responsible_name TEXT,
  budget_eur       NUMERIC(12,2) CHECK (budget_eur >= 0),
  due_date         DATE,
  status           TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','in_progress','done','postponed','cancelled')),
  anonymized_at    TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  FOREIGN KEY (organization_id, company_id, plan_id) REFERENCES prevention_plans (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, risk_id) REFERENCES risks (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, action_id) REFERENCES actions (organization_id, company_id, id)
);
CREATE INDEX plan_items_plan_idx ON plan_items (plan_id);

-- Réglages d'une échéance, par entreprise. Sans ligne, la règle légale du code s'applique telle quelle.
CREATE TABLE deadline_settings (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  company_id      UUID NOT NULL,
  deadline_type   TEXT NOT NULL CHECK (deadline_type IN
                    ('ANNUAL_WORKPLACE_SURVEY','SITE_VISIT','SEPP_FIRST_VISIT','SEPP_PERIODIC_VISIT',
                     'SIPP_PERIODIC_REPORT','SIPP_ANNUAL_REPORT','PAA_SUBMISSION','PGP_RENEWAL',
                     'EVACUATION_DRILL','CPPT_MEETING')),
  site_id         UUID,                 -- réglage propre à un site (ex. fréquence des visites)
  is_enabled      BOOLEAN NOT NULL DEFAULT true,
  periodicity_months SMALLINT CHECK (periodicity_months > 0),
  lead_days       SMALLINT NOT NULL DEFAULT 0 CHECK (lead_days BETWEEN 0 AND 365), -- date interne avant la date légale
  reminder_days   SMALLINT NOT NULL DEFAULT 30 CHECK (reminder_days BETWEEN 0 AND 365),
  exceeds_legal   BOOLEAN NOT NULL DEFAULT false,  -- calculé par le serveur
  override_reason TEXT,
  changed_by      UUID REFERENCES users(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  FOREIGN KEY (organization_id, company_id) REFERENCES companies (organization_id, id),
  FOREIGN KEY (organization_id, company_id, site_id) REFERENCES sites (organization_id, company_id, id),
  CHECK ((is_enabled AND NOT exceeds_legal) OR length(trim(coalesce(override_reason,''))) > 0)
);
CREATE UNIQUE INDEX deadline_settings_uq ON deadline_settings (company_id, deadline_type, site_id) NULLS NOT DISTINCT
  WHERE deleted_at IS NULL;

CREATE TABLE legal_deadlines (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  company_id      UUID NOT NULL,
  site_id         UUID,
  schedule_id     UUID,          -- contrôle d'inventaire
  item_id         UUID,
  deadline_type   TEXT NOT NULL CHECK (deadline_type IN
                    ('ANNUAL_WORKPLACE_SURVEY','SITE_VISIT','SEPP_FIRST_VISIT','SEPP_PERIODIC_VISIT',
                     'SIPP_PERIODIC_REPORT','SIPP_ANNUAL_REPORT','PAA_SUBMISSION','PGP_RENEWAL',
                     'PERIODIC_CONTROL','EVACUATION_DRILL','CPPT_MEETING','OTHER')),
  period_key      TEXT NOT NULL,          -- ex. '2027', '2027-Q1' ; rend la génération rejouable
  label           TEXT,
  legal_ref_code  TEXT,
  due_date        DATE NOT NULL,
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','done','not_applicable')),
  completed_at    TIMESTAMPTZ,
  notes           TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  FOREIGN KEY (organization_id, company_id) REFERENCES companies (organization_id, id),
  FOREIGN KEY (organization_id, company_id, site_id) REFERENCES sites (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, schedule_id) REFERENCES control_schedules (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id, item_id) REFERENCES inventory_items (organization_id, company_id, id),
  CHECK ((deadline_type = 'PERIODIC_CONTROL') = (schedule_id IS NOT NULL AND item_id IS NOT NULL)),
  CHECK ((status = 'done') = (completed_at IS NOT NULL))
);
CREATE UNIQUE INDEX legal_deadlines_period_uq
  ON legal_deadlines (company_id, deadline_type, period_key, site_id, schedule_id, item_id) NULLS NOT DISTINCT
  WHERE deadline_type <> 'OTHER' AND deleted_at IS NULL;
CREATE INDEX legal_deadlines_todo_idx ON legal_deadlines (company_id, status, due_date) WHERE deleted_at IS NULL;
```

Les échéances sont générées **par le serveur uniquement**. L'appareil peut les clôturer ou les annoter.

## 6. `0005_sync_sharing_security.sql` — synchro, partage, import, tableau global, RGPD, RLS

```sql
-- Rejouer un envoi dont la réponse s'est perdue renvoie le même résultat, sans faux conflit.
CREATE TABLE sync_mutations (
  id              UUID PRIMARY KEY,       -- fourni par l'appareil
  organization_id UUID NOT NULL REFERENCES organizations(id),
  user_id         UUID NOT NULL REFERENCES users(id),
  result          JSONB NOT NULL,
  applied_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sync_mutations_applied_idx ON sync_mutations (applied_at);

-- Champs modifiés à chaque révision : permet de fusionner deux modifications sans recouvrement.
CREATE TABLE row_revisions (
  organization_id UUID NOT NULL REFERENCES organizations(id),
  table_name      TEXT NOT NULL,
  row_id          UUID NOT NULL,
  revision        INTEGER NOT NULL,
  changed_fields  TEXT[] NOT NULL,
  user_id         UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (table_name, row_id, revision)
);

-- Valeurs reçues mais non appliquées : jamais jetées, présentées à l'utilisateur.
CREATE TABLE sync_conflicts (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  company_id      UUID NOT NULL,
  table_name      TEXT NOT NULL,
  row_id          UUID NOT NULL,
  base_revision   INTEGER,
  rejected_values JSONB NOT NULL,
  user_id         UUID REFERENCES users(id),
  resolution      TEXT CHECK (resolution IN ('kept_server','applied_incoming')),
  resolved_at     TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ,
  revision     INTEGER NOT NULL DEFAULT 1,
  sync_version BIGINT NOT NULL DEFAULT 0,
  FOREIGN KEY (organization_id, company_id) REFERENCES companies (organization_id, id)
);

-- Partage explicite d'un seul objet, à durée limitée et révocable. Seul le hash du jeton est stocké.
CREATE TABLE share_links (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  company_id      UUID NOT NULL,
  resource_type   TEXT NOT NULL CHECK (resource_type IN ('visit_report','action')),
  resource_id     UUID NOT NULL,
  permission      TEXT NOT NULL CHECK (permission IN ('view','close_action')),
  token_hash      TEXT NOT NULL UNIQUE,
  recipient_email TEXT,
  created_by      UUID NOT NULL REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at      TIMESTAMPTZ NOT NULL,
  revoked_at      TIMESTAMPTZ,
  FOREIGN KEY (organization_id, company_id) REFERENCES companies (organization_id, id),
  CHECK (permission <> 'close_action' OR resource_type = 'action'),
  CHECK (expires_at > created_at)
);

-- Import d'un fichier préparé par une IA externe (format : dossier « Kit import IA »).
CREATE TABLE import_batches (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  company_id      UUID NOT NULL,
  file_name       TEXT NOT NULL,
  file_sha256     TEXT NOT NULL CHECK (file_sha256 ~ '^[0-9a-f]{64}$'),
  format_version  SMALLINT NOT NULL CHECK (format_version > 0),
  status          TEXT NOT NULL DEFAULT 'preview' CHECK (status IN ('preview','applied','cancelled')),
  created_by      UUID NOT NULL REFERENCES users(id),
  applied_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, company_id, id),
  FOREIGN KEY (organization_id, company_id) REFERENCES companies (organization_id, id),
  CHECK ((status = 'applied') = (applied_at IS NOT NULL))
);

-- Une ligne lue. Rien n'est jeté : une ligne douteuse attend dans « À trier ».
CREATE TABLE import_rows (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  company_id      UUID NOT NULL,
  batch_id        UUID NOT NULL,
  entity_type     TEXT NOT NULL CHECK (entity_type IN
                    ('company','site','visit','finding','action','inventory_item','chemical','inspection','to_sort')),
  external_ref    TEXT NOT NULL,       -- référence du fichier, ex. 'ACT-012'
  payload         JSONB NOT NULL,
  source_document TEXT,                -- fichier et page d'origine
  status          TEXT NOT NULL CHECK (status IN ('ready','to_sort','invalid','applied','discarded')),
  messages        JSONB NOT NULL DEFAULT '[]'::jsonb,
  target_id       UUID,                -- ligne créée dans l'app
  resolved_by     UUID REFERENCES users(id),
  resolved_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (batch_id, entity_type, external_ref),
  FOREIGN KEY (organization_id, company_id, batch_id) REFERENCES import_batches (organization_id, company_id, id),
  CHECK (status <> 'applied' OR target_id IS NOT NULL)
);
-- Réimporter le même fichier corrigé ne crée pas de doublon.
CREATE UNIQUE INDEX import_rows_applied_uq ON import_rows (company_id, entity_type, external_ref) WHERE status = 'applied';
CREATE INDEX import_rows_todo_idx ON import_rows (company_id) WHERE status = 'to_sort';

-- Tableau global : une ligne par élément et par contrôle attendu.
CREATE VIEW inventory_overview WITH (security_invoker = true) AS
SELECT i.organization_id, i.company_id, i.site_id, t.code AS type_code, t.label AS type_label,
       COALESCE(i.code_books, t.code_books) AS code_books,
       i.id AS item_id, i.internal_number, i.label AS item_label, i.location, i.expires_on,
       s.id AS schedule_id, s.label AS control_label, s.performed_by, s.periodicity_months, s.legal_max_months,
       s.legal_ref_code, s.basis, last.inspected_on AS last_done_on, last.result AS last_result,
       last.report_media_id, last.inspection_id,
       (last.inspected_on + make_interval(months => s.periodicity_months))::date AS next_due_on,
       CASE
         WHEN s.id IS NULL THEN 'no_control'
         WHEN s.periodicity_months IS NULL THEN 'periodicity_missing'
         WHEN last.inspected_on IS NULL THEN 'never_done'
         WHEN last.result = 'fail' THEN 'failed'
         WHEN (last.inspected_on + make_interval(months => s.periodicity_months))::date < current_date THEN 'overdue'
         WHEN (last.inspected_on + make_interval(months => s.periodicity_months))::date <= current_date + s.reminder_days THEN 'due_soon'
         ELSE 'up_to_date'
       END AS state
FROM inventory_items i
JOIN inventory_types t ON t.id = i.type_id AND t.is_enabled AND t.deleted_at IS NULL
LEFT JOIN control_schedules s ON s.type_id = i.type_id AND s.is_active AND s.deleted_at IS NULL
  AND (s.item_id = i.id OR (s.item_id IS NULL AND NOT EXISTS (
        SELECT 1 FROM control_schedules o
        WHERE o.item_id = i.id AND o.control_code = s.control_code AND o.deleted_at IS NULL)))
LEFT JOIN LATERAL (
  SELECT n.inspected_on, l.result, n.report_media_id, n.id AS inspection_id
  FROM inspection_lines l JOIN inspections n ON n.id = l.inspection_id
  WHERE l.item_id = i.id AND l.deleted_at IS NULL AND n.deleted_at IS NULL AND n.status = 'issued'
    AND n.control_code = s.control_code
    AND NOT EXISTS (SELECT 1 FROM inspections c WHERE c.supersedes_id = n.id AND c.status = 'issued')
  ORDER BY n.inspected_on DESC, n.issued_at DESC LIMIT 1
) last ON true
WHERE i.deleted_at IS NULL AND i.status = 'in_service';

-- Tous les rapports émis au même endroit, filtrables par livre, site et date.
CREATE VIEW report_index WITH (security_invoker = true) AS
SELECT r.organization_id, r.company_id, v.site_id, 'visit'::text AS report_kind, r.id AS report_id,
       v.visit_kind AS subject, v.visited_at::date AS report_date, v.code_books, r.pdf_media_id AS media_id, r.version
FROM visit_reports r JOIN visits v ON v.id = r.visit_id
WHERE r.deleted_at IS NULL AND v.deleted_at IS NULL
UNION ALL
SELECT n.organization_id, n.company_id, n.site_id, 'inspection', n.id,
       t.label, n.inspected_on, n.code_books, n.report_media_id, NULL
FROM inspections n JOIN inventory_types t ON t.id = n.type_id
WHERE n.deleted_at IS NULL AND n.status = 'issued';

CREATE TABLE retention_policies (
  document_type   TEXT PRIMARY KEY,
  retention_years INTEGER NOT NULL CHECK (retention_years > 0),
  basis           TEXT NOT NULL
);

CREATE TABLE audit_logs (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id),
  company_id      UUID,
  user_id         UUID REFERENCES users(id),
  share_link_id   UUID REFERENCES share_links(id),
  action          TEXT NOT NULL CHECK (action IN ('read','create','update','delete','export','share','anonymize')),
  entity_type     TEXT NOT NULL,
  entity_id       UUID,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_org_idx ON audit_logs (organization_id, created_at DESC);

-- Trigger + index de synchro sur toutes les tables synchronisées.
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['companies','prevention_advisers','sites','org_units','org_unit_members','media_files','checklist_templates',
    'visits','findings','visit_reports','strategic_advices','risk_assessments','risks','actions',
    'inventory_types','inventory_items','chemical_details','control_schedules','inspections','inspection_lines',
    'prevention_plans','plan_items','deadline_settings','legal_deadlines','sync_conflicts'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION bump_sync()', t||'_sync', t);
    EXECUTE format('CREATE INDEX %I ON %I (organization_id, sync_version)', t||'_sync_idx', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['users','organizations','organization_members'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION touch_updated_at()', t||'_touch', t);
  END LOOP;
END $$;

-- RLS : une organisation ne voit et n'écrit que ses lignes.
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['sync_counters','companies','access_grants','prevention_advisers','sites','org_units','org_unit_members',
    'media_files','checklist_templates','visits','findings','visit_reports','strategic_advices',
    'dashboard_preferences','risk_assessments','risks','actions','inventory_types','inventory_items','chemical_details',
    'control_schedules','inspections','inspection_lines','deadline_settings','import_batches','import_rows',
    'prevention_plans','plan_items',
    'legal_deadlines','sync_mutations','row_revisions','sync_conflicts','share_links','audit_logs'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY org_isolation ON %I USING (organization_id = current_org()) WITH CHECK (organization_id = current_org())', t);
  END LOOP;
END $$;

-- Un utilisateur doit pouvoir lister ses propres organisations avant d'en choisir une.
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_members FORCE ROW LEVEL SECURITY;
CREATE POLICY members_read  ON organization_members FOR SELECT
  USING (organization_id = current_org() OR user_id = current_app_user());
CREATE POLICY members_insert ON organization_members FOR INSERT WITH CHECK (organization_id = current_org());
CREATE POLICY members_update ON organization_members FOR UPDATE
  USING (organization_id = current_org()) WITH CHECK (organization_id = current_org());

ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organizations FORCE ROW LEVEL SECURITY;
CREATE POLICY orgs_read ON organizations FOR SELECT USING (id = current_org() OR EXISTS (
  SELECT 1 FROM organization_members m
  WHERE m.organization_id = organizations.id AND m.user_id = current_app_user() AND m.revoked_at IS NULL));
CREATE POLICY orgs_insert ON organizations FOR INSERT WITH CHECK (id = current_org());
CREATE POLICY orgs_update ON organizations FOR UPDATE USING (id = current_org()) WITH CHECK (id = current_org());

-- Un lien de partage est ouvert sans compte, donc sans organisation connue : seul le hash exact y donne accès.
CREATE FUNCTION resolve_share_link(p_token_hash text)
RETURNS TABLE (id uuid, organization_id uuid, company_id uuid, resource_type text, resource_id uuid, permission text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT s.id, s.organization_id, s.company_id, s.resource_type, s.resource_id, s.permission
  FROM public.share_links s
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now()
$$;
REVOKE ALL ON FUNCTION resolve_share_link(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_share_link(text) TO preveo_app;

-- Droits minimaux : aucun DELETE sur les tables métier, journal d'audit en ajout seul.
GRANT USAGE ON SCHEMA public TO preveo_app;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO preveo_app;
GRANT DELETE ON sessions, auth_tokens, dashboard_preferences, sync_mutations TO preveo_app;
REVOKE UPDATE ON audit_logs, row_revisions FROM preveo_app;
REVOKE INSERT, UPDATE ON catalog_checklists, retention_policies FROM preveo_app;
```

`users`, `sessions` et `auth_tokens` n'ont pas de RLS : elles servent avant de connaître l'organisation. Seul le module d'authentification y accède, et la liste des membres passe par `organization_members`.

**Rôles de connexion.** L'utilisateur créé par l'image Docker PostgreSQL est superutilisateur : il **contourne le RLS** et ne sert qu'aux migrations et à lister les organisations pour les tâches planifiées. L'API se connecte toujours avec `preveo_app`. `resolve_share_link` doit appartenir à ce superutilisateur.

**Durées de conservation.** Seule la fiche d'accident a une durée légale vérifiée (10 ans au moins, art. I.6-12). Les durées des photos et rapports de visite sont à fixer avec le juriste et chaque client : la table reste vide tant qu'elles ne sont pas décidées, et la purge ignore les types sans règle.

## 6 bis. `0006_consultation_unknown.sql` — organe de concertation à compléter

```sql
-- L'organe de concertation est saisi, jamais supposé : NULL = « à compléter ».
ALTER TABLE companies
  ALTER COLUMN consultation_body DROP NOT NULL,
  ALTER COLUMN consultation_body DROP DEFAULT,
  ALTER COLUMN has_cppt DROP NOT NULL,
  ALTER COLUMN has_cppt DROP DEFAULT,
  ADD CHECK ((has_cppt IS NULL) = (consultation_body IS NULL));

-- L'ancienne valeur par défaut ne prouve pas un choix : elle est à confirmer.
UPDATE companies SET consultation_body = NULL, has_cppt = NULL WHERE consultation_body = 'direct';
```

## 7. Utilisation par l'API

Chaque requête métier s'exécute dans une transaction :

```sql
BEGIN;
SELECT set_config('app.user_id', $1, true), set_config('app.organization_id', $2, true);
-- … requêtes, avec en plus le filtre company_id de la garde …
COMMIT;
```

- Le troisième argument `true` limite le contexte à la transaction : indispensable avec un pool de connexions.
- Avant un envoi de synchro, verrouiller d'abord le compteur (`SELECT … FROM sync_counters WHERE organization_id = current_org() FOR UPDATE`), pour que deux envois simultanés se suivent au lieu de se bloquer mutuellement. La ligne du compteur est créée avec l'organisation.
- Les rôles, `scope` et `access_grants` sont appliqués par l'API, pas par le RLS. À couvrir par des tests (matrice de `MODULES_V1.md`, module 1).
- Le droit effectif est le plus restrictif du rôle et de l'accès accordé : un `reader` avec un accès `write` reste en lecture.
- Migrations écrites à la main avec Drizzle (`drizzle-kit generate --custom`), car triggers, RLS et droits ne sont pas tous décrits par le schéma TypeScript.

## 8. Contrôles à garder comme tests d'intégration

1. Les 5 migrations passent sur une base vierge.
2. Avec `preveo_app` sans contexte : 0 ligne visible.
3. L'organisation A ne lit ni ne modifie une ligne de B, et ne peut pas insérer dans B.
4. Un constat ne peut pas pointer vers la visite d'une autre entreprise.
5. Un conseiller du SEPP ne peut pas être marqué comme dirigeant le SIPP (`leads_service`).
6. Une signature incomplète est refusée ; l'anonymisation d'une signature passe.
7. Un `DELETE` métier et un `UPDATE` du journal d'audit sont refusés à `preveo_app`.
8. `revision` et `sync_version` augmentent à chaque écriture.
9. Régénérer une échéance déjà créée ne fait pas de doublon.
10. Un lien de partage expiré ou révoqué ne renvoie rien.
11. Une périodicité au-delà de la limite légale est refusée sans motif, acceptée avec.
12. Le tableau global calcule bien : jamais fait, à jour, bientôt, en retard, refusé, périodicité manquante ; la règle propre à un élément prime sur celle du type.
13. Un rapport corrigé remplace l'ancien dans le tableau, l'ancien reste consultable.
14. Réimporter une ligne déjà appliquée ne crée pas de doublon.
15. Le tableau global et la liste des rapports ne montrent rien d'une autre organisation.
16. Un livre hors de I à X est refusé ; un rapport classé dans deux livres sort dans les deux filtres, une seule fois sans filtre.
17. Un secret de code est obligatoire pour activer le TOTP ; les préférences d'un membre d'une autre organisation sont invisibles et refusées.
18. Hiérarchie : boucle refusée, un seul sommet et un seul SIPP par entreprise ; `managed_users` renvoie tous les niveaux en dessous, jamais au-dessus ni à côté.
19. Le logo doit être un média de la même entreprise ; couleur, e-mail et site web mal formés refusés.

## 9. Données d'exemple

Fictives uniquement : « Entreprise Exemple SRL », BCE `0000.000.000`, `@exemple.test`. L'API n'accepte ce BCE qu'en développement et en test.
