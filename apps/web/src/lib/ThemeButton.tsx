import { Icon } from '@preveo/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isDark, setDark } from './theme.ts';

export function ThemeButton({ round }: { round?: boolean }) {
  const { t } = useTranslation();
  const [dark, set] = useState(isDark);
  const toggle = () => { setDark(!dark); set(!dark); };
  const name = t(dark ? 'nav.light' : 'nav.dark');
  if (round) return <button type="button" className="icon-button" aria-label={name} title={name} onClick={toggle}><Icon name={dark ? 'sun' : 'moon'} /></button>;
  return <button type="button" className="bubble" onClick={toggle}><span className="bubble-body"><Icon name={dark ? 'sun' : 'moon'} /><span className="bubble-name">{name}</span></span></button>;
}
