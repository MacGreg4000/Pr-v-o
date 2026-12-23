import { type Answer, bookOf, type CodeBook, type Finding, SEVERITIES, type Visit as VisitRow } from '@preveo/shared';
import { Badge, Button, Dialog, Empty, Icon, Notice, PageHead, Panel, TextField } from '@preveo/ui';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { useCached, useEngine, useFileUrl, useRow, useRows, useWrite } from '../data/store.tsx';
import { isEditor, usePeople, useSites } from '../lib/access.ts';
import { saveBlob, shortDate } from '../lib/format.ts';
import { visitReportPdf } from '../lib/reports.ts';
import { useReady, useSession } from '../lib/session.tsx';
import { BookPicker, Books, PhotoInput, PhotoStrip, Segmented, SignaturePad, useAddPhoto } from '../lib/widgets.tsx';
import { ActionDialog, tone } from './Actions.tsx';

const TONE = { low: 'neutral', medium: 'warning', high: 'danger', critical: 'danger' } as const;
const worse = (s: Finding['severity']) => SEVERITIES[Math.min(SEVERITIES.indexOf(s) + 1, SEVERITIES.length - 1)]!;

export default function Visit() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { me } = useReady();
  const visit = useRow('visits', id);
  const { byId } = useSites();
  const { name } = usePeople();
  if (visit === undefined) return <p className="muted">{t('common.loading')}</p>;
  if (visit === null) return <Empty action={<Link to="/visites">{t('common.back')}</Link>}>{t('errors.not_found')}</Empty>;
  const site = byId(visit.siteId);
  const author = visit.inspectorUserId === me.user.id || me.role === 'admin';
  const editable = visit.status === 'draft' && isEditor(me.role) && author && site?.canWrite !== false;
  return (
    <>
      <Link to="/visites" className="back"><Icon name="back" size={18} />{t('visits.title')}</Link>
      <PageHead title={site?.name ?? '–'} sub={`${t(`visits.kinds.${visit.visitKind}`)} · ${shortDate(visit.visitedAt)} · ${name(visit.inspectorUserId) ?? visit.importedAuthorName ?? ''}`}>
        <Badge tone={visit.status === 'draft' ? 'warning' : 'success'}>{t(`visits.status.${visit.status}`)}</Badge>
      </PageHead>
      {visit.status === 'draft' && !editable && <Notice tone="warning">{t('visits.otherAuthor', { name: name(visit.inspectorUserId) ?? '' })}</Notice>}
      {visit.status !== 'draft' && <Reports visit={visit} />}
      {editable && <Previous visit={visit} />}
      <Checklist visit={visit} editable={editable} />
      <Findings visit={visit} editable={editable} />
      <Summary visit={visit} editable={editable} />
      {editable && <Finish visit={visit} />}
    </>
  );
}

/** Constats encore ouverts de la visite précédente : levé, toujours là, ou aggravé. */
function Previous({ visit }: { visit: VisitRow }) {
  const { t } = useTranslation();
  const all = useRows('findings');
  const write = useWrite();
  const mine = (all ?? []).filter((f) => f.visitId === visit.id);
  const todo = (all ?? []).filter((f) => f.visitId === visit.previousVisitId && (f.status === 'open' || f.status === 'action_planned') && !mine.some((m) => m.carriedFromId === f.id));
  if (!visit.previousVisitId || !todo.length) return null;
  const carry = (f: Finding, severity: Finding['severity']) => write.create('findings', { visitId: visit.id, carriedFromId: f.id, checklistKey: null, title: f.title, description: f.description, severity, codeBooks: f.codeBooks, legalRefCode: f.legalRefCode, status: 'open' });
  return (
    <Panel title={t('visits.previous')} sub={t('visits.previousSub')}>
      <ul className="rows">{todo.map((f) => (
        <li key={f.id} className="line wrap"><span className="grow"><strong>{f.title}</strong><small>{t(`severity.${f.severity}`)}</small></span>
          <span className="row">
            <Button onClick={() => void write.update('findings', f.id, { status: 'resolved' })}>{t('visits.gone')}</Button>
            <Button onClick={() => void carry(f, f.severity)}>{t('visits.still')}</Button>
            <Button variant="danger" onClick={() => void carry(f, worse(f.severity))}>{t('visits.worse')}</Button>
          </span></li>
      ))}</ul>
    </Panel>
  );
}

