/**
 * RÉGLAGES DU DESIGN. C'est le seul fichier à modifier pour changer l'aspect de toute l'app et des PDF.
 * `color` est la couleur dominante : dégradés, fonds, textes et ombres en sont calculés.
 * Elle porte du texte blanc : garder un contraste d'au moins 4,5 (vérifié par les tests).
 */
export const brand = {
  appName: 'Prévéo',
  /** Le bleu d'OpenBTP. */
  color: '#1f6bff',
  /** Couleur secondaire : écran ouvert dans le menu, raccourci principal, progression, personnes. Réglable par entreprise. */
  second: '#ff8a1f',
  /** Prend sa place quand l'entreprise a pris un rouge ou un orange sans choisir de couleur secondaire. */
  secondCool: '#22b8b0',
  /** Écart de teinte entre les deux bouts du dégradé, en degrés. OpenBTP passe du bleu au cyan. 0 = une seule teinte. */
  gradientShift: 38,
  font: 'Inter, "SF Pro Display", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif',
  /** 1 = angles ronds, 0.5 = angles doux, 0 = angles droits. */
  radius: 1,
  /** 1 = aéré, 0.8 = compact. */
  density: 1,
  /** Couleurs proposées aux entreprises dans Paramètres. Chacune peut aussi choisir la sienne. */
  presets: [
    { key: 'blue', color: '#1f6bff' },
    { key: 'teal', color: '#0b7a75' },
    { key: 'green', color: '#15803d' },
    { key: 'orange', color: '#c2410c' },
    { key: 'red', color: '#c81e3a' },
    { key: 'pink', color: '#c0267e' },
    { key: 'violet', color: '#6d3fe0' },
    { key: 'graphite', color: '#475569' },
  ],
  secondPresets: [
    { key: 'orange', color: '#ff8a1f' },
    { key: 'yellow', color: '#facc15' },
    { key: 'lime', color: '#84cc16' },
    { key: 'turquoise', color: '#22b8b0' },
    { key: 'blue', color: '#1f6bff' },
    { key: 'violet', color: '#6d3fe0' },
    { key: 'pink', color: '#e84393' },
    { key: 'red', color: '#e11d48' },
  ],
};
export type Brand = typeof brand;
