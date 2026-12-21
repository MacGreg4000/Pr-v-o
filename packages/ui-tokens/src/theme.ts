import { type Brand, brand } from './brand.ts';

const both = (light: string, dark: string) => `light-dark(${light}, ${dark})`;

/** Couleurs par usage, calculées à partir de brand.ts. Les écrans n'utilisent que ces noms, jamais une couleur directe. */
export function themeVariables(b: Pick<Brand, 'color' | 'accent' | 'font' | 'titleFont' | 'radius' | 'density'> = brand): Record<string, string> {
  const mix = (amount: number, other: string) => `color-mix(in oklab, ${b.color} ${amount}%, ${other})`;
  const px = (n: number, factor: number) => `${Math.round(n * factor * 10) / 10}px`;
  return {
    '--brand': b.color,
    '--brand-deep': mix(50, '#020a1c'),
    '--brand-light': mix(78, '#fff'),
    '--sign': b.accent,
    '--sign-deep': `color-mix(in oklab, ${b.accent} 78%, #5a1400)`,
    '--on-sign': '#14161c',
    // Illustrations : teints et matières, identiques en clair et en sombre
    '--art-ink': '#14161c', '--art-skin-1': '#f2c39b', '--art-skin-2': '#8a5433', '--art-skin-3': '#d79a6b', '--art-pale': mix(16, '#fff'), '--art-mid': mix(45, '#fff'),
    '--on-brand': '#fff',
    '--on-brand-muted': 'rgb(255 255 255 / .86)',
    '--on-brand-soft': 'rgb(255 255 255 / .14)',
    '--bg': both('#fff', '#101217'),
    '--surface': both('#fff', '#191c23'),
    '--surface-alt': both('#f0f0ed', '#252932'),
    '--ink': both('#14161c', '#f5f5f2'),
    '--muted': both('#5b5e67', '#aeb1b9'),
    '--line': both('#d9d9d4', '#363b46'),
    '--field-line': both('#7b7e87', '#868b97'),
    '--accent': both(b.color, mix(52, '#fff')),
    '--accent-soft': both(mix(10, '#fff'), mix(40, '#101217')),
    '--danger': both('#b3213c', '#ff8a9b'),
    '--danger-soft': both('#fbe9ec', '#3d1a26'),
    '--warning': both('#8a5a00', '#f2b531'),
    '--warning-soft': both('#fdf3dc', '#3a2e12'),
    '--success': both('#17694a', '#5bd99a'),
    '--success-soft': both('#e3f4ec', '#12352a'),
    '--button': both('#14161c', '#f5f5f2'),
    '--on-button': both('#fff', '#14161c'),
    '--overlay': 'rgb(4 12 26 / .55)',
    '--font': b.font, '--title-font': b.titleFont,
    '--radius-s': px(10, b.radius), '--radius-m': px(16, b.radius), '--radius-l': px(22, b.radius), '--radius-pill': b.radius > 0.3 ? '999px' : px(10, b.radius),
    '--space-1': px(4, b.density), '--space-2': px(8, b.density), '--space-3': px(16, b.density), '--space-4': px(24, b.density), '--space-5': px(32, b.density),
  };
}
