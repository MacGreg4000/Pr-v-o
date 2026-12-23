import type { Photo, ReportDoc, ReportItem, Tone } from '@preveo/exports/report';
import { type Action, type ChecklistItem, type Company, type Finding, type Inspection, type InspectionLine, type InventoryItem, type Me, SEVERITIES, type Site, urgency, type Visit } from '@preveo/shared';
import type { TFunction } from 'i18next';
import { fileData } from '../data/store.tsx';
import type { SyncEngine } from '../data/sync.ts';
import { identity, logoData, longDate, pdfPhoto, shortDate, thumbData, today } from './format.ts';

type Base = { t: TFunction; engine: SyncEngine; me: Me; photoSize?: number };
type Ctx = Base & { company: Company; site: Site | undefined };
const SEVERITY_ORDER = [...SEVERITIES].reverse();
/** Couleurs de l'écran, traduites pour le papier. */
export const PRINT_TONE = { danger: 'critical', warning: 'medium', success: 'good', neutral: 'neutral' } as const satisfies Record<string, Tone>;
export const PRIORITY_TONE = { urgent: 'critical', high: 'high', medium: 'neutral', low: 'neutral' } as const satisfies Record<Action['priority'], Tone>;

/** Beaucoup de photos : chacune est réduite davantage, pour que le PDF reste envoyable (25 Mo au plus) et tienne en mémoire sur un téléphone. */
async function sized<C extends Base>(c: C, ids: string[]): Promise<C> {
  const total = await c.engine.db.mediaFiles.where('entityId').anyOf(ids).count();
  return { ...c, photoSize: total > 120 ? 480 : total > 40 ? 640 : 900 };
}
/** Photos d'une fiche, prises sur l'appareil ou sur le serveur. Celles qui manquent dans le PDF sont annoncées, jamais oubliées en silence. */
async function photosOf({ t, engine, me, photoSize = 900 }: Base, entityId: string, max = 6, proofId?: string | null): Promise<{ photos: Photo[]; note?: string }> {
  const rows = (await engine.db.mediaFiles.where('entityId').equals(entityId).toArray()).filter((m) => !m.deletedAt && m.mimeType.startsWith('image/'))
    .sort((a, b) => Number(b.id === proofId) - Number(a.id === proofId));
  const read = await Promise.all(rows.slice(0, max).map(async (m) => {
    const blob = await fileData(engine, m.id, me.organizationId), photo = blob && await pdfPhoto(blob, photoSize);
    return photo && (m.id === proofId ? { ...photo, caption: t('exports.proof') } : photo);
  }));
  const photos = read.filter((p) => p !== null), missing = rows.length - photos.length;
  return { photos, ...(missing ? { note: t('exports.morePhotos', { count: missing }) } : {}) };
}
const isOpen = (a: Action) => a.status === 'open' || a.status === 'in_progress';
export const actionState = (t: TFunction, a: Action): { text: string; tone: Tone } => (isOpen(a) && urgency(a.dueDate, today()) === 'late' ? { text: t('actions.late'), tone: 'critical' }
  : { text: t(`actions.status.${a.status}`), tone: ({ open: 'neutral', in_progress: 'medium', done: 'good', cancelled: 'neutral' } as const)[a.status] });

