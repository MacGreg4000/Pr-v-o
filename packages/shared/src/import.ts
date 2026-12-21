/* Vérification d'un fichier d'import (kit « Import IA »). Pur : utilisé pour l'aperçu et, à l'identique, par le serveur. */
const T = (s: string) => s.split(' ');
const SRC = T('source confiance');
export const IMPORT_COLUMNS = {
  SITES: [...T('ref nom type rue code_postal commune'), ...SRC],
  VISITES: [...T('ref site date type auteur resume'), ...SRC],
  CONSTATS: [...T('ref visite titre description gravite livre reference_legale statut'), ...SRC],
  ACTIONS: [...T('ref titre description constat element site responsable echeance priorite statut preuve'), ...SRC],
  INVENTAIRE: [...T('ref type numero libelle site emplacement marque modele numero_serie date_fabrication mise_en_service peremption etat'), ...SRC],
  PRODUITS: [...T('ref libelle site emplacement fournisseur cas mentions_danger cmr usage quantite_max unite fds_revision fds_recue fds_langue'), ...SRC],
  CONTROLES: [...T('ref element controle date realise_par organisme resultat remarques fichier_rapport'), ...SRC],
  A_TRIER: T('ref question contexte lignes_liees source'),
  NON_LUS: T('fichier raison'),
} as const;
export type ImportSection = keyof typeof IMPORT_COLUMNS;
export const IMPORT_SECTIONS = Object.keys(IMPORT_COLUMNS) as ImportSection[];
const REQUIRED: Record<ImportSection, string[]> = {
  SITES: ['ref', 'nom'], VISITES: ['ref', 'site', 'date'], CONSTATS: ['ref', 'visite', 'titre'], ACTIONS: ['ref', 'titre', 'statut'],
  INVENTAIRE: ['ref', 'type', 'libelle'], PRODUITS: ['ref', 'libelle'], CONTROLES: ['ref', 'element', 'date', 'resultat'],
  A_TRIER: ['ref', 'question'], NON_LUS: ['fichier'],
};
export const IMPORT_INVENTORY_CODES = T('LIFTING LIFTS FALL_PPE PPE LADDERS SCAFFOLDS MACHINES VEHICLES RACKS CPE FIRE ELECTRICAL HVAC_GAS PRESSURE ASBESTOS FIRST_AID TRAINING EMISSIONS FUEL_TANKS OTHER');
/** Valeurs du fichier → valeurs de l'app. L'ordre des clés est celui affiché dans le modèle. */
export const IMPORT_VALUES = {
  siteType: { bureau: 'bureau', entrepot: 'entrepot', atelier: 'atelier', commerce: 'commerce', chantier: 'chantier', autre: 'autre' },
  visitKind: { courante: 'routine', 'enquête annuelle': 'annual_survey', suivi: 'follow_up', 'poste de travail': 'workstation', incident: 'incident', 'visite SEPP': 'sepp_visit' },
  severity: { faible: 'low', moyen: 'medium', 'élevé': 'high', critique: 'critical' },
  findingStatus: { ouvert: 'open', 'levé': 'resolved', 'à trier': 'open' },
  priority: { basse: 'low', moyenne: 'medium', haute: 'high', urgente: 'urgent' },
  actionStatus: { 'à faire': 'open', 'en cours': 'in_progress', fait: 'done', 'à trier': 'open' },
  itemStatus: { 'en service': 'in_service', 'hors service': 'out_of_service', 'retiré': 'retired' },
  performer: { interne: 'internal', SECT: 'sect', 'organisme agréé': 'approved_body', fournisseur: 'supplier', expert: 'expert' },
  result: { ok: 'pass', remarques: 'pass_with_remarks', 'refusé': 'fail' },
  unit: { L: 'L', kg: 'kg', m3: 'm3', 'pièce': 'piece' },
} as const;
const keys = (o: object) => Object.keys(o);
const VALUES: Partial<Record<ImportSection, Record<string, string[]>>> = {
  SITES: { type: keys(IMPORT_VALUES.siteType) },
  VISITES: { type: keys(IMPORT_VALUES.visitKind) },
  CONSTATS: { gravite: keys(IMPORT_VALUES.severity), statut: keys(IMPORT_VALUES.findingStatus) },
  ACTIONS: { priorite: keys(IMPORT_VALUES.priority), statut: keys(IMPORT_VALUES.actionStatus) },
  INVENTAIRE: { type: IMPORT_INVENTORY_CODES, etat: keys(IMPORT_VALUES.itemStatus) },
  PRODUITS: { cmr: ['oui', 'non'], unite: keys(IMPORT_VALUES.unit) },
  CONTROLES: { realise_par: keys(IMPORT_VALUES.performer), resultat: keys(IMPORT_VALUES.result) },
};
export const IMPORT_LINKS: Partial<Record<ImportSection, Record<string, ImportSection[]>>> = {
  VISITES: { site: ['SITES'] }, CONSTATS: { visite: ['VISITES'] },
  ACTIONS: { constat: ['CONSTATS'], element: ['INVENTAIRE', 'PRODUITS'], site: ['SITES'] },
  INVENTAIRE: { site: ['SITES'] }, PRODUITS: { site: ['SITES'] }, CONTROLES: { element: ['INVENTAIRE', 'PRODUITS'] },
};
const DATES = T('date echeance date_fabrication mise_en_service peremption fds_revision fds_recue');
const PAST = T('date date_fabrication fds_revision fds_recue');
/** Aucun dossier médical ni psychosocial individuel : tout indice part dans « À trier ». */
const HEALTH = /(certificat médical|maladie|diagnostic|incapacité de travail|dossier médical|harcèlement|burn-?out|grossesse|enceinte)/iu;