function Checklist({ visit, editable }: { visit: VisitRow; editable: boolean }) {
  const { t } = useTranslation();
  const write = useWrite();
  const findings = useRows('findings');
  const [opened, setOpened] = useState<string | null>(null);
  const items = visit.checklistSnapshot;
  const done = items.filter((i) => visit.checklistAnswers[i.key]).length;
  const answer = async (key: string, a: Answer) => {
    await write.update('visits', visit.id, { checklistAnswers: { ...visit.checklistAnswers, [key]: a } });
    const item = items.find((i) => i.key === key)!;
    // NOK ouvre un constat prérempli, une seule fois par point.
    if (a === 'nok') {
      const existing = findings?.find((f) => f.visitId === visit.id && f.checklistKey === key);
      setOpened(existing?.id ?? await write.create('findings', { visitId: visit.id, carriedFromId: null, checklistKey: key, title: item.label, description: null, severity: 'medium', codeBooks: item.codeBooks, legalRefCode: null, status: 'open' }));
    }
  };
  if (!items.length) return null;
  return (
    <Panel title={t('visits.checklist')} sub={t('visits.checklistSub', { done, total: items.length })}>
      <div className="progress"><span style={{ width: `${(done / items.length) * 100}%` }} /></div>
      <ul className="checklist">{items.map((i) => (
        <li key={i.key} data-answer={visit.checklistAnswers[i.key] ?? ''}>
          <span className="grow"><strong>{i.label}</strong><Books value={i.codeBooks} /></span>
          {editable ? <Segmented label={i.label} value={visit.checklistAnswers[i.key] ?? null} onChange={(a) => void answer(i.key, a)} options={(['ok', 'nok', 'na'] as const).map((a) => [a, t(`answers.${a}`)] as const)} />
            : <Badge tone={visit.checklistAnswers[i.key] === 'nok' ? 'danger' : visit.checklistAnswers[i.key] === 'ok' ? 'success' : 'neutral'}>{visit.checklistAnswers[i.key] ? t(`answers.${visit.checklistAnswers[i.key]!}`) : '–'}</Badge>}
        </li>
      ))}</ul>
      {opened && <FindingDialog id={opened} visit={visit} editable={editable} onClose={() => setOpened(null)} />}
    </Panel>
  );
}

function Findings({ visit, editable }: { visit: VisitRow; editable: boolean }) {
  const { t } = useTranslation();
  const all = useRows('findings');
  const actions = useRows('actions');
  const write = useWrite();
  const [opened, setOpened] = useState<string | null>(null);
  const list = (all ?? []).filter((f) => f.visitId === visit.id).sort((a, b) => SEVERITIES.indexOf(b.severity) - SEVERITIES.indexOf(a.severity));
  const add = async () => setOpened(await write.create('findings', { visitId: visit.id, carriedFromId: null, checklistKey: null, title: t('finding.new'), description: null, severity: 'medium', codeBooks: [], legalRefCode: null, status: 'open' }));
  return (
    <Panel title={t('visits.findings')} sub={t('visits.findings', { count: list.length })} action={editable && <Button icon="add" onClick={() => void add()}>{t('visits.addFinding')}</Button>}>
      {list.length ? <ul className="rows">{list.map((f) => {
        const linked = (actions ?? []).filter((a) => a.findingId === f.id);
        return (
          <li key={f.id}><button type="button" className="line finding" onClick={() => setOpened(f.id)}>
            <span className={`dot ${TONE[f.severity]}`} aria-hidden="true" />
            <span className="grow"><strong>{f.title}</strong><small>{[t(`severity.${f.severity}`), f.carriedFromId && t('finding.carried'), linked.length && t('finding.actions', { count: linked.length })].filter(Boolean).join(' · ')}</small>{f.description && <small className="clamp">{f.description}</small>}<PhotoStrip entityId={f.id} editable={false} /></span>
            <Books value={f.codeBooks} />
          </button></li>
        );
      })}</ul> : <p className="muted">{t('report.noFinding')}</p>}
      {opened && <FindingDialog id={opened} visit={visit} editable={editable} onClose={() => setOpened(null)} />}
    </Panel>
  );
}

