import { type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, useEffect, useId, useRef } from 'react';

const PATHS = {
  home: 'M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z',
  teams: 'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4',
  site: 'M6 2h12a2 2 0 0 1 2 2v18H4V4a2 2 0 0 1 2-2zM9 7h.01M15 7h.01M9 12h.01M15 12h.01M10 22v-5h4v5',
  members: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 4a4 4 0 0 1 0 7M18 15a6 6 0 0 1 4 5v1',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6',
  account: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  pause: 'M8 5v14M16 5v14',
  play: 'M7 4l13 8-13 8z',
  down: 'M6 9l6 6 6-6',
  export: 'M12 4v11M7 10l5 5 5-5M4 20h16',
  close: 'M6 6l12 12M18 6L6 18',
  add: 'M12 5v14M5 12h14',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  check: 'M5 13l5 5L20 7',
  arrow: 'M9 5l7 7-7 7',
  // Un pictogramme par type de site
  bureau: 'M6 21V4h12v17M3 21h18M10 8h.01M14 8h.01M10 12h.01M14 12h.01M10 21v-5h4v5',
  entrepot: 'M3 21V9l9-5 9 5v12M7 21v-8h10v8M7 17h10',
  atelier: 'M3 21V10l5 3.5V10l5 3.5V10l5 3.5V4h3v17zM7 17h.01M12 17h.01M17 17h.01',
  commerce: 'M4 10v11h16V10M3 10l2-6h14l2 6zM9 21v-6h6v6',
  chantier: 'M8 21V3M4 7h17M8 3l9 4M17 7v5M15 12h4v3h-4zM4 21h16',
  autre: 'M4 21V10l8-6 8 6v11zM10 21v-6h4v6',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19',
  moon: 'M20 14.5A8.5 8.5 0 1 1 9.500 4a7 7 0 0 0 10.500 10.500z',
  logout: 'M15 4H6v16h9M11 12h10M18 8.500l3.500 3.500-3.500 3.500',
  alert: 'M12 3l10 18H2zM12 10v5M12 18h.01',
  visit: 'M9 4h6v3H9zM7 5H5v16h14V5h-2M8 12l2 2 4-4M8 17h8',
  action: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6',
  calendar: 'M4 6h16v15H4zM4 10h16M8 3v5M16 3v5M8 14h3v3H8z',
  inventory: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
  more: 'M4 12a1.500 1.500 0 1 0 3 0 1.500 1.500 0 1 0-3 0M10.500 12a1.500 1.500 0 1 0 3 0 1.500 1.500 0 1 0-3 0M17 12a1.500 1.500 0 1 0 3 0 1.500 1.500 0 1 0-3 0',
  camera: 'M4 8h3l2-3h6l2 3h3v12H4zM12 17a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z',
  ai: 'M12 3l1.800 4.200L18 9l-4.200 1.800L12 15l-1.800-4.200L6 9l4.200-1.800zM18 15l.900 2.100L21 18l-2.100.900L18 21l-.900-2.100L15 18l2.100-.900z',
  upload: 'M12 16V4M7 9l5-5 5 5M4 20h16',
  cloud: 'M7 18h10a4 4 0 0 0 .500-7.970A6 6 0 0 0 6.100 9.100 4.500 4.500 0 0 0 7 18z',
  file: 'M6 3h8l5 5v13H6zM14 3v5h5M9 13h6M9 17h6',
  back: 'M15 5l-7 7 7 7',
  fingerprint: 'M12 11v3.200c0 2.500-.5 4.700-1.600 6.800M8 20c1-1.900 1.500-3.700 1.500-5.800V11a2.500 2.500 0 0 1 5 0v3.200c0 2.200-.3 4.200-1 6.300M5 17.500c.8-1.400 1.200-2.700 1.200-4.300V11a5.800 5.800 0 0 1 11.600 0v3c0 1.900-.2 3.600-.6 5.200M3 13.500V11a9 9 0 0 1 14.200-7.330M19.500 6A9 9 0 0 1 21 11v2.500c0 .9 0 1.700-.1 2.500',
  lock: 'M6 11h12v10H6zM8.500 11V7.500a3.500 3.500 0 0 1 7 0V11M12 15v2',
  mail: 'M3 6h18v13H3zM3 7.500l9 6.500 9-6.500',
  bell: 'M6 17V11a6 6 0 0 1 12 0v6l1.500 2h-15zM10 21h4M12 3v2',
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ name, size = 20 }: { name: IconName; size?: number }) => (
  <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
);

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' | 'link' | 'on-brand'; icon?: IconName; busy?: boolean };
export const Button = ({ variant = 'secondary', icon, busy, children, type = 'button', disabled, className = '', ...rest }: ButtonProps) => (
  <button type={type} className={`button ${variant} ${className}`} disabled={disabled || busy} aria-busy={busy} {...rest}>
    {icon && <Icon name={icon} size={18} />}{children}
  </button>
);

