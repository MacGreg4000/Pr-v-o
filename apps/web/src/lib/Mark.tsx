export const Helmet = ({ size }: { size: number }) => <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d="M4.500 15.500a7.500 7.500 0 0 1 5-7.070V13a.7.7 0 0 0 1.400 0V7h2.200v6a.7.7 0 0 0 1.400 0V8.430a7.500 7.500 0 0 1 5 7.070z" /><rect x="2.500" y="16.500" width="19" height="2.600" rx="1.300" /></svg>;
/** Signe de l'app : un casque de chantier sur le dégradé de la couleur dominante. */
export const Mark = ({ size = 44 }: { size?: number }) => (
  <span className="mark-tile" style={{ width: size, height: size }} aria-hidden="true">
    <Helmet size={size * 0.62} />
  </span>
);
