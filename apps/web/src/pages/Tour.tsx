import { type InspectionLine, RESULTS } from '@preveo/shared';
import { Badge, Button, Empty, Icon, Notice, PageHead, Panel, TextField } from '@preveo/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { useCached, useEngine, useRow, useRows, useWrite } from '../data/store.tsx';
import { isEditor, useSites } from '../lib/access.ts';
import { saveBlob, shortDate } from '../lib/format.ts';
import { inspectionPdf } from '../lib/reports.ts';
import { useReady, useSession } from '../lib/session.tsx';
import { Segmented } from '../lib/widgets.tsx';
import { ActionDialog } from './Actions.tsx';

export default function Tour() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { me } = useReady();
  const { notify } = useSession();
  const inspection = useRow('inspections', id);
  const lines = useRows('inspectionLines');
  const items = useRows('inventoryItems');
  const types = useRows('inventoryTypes');
  const company = useCached('company');
  const site = useSites();
  const engine = useEngine();
  const write = useWrite();
  const navigate = useNavigate();
  const [external, setExternal] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [actionFor, setActionFor] = useState<string | null>(null);
  if (inspection === undefined || !lines || !items || !types) return <p className="muted">{t('common.loading')}</p>;
  if (!inspection) return <Empty>{t('errors.not_found')}</Empty>;
  const type = types.find((x) => x.id === inspection.typeId);
  const mine = lines.filter((l) => l.inspectionId === inspection.id);
  const item = (itemId: string) => items.find((i) => i.id === itemId);
  const editable = inspection.status === 'draft' && isEditor(me.role) && site.byId(inspection.siteId)?.canWrite !== false;
  const done = mine.filter((l) => l.result).length;
  const checklist = inspection.checklistSnapshot;
  const allOk = (l: InspectionLine) => write.update('inspectionLines', l.id, { answers: Object.fromEntries(checklist.map((p) => [p.key, 'ok'])), result: 'pass', remarks: l.remarks });
  const issue = async () => {
    setError('');
    if (mine.some((l) => !l.result)) { setError(t('errors.incomplete_inspection')); return; }
    if (mine.some((l) => Object.values(l.answers).includes('nok') && !l.remarks)) { setError(t('inventory.remarkRequired')); return; }
    if (!company) return;
    setBusy(true);
    try {
      const pdf = external ?? await inspectionPdf({ t, engine, me, company, site: site.byId(inspection.siteId) }, { inspection, typeLabel: type?.label ?? '', lines: mine, items, author: me.user.fullName });
      const fileId = crypto.randomUUID();
      await engine.addFile({ id: fileId, entityType: 'inspection', entityId: inspection.id, blob: pdf, caption: null }, { entityType: 'inspection', mimeType: 'application/pdf' });
      await write.update('inspections', inspection.id, { status: 'issued', reportMediaId: fileId, origin: external ? 'external_report' : 'app', inspectorName: inspection.inspectorName ?? me.user.fullName });
      if (!external) saveBlob(pdf, `controle-${type?.code.toLowerCase() ?? ''}-${inspection.inspectedOn}.pdf`);
      notify(t('common.saved'));
      navigate(`/inventaires/${inspection.typeId}`);
    } catch (e) { console.warn(e); setError(t('report.failed')); } finally { setBusy(false); }
  };
  return (
    <>
      <Link to={`/inventaires/${inspection.typeId}`} className="back"><Icon name="back" size={18} />{type?.label}</Link>
      <PageHead title={t('inventory.tour')} sub={`${type?.label ?? ''} · ${site.name(inspection.siteId) ?? t('inventory.noSite')} · ${shortDate(inspection.inspectedOn)} · ${t(`inventory.performers.${inspection.performedBy}`)}`}>
        <Badge tone={editable ? 'warning' : 'success'}>{t('inventory.tourDone', { done, total: mine.length })}</Badge>
      </PageHead>
      <div className="progress"><span style={{ width: `${mine.length ? (done / mine.length) * 100 : 0}%` }} /></div>
      {mine.map((l) => {
        const i = item(l.itemId);
        const nok = Object.values(l.answers).includes('nok');
        return (
          <Panel key={l.id} title={[i?.internalNumber, i?.label].filter(Boolean).join(' · ')} sub={i?.location ?? undefined} action={editable ? <Button variant={l.result === 'pass' && !nok ? 'primary' : 'secondary'} icon="check" onClick={() => void allOk(l)}>{t('inventory.allOk')}</Button> : l.result && <Badge tone={l.result === 'fail' ? 'danger' : 'success'}>{t(`inventory.results.${l.result}`)}</Badge>}>
            {editable && <>
              <details open={nok || l.result === 'fail'}>
                <summary>{t('inventory.checklistOf')}</summary>
                <ul className="checklist">{checklist.map((p) => (
                  <li key={p.key} data-answer={l.answers[p.key] ?? ''}><span className="grow"><strong>{p.label}</strong></span>
                    <Segmented label={p.label} value={l.answers[p.key] ?? null} onChange={(a) => void write.update('inspectionLines', l.id, { answers: { ...l.answers, [p.key]: a }, ...(a === 'nok' && l.result === 'pass' ? { result: 'pass_with_remarks' } : {}) })} options={(['ok', 'nok', 'na'] as const).map((a) => [a, t(`answers.${a}`)] as const)} /></li>
                ))}</ul>
              </details>
              <Segmented label={t('inventory.result')} value={l.result} onChange={(r) => void write.update('inspectionLines', l.id, { result: r })} options={RESULTS.map((r) => [r, t(`inventory.results.${r}`)] as const)} />
              {(nok || l.result === 'fail' || l.result === 'pass_with_remarks' || l.remarks) && <Remark line={l} required={nok} />}
              {l.result === 'fail' && i && i.status === 'in_service' && <Button variant="danger" onClick={async () => { await write.update('inventoryItems', i.id, { status: 'out_of_service', statusReason: l.remarks ?? t('inventory.results.fail') }); setActionFor(i.id); }}>{t('inventory.outOfService')}</Button>}
            </>}
            {!editable && l.remarks && <p className="pre">{l.remarks}</p>}
          </Panel>
        );
      })}
      {editable && <Panel>
        <div className="field"><label htmlFor="external">{t('inventory.external')}</label><input id="external" type="file" accept="application/pdf" onChange={(e) => setExternal(e.target.files?.[0] ?? null)} /><p className="note">{t('inventory.externalFile')}</p></div>
        {error && <Notice tone="danger">{error}</Notice>}
        <div className="row">
          <Button variant="primary" icon="file" busy={busy} onClick={() => void issue()}>{t('inventory.issueTour')}</Button>
          <Button variant="danger" onClick={async () => { if (confirm(t('visits.confirmRemove'))) { await write.remove('inspections', inspection.id); navigate(`/inventaires/${inspection.typeId}`); } }}>{t('visits.remove')}</Button>
        </div>
      </Panel>}
      {actionFor && <ActionDialog action={null} preset={{ inventoryItemId: actionFor, siteId: inspection.siteId, title: `${type?.label ?? ''} : ${item(actionFor)?.label ?? ''}`, codeBooks: type?.codeBooks ?? [], priority: 'high' }} onClose={() => setActionFor(null)} />}
    </>
  );
}

function Remark({ line, required }: { line: InspectionLine; required: boolean }) {
  const { t } = useTranslation();
  const write = useWrite();
  const [text, setText] = useState(line.remarks ?? '');
  return <TextField label={t('inventory.remarks')} value={text} required={required} error={required && !text ? t('inventory.remarkRequired') : undefined} onChange={setText} onBlur={() => text !== (line.remarks ?? '') && void write.update('inspectionLines', line.id, { remarks: text || null })} />;
}
