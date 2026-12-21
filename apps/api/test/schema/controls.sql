\set ON_ERROR_STOP on
INSERT INTO users(id,email,password_hash) VALUES ('00000000-0000-4000-8000-0000000000a1','a@exemple.test','x'),('00000000-0000-4000-8000-0000000000b1','b@exemple.test','x');
CREATE FUNCTION pg_temp.fails(q text, label text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN EXECUTE q; RETURN 'ECHEC (accepté) : '||label;
EXCEPTION WHEN others THEN RETURN 'ok refusé : '||label||' ['||SQLSTATE||']'; END $$;
SET ROLE preveo_app;
SELECT set_config('app.user_id','00000000-0000-4000-8000-0000000000a1',false), set_config('app.organization_id','10000000-0000-4000-8000-00000000000a',false);
INSERT INTO organizations(id,name) VALUES ('10000000-0000-4000-8000-00000000000a','A');
INSERT INTO sync_counters VALUES ('10000000-0000-4000-8000-00000000000a',0);
INSERT INTO organization_members(organization_id,user_id,role) VALUES ('10000000-0000-4000-8000-00000000000a','00000000-0000-4000-8000-0000000000a1','admin');
INSERT INTO companies(id,organization_id,name,bce_number) VALUES ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-00000000000a','E1','0000.000.000'),('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-00000000000a','E2',NULL);
INSERT INTO sites(id,organization_id,company_id,name) VALUES ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','S1');
INSERT INTO access_grants(organization_id,user_id,company_id,permission) VALUES ('10000000-0000-4000-8000-00000000000a','00000000-0000-4000-8000-0000000000a1','20000000-0000-4000-8000-000000000001','read');
INSERT INTO access_grants(organization_id,user_id,company_id,site_id,permission) VALUES ('10000000-0000-4000-8000-00000000000a','00000000-0000-4000-8000-0000000000a1','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','write');
SELECT pg_temp.fails($$INSERT INTO access_grants(organization_id,user_id,company_id,permission) VALUES ('10000000-0000-4000-8000-00000000000a','00000000-0000-4000-8000-0000000000a1','20000000-0000-4000-8000-000000000001','write')$$,'accès en double');
SELECT pg_temp.fails($$INSERT INTO access_grants(organization_id,user_id,company_id,site_id) VALUES ('10000000-0000-4000-8000-00000000000a','00000000-0000-4000-8000-0000000000a1','20000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000001')$$,'accès à un site d''une autre entité');
INSERT INTO visits(id,organization_id,company_id,site_id,inspector_user_id) VALUES ('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-0000000000a1');
SELECT pg_temp.fails($$INSERT INTO findings(organization_id,company_id,visit_id,title) VALUES ('10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000001','x')$$,'constat vers visite autre entreprise');
SELECT pg_temp.fails($$INSERT INTO prevention_advisers(organization_id,company_id,full_name,capacity,leads_service) VALUES ('10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','X','sepp',true)$$,'SEPP dirige SIPP');
INSERT INTO media_files(id,organization_id,company_id,entity_type,entity_id,mime_type) VALUES ('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','report','40000000-0000-4000-8000-000000000001','application/pdf'),('50000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','signature','40000000-0000-4000-8000-000000000001','image/png');
SELECT pg_temp.fails($$INSERT INTO visit_reports(organization_id,company_id,visit_id,version,pdf_media_id,issued_at,signed_at,signature_media_id) VALUES ('10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001',1,'50000000-0000-4000-8000-000000000001',now(),now(),'50000000-0000-4000-8000-000000000002')$$,'signature sans nom');
INSERT INTO visit_reports(organization_id,company_id,visit_id,version,pdf_media_id,issued_at,signed_at,signature_media_id,signed_by_name) VALUES ('10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001',1,'50000000-0000-4000-8000-000000000001',now(),now(),'50000000-0000-4000-8000-000000000002','Nom Fictif');
UPDATE visit_reports SET signed_by_name=NULL, signature_media_id=NULL, anonymized_at=now();
SELECT 'ok anonymisation' ;
SELECT pg_temp.fails('DELETE FROM visits','DELETE métier');
INSERT INTO audit_logs(organization_id,action,entity_type) VALUES ('10000000-0000-4000-8000-00000000000a','read','visit');
SELECT pg_temp.fails($$UPDATE audit_logs SET action='read'$$,'UPDATE audit');
UPDATE sites SET name='S1b';
SELECT 'revision=2 attendu', revision, sync_version, (SELECT last_version FROM sync_counters) FROM sites;
INSERT INTO legal_deadlines(organization_id,company_id,deadline_type,period_key,due_date) VALUES ('10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','ANNUAL_WORKPLACE_SURVEY','2027','2027-12-31');
SELECT pg_temp.fails($$INSERT INTO legal_deadlines(organization_id,company_id,deadline_type,period_key,due_date) VALUES ('10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','ANNUAL_WORKPLACE_SURVEY','2027','2027-12-31')$$,'échéance en double');
INSERT INTO risk_assessments(id,organization_id,company_id,level,subject,assessed_on,author_name) VALUES ('60000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','organization','x','2026-12-21','x');
INSERT INTO risks(organization_id,company_id,assessment_id,wellbeing_domain,hazard,risk_description,probability,exposure,severity,priority) VALUES ('10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','safety','x','y',3,6,7,'medium');
SELECT 'score=126 attendu', score FROM risks;
INSERT INTO prevention_plans(organization_id,company_id,plan_type,start_year,end_year) VALUES ('10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','PGP',2027,2031);
SELECT pg_temp.fails($$INSERT INTO prevention_plans(organization_id,company_id,plan_type,start_year,end_year) VALUES ('10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','PGP',2028,2031)$$,'PGP de 4 ans');
INSERT INTO share_links(organization_id,company_id,resource_type,resource_id,permission,token_hash,created_by,expires_at,revoked_at) VALUES
('10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','action',gen_random_uuid(),'view','valide','00000000-0000-4000-8000-0000000000a1',now()+interval '1 day',NULL),
('10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','action',gen_random_uuid(),'view','revoque','00000000-0000-4000-8000-0000000000a1',now()+interval '1 day',now());
-- organisation B
SELECT set_config('app.user_id','00000000-0000-4000-8000-0000000000b1',false), set_config('app.organization_id','10000000-0000-4000-8000-00000000000b',false);
INSERT INTO organizations(id,name) VALUES ('10000000-0000-4000-8000-00000000000b','B');
INSERT INTO companies(organization_id,name) VALUES ('10000000-0000-4000-8000-00000000000b','EB');
SELECT 'B voit (1,1,0) attendu', (SELECT count(*) FROM organizations),(SELECT count(*) FROM companies),(SELECT count(*) FROM visits);
WITH u AS (UPDATE sites SET name='pirate' RETURNING 1) SELECT 'B modifie 0 attendu', count(*) FROM u;
SELECT pg_temp.fails($$INSERT INTO companies(organization_id,name) VALUES ('10000000-0000-4000-8000-00000000000a','x')$$,'B insère dans A');
SELECT set_config('app.organization_id','',false), set_config('app.user_id','',false);
SELECT 'sans contexte (0,0,0) attendu', (SELECT count(*) FROM organizations),(SELECT count(*) FROM companies),(SELECT count(*) FROM share_links);
SELECT 'liens valide=1 revoque=0 attendu', (SELECT count(*) FROM resolve_share_link('valide')),(SELECT count(*) FROM resolve_share_link('revoque'));
RESET ROLE;
SELECT 'tables', count(*) FROM pg_tables WHERE schemaname='public';
\set O '10000000-0000-4000-8000-00000000000a'
SET ROLE preveo_app;
SELECT set_config('app.user_id','00000000-0000-4000-8000-0000000000a1',false), set_config('app.organization_id','10000000-0000-4000-8000-00000000000a',false);
\set C '20000000-0000-4000-8000-000000000001'
INSERT INTO inventory_types(id,organization_id,company_id,code,label,is_enabled) VALUES ('70000000-0000-4000-8000-000000000001',:'O',:'C','LADDERS','Échelles',true),('70000000-0000-4000-8000-000000000002',:'O',:'C','OFF','Désactivé',false);
INSERT INTO inventory_items(id,organization_id,company_id,type_id,internal_number,label) SELECT ('71000000-0000-4000-8000-00000000000'||n)::uuid,:'O',:'C','70000000-0000-4000-8000-000000000001','E'||n,'Échelle '||n FROM generate_series(1,7) n;
INSERT INTO inventory_items(organization_id,company_id,type_id,label) VALUES (:'O',:'C','70000000-0000-4000-8000-000000000002','caché');
SELECT pg_temp.fails($$INSERT INTO inventory_items(organization_id,company_id,type_id,internal_number,label) VALUES ('10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001','E1','dup')$$,'numéro interne en double');
INSERT INTO control_schedules(organization_id,company_id,type_id,control_code,label,performed_by,periodicity_months,basis,legal_max_months) VALUES (:'O',:'C','70000000-0000-4000-8000-000000000001','PERIODIC','Contrôle','internal',12,'company',12);
SELECT pg_temp.fails($$UPDATE control_schedules SET periodicity_months=24$$,'au-delà du légal sans motif');
UPDATE control_schedules SET periodicity_months=24, override_reason='avis organisme'; UPDATE control_schedules SET periodicity_months=12;
INSERT INTO control_schedules(organization_id,company_id,type_id,item_id,control_code,label,performed_by,periodicity_months,basis) VALUES (:'O',:'C','70000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000006','PERIODIC','Perso','internal',NULL,'company'),(:'O',:'C','70000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000007','PERIODIC','Perso','internal',3,'company');
SELECT pg_temp.fails($$INSERT INTO inspections(organization_id,company_id,type_id,control_code,inspected_on,performed_by,status,issued_at) VALUES ('10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001','PERIODIC',current_date,'internal','issued',now())$$,'rapport émis sans PDF');
INSERT INTO inspections(id,organization_id,company_id,type_id,control_code,inspected_on,performed_by,status,origin,issued_at) VALUES
('72000000-0000-4000-8000-000000000001',:'O',:'C','70000000-0000-4000-8000-000000000001','PERIODIC',(current_date-interval '4 months')::date,'internal','issued','import',now()),
('72000000-0000-4000-8000-000000000002',:'O',:'C','70000000-0000-4000-8000-000000000001','PERIODIC',(current_date-interval '2 years')::date,'internal','issued','import',now()),
('72000000-0000-4000-8000-000000000003',:'O',:'C','70000000-0000-4000-8000-000000000001','PERIODIC',(current_date-interval '12 months'+interval '10 days')::date,'internal','issued','import',now());
INSERT INTO inspection_lines(organization_id,company_id,inspection_id,item_id,result) VALUES
(:'O',:'C','72000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000002','pass'),
(:'O',:'C','72000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000003','fail'),
(:'O',:'C','72000000-0000-4000-8000-000000000002','71000000-0000-4000-8000-000000000004','pass'),
(:'O',:'C','72000000-0000-4000-8000-000000000003','71000000-0000-4000-8000-000000000005','pass'),
(:'O',:'C','72000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000007','pass');
SELECT 'attendu never,up,failed,overdue,soon,missing,overdue', string_agg(internal_number||'='||state,', ' ORDER BY internal_number), count(*) FROM inventory_overview;
INSERT INTO inspections(id,organization_id,company_id,type_id,control_code,inspected_on,performed_by,status,origin,issued_at,supersedes_id) VALUES ('72000000-0000-4000-8000-000000000004',:'O',:'C','70000000-0000-4000-8000-000000000001','PERIODIC',(current_date-interval '4 months')::date,'internal','issued','import',now(),'72000000-0000-4000-8000-000000000001');
INSERT INTO inspection_lines(organization_id,company_id,inspection_id,item_id,result) VALUES (:'O',:'C','72000000-0000-4000-8000-000000000004','71000000-0000-4000-8000-000000000003','pass');
SELECT 'E3 corrigé = up_to_date attendu', state FROM inventory_overview WHERE internal_number='E3';
SELECT pg_temp.fails($$INSERT INTO deadline_settings(organization_id,company_id,deadline_type,is_enabled) VALUES ('10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','PAA_SUBMISSION',false)$$,'échéance légale désactivée sans motif');
SELECT pg_temp.fails($$INSERT INTO legal_deadlines(organization_id,company_id,deadline_type,period_key,due_date) VALUES ('10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','PERIODIC_CONTROL','2027','2027-12-31')$$,'contrôle périodique sans élément');
INSERT INTO import_batches(id,organization_id,company_id,file_name,file_sha256,format_version,created_by) VALUES ('73000000-0000-4000-8000-000000000001',:'O',:'C','a.md',repeat('a',64),1,'00000000-0000-4000-8000-0000000000a1'),('73000000-0000-4000-8000-000000000002',:'O',:'C','b.md',repeat('b',64),1,'00000000-0000-4000-8000-0000000000a1');
INSERT INTO import_rows(organization_id,company_id,batch_id,entity_type,external_ref,payload,status,target_id) VALUES (:'O',:'C','73000000-0000-4000-8000-000000000001','action','ACT-1','{}','applied',gen_random_uuid());
SELECT pg_temp.fails($$INSERT INTO import_rows(organization_id,company_id,batch_id,entity_type,external_ref,payload,status,target_id) VALUES ('10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','73000000-0000-4000-8000-000000000002','action','ACT-1','{}','applied',gen_random_uuid())$$,'import en double');
SELECT pg_temp.fails($$UPDATE visits SET code_books='{XI}'$$,'livre XI');
SELECT pg_temp.fails($$UPDATE visits SET code_books=ARRAY[NULL]::text[]$$,'livre NULL');
UPDATE visits SET code_books='{III,VIII}'; UPDATE inspections SET code_books='{IV}'; UPDATE inventory_types SET code_books='{IV}'; UPDATE inventory_items SET code_books='{IX}' WHERE internal_number='E1';
SELECT 'rapports III=1 VIII=1 III|VIII=1 IV=4 tous=5 attendu', (SELECT count(*) FROM report_index WHERE code_books && '{III}'),(SELECT count(*) FROM report_index WHERE code_books && '{VIII}'),(SELECT count(*) FROM report_index WHERE code_books && '{III,VIII}'),(SELECT count(*) FROM report_index WHERE code_books && '{IV}'),(SELECT count(*) FROM report_index);
SELECT 'inventaire IV=6 IX=1 attendu', (SELECT count(*) FROM inventory_overview WHERE code_books && '{IV}'),(SELECT count(*) FROM inventory_overview WHERE code_books && '{IX}');
SELECT set_config('app.organization_id','10000000-0000-4000-8000-00000000000b',false);
SELECT 'B voit 0 rapport attendu', count(*) FROM report_index;
SELECT 'B voit 0 dans le tableau global', count(*) FROM inventory_overview;
SELECT set_config('app.user_id','00000000-0000-4000-8000-0000000000a1',false), set_config('app.organization_id','10000000-0000-4000-8000-00000000000a',false);
SELECT pg_temp.fails($$UPDATE users SET totp_enabled_at=now()$$,'TOTP sans secret');
INSERT INTO dashboard_preferences VALUES ('10000000-0000-4000-8000-00000000000a','00000000-0000-4000-8000-0000000000a1','[]');
SELECT set_config('app.organization_id','10000000-0000-4000-8000-00000000000b',false);
SELECT 'prefs vues par B 0 attendu',count(*) FROM dashboard_preferences;
SELECT pg_temp.fails($$INSERT INTO dashboard_preferences VALUES ('10000000-0000-4000-8000-00000000000a','00000000-0000-4000-8000-0000000000a1','[]')$$,'prefs dans une autre organisation');
SELECT set_config('app.user_id','00000000-0000-4000-8000-0000000000a1',false), set_config('app.organization_id','10000000-0000-4000-8000-00000000000a',false);
RESET ROLE;
INSERT INTO users(id,email,password_hash) SELECT ('00000000-0000-4000-8000-0000000000c'||n)::uuid,'h'||n||'@exemple.test','x' FROM generate_series(1,5) n;
INSERT INTO organization_members(organization_id,user_id) SELECT '10000000-0000-4000-8000-00000000000a',('00000000-0000-4000-8000-0000000000c'||n)::uuid FROM generate_series(1,5) n;
SET ROLE preveo_app;
-- direction c1 > production c2 > equipe c3 (membre c4) ; logistique c5
INSERT INTO org_units(id,organization_id,company_id,parent_id,name,kind,manager_user_id) VALUES
('74000000-0000-4000-8000-000000000001',:'O',:'C',NULL,'Direction','management','00000000-0000-4000-8000-0000000000c1'),
('74000000-0000-4000-8000-000000000002',:'O',:'C','74000000-0000-4000-8000-000000000001','Production','department','00000000-0000-4000-8000-0000000000c2'),
('74000000-0000-4000-8000-000000000003',:'O',:'C','74000000-0000-4000-8000-000000000002','Découpe','team','00000000-0000-4000-8000-0000000000c3'),
('74000000-0000-4000-8000-000000000004',:'O',:'C','74000000-0000-4000-8000-000000000001','Logistique','department','00000000-0000-4000-8000-0000000000c5'),
('74000000-0000-4000-8000-000000000005',:'O',:'C','74000000-0000-4000-8000-000000000001','SIPP','sipp',NULL);
INSERT INTO org_unit_members(organization_id,company_id,unit_id,user_id) VALUES (:'O',:'C','74000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-0000000000c4');
SELECT 'sous c1=c2,c3,c4,c5 attendu', string_agg(right(user_id::text,2),',' ORDER BY user_id) FROM managed_users(:'C','00000000-0000-4000-8000-0000000000c1');
SELECT 'sous c2=c3,c4 attendu', string_agg(right(user_id::text,2),',' ORDER BY user_id) FROM managed_users(:'C','00000000-0000-4000-8000-0000000000c2');
SELECT 'sous c5=0 attendu', count(*) FROM managed_users(:'C','00000000-0000-4000-8000-0000000000c5');
SELECT pg_temp.fails($$UPDATE org_units SET parent_id='74000000-0000-4000-8000-000000000003' WHERE id='74000000-0000-4000-8000-000000000002'$$,'hiérarchie en boucle');
SELECT pg_temp.fails($$UPDATE org_units SET parent_id=id WHERE id='74000000-0000-4000-8000-000000000002'$$,'hiérarchie sur soi-même');
SELECT pg_temp.fails($$INSERT INTO org_units(organization_id,company_id,name) VALUES ('10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','2e sommet')$$,'hiérarchie second sommet');
SELECT pg_temp.fails($$INSERT INTO org_units(organization_id,company_id,parent_id,name,kind) VALUES ('10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','74000000-0000-4000-8000-000000000001','x','sipp')$$,'hiérarchie second SIPP');
UPDATE org_units SET parent_id='74000000-0000-4000-8000-000000000004' WHERE id='74000000-0000-4000-8000-000000000003';
SELECT 'après déplacement sous c5=c3,c4 attendu', string_agg(right(user_id::text,2),',' ORDER BY user_id) FROM managed_users(:'C','00000000-0000-4000-8000-0000000000c5');
SELECT pg_temp.fails($$UPDATE companies SET logo_media_id=gen_random_uuid() WHERE id='20000000-0000-4000-8000-000000000001'$$,'identité logo inconnu');
SELECT pg_temp.fails($$UPDATE companies SET brand_color='red' WHERE id='20000000-0000-4000-8000-000000000001'$$,'identité couleur');
SELECT pg_temp.fails($$UPDATE companies SET website='javascript:alert(1)' WHERE id='20000000-0000-4000-8000-000000000001'$$,'identité site web');
UPDATE companies SET email='info@exemple.test',website='https://exemple.test',brand_color='#0a5db8' WHERE id='20000000-0000-4000-8000-000000000001';
SELECT set_config('app.organization_id','10000000-0000-4000-8000-00000000000b',false);
SELECT 'B hiérarchie 0 attendu', count(*) FROM org_units;
-- lien expiré
SELECT set_config('app.organization_id','10000000-0000-4000-8000-00000000000a',false);
INSERT INTO share_links(organization_id,company_id,resource_type,resource_id,permission,token_hash,created_by,created_at,expires_at) VALUES
('10000000-0000-4000-8000-00000000000a','20000000-0000-4000-8000-000000000001','action',gen_random_uuid(),'view','expire','00000000-0000-4000-8000-0000000000a1',now()-interval '2 days',now()-interval '1 day');
SELECT 'lien expiré=0 attendu', count(*) FROM resolve_share_link('expire');
SELECT 'vues', count(*) FROM pg_views WHERE schemaname='public';
