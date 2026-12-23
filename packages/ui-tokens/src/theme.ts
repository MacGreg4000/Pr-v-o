import { type Brand, brand } from './brand.ts';

const both = (light: string, dark: string) => `light-dark(${light}, ${dark})`;

/** Teinte OKLCH d'une couleur #rrggbb, en degrés. */
export function hueOf(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return (Math.atan2(0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s) * 180 / Math.PI + 360) % 360;
}

/** Couleur secondaire tant que l'entreprise n'en a pas choisi : l'orange, ou le turquoise si sa couleur est déjà chaude. Un turquoise, lui, reste seul : son dégradé va déjà jusqu'au bleu. */
export function secondOf(color: string, b: Pick<Brand, 'second' | 'secondCool'> = brand) {
  const hue = hueOf(color);
  if (hue > 165 && hue < 215) return color;
  return hue < 115 || hue > 335 ? b.secondCool : b.second;
}

/** Noir ou blanc : le plus lisible des deux sur cette couleur, toujours à 4,5 au moins. */
export function inkOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000000' : '#ffffff';
}

/** Couleurs par usage, toutes calculées à partir de la couleur dominante. Les écrans n'utilisent que ces noms, jamais une couleur directe. */
export function themeVariables(b: Pick<Brand, 'color' | 'second' | 'night' | 'gradientShift' | 'font' | 'radius' | 'density'> = brand): Record<string, string> {
  const px = (n: number, factor: number) => `${Math.round(n * factor * 10) / 10}px`;
  /** Même teinte que la marque, autre clarté. `chroma` est un maximum : une marque grise donne un thème gris. */
  const tone = (light: number, chroma: number, alpha = 1, shift = 0) => `oklch(from ${b.color} ${light} min(c, ${chroma}) calc(h + ${shift}) / ${alpha})`;
  /** L'anthracite de l'icône, quelle que soit la couleur de l'entreprise : fonds sombres, textes et relief clair. */
  const night = (light: number, alpha = 1) => `oklch(from ${b.night} ${light} calc(c * 1.25) h / ${alpha})`;
  const accent = (alpha: number) => `oklch(from ${b.color} l c h / ${alpha})`;
  // Le dégradé va vers la teinte voisine la plus vive : bleu et violet vers le cyan, vert vers le turquoise, orange et rouge vers l'ambre.
  const hue = hueOf(b.color);
  const turn = hue > 215 && hue < 325 ? -b.gradientShift : b.gradientShift;
  const second = `oklch(from ${b.color} max(l, .74) min(calc(c * 1.4), .15) calc(h + ${turn}))`;
  const deep = hue > 165 && hue < 215;
  // Le dégradé s'éloigne toujours du texte qu'il porte : plus clair sous le noir, plus foncé sous le blanc.
  const extra = b.second, onExtra = inkOn(extra), end = onExtra === '#000000' ? 'calc(l + .08)' : 'calc(l - .08)', warm = hueOf(extra) < 70 ? 14 : 0;
  // Un turquoise finit en bleu profond, comme le bouclier de l'icône ; le blanc y reste lisible, et tuiles et boutons ont le même.
  const text = deep ? `linear-gradient(140deg, ${b.color} 20%, oklch(from ${b.color} .5 .115 calc(h + 52)))` : `linear-gradient(140deg, ${b.color} 60%, ${second} 250%)`;
  // Pas de seconde couleur : le menu et les raccourcis prennent exactement l'aspect des boutons.
  const single = extra === b.color;
  const glow = (at: string, color: string) => `radial-gradient(${at}, ${color} 0, transparent 70%)`;
  return {
    '--brand': b.color,
    '--gradient': deep ? text : `linear-gradient(140deg, ${b.color}, ${second})`,
    // Sous un texte blanc, le dégradé s'arrête avant sa partie claire pour rester lisible.
    '--gradient-text': text,
    '--glow-1': `oklch(from ${b.color} .78 min(calc(c * 1.4), .17) h)`, '--glow-2': `oklch(from ${b.color} .66 min(calc(c * 1.5), .17) calc(h + ${deep ? 48 : turn}))`,
    '--on-brand': '#fff',
    '--second': single ? text : `linear-gradient(140deg, ${extra}, oklch(from ${extra} ${end} c calc(h + ${warm})))`, '--on-second': single ? '#ffffff' : onExtra, '--shadow-second': `0 8px 20px oklch(from ${extra} l c h / .34)`,
    '--bg': both(tone(0.98, 0.012), night(0.17)),
    '--page': [
      glow('60% 55% at 7% 2%', both(tone(0.93, 0.036, 1, turn / 2), accent(0.17))), glow('55% 60% at 97% 14%', both(tone(0.92, 0.033, 1, -turn / 3), tone(0.75, 0.14, 0.085, turn))),
      glow('70% 60% at 76% 102%', both(tone(0.945, 0.036, 1, turn), tone(0.55, 0.2, 0.115, turn / 2))), `linear-gradient(160deg, ${both(tone(0.985, 0.01), night(0.2))}, ${both(tone(0.96, 0.02), night(0.15))})`,
    ].join(', '),
    '--glass': both('rgb(255 255 255 / .66)', night(0.29, 0.66)),
    '--card-color': both('rgb(255 255 255 / .8)', night(0.4, 0.34)),
    '--card-shine': both('rgb(255 255 255 / .9)', tone(0.85, 0.03, 0.06)),
    '--pop': both('rgb(255 255 255 / .97)', night(0.235, 0.985)),
    '--border': both('rgb(255 255 255 / .9)', tone(0.82, 0.05, 0.16)),
    '--bubble-border': both(accent(0.2), tone(0.78, 0.11, 0.34)),
    '--ink': both(night(0.23), tone(0.97, 0.01)),
    '--muted': both(night(0.47), night(0.77)),
    '--line': both(tone(0.91, 0.03), tone(0.8, 0.07, 0.14)),
    '--field': both('#fff', night(0.24)),
    '--field-line': both(tone(0.75, 0.05), night(0.54)),
    '--accent': both(b.color, tone(0.76, 0.14)),
    '--tint-1': both(accent(0.07), tone(0.8, 0.1, 0.1)), '--tint-2': both(accent(0.13), tone(0.8, 0.1, 0.18)),
    '--ring': accent(0.32),
    '--danger': both('#be123c', '#fda4af'), '--danger-soft': both('rgb(225 29 72 / .1)', 'rgb(251 113 133 / .16)'),
    '--warning-soft': both('rgb(217 119 6 / .13)', 'rgb(251 191 36 / .14)'), '--success-soft': both('rgb(5 150 105 / .12)', 'rgb(52 211 153 / .14)'),
    '--dot-success': both('#059669', '#34d399'), '--dot-warning': '#f59e0b', '--dot-danger': '#f43f5e', '--dot-neutral': tone(0.7, 0.06),
    '--shadow': both(`0 12px 34px ${tone(0.45, 0.13, 0.15)}`, '0 12px 34px rgb(0 0 0 / .32)'),
    '--shadow-accent': `0 8px 20px ${accent(0.34)}`,
    '--shadow-pop': '0 24px 60px rgb(5 12 35 / .3)',
    // Relief doux de la page de connexion : une seule matière, creusée ou bombée par ses ombres.
    '--soft': both(night(0.925, 1), night(0.25)),
    '--soft-hi': both('rgb(255 255 255 / .9)', night(0.46, 0.34)), '--soft-lo': both(night(0.55, 0.32), 'rgb(0 0 0 / .5)'),
    '--soft-out': '-12px -12px 28px var(--soft-hi), 14px 14px 34px var(--soft-lo)', '--soft-out-s': '-4px -4px 9px var(--soft-hi), 4px 4px 10px var(--soft-lo)',
    '--soft-in': 'inset 4px 4px 9px var(--soft-lo), inset -4px -4px 9px var(--soft-hi)',
    '--overlay': tone(0.15, 0.04, 0.5),
    '--font': b.font,
    '--radius-s': px(12, b.radius), '--radius-check': px(9, b.radius), '--radius-m': px(16, b.radius), '--radius-l': px(22, b.radius), '--radius-xl': px(28, b.radius), '--radius-cover': px(44, b.radius), '--radius-field': px(32, b.radius), '--radius-pill': b.radius > 0.3 ? '999px' : px(12, b.radius),
    '--space-1': px(4, b.density), '--space-2': px(8, b.density), '--space-3': px(14, b.density), '--space-4': px(20, b.density), '--space-5': px(32, b.density),
  };
}
