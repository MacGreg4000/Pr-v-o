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
