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
