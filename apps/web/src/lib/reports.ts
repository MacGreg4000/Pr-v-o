import type { ReportDoc } from '@preveo/exports/report';
import { type Action, type ChecklistItem, type Finding, type Inspection, type InspectionLine, type InventoryItem, SEVERITIES, type Visit } from '@preveo/shared';
import type { TFunction } from 'i18next';
import { fileData } from '../data/store.tsx';
import type { SyncEngine } from '../data/sync.ts';
import { identity, logoData, longDate, shortDate, thumbData } from './format.ts';
import type { Company, Me, Site } from '@preveo/shared';

type Ctx = { t: TFunction; engine: SyncEngine; me: Me; company: Company; site: Site | undefined };
const SEVERITY_ORDER = [...SEVERITIES].reverse();

/** Rapport de visite créé sur l'appareil : il doit pouvoir être remis sur place, sans réseau. */
export async function visitReportPdf(c: Ctx, v: { visit: Visit; findings: Finding[]; actions: Action[]; author: string; quality: string; signature: { name: string; role: string; image: Blob | null } | null; version: number }) {
  const { t } = c;
  const photos = async (f: Finding) => {
    const rows = (await c.engine.db.mediaFiles.where('entityId').equals(f.id).toArray()).filter((m) => !m.deletedAt && m.mimeType.startsWith('image/')).slice(0, 6);
    const out: string[] = [];
    for (const m of rows) { const b = await fileData(c.engine, m.id, c.me.organizationId); if (b) out.push(await thumbData(b)); }
    return out;
  };
  const findings = [...v.findings].sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));
  const items = [];
  for (const f of findings) items.push({
    title: f.title, tag: { text: t(`severity.${f.severity}`), tone: f.severity },
    lines: [f.codeBooks.length ? f.codeBooks.map((b) => `${b} ${t(`books.${b}`)}`).join(', ') : t('books.none'), f.legalRefCode ? `${t('report.legal')} ${f.legalRefCode}` : '', f.carriedFromId ? t('finding.carried') : ''].filter(Boolean),
    text: f.description, photos: await photos(f),
  });
  const answers = Object.values(v.visit.checklistAnswers);
  const nok = v.visit.checklistSnapshot.filter((i: ChecklistItem) => v.visit.checklistAnswers[i.key] === 'nok').map((i) => i.label);
  const doc: ReportDoc = {
    identity: identity(c.company, await logoData(c.company, c.me)),
    kicker: `${t(`visits.kinds.${v.visit.visitKind}`)} · ${t('report.version', { n: v.version })}`, title: t('report.pdfTitle'), subtitle: `${c.site?.name ?? ''} · ${longDate(v.visit.visitedAt)}`,
    facts: [[t('report.company'), c.company.name], [t('report.site'), [c.site?.name, c.site?.street, [c.site?.postalCode, c.site?.city].filter(Boolean).join(' ')].filter(Boolean).join(', ')], [t('report.date'), shortDate(v.visit.visitedAt)], [t('report.kind'), t(`visits.kinds.${v.visit.visitKind}`)], [t('report.author'), v.author], [t('report.quality'), v.quality], [t('books.label'), v.visit.codeBooks.join(', ') || t('books.none')]],
    sections: [
      ...(v.visit.summary ? [{ title: t('visits.summary'), intro: v.visit.summary }] : []),
      { title: t('visits.findings'), ...(items.length ? { items } : { intro: t('report.noFinding') }) },
      ...(v.actions.length ? [{ title: t('report.actions'), table: { columns: [t('actions.name'), t('report.who'), t('report.due'), t('actions.priority')], widths: ['*', 90, 60, 55] as ('*' | number)[], rows: v.actions.map((a) => [a.title, a.assigneeName ?? '', shortDate(a.dueDate), t(`priority.${a.priority}`)]) } }] : []),
      ...(answers.length ? [{ title: t('report.checklist'), intro: `${t('report.ok')} : ${answers.filter((a) => a === 'ok').length} · ${t('report.nok')} : ${nok.length} · ${t('report.na')} : ${answers.filter((a) => a === 'na').length}${nok.length ? `\n${nok.map((l) => `– ${l}`).join('\n')}` : ''}` }] : []),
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
  const doc: ReportDoc = {
    identity: identity(c.company, await logoData(c.company, c.me)),
    title: `${t('inventory.pdfTitle')} : ${v.typeLabel}`, subtitle: `${c.site?.name ?? t('inventory.noSite')} · ${longDate(v.inspection.inspectedOn)}`,
    facts: [[t('report.company'), c.company.name], [t('report.site'), c.site?.name ?? t('inventory.noSite')], [t('report.date'), shortDate(v.inspection.inspectedOn)], [t('inventory.by'), t(`inventory.performers.${v.inspection.performedBy}`)], [t('inventory.inspector'), v.inspection.inspectorName ?? v.author], [t('books.label'), v.inspection.codeBooks.join(', ') || t('books.none')]],
    sections: [
      ...(v.inspection.summary ? [{ title: t('visits.summary'), intro: v.inspection.summary }] : []),
      { title: t('inventory.tour'), table: { columns: [t('inventory.number'), t('inventory.label'), t('inventory.location'), t('inventory.result'), t('inventory.remarks')], widths: [50, '*', 80, 75, '*'] as ('*' | number)[],
        rows: v.lines.map((l) => { const i = item(l.itemId); const nok = v.inspection.checklistSnapshot.filter((p) => l.answers[p.key] === 'nok').map((p) => p.label); return [i?.internalNumber ?? '', i?.label ?? '', i?.location ?? '', l.result ? t(`inventory.results.${l.result}`) : '', [l.remarks, ...nok.map((n) => `NOK : ${n}`)].filter(Boolean).join('\n')]; }) } },
      { title: t('inventory.checklistOf'), intro: v.inspection.checklistSnapshot.map((p) => `– ${p.label}`).join('\n') || '–' },
    ],
  };
  const { toReportPdf } = await import('@preveo/exports/report');
  return toReportPdf(doc);
}
