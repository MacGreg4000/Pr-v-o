import { Avatar, Badge, Button, Checkbox, Notice, PageHead, Panel, SelectField, Table, TextField, Tile } from '@preveo/ui';
import { brand } from '@preveo/ui-tokens';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { applyTheme } from '../lib/theme.ts';

/** Atelier de design, en développement seulement : http://localhost:5173/design */
export default function Design() {
  const { t } = useTranslation();
  const [b, setB] = useState({ color: brand.color, radius: brand.radius, density: brand.density });
  const [scheme, setScheme] = useState('light dark');
  const set = (patch: Partial<typeof b>) => { const n = { ...b, ...patch }; setB(n); applyTheme(n); };
  return (
    <main className="content">
      <PageHead title={t('design.title')} sub={t('design.sub')} />
      <Panel><div className="grid">
        <SelectField label={t('company.look')} value={scheme} onChange={(s) => { setScheme(s); document.documentElement.style.colorScheme = s; }} options={['light dark', 'light', 'dark'].map((s) => [s, s])} />
        <SelectField label={t('company.custom')} value={b.color} onChange={(color) => set({ color })} options={brand.presets.map((p) => [p.color, t(`company.colors.${p.key as 'blue'}`)])} />
        <TextField label={t('design.radius')} type="number" step={0.1} min={0} max={2} value={b.radius} onChange={(v) => set({ radius: Number(v) })} />
        <TextField label={t('design.density')} type="number" step={0.1} min={0.5} max={1.5} value={b.density} onChange={(v) => set({ density: Number(v) })} />
      </div></Panel>
      <Panel title="Button"><div className="row">{(['primary', 'secondary', 'danger', 'link'] as const).map((v) => <Button key={v} variant={v}>{v}</Button>)}<Button icon="export">icon</Button><Button disabled>disabled</Button></div></Panel>
      <Panel title="Badge, Avatar, Notice"><div className="row">{(['neutral', 'success', 'warning', 'danger'] as const).map((v) => <Badge key={v} tone={v}>{v}</Badge>)}<Avatar name="Claire" /></div>{(['success', 'warning', 'danger'] as const).map((v) => <Notice key={v} tone={v}>{v}</Notice>)}</Panel>
      <Panel title="Field"><div className="grid"><TextField label="TextField" hint="hint" defaultValue="" onChange={() => {}} /><TextField label="TextField" error="error" defaultValue="" onChange={() => {}} /></div><Checkbox label="Checkbox" checked onChange={() => {}} /></Panel>
      <Panel title="Table"><Table caption="Table" rows={['A', 'B']} rowKey={(r) => r} columns={[{ label: 'Colonne', cell: (r) => r }, { label: 'Badge', cell: () => <Badge tone="success">ok</Badge> }]} /></Panel>
      <Panel title="Tile"><div className="row">{(["home", "teams", "members", "bureau", "entrepot", "atelier", "commerce", "chantier", "autre"] as const).map((i) => <Tile key={i} icon={i} />)}</div></Panel>
    </main>
  );
}
