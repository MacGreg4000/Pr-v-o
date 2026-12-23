/** Dessin en deux versions, claire et sombre : la feuille de style montre celle du mode en cours. */
export const Themed = ({ name, size }: { name: 'icon' | 'shield'; size?: number }) => (
  <>
    <img className="on-light" src={`/${name}-light.svg`} width={size} height={size} alt="" />
    <img className="on-dark" src={`/${name}.svg`} width={size} height={size} alt="" />
  </>
);
/** Icône de l'app. L'écran d'accueil du téléphone et l'onglet du navigateur ont la version claire. */
export const Mark = ({ size = 44 }: { size?: number }) => <span className="mark"><Themed name="icon" size={size} /></span>;
