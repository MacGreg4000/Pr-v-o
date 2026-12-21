import { CODE_BOOKS, type CodeBook } from '@preveo/shared';
import { Button, Icon } from '@preveo/ui';
import { useLiveQuery } from 'dexie-react-hooks';
import { type ReactNode, useEffect, useRef, useState } from 'react';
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
  return <select className="input compact" aria-label={t('books.label')} value={value} onChange={(e) => onChange(e.target.value as CodeBook | '')}><option value="">{t('books.filter')}</option>{CODE_BOOKS.map((b) => <option key={b} value={b}>{b} · {t(`books.${b}`)}</option>)}</select>;
};

/** Vignette d'un fichier, locale ou envoyée. */
export function Thumb({ id, onRemove }: { id: string; onRemove?: () => void }) {
  const url = useFileUrl(id);
  const { t } = useTranslation();
  return (
    <span className="thumb">{url && <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="" loading="lazy" /></a>}
      {onRemove && <button type="button" className="icon-button" aria-label={t('common.remove')} onClick={onRemove}><Icon name="close" size={16} /></button>}</span>
  );
}
/** Appareil photo du téléphone, ou choix d'un fichier sur ordinateur. La photo reste sur l'appareil jusqu'à l'envoi. */
export function PhotoButton({ entityType, entityId, label, onAdded }: { entityType: string; entityId: string; label: string; onAdded?: (id: string) => void }) {
  const engine = useEngine();
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button icon="camera" onClick={() => input.current?.click()}>{label}</Button>
      <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={async (e) => {
        for (const file of [...(e.target.files ?? [])]) {
          const id = crypto.randomUUID();
          await engine.addFile({ id, entityType, entityId, blob: await shrinkPhoto(file), caption: null }, { entityType: entityType as never, mimeType: 'image/jpeg' });
          onAdded?.(id);
        }
        e.target.value = '';
      }} />
    </>
  );
}
export function PhotoStrip({ entityId, editable }: { entityId: string; editable: boolean }) {
  const engine = useEngine();
  const rows = useLiveQuery(() => engine.db.mediaFiles.where('entityId').equals(entityId).toArray(), [engine, entityId]);
  const ids = (rows ?? []).filter((r) => !r.deletedAt && r.mimeType.startsWith('image/')).map((r) => r.id);
  if (!ids.length) return null;
  const remove = async (id: string) => { if (await engine.db.files.get(id)) await engine.discardFile(id); else await engine.write('mediaFiles', id, {}, 'delete'); };
  return <div className="thumbs">{ids.map((id) => <Thumb key={id} id={id} onRemove={editable ? () => void remove(id) : undefined} />)}</div>;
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
