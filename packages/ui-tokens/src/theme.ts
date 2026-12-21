import { type Brand, brand } from './brand.ts';

const both = (light: string, dark: string) => `light-dark(${light}, ${dark})`;

/** Couleurs par usage, calculées à partir de brand.ts. Les écrans n'utilisent que ces noms, jamais une couleur directe. */
export function themeVariables(b: Pick<Brand, 'color' | 'font' | 'radius' | 'density'> = brand): Record<string, string> {
  const mix = (amount: number, other: string) => `color-mix(in oklab, ${b.color} ${amount}%, ${other})`;
  const px = (n: number, factor: number) => `${Math.round(n * factor * 10) / 10}px`;
  return {
    '--brand': b.color,
    '--brand-deep': mix(50, '#020a1c'),
    '--brand-light': mix(78, '#fff'),
    '--on-brand': '#fff',
    '--on-brand-muted': 'rgb(255 255 255 / .86)',
    '--on-brand-soft': 'rgb(255 255 255 / .14)',
    '--bg': both('#f3f5f9', '#07101d'),
    '--surface': both('#fff', '#0e1b2e'),
    '--surface-alt': both('#f0f3f7', '#18283f'),
    '--ink': both('#15181e', '#f3f4f6'),
    '--muted': both('#5f6676', '#a3a9b5'),
    '--line': both('rgb(15 40 80 / .14)', 'rgb(255 255 255 / .12)'),
    '--field-line': both('#7f8796', '#76829a'),
    '--accent': both(b.color, mix(52, '#fff')),
    '--accent-soft': both(mix(10, '#fff'), mix(36, '#07101d')),
    '--danger': both('#b3213c', '#ff8a9b'),
    '--danger-soft': both('#fbe9ec', '#3d1a26'),
    '--warning': both('#8a5a00', '#f2b531'),
    '--warning-soft': both('#fdf3dc', '#3a2e12'),
    '--success': both('#17694a', '#5bd99a'),
    '--success-soft': both('#e3f4ec', '#12352a'),
    '--button': both('#1d1d1f', '#f3f6fb'),
    '--on-button': both('#fff', '#07101d'),
    '--shadow': both('0 1px 2px rgb(10 42 85 / .06), 0 8px 24px rgb(10 42 85 / .05)', 'none'),
    '--overlay': 'rgb(4 12 26 / .55)',
    '--font': b.font,
    '--radius-s': px(10, b.radius), '--radius-m': px(16, b.radius), '--radius-l': px(22, b.radius), '--radius-pill': b.radius > 0.3 ? '999px' : px(10, b.radius),
    '--space-1': px(4, b.density), '--space-2': px(8, b.density), '--space-3': px(16, b.density), '--space-4': px(24, b.density), '--space-5': px(32, b.density),
  };
}
