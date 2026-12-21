import { expect, test } from 'vitest';
import { brand, hueOf, themeVariables } from '../src/index.ts';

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
