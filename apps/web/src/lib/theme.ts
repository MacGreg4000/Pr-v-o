import { brand, themeVariables } from '@preveo/ui-tokens';

export function applyTheme(override: Partial<typeof brand> = {}) {
  const b = { ...brand, ...override };
  for (const [name, value] of Object.entries(themeVariables(b))) document.documentElement.style.setProperty(name, value);
  let meta = document.querySelector<HTMLMetaElement>('meta[name=theme-color]');
  if (!meta) { meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.append(meta); }
  meta.content = b.color;
}
