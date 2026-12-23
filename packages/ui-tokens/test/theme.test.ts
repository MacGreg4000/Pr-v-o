import { expect, test } from 'vitest';
import { brand, hueOf, inkOn, secondOf, themeVariables } from '../src/index.ts';

const channel = (h: string, i: number) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (h: string) => 0.2126 * channel(h, 1) + 0.7152 * channel(h, 3) + 0.0722 * channel(h, 5);

test('toutes les couleurs de marque portent un texte blanc lisible', () => {
  for (const c of [brand.color, ...brand.presets.map((p) => p.color)]) expect(1.05 / (lum(c) + 0.05), c).toBeGreaterThanOrEqual(4.5);
});
test('changer la marque change le thème', () => {
  const v = themeVariables({ ...brand, color: '#123456', radius: 0, density: 0.5 });
  expect(v['--brand']).toBe('#123456');
  expect(v['--accent']).toContain('#123456');
  expect(v['--radius-m']).toBe('0px');
  expect(v['--space-3']).toBe('7px');
});
test('le dégradé part vers une teinte vive, jamais vers le kaki', () => {
  expect(hueOf('#1f6bff')).toBeCloseTo(261, -1);
  expect(themeVariables({ ...brand, color: '#1f6bff' })['--gradient']).toContain('calc(h + -38)');
  expect(themeVariables({ ...brand, color: '#15803d' })['--gradient']).toContain('calc(h + 38)');
});
test('sans choix, la couleur secondaire est distincte de la principale, ou identique aux boutons', () => {
  for (const c of [brand.color, ...brand.presets.map((p) => p.color)]) {
    if (secondOf(c) === c) { expect(themeVariables({ ...brand, color: c, second: c })).toMatchObject({ '--second': themeVariables({ ...brand, color: c })['--gradient-text'], '--on-second': '#ffffff' }); continue; }
    const gap = Math.abs(hueOf(c) - hueOf(secondOf(c)));
    expect(Math.min(gap, 360 - gap), c).toBeGreaterThan(40);
  }
});
test('le texte posé sur la couleur secondaire reste lisible, quelle que soit la couleur choisie', () => {
  for (const c of [...brand.secondPresets.map((p) => p.color), '#808080', '#757575', '#ff0000', '#00ff00', '#0000ff', '#c2410c']) {
    const [a, b] = [lum(c) + 0.05, lum(inkOn(c)) + 0.05];
    expect(Math.max(a, b) / Math.min(a, b), c).toBeGreaterThanOrEqual(4.5);
    expect(themeVariables({ ...brand, second: c })['--on-second']).toBe(inkOn(c));
  }
});
