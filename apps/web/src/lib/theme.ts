import { brand, themeVariables } from '@preveo/ui-tokens';

/** Clair ou sombre choisi sur cet appareil. Sans choix, l'app suit le système. */
const KEY = 'preveo-theme';
const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const isDark = () => (saved() ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
/** Le CSS sait choisir une couleur selon le mode, pas une image : il lui faut ce repère. */
const markTheme = () => { document.documentElement.dataset.theme = isDark() ? 'dark' : 'light'; };
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', markTheme);
export function setDark(dark: boolean) {
  try { localStorage.setItem(KEY, dark ? 'dark' : 'light'); } catch { /* navigation privée : le choix vaut pour cette visite */ }
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  markTheme();
}

export function applyTheme(override: Partial<typeof brand> = {}) {
  const b = { ...brand, ...override };
  for (const [name, value] of Object.entries(themeVariables(b))) document.documentElement.style.setProperty(name, value);
  const choice = saved();
  if (choice === 'dark' || choice === 'light') document.documentElement.style.colorScheme = choice;
  markTheme();
  let meta = document.querySelector<HTMLMetaElement>('meta[name=theme-color]');
  if (!meta) { meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.append(meta); }
  meta.content = b.color;
}