export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: ReactNode; children: (id: string, describedBy?: string) => ReactNode }) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(id, note ? `${id}-note` : undefined)}
      {note && <p id={`${id}-note`} className={error ? 'note error' : 'note'}>{note}</p>}
    </div>
  );
}
type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> & { label: string; hint?: ReactNode; error?: ReactNode; onChange: (value: string) => void };
export const TextField = ({ label, hint, error, onChange, ...rest }: InputProps) => (
  <Field label={label} hint={hint} error={error}>
    {(id, by) => <input id={id} className="input" aria-describedby={by} aria-invalid={Boolean(error)} onChange={(e) => onChange(e.target.value)} {...rest} />}
  </Field>
);
type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> & { label: string; hint?: ReactNode; options: readonly (readonly [string, string])[]; onChange: (value: string) => void };
export const SelectField = ({ label, hint, options, onChange, ...rest }: SelectProps) => (
  <Field label={label} hint={hint}>
    {(id, by) => <select id={id} className="input" aria-describedby={by} onChange={(e) => onChange(e.target.value)} {...rest}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}
  </Field>
);
export const Checkbox = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) => (
  <label className="check"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />{label}</label>
);

export const Panel = ({ title, sub, action, children }: { title?: string; sub?: ReactNode; action?: ReactNode; children?: ReactNode }) => (
  <section className="panel">
    {(title || action) && <header><div>{title && <h2>{title}</h2>}{sub && <p className="muted">{sub}</p>}</div>{action}</header>}
    <div className="panel-body">{children}</div>
  </section>
);
export const PageHead = ({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) => (
  <div className="page-head"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{children && <div className="actions">{children}</div>}</div>
);
/** Pastille en dégradé qui porte une icône. */
export const Tile = ({ icon }: { icon: IconName }) => <span className="tile"><Icon name={icon} /></span>;
export const Badge = ({ tone = 'neutral', children }: { tone?: 'neutral' | 'success' | 'warning' | 'danger'; children: ReactNode }) => <span className={`badge ${tone}`}>{children}</span>;
export const Avatar = ({ name }: { name: string }) => <span className="avatar" aria-hidden="true">{name.trim().charAt(0).toUpperCase() || '?'}</span>;
export const Notice = ({ tone, children }: { tone: 'warning' | 'danger' | 'success'; children: ReactNode }) => <p className={`notice ${tone}`} role={tone === 'danger' ? 'alert' : undefined}>{children}</p>;
export const Empty = ({ children, action }: { children: ReactNode; action?: ReactNode }) => <div className="empty"><p>{children}</p>{action}</div>;

export function Dialog({ title, onClose, closeLabel, children }: { title: string; onClose: () => void; closeLabel: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return () => d?.close(); }, []);
  return (
    <dialog ref={ref} className="dialog" aria-labelledby={id} onCancel={(e) => {
      // Quitter la galerie sans choisir émet aussi « cancel », qui remonte jusqu'ici : la fiche doit rester ouverte.
      if (e.target !== ref.current) return;
      e.preventDefault(); onClose();
    }}>
      <header><h2 id={id}>{title}</h2><button type="button" className="icon-button" aria-label={closeLabel} onClick={onClose}><Icon name="close" /></button></header>
      {children}
    </dialog>
  );
}

export type Column<T> = { label: string; cell: (row: T) => ReactNode; numeric?: boolean };
export const Table = <T,>({ rows, columns, rowKey, caption }: { rows: T[]; columns: Column<T>[]; rowKey: (row: T) => string; caption: string }) => (
  <div className="table-wrap"><table>
    <caption className="visually-hidden">{caption}</caption>
    <thead><tr>{columns.map((c, i) => <th key={i} scope="col">{c.label}</th>)}</tr></thead>
    <tbody>{rows.map((r) => <tr key={rowKey(r)}>{columns.map((c, i) => <td key={i} data-label={c.label}>{c.cell(r)}</td>)}</tr>)}</tbody>
  </table></div>
);