export type ImportStatus = 'ready' | 'to_sort' | 'invalid';
export type ImportRow = { section: ImportSection; line: number; data: Record<string, string>; messages: string[]; status: ImportStatus };
export type ImportCheck = { head: Record<string, string>; errors: string[]; rows: ImportRow[] };

const norm = (s: string) => s.normalize('NFC').trim();
const cells = (line: string) => norm(line).replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/).map((x) => norm(x.replaceAll('\\|', '|')));
const isDate = (s: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
const casOk = (s: string) => {
  if (!/^\d{2,7}-\d{2}-\d$/.test(s)) return false;
  const d = s.replaceAll('-', '');
  return [...d.slice(0, -1)].reverse().reduce((n, x, i) => n + Number(x) * (i + 1), 0) % 10 === Number(d.at(-1));
};

export function checkImport(text: string, today = new Date().toISOString().slice(0, 10)): ImportCheck {
  const errors: string[] = []; // bloquent tout le fichier
  const rows: ImportRow[] = [];
  // Une IA entoure souvent sa réponse d'un bloc de code.
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => !/^\s*```/.test(l));
  const head: Record<string, string> = {};
  const start = lines.findIndex((l) => l.trim() === '---');
  const end = lines.findIndex((l, i) => i > start && l.trim() === '---');
  if (start >= 0 && end > 0) for (const l of lines.slice(start + 1, end)) { const m = /^([a-z_]+):\s*(.*)$/.exec(l); if (m) head[m[1]!] = norm(m[2]!); }
  if (head.preveo_import !== '1') errors.push('En-tête « preveo_import: 1 » absent : ce n\'est pas un fichier d\'import Prévéo.');

  let section: ImportSection | null = null, header: string[] | null = null;
  const seen = new Set<string>();
  lines.forEach((line, i) => {
    const at = `ligne ${i + 1}`;
    const h = /^##\s+(.+?)\s*$/.exec(line);
    if (h) {
      const name = norm(h[1]!);
      header = null; section = null;
      if (!(name in IMPORT_COLUMNS)) errors.push(`${at} : section inconnue « ${name} ».`);
      else if (seen.has(name)) errors.push(`${at} : section « ${name} » en double.`);
      else { seen.add(name); section = name as ImportSection; }
      return;
    }
    if (!section || !line.trim().startsWith('|')) return;
    const c = cells(line);
    const expected = IMPORT_COLUMNS[section] as readonly string[];
    if (!header) {
      header = c;
      if (c.join() !== expected.join()) errors.push(`${at} : colonnes de ${section} modifiées. Attendu : ${expected.join(', ')}.`);
      return;
    }
    if (c.every((x) => /^:?-+:?$/.test(x)) || c.every((x) => !x)) return;
    const row: ImportRow = { section, line: i + 1, data: {}, messages: [], status: 'ready' };
    if (c.length !== expected.length) { row.status = 'invalid'; row.messages.push(`${c.length} cellules au lieu de ${expected.length} (un | non protégé ?)`); }
    expected.forEach((k, j) => { row.data[k] = c[j] ?? ''; });
    rows.push(row);
  });
  for (const s of IMPORT_SECTIONS) if (!seen.has(s)) errors.push(`Section « ${s} » absente.`);

  const byRef = new Map<string, ImportRow>();
  const bad = (r: ImportRow, m: string) => { r.status = 'invalid'; r.messages.push(m); };
  const sort = (r: ImportRow, m: string) => { if (r.status === 'ready') r.status = 'to_sort'; r.messages.push(m); };
  for (const r of rows) {
    const { ref } = r.data;
    if (!ref) continue;
    if (byRef.has(ref)) bad(r, `ref « ${ref} » déjà utilisée ligne ${byRef.get(ref)!.line}`); else byRef.set(ref, r);
  }
  const numbers = new Set<string>();
  for (const r of rows) {
    const { section: s, data: d } = r;
    if (s === 'NON_LUS') continue;
    for (const k of REQUIRED[s]) if (!d[k]) bad(r, `« ${k} » est vide`);
    for (const [k, ok] of Object.entries(VALUES[s] ?? {})) if (d[k] && !ok.includes(d[k])) bad(r, `${k} : valeur « ${d[k]} » non autorisée`);
    for (const k of DATES) if (d[k]) {
      if (!isDate(d[k])) bad(r, `${k} : « ${d[k]} » n'est pas une date AAAA-MM-JJ`);
      else if (PAST.includes(k) && d[k] > today) sort(r, `${k} est dans le futur`);
    }
    for (const [k, to] of Object.entries(IMPORT_LINKS[s] ?? {})) if (d[k] && !to.includes(byRef.get(d[k])?.section as ImportSection)) bad(r, `${k} : « ${d[k]} » n'existe pas dans ${to.join(' ou ')}`);
    if (d.cas && !casOk(d.cas)) sort(r, `numéro CAS « ${d.cas} » incorrect`);
    if (d.mentions_danger && !d.mentions_danger.split(/\s+/).every((x) => /^(EUH|H)\d{3}[A-Za-z]{0,2}$/.test(x))) sort(r, 'mentions_danger : codes H à vérifier');
    if (d.livre && !d.livre.split(/\s+/).every((x) => /^(I|II|III|IV|V|VI|VII|VIII|IX|X)$/.test(x))) sort(r, `livre « ${d.livre} » : attendu I à X`);
    if (d.quantite_max && !/^\d+([.,]\d+)?$/.test(d.quantite_max)) bad(r, 'quantite_max doit être un nombre');
    if (s === 'PRODUITS' && !d.fds_revision) sort(r, 'date de révision de la fiche de sécurité inconnue');
    if (s === 'ACTIONS' && d.statut === 'fait' && !d.preuve) sort(r, 'action « fait » sans preuve');
    // Un contrôle compte pour les échéances : il faut pouvoir retrouver son rapport.
    if (s === 'CONTROLES' && !d.fichier_rapport && !d.source) sort(r, 'rapport de contrôle non cité');
    if (d.statut === 'à trier') sort(r, 'à trier');
    if (s === 'A_TRIER') sort(r, 'question ouverte');
    if (d.confiance === 'à vérifier') sort(r, 'à vérifier dans le document');
    else if ((IMPORT_COLUMNS[s] as readonly string[]).includes('confiance') && d.confiance !== 'sûr') sort(r, 'confiance non indiquée');
    if (!d.source) sort(r, 'source non indiquée');
    if (HEALTH.test(Object.values(d).join(' '))) sort(r, 'contient peut-être une donnée de santé ou psychosociale');
    if (s === 'INVENTAIRE' && d.numero) { const n = `${d.type}/${d.numero}`; if (numbers.has(n)) sort(r, `numéro ${d.numero} déjà présent`); numbers.add(n); }
  }
  // Une ligne liée à une ligne refusée ou à trier ne peut pas être créée seule : elle suit son parent.
  for (let again = true; again;) {
    again = false;
    for (const r of rows) for (const k of Object.keys(IMPORT_LINKS[r.section] ?? {})) {
      const t = byRef.get(r.data[k] ?? '');
      if (t?.status === 'invalid' && r.status !== 'invalid') { bad(r, `${k} : la ligne ${r.data[k]} est refusée`); again = true; }
      else if (t?.status === 'to_sort' && r.status === 'ready') { sort(r, `${k} : la ligne ${r.data[k]} est à trier`); again = true; }
    }
  }
  return { head, errors, rows };
}

/** Résumé pour l'écran : le fichier ne s'importe que s'il n'a ni erreur ni ligne refusée. */
export const importCounts = (c: ImportCheck) => {
  const n = (s: ImportStatus) => c.rows.filter((r) => r.status === s && r.section !== 'NON_LUS').length;
  return { ready: n('ready'), toSort: n('to_sort'), invalid: n('invalid'), unread: c.rows.filter((r) => r.section === 'NON_LUS').length, blocked: c.errors.length > 0 || n('invalid') > 0 };
};