function FindingDialog({ id, visit, editable, onClose }: { id: string; visit: VisitRow; editable: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const f = useRow('findings', id);
  const addPhoto = useAddPhoto();
  const write = useWrite();
  const actions = useRows('actions');
  const [v, setV] = useState<Finding | null>(null);
  const [action, setAction] = useState(false);
  const { me } = useReady();
  useEffect(() => { if (f && !v) setV(f); }, [f, v]);
  if (!v) return null;
  const set = (p: Partial<Finding>) => setV({ ...v, ...p });
  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    const keys = ['title', 'description', 'severity', 'codeBooks', 'legalRefCode'] as const;
    const changes = Object.fromEntries(keys.filter((k) => JSON.stringify(v[k]) !== JSON.stringify(f?.[k])).map((k) => [k, v[k]]));
    if (Object.keys(changes).length) await write.update('findings', id, changes);
    onClose();
  };
  const linked = (actions ?? []).filter((a) => a.findingId === id);
  // Le livre de l'article cité est proposé, jamais imposé.
  const proposeBook = (ref: string) => { const b = bookOf(ref); set({ legalRefCode: ref || null, ...(b && !v.codeBooks.includes(b as CodeBook) ? { codeBooks: [...v.codeBooks, b as CodeBook] } : {}) }); };
  const canAct = isEditor(me.role);
  return (
    <Dialog title={t('finding.title')} closeLabel={t('common.close')} onClose={() => void (editable ? save() : onClose())}>
      <form className="stack" onSubmit={save}>
        {editable ? <>
          <TextField label={t('finding.name')} value={v.title} onChange={(x) => set({ title: x })} required maxLength={300} />
          <Segmented label={t('finding.severity')} value={v.severity} onChange={(x) => set({ severity: x })} options={SEVERITIES.map((s) => [s, t(`severity.${s}`)] as const)} />
          <div className="field"><label htmlFor="finding-desc">{t('finding.description')}</label><textarea id="finding-desc" className="input" rows={3} value={v.description ?? ''} onChange={(e) => set({ description: e.target.value || null })} /></div>
          <div className="field"><span className="label">{t('photo.title')}</span><PhotoStrip entityId={id} editable /><PhotoInput onPhoto={(b) => addPhoto('finding', id, b)} /><small className="muted">{t('photo.faces')}</small></div>
          <BookPicker value={v.codeBooks} onChange={(x) => set({ codeBooks: x })} />
          <TextField label={t('finding.legalRef')} hint={t('finding.legalRefHint')} value={v.legalRefCode ?? ''} onChange={proposeBook} maxLength={60} />
        </> : <div className="stack"><h3>{v.title}</h3><p className="muted">{t(`severity.${v.severity}`)} · {t(`finding.status.${v.status}`)}</p>{v.description && <p>{v.description}</p>}<PhotoStrip entityId={id} editable={false} /><Books value={v.codeBooks} /></div>}
        {linked.length > 0 && <ul className="rows">{linked.map((a) => <li key={a.id} className="line"><span className={`dot ${tone(a)}`} /><span className="grow"><strong>{a.title}</strong><small>{t(`actions.status.${a.status}`)}{a.dueDate ? ` · ${shortDate(a.dueDate)}` : ''}</small></span></li>)}</ul>}
        <div className="row">
          {editable && <Button variant="primary" type="submit">{t('common.save')}</Button>}
          {canAct && <Button icon="action" onClick={() => setAction(true)}>{t('finding.createAction')}</Button>}
          {editable && <Button variant="danger" onClick={async () => { if (confirm(t('finding.confirmRemove'))) { await write.remove('findings', id); onClose(); } }}>{t('common.remove')}</Button>}
        </div>
      </form>
      {action && <ActionDialog action={null} preset={{ findingId: id, siteId: visit.siteId, title: v.title, codeBooks: v.codeBooks, legalRefCode: v.legalRefCode, priority: v.severity === 'critical' ? 'urgent' : v.severity === 'high' ? 'high' : 'medium' }}
        onClose={(created) => { setAction(false); if (created && v.status === 'open' && visit.status === 'draft' && editable) void write.update('findings', id, { status: 'action_planned' }); }} />}
    </Dialog>
  );
}

