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