/** Une fiche par action, avec ses photos. */
export async function actionItems(c: Base, list: Action[], who: (a: Action) => string, siteName: (id: string | null) => string | null | undefined): Promise<ReportItem[]> {
  const { t } = c, out: ReportItem[] = [], ctx = c.photoSize ? c : await sized(c, list.map((a) => a.id));
  for (const a of list) out.push({
    title: a.title, tag: actionState(t, a), text: [a.description, a.closureNote && `${t('actions.note')} : ${a.closureNote}`].filter(Boolean).join('\n') || null,
    facts: [[t('actions.site'), siteName(a.siteId) ?? ''], [t('actions.assignee'), who(a)], [t('actions.due'), a.dueDate ? shortDate(a.dueDate) : t('actions.noDate')], [t('actions.priority'), { text: t(`priority.${a.priority}`), tone: PRIORITY_TONE[a.priority] }], [t('books.label'), a.codeBooks.join(', ')]],
    ...await photosOf(ctx, a.id, 6, a.proofMediaId),
  });
  return out;
}
/** Une seule action, à remettre à la personne qui s'en charge. */
export async function actionPdf(c: Base & { company: Company }, a: Action, who: (a: Action) => string, siteName: (id: string | null) => string | null | undefined): Promise<Blob> {
  const { t } = c, [item] = await actionItems(c, [a], who, siteName);
  const { toReportPdf } = await import('@preveo/exports/report');
  return toReportPdf({
    identity: identity(c.company, await logoData(c.company, c.me)), kicker: t('actions.name'), title: a.title, subtitle: [siteName(a.siteId), longDate(today())].filter(Boolean).join(' · '),
    facts: [[t('report.company'), c.company.name], [t('exports.by'), c.me.user.fullName]], sections: [{ title: t('exports.details'), items: [item!] }],
  });
}
/** Les éléments d'inventaire qui ont des photos. */
export async function itemPhotos(c: Base, list: InventoryItem[], siteName: (id: string | null) => string | null | undefined): Promise<ReportItem[]> {
  const { t } = c, out: ReportItem[] = [], ctx = await sized(c, list.map((i) => i.id));
  for (const i of list) {
    const p = await photosOf(ctx, i.id, 3);
    if (p.photos.length || p.note) out.push({ title: i.label, facts: [[t('inventory.number'), i.internalNumber ?? ''], [t('inventory.site'), siteName(i.siteId) ?? ''], [t('inventory.location'), i.location ?? '']], ...p });
  }
  return out;
}

/** Rapport de visite créé sur l'appareil : il doit pouvoir être remis sur place, sans réseau. */
export async function visitReportPdf(base: Ctx, v: { visit: Visit; findings: Finding[]; actions: Action[]; who: (a: Action) => string; author: string; quality: string; signature: { name: string; role: string; image: Blob | null } | null; version: number }) {
  const { t } = base, c = await sized(base, [...v.findings, ...v.actions].map((x) => x.id));
  const findings = [...v.findings].sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));
  const items: ReportItem[] = [];
  for (const f of findings) items.push({
    title: f.title, tag: { text: t(`severity.${f.severity}`), tone: f.severity }, text: f.description,
    facts: [[t('books.label'), f.codeBooks.length ? f.codeBooks.map((b) => `${b} ${t(`books.${b}`)}`).join(', ') : t('books.none')], [t('report.legal'), f.legalRefCode ?? ''], [t('report.followUp'), f.carriedFromId ? t('finding.carried') : '']],
    ...await photosOf(c, f.id, 12),
  });
  // Les photos prises sur une action comptent autant que celles d'un constat.
  const actions = (await actionItems(c, v.actions, v.who, () => null)).filter((a) => a.photos?.length || a.note);
  const answers = Object.values(v.visit.checklistAnswers), count = (x: string) => answers.filter((a) => a === x).length;
  const nok = v.visit.checklistSnapshot.filter((i: ChecklistItem) => v.visit.checklistAnswers[i.key] === 'nok');
  const doc: ReportDoc = {
    identity: identity(c.company, await logoData(c.company, c.me)),
    kicker: `${t(`visits.kinds.${v.visit.visitKind}`)} · ${t('report.version', { n: v.version })}`, title: t('report.pdfTitle'), subtitle: `${c.site?.name ?? ''} · ${longDate(v.visit.visitedAt)}`,
    facts: [[t('report.company'), c.company.name], [t('report.site'), [c.site?.name, c.site?.street, [c.site?.postalCode, c.site?.city].filter(Boolean).join(' ')].filter(Boolean).join(', ')], [t('report.author'), v.author], [t('report.quality'), v.quality], [t('report.date'), shortDate(v.visit.visitedAt)], [t('books.label'), v.visit.codeBooks.join(', ') || t('books.none')]],
    sections: [
      ...(v.visit.summary || findings.length ? [{ title: t('visits.summary'), ...(v.visit.summary ? { intro: v.visit.summary } : {}), stats: SEVERITY_ORDER.map((s) => ({ label: t(`severity.${s}`), count: findings.filter((f) => f.severity === s).length, tone: s })) }] : []),
      { title: t('visits.findings'), count: items.length, ...(items.length ? { items } : { intro: t('report.noFinding') }) },
      ...(v.actions.length ? [{ title: t('report.actions'), count: v.actions.length, items: actions, table: { columns: [t('actions.name'), t('report.who'), t('report.due'), t('actions.priority')], widths: ['*', 100, 62, 62] as ('*' | number)[], rows: v.actions.map((a) => [a.title, v.who(a), shortDate(a.dueDate), { text: t(`priority.${a.priority}`), tone: PRIORITY_TONE[a.priority] }]) } }] : []),
      ...(answers.length ? [{ title: t('report.checklist'), count: answers.length, stats: [{ label: t('report.ok'), count: count('ok'), tone: 'good' as const }, { label: t('report.nok'), count: nok.length, tone: 'critical' as const }, { label: t('report.na'), count: count('na'), tone: 'neutral' as const }], bullets: nok.map((i) => ({ text: i.label, tone: 'critical' as const })) }] : []),
    ],
    signature: v.signature ? { label: t('report.signLabel'), name: v.signature.name, role: v.signature.role || null, date: shortDate(new Date().toISOString()), image: v.signature.image ? await thumbData(v.signature.image) : null } : null,
  };
  const { toReportPdf } = await import('@preveo/exports/report');
  return toReportPdf(doc);
}

