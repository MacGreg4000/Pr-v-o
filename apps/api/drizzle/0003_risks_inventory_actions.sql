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
