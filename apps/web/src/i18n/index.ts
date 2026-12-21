import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { fr } from './fr.ts';

declare module 'i18next' { interface CustomTypeOptions { defaultNS: 'fr'; resources: { fr: typeof fr } } }
await i18next.use(initReactI18next).init({ lng: 'fr', fallbackLng: 'fr', defaultNS: 'fr', resources: { fr: { fr } }, interpolation: { escapeValue: false } });
export { i18next };