/** Rapport d'une tournée de contrôle : un seul PDF pour tous les éléments vus. */
export async function inspectionPdf(c: Ctx, v: { inspection: Inspection; typeLabel: string; lines: InspectionLine[]; items: InventoryItem[]; author: string }) {
  const { t } = c;
  const item = (id: string) => v.items.find((i) => i.id === id);
  const TONE = { pass: 'good', pass_with_remarks: 'medium', fail: 'critical' } as const;
  const photos = await itemPhotos(c, v.lines.map((l) => item(l.itemId)).filter((i) => i !== undefined), () => null);
  const doc: ReportDoc = {
    identity: identity(c.company, await logoData(c.company, c.me)),
    kicker: t('inventory.pdfTitle'), title: v.typeLabel, subtitle: `${c.site?.name ?? t('inventory.noSite')} · ${longDate(v.inspection.inspectedOn)}`,
    facts: [[t('report.company'), c.company.name], [t('report.site'), c.site?.name ?? t('inventory.noSite')], [t('inventory.by'), t(`inventory.performers.${v.inspection.performedBy}`)], [t('inventory.inspector'), v.inspection.inspectorName ?? v.author], [t('report.date'), shortDate(v.inspection.inspectedOn)], [t('books.label'), v.inspection.codeBooks.join(', ') || t('books.none')]],
    sections: [
      { title: t('inventory.tour'), count: v.lines.length, ...(v.inspection.summary ? { intro: v.inspection.summary } : {}),
        stats: (['fail', 'pass_with_remarks', 'pass'] as const).map((r) => ({ label: t(`inventory.results.${r}`), count: v.lines.filter((l) => l.result === r).length, tone: TONE[r] })),
        table: { columns: [t('inventory.label'), t('inventory.number'), t('inventory.location'), t('inventory.result'), t('inventory.remarks')], widths: ['*', 50, 75, 78, '*'] as ('*' | number)[],
          rows: v.lines.map((l) => { const i = item(l.itemId); const nok = v.inspection.checklistSnapshot.filter((p) => l.answers[p.key] === 'nok').map((p) => p.label); return [i?.label ?? '', i?.internalNumber ?? '', i?.location ?? '', l.result ? { text: t(`inventory.results.${l.result}`), tone: TONE[l.result] } : '', [l.remarks, ...nok.map((n) => `NOK : ${n}`)].filter(Boolean).join('\n')]; }) } },
      ...(photos.length ? [{ title: t('exports.photos'), count: photos.length, items: photos }] : []),
      ...(v.inspection.checklistSnapshot.length ? [{ title: t('inventory.checklistOf'), bullets: v.inspection.checklistSnapshot.map((p) => ({ text: p.label, tone: 'neutral' as const })) }] : []),
    ],
  };
  const { toReportPdf } = await import('@preveo/exports/report');
  return toReportPdf(doc);
}
