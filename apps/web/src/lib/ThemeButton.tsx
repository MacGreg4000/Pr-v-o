import { Icon } from '@preveo/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isDark, setDark } from './theme.ts';

export function ThemeButton() {
  const { t } = useTranslation();
  const [dark, set] = useState(isDark);
  const toggle = () => { setDark(!dark); set(!dark); };
  const name = t(dark ? 'nav.light' : 'nav.dark');
  return <button type="button" className="bubble" onClick={toggle}><span className="bubble-body"><Icon name={dark ? 'sun' : 'moon'} /><span className="bubble-name">{name}</span></span></button>;
}