function Summary({ visit, editable }: { visit: VisitRow; editable: boolean }) {
  const { t } = useTranslation();
  const write = useWrite();
  const [text, setText] = useState(visit.summary ?? '');
  const latest = useRef(text);
  latest.current = text;
  // Enregistré en quittant le champ et en quittant la page : rien ne se perd si l'app est fermée.
  useEffect(() => () => { if (editable && latest.current !== (visit.summary ?? '')) void write.update('visits', visit.id, { summary: latest.current || null }); }, []);
  if (!editable && !visit.summary) return null;
  return (
    <Panel title={t('visits.summary')}>
      {editable ? <div className="field"><textarea aria-label={t('visits.summary')} className="input" rows={4} value={text} placeholder={t('visits.summaryHint')} onChange={(e) => setText(e.target.value)} onBlur={() => text !== (visit.summary ?? '') && void write.update('visits', visit.id, { summary: text || null })} /></div> : <p className="pre">{visit.summary}</p>}
    </Panel>
  );
}

function Finish({ visit }: { visit: VisitRow }) {
  const { t } = useTranslation();
  const write = useWrite();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="row finish">
        <Button variant="primary" icon="file" onClick={() => setOpen(true)}>{t('visits.finish')}</Button>
        <Button variant="danger" onClick={async () => { if (confirm(t('visits.confirmRemove'))) { await write.remove('visits', visit.id); navigate('/visites'); } }}>{t('visits.remove')}</Button>
      </div>
      {open && <IssueDialog visit={visit} onClose={() => setOpen(false)} />}
    </>
  );
}

