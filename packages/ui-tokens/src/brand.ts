/**
 * RÉGLAGES DU DESIGN. C'est le seul fichier à modifier pour changer l'aspect de toute l'app et des PDF.
 * `color` porte du texte blanc : garder un contraste d'au moins 4,5 (vérifié par les tests).
 */
export const brand = {
  appName: 'Prévéo',
  color: '#0a5db8',
  font: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  /** 1 = angles ronds, 0.5 = angles doux, 0 = angles droits. */
  radius: 1,
  /** 1 = aéré, 0.8 = compact. */
  density: 1,
  /** Couleurs proposées aux entreprises dans Paramètres. */
  presets: [
    { key: 'blue', color: '#0a5db8' },
    { key: 'teal', color: '#0b6470' },
    { key: 'green', color: '#1c6b45' },
    { key: 'violet', color: '#5a41a5' },
    { key: 'graphite', color: '#3d4a5c' },
  ],
};
export type Brand = typeof brand;
