import { type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, useEffect, useId, useRef } from 'react';

const PATHS = {
  home: 'M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z',
  teams: 'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4',
  site: 'M6 2h12a2 2 0 0 1 2 2v18H4V4a2 2 0 0 1 2-2zM9 7h.01M15 7h.01M9 12h.01M15 12h.01M10 22v-5h4v5',
  members: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 4a4 4 0 0 1 0 7M18 15a6 6 0 0 1 4 5v1',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6',
  account: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  export: 'M12 4v11M7 10l5 5 5-5M4 20h16',
  close: 'M6 6l12 12M18 6L6 18',
  add: 'M12 5v14M5 12h14',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  check: 'M5 13l5 5L20 7',
  arrow: 'M9 5l7 7-7 7',
  alert: 'M12 3l10 18H2zM12 10v5M12 18h.01',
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
  <section className={title ? 'panel titled' : 'panel'}>
    {(title || action) && <header><div>{title && <h2>{title}</h2>}{sub && <p className="muted">{sub}</p>}</div>{action}</header>}
    <div className="panel-body">{children}</div>
  </section>
);
/** Bandeau de couleur en tête de page. `art` est l'illustration, purement décorative. */
export const PageHead = ({ title, sub, art, children }: { title: string; sub?: ReactNode; art?: ReactNode; children?: ReactNode }) => (
  <div className="page-head"><div className="page-title"><h1>{title}</h1>{sub && <p>{sub}</p>}{children && <div className="actions">{children}</div>}</div>{art && <div className="page-art" aria-hidden="true">{art}</div>}</div>
);
/** Formes des panneaux de sécurité : l'état se lit sans la couleur. Triangle = attention, rond barré = danger, carré = en ordre. */
const Sign = ({ tone }: { tone: 'neutral' | 'success' | 'warning' | 'danger' }) => (
  <svg className="sign" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
    {tone === 'success' && <><path className="fill" d="M1 1h16v16H1z" /><path className="mark" d="M5 9.2l2.8 2.8L13 6.4" /></>}
    {tone === 'warning' && <><path className="fill" d="M9 1l8.6 15.5H.4z" /><path className="mark" d="M9 7v4M9 13.6v.1" /></>}
    {tone === 'danger' && <><circle className="ring" cx="9" cy="9" r="7" /><path className="ring" d="M4 4l10 10" /></>}
    {tone === 'neutral' && <circle className="ring" cx="9" cy="9" r="5" />}
  </svg>
);
export const Badge = ({ tone = 'neutral', children }: { tone?: 'neutral' | 'success' | 'warning' | 'danger'; children: ReactNode }) => <span className={`badge ${tone}`}><Sign tone={tone} />{children}</span>;
export const Avatar = ({ name }: { name: string }) => <span className={`avatar tint-${[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % 4}`} aria-hidden="true">{name.trim().charAt(0).toUpperCase() || '?'}</span>;
export const Notice = ({ tone, children }: { tone: 'warning' | 'danger' | 'success'; children: ReactNode }) => <div className={`notice ${tone}`}><Sign tone={tone} /><p role={tone === 'danger' ? 'alert' : undefined}>{children}</p></div>;
export const Empty = ({ children, action }: { children: ReactNode; action?: ReactNode }) => <div className="empty"><p>{children}</p>{action}</div>;

export function Dialog({ title, onClose, closeLabel, children }: { title: string; onClose: () => void; closeLabel: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return () => d?.close(); }, []);
  return (
    <dialog ref={ref} className="dialog" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }}>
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
