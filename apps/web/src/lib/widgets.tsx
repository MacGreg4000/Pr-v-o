import { CODE_BOOKS, type CodeBook } from '@preveo/shared';
import { Button, Icon, Notice } from '@preveo/ui';
import { useLiveQuery } from 'dexie-react-hooks';
import { type Dispatch, type ReactNode, type SetStateAction, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useEngine, useFileUrl } from '../data/store.tsx';
import { shrinkPhoto } from './format.ts';

/** Choix exclusif en un tap : réponses de checklist, filtres. */
export function Segmented<T extends string>({ value, options, onChange, label, size }: { value: T | null; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string; size?: 'large' }) {
  return (
    <div className={`segmented ${size ?? ''}`} role="radiogroup" aria-label={label}>
      {options.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={value === v} data-value={v} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}
/** Livres du Code : un tap pour ajouter ou retirer. */
export function BookPicker({ value, onChange }: { value: CodeBook[]; onChange: (v: CodeBook[]) => void }) {
  const { t } = useTranslation();
  return (
    <fieldset className="field"><legend>{t('books.label')}</legend>
      <div className="chips">{CODE_BOOKS.map((b) => <button key={b} type="button" className="chip" aria-pressed={value.includes(b)} title={t(`books.${b}`)} onClick={() => onChange(value.includes(b) ? value.filter((x) => x !== b) : [...value, b].sort((x, y) => CODE_BOOKS.indexOf(x) - CODE_BOOKS.indexOf(y)))}>{b}</button>)}</div>
      <p className="note">{value.length ? value.map((b) => t(`books.${b}`)).join(', ') : t('books.none')}</p>
    </fieldset>
  );
}
export const Books = ({ value }: { value: CodeBook[] | null | undefined }) => {
  const { t } = useTranslation();
  return <span className="books">{value?.length ? value.map((b) => <abbr key={b} title={t(`books.${b}`)}>{b}</abbr>) : <span className="muted">{t('books.none')}</span>}</span>;
};
export const BookFilter = ({ value, onChange }: { value: CodeBook | ''; onChange: (v: CodeBook | '') => void }) => {
  const { t } = useTranslation();
  return <select className={`input compact ${value ? 'chosen' : ''}`} aria-label={t('books.label')} value={value} onChange={(e) => onChange(e.target.value as CodeBook | '')}><option value="">{t('books.filter')}</option>{CODE_BOOKS.map((b) => <option key={b} value={b}>{b} · {t(`books.${b}`)}</option>)}</select>;
};

/** Vignette d'un fichier, locale ou envoyée. */
export function Thumb({ id, onRemove }: { id: string; onRemove?: () => void }) { return <Vignette url={useFileUrl(id)} onRemove={onRemove} />; }
/** Photo choisie avant l'enregistrement de la fiche : elle n'est encore rangée nulle part. */
export function DraftThumb({ blob, onRemove }: { blob: Blob; onRemove: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { const u = URL.createObjectURL(blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [blob]);
  return <Vignette url={url} onRemove={onRemove} />;
}
function Vignette({ url, onRemove }: { url: string | null; onRemove?: (() => void) | undefined }) {
  const { t } = useTranslation();
  return (
    <span className="thumb">{url && <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="" loading="lazy" /></a>}
      {onRemove && <button type="button" className="icon-button" aria-label={t('common.remove')} onClick={onRemove}><Icon name="close" size={16} /></button>}</span>
  );
}

/**
 * Photos déjà prises, ou appareil photo du téléphone.
 * Deux boutons : avec « capture », un téléphone n'ouvre que l'appareil photo ; sans, certains n'ouvrent que la galerie.
 */
export function PhotoInput({ onPhoto, single, name }: { onPhoto: (blob: Blob) => Promise<unknown> | void; single?: boolean; name?: string }) {
  const { t } = useTranslation();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const take = async (input: HTMLInputElement) => {
    const files = [...(input.files ?? [])];
    setBusy(true); setError('');
    for (const file of files) {
      const blob = await shrinkPhoto(file);
      // Rendue telle quelle : ce navigateur ne sait pas la lire, le serveur la refuserait plus tard.
      if (blob === file) { setError(t('photo.unreadable')); continue; }
      try { await onPhoto(blob); } catch { setError(t('photo.notKept')); }
    }
    // Vidé après lecture : certains téléphones jettent la photo dès que le champ est vidé.
    input.value = '';
    setBusy(false);
  };
  return (
    <div className="stack">
      <div className="row">
        <Button icon="add" busy={busy} onClick={() => gallery.current?.click()}>{t(single ? 'photo.chooseOne' : 'photo.choose')}</Button>
        <span className="touch-only"><Button icon="camera" busy={busy} onClick={() => camera.current?.click()}>{t('photo.take')}</Button></span>
      </div>
      <input ref={gallery} type="file" accept="image/*" multiple={!single} hidden data-testid={name ?? 'photos'} onChange={(e) => void take(e.target)} />
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void take(e.target)} />
      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
type PhotoOwner = 'finding' | 'action' | 'inventory_item';
/** Range la photo sur l'appareil et la met en file d'envoi. */
export function useAddPhoto() {
  const engine = useEngine();
  return async (entityType: PhotoOwner, entityId: string, blob: Blob, id: string = crypto.randomUUID()) => {
    await engine.addFile({ id, entityType, entityId, blob, caption: null }, { entityType, mimeType: 'image/jpeg' });
    return id;
  };
}
export function PhotoStrip({ entityId, editable, except }: { entityId: string; editable: boolean; except?: string | null | undefined }) {
  const engine = useEngine();
  const rows = useLiveQuery(() => engine.db.mediaFiles.where('entityId').equals(entityId).toArray(), [engine, entityId]);
  const ids = (rows ?? []).filter((r) => !r.deletedAt && r.id !== except && r.mimeType.startsWith('image/')).map((r) => r.id);
  if (!ids.length) return null;
  const remove = async (id: string) => { if (await engine.db.files.get(id)) await engine.discardFile(id); else await engine.write('mediaFiles', id, {}, 'delete'); };
  return <div className="thumbs">{ids.map((id) => <Thumb key={id} id={id} onRemove={editable ? () => void remove(id) : undefined} />)}</div>;
}

/** Photos d'une fiche. Tant qu'elle n'est pas enregistrée (« id » absent), elles attendent dans « drafts » : rien ne traîne si la personne renonce. */
export function PhotoField({ entityType, id, drafts, setDrafts, canAdd, canRemove, except }: { entityType: PhotoOwner; id: string | undefined; drafts: Blob[]; setDrafts: Dispatch<SetStateAction<Blob[]>>; canAdd: boolean; canRemove: boolean; except?: string | null | undefined }) {
  const { t } = useTranslation();
  const addPhoto = useAddPhoto();
  return (
    <div className="field"><span className="label">{t('photo.title')}</span>
      {id && <PhotoStrip entityId={id} editable={canRemove} except={except} />}
      {drafts.length > 0 && <div className="thumbs">{drafts.map((b, i) => <DraftThumb key={i} blob={b} onRemove={() => setDrafts(drafts.filter((x) => x !== b))} />)}</div>}
      {canAdd && <><PhotoInput onPhoto={(b) => (id ? addPhoto(entityType, id, b) : setDrafts((d) => [...d, b]))} /><small className="muted">{t('photo.faces')}</small></>}
    </div>
  );
}

/** Signature au doigt ou à la souris. */
export function SignaturePad({ onChange }: { onChange: (blob: Blob | null) => void }) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);
  useEffect(() => {
    const c = canvas.current!; const ratio = devicePixelRatio || 1;
    c.width = c.offsetWidth * ratio; c.height = c.offsetHeight * ratio;
    const g = c.getContext('2d')!; g.scale(ratio, ratio); g.lineWidth = 2.4; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = getComputedStyle(c).color;
  }, []);
  const point = (e: React.PointerEvent) => { const r = canvas.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  const end = () => { if (!drawing.current) return; drawing.current = false; canvas.current!.toBlob((b) => onChange(b), 'image/png'); };
  return (
    <div className="signature">
      <canvas ref={canvas} aria-label={t('report.signHere')} onPointerDown={(e) => { drawing.current = true; canvas.current!.setPointerCapture(e.pointerId); const g = canvas.current!.getContext('2d')!; g.beginPath(); g.moveTo(...point(e)); setEmpty(false); }}
        onPointerMove={(e) => { if (!drawing.current) return; const g = canvas.current!.getContext('2d')!; g.lineTo(...point(e)); g.stroke(); }} onPointerUp={end} onPointerCancel={end} />
      {empty ? <p className="muted">{t('report.signHere')}</p> : <Button variant="link" onClick={() => { const c = canvas.current!; c.getContext('2d')!.clearRect(0, 0, c.width, c.height); setEmpty(true); onChange(null); }}>{t('report.clear')}</Button>}
    </div>
  );
}
export const Toolbar = ({ children }: { children: ReactNode }) => <div className="toolbar">{children}</div>;
