import { type Brand, brand } from './brand.ts';
import { hueOf } from './theme.ts';

/* Les PDF ne comprennent pas les couleurs CSS calculées : on refait ici, en chiffres, le même calcul que themeVariables (mode clair). */
type Lab = [number, number, number];
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLinear = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function oklch(hex: string): Lab {
  const [r, g, b] = [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255)) as Lab;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), hueOf(hex)];
}
function rgb([L, C, H]: Lab) {
  const a = C * Math.cos((H * Math.PI) / 180), b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(fromLinear);
}
/** Hors des couleurs imprimables, on réduit la saturation jusqu'à y revenir, comme le navigateur. */
function hex(lch: Lab) {
  const [L, , H] = lch;
  let C = lch[1], c = rgb([L, C, H]);
  while (c.some((v) => v < -0.001 || v > 1.001) && C > 0.001) { C *= 0.95; c = rgb([L, C, H]); }
  return `#${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`;
}
const mix = (a: string, b: string, t: number) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('')}`;

export type PrintPalette = { brand: string; gradient: [string, string]; onBrand: string; ink: string; muted: string; line: string; tint: string; tint2: string; card: string; danger: string; warning: string; success: string; radius: number;
  /** Document imprimé : textes neutres, filets, et une paire [encre, fond] par niveau de gravité ou d'état. */
  text: string; soft: string; rule: string; panel: string; tones: Record<PrintTone, [string, string]> };
export type PrintTone = 'neutral' | 'low' | 'good' | 'medium' | 'high' | 'critical';

/** Palette des PDF, calculée depuis la couleur dominante de l'entreprise. */
export function printPalette(color: string = brand.color, b: Pick<Brand, 'gradientShift' | 'radius'> = brand): PrintPalette {
  const [, c, h] = oklch(color);
  const hue = hueOf(color);
  const turn = hue > 215 && hue < 325 ? -b.gradientShift : b.gradientShift;
  const [l0] = oklch(color);
  const tone = (light: number, chroma: number) => hex([light, Math.min(c, chroma), h]);
  const second = hex([Math.max(l0, 0.74), Math.min(c, 0.15), h + turn]);
  return {
    brand: color,
    // Même règle qu'à l'écran : sous du texte blanc, le dégradé s'arrête avant sa partie claire.
    gradient: [color, mix(color, second, 0.45)],
    onBrand: '#ffffff', ink: tone(0.24, 0.06), muted: tone(0.48, 0.055), line: tone(0.91, 0.03),
    tint: mix('#ffffff', color, 0.06), tint2: mix('#ffffff', color, 0.13), card: tone(0.985, 0.01),
    danger: '#be123c', warning: '#b45309', success: '#047857', radius: 12 * b.radius,
    text: '#171a21', soft: '#667085', rule: '#e3e6eb', panel: '#f5f6f8',
    tones: { neutral: ['#5b6472', '#eceef2'], low: ['#0f766e', '#dcf3f0'], good: ['#15803d', '#dcf5e4'], medium: ['#a16207', '#fdf0c8'], high: ['#c2410c', '#ffe6d6'], critical: ['#be123c', '#fde0e6'] },
  };
}