/** PDF créé sur l'appareil, signature facultative, version figée. */
function IssueDialog({ visit, onClose }: { visit: VisitRow; onClose: () => void }) {
  const { t } = useTranslation();
  const { me } = useReady();
  const { notify } = useSession();
  const engine = useEngine();
  const company = useCached('company');
  const findings = useRows('findings');
  const actions = useRows('actions');
  const reports = useRows('visitReports');
  const { byId } = useSites();
  const { people, name } = usePeople();
  const write = useWrite();
  const [sign, setSign] = useState(false);
  const [signer, setSigner] = useState({ name: '', role: '' });
  const [image, setImage] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mine = useMemo(() => (findings ?? []).filter((f) => f.visitId === visit.id), [findings, visit.id]);
  const issue = async (e: FormEvent) => {
    e.preventDefault();
    if (!company) return;
    if (sign && (!signer.name || !image)) { setError(t('report.signMissing')); return; }
    setBusy(true); setError('');
    try {
      const version = (reports ?? []).filter((r) => r.visitId === visit.id).length + 1;
      // Livres du rapport : ceux des constats et des points NOK, plus ceux choisis.
      const books = [...new Set([...visit.codeBooks, ...mine.flatMap((f) => f.codeBooks), ...visit.checklistSnapshot.filter((i) => visit.checklistAnswers[i.key] === 'nok').flatMap((i) => i.codeBooks)])].sort();
      const final = { ...visit, codeBooks: books as CodeBook[], status: 'completed' as const };
      const quality = people.find((p) => p.userId === me.user.id)?.jobTitle ?? t(`roles.${me.role}`);
      const pdf = await visitReportPdf({ t, engine, me, company, site: byId(visit.siteId) }, { visit: final, findings: mine, actions: (actions ?? []).filter((a) => mine.some((f) => f.id === a.findingId)), who: (a) => name(a.assigneeUserId) ?? a.assigneeName ?? '', author: me.user.fullName, quality, version, signature: sign && signer.name ? { ...signer, image } : null });
      const pdfId = crypto.randomUUID();
      let signatureId: string | null = null;
      await engine.addFile({ id: pdfId, entityType: 'report', entityId: visit.id, blob: pdf, caption: null }, { entityType: 'report', mimeType: 'application/pdf' });
      if (sign && signer.name && image) { signatureId = crypto.randomUUID(); await engine.addFile({ id: signatureId, entityType: 'signature', entityId: visit.id, blob: image, caption: null }, { entityType: 'signature', mimeType: 'image/png' }); }
      if (visit.status === 'draft') await write.update('visits', visit.id, { status: 'completed', codeBooks: books as CodeBook[] });
      const now = new Date().toISOString();
      await write.create('visitReports', { visitId: visit.id, pdfMediaId: pdfId, issuedAt: now, signedByName: sign && signer.name ? signer.name : null, signedByRole: sign && signer.role ? signer.role : null, signedAt: sign && signer.name ? now : null, signatureMediaId: signatureId }, { version });
      saveBlob(pdf, `${t('report.fileName')}-${byId(visit.siteId)?.name ?? ''}-${visit.visitedAt.slice(0, 10)}-v${version}.pdf`.replace(/\s+/g, '-'));
      notify(t('common.saved')); onClose();
    } catch (err) { console.warn(err); setError(t('report.failed')); } finally { setBusy(false); }
  };
  return (
    <Dialog title={t('report.title')} closeLabel={t('common.close')} onClose={onClose}>
      <form className="stack" onSubmit={issue}>
        <p className="muted">{t('report.help')}</p>
        <label className="check"><input type="checkbox" checked={sign} onChange={(e) => setSign(e.target.checked)} />{t('report.sign')}</label>
        {sign && <>
          <div className="grid"><TextField label={t('report.signer')} value={signer.name} onChange={(x) => setSigner({ ...signer, name: x })} required maxLength={160} /><TextField label={t('report.signerRole')} value={signer.role} onChange={(x) => setSigner({ ...signer, role: x })} maxLength={160} /></div>
          <SignaturePad onChange={setImage} />
        </>}
        {error && <Notice tone="danger">{error}</Notice>}
        <Button variant="primary" type="submit" busy={busy} icon="file">{busy ? t('report.issuing') : t('report.issue')}</Button>
      </form>
    </Dialog>
  );
}

function Reports({ visit }: { visit: VisitRow }) {
  const { t } = useTranslation();
  const { me } = useReady();
  const reports = (useRows('visitReports') ?? []).filter((r) => r.visitId === visit.id).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
  const { byId } = useSites();
  const [again, setAgain] = useState(false);
  const can = isEditor(me.role) && byId(visit.siteId)?.canWrite !== false;
  return (
    <Panel title={t('visits.reports')} action={can && <Button icon="file" onClick={() => setAgain(true)}>{t('visits.newVersion')}</Button>}>
      <p className="muted">{t('visits.readonly')}</p>
      <ul className="rows">{reports.map((r) => <ReportLine key={r.id} id={r.pdfMediaId} label={`${t('report.version', { n: r.version ?? '…' })} · ${shortDate(r.issuedAt)}`} sub={r.signedByName ? `${t('report.signLabel')} : ${r.signedByName}` : t('report.unsigned')} />)}</ul>
      {again && <IssueDialog visit={visit} onClose={() => setAgain(false)} />}
    </Panel>
  );
}
function ReportLine({ id, label, sub }: { id: string; label: string; sub: string }) {
  const url = useFileUrl(id);
  const { t } = useTranslation();
  return <li><a className="line" href={url ?? undefined} target="_blank" rel="noreferrer"><Icon name="file" /><span className="grow"><strong>{label}</strong><small>{sub}</small></span><span className="see-all">{t('report.open')}</span></a></li>;
}
