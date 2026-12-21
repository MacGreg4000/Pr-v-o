import type { Site } from '@preveo/shared';

/** Illustrations de l'app : des ouvriers et des bâtiments faits de formes simples, coloriés par le thème. */
type WorkerProps = { x: number; y: number; s?: number; skin: 1 | 2 | 3; hat?: 'sign' | 'white' | 'pale'; vest?: 'sign' | 'white' };
const HAT = { sign: 'var(--sign)', white: 'var(--on-brand)', pale: 'var(--art-mid)' };

/** Une personne casquée. (x, y) est le centre de la visière, une unité vaut s. */
export function Worker({ x, y, s = 1, skin, hat = 'sign', vest = 'sign' }: WorkerProps) {
  const face = `var(--art-skin-${skin})`;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-104 260V146q0-44 44-50L-22 88h44l38 8q44 6 44 50v114z" fill={HAT[vest]} />
      <path d="M22 88l38 8q44 6 44 50v114H40z" fill="var(--art-ink)" opacity=".14" />
      <path d="M-62 97h26v163h-26zM36 97h26v163H36zM-104 178h208v24h-208z" fill="var(--art-pale)" />
      <path d="M-22 60h44v30L0 116l-22-26z" fill={face} /><path d="M-22 74q22 18 44 0v16L0 116l-22-26z" fill="var(--art-ink)" opacity=".18" />
      <path d="M-46 0h92v30a46 46 0 0 1-92 0z" fill={face} /><path d="M8 0h38v30a46 46 0 0 1-46 46q30-24 8-76z" fill="var(--art-ink)" opacity=".12" />
      <circle cx="-17" cy="27" r="4.5" fill="var(--art-ink)" /><circle cx="17" cy="27" r="4.5" fill="var(--art-ink)" />
      <path d="M-13 47q13 10 26 0" fill="none" stroke="var(--art-ink)" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M-60 2a60 62 0 0 1 120 0z" fill={HAT[hat]} /><path d="M14-59a60 62 0 0 1 46 61H22q6-34-8-61z" fill="var(--art-ink)" opacity=".14" />
      <path d="M-13-66h26q5 0 5 6V2h-36v-62q0-6 5-6z" fill={HAT[hat]} /><path d="M-18-34V2M18-34V2" stroke="var(--art-ink)" strokeOpacity=".28" strokeWidth="4" />
      <rect x="-72" y="-3" width="144" height="13" rx="6" fill={HAT[hat]} /><path d="M-46 10h92v7q-46-9-92 0z" fill="var(--art-ink)" opacity=".22" />
    </g>
  );
}

const Triangle = ({ x, y, s }: { x: number; y: number; s: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}><path d="M0-92L104 88H-104z" fill="var(--sign)" stroke="var(--sign)" strokeWidth="18" strokeLinejoin="round" /><path d="M-13-38h26l-6 72H-7z" fill="var(--art-ink)" /><circle cy="58" r="14" fill="var(--art-ink)" /></g>
);

const scenes = {
  home: <><circle cx="400" cy="210" r="190" fill="var(--brand-light)" /><Worker x={250} y={190} s={0.92} skin={2} hat="white" /><Worker x={545} y={196} s={0.92} skin={3} hat="pale" vest="white" /><Worker x={398} y={134} s={1.22} skin={1} /></>,
  teams: <><path d="M300 170v50M130 230v-24h340v24" fill="none" stroke="var(--on-brand)" strokeWidth="10" /><circle cx="300" cy="94" r="92" fill="var(--brand-light)" /><clipPath id="art-round"><path d="M200-60h200V94a92 92 0 0 1-184 0H200z" /></clipPath><g clipPath="url(#art-round)"><Worker x={300} y={74} s={0.66} skin={2} hat="white" /></g><Worker x={130} y={258} s={0.7} skin={1} /><Worker x={300} y={258} s={0.7} skin={3} hat="pale" vest="white" /><Worker x={470} y={258} s={0.7} skin={2} /></>,
  members: <><Worker x={90} y={206} s={0.9} skin={3} hat="pale" vest="white" /><Worker x={510} y={206} s={0.9} skin={1} hat="white" /><Worker x={300} y={206} s={0.9} skin={2} /></>,
  sites: (
    <><circle cx="452" cy="120" r="66" fill="var(--sign)" />
      <path d="M30 400V190l80-56v56l80-56v56l80-56v266z" fill="var(--on-brand)" /><path d="M270 134v266h-52V170z" fill="var(--art-mid)" />
      <path d="M62 232h36v36H62zM126 232h36v36h-36zM62 300h36v36H62zM126 300h36v36h-36z" fill="var(--brand)" />
      <path d="M270 400V214h330v186z" fill="var(--brand-light)" /><path d="M250 214l185-54 185 54v18H250z" fill="var(--art-pale)" /><path d="M340 400V276h190v124z" fill="var(--brand-deep)" /><path d="M340 292h190M340 312h190M340 332h190" stroke="var(--brand-light)" strokeWidth="6" />
      <path d="M190 66h22v88h-22z" fill="var(--sign)" /></>
  ),
  company: <><rect x="330" y="40" width="230" height="230" rx="10" fill="var(--on-brand)" /><path d="M385 158l42 42 80-92" fill="none" stroke="var(--brand)" strokeWidth="26" /><circle cx="150" cy="150" r="112" fill="var(--brand-light)" stroke="var(--on-brand)" strokeWidth="12" /><Worker x={150} y={140} s={0.8} skin={2} hat="white" vest="white" /><Triangle x={330} y={238} s={0.9} /></>,
  account: <><path d="M210 190v-60a90 90 0 0 1 180 0v60" fill="none" stroke="var(--on-brand)" strokeWidth="36" /><rect x="160" y="176" width="280" height="260" rx="12" fill="var(--sign)" /><path d="M360 176h68q12 0 12 12v248h-80z" fill="var(--art-ink)" opacity=".12" /><circle cx="300" cy="272" r="30" fill="var(--art-ink)" /><path d="M288 284h24l12 80h-48z" fill="var(--art-ink)" /></>,
};
export const Art = ({ scene }: { scene: keyof typeof scenes }) => <svg viewBox="0 0 600 340" preserveAspectRatio="xMaxYMax meet">{scenes[scene]}</svg>;

/** Grande figure des écrans de connexion. */
export const CoverArt = () => (
  <svg viewBox="-330 -300 660 620" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><circle cy="60" r="290" fill="var(--brand-light)" /><Worker x={0} y={-60} s={2} skin={1} /></svg>
);

const buildings: Record<Site['siteType'], React.ReactNode> = {
  bureau: <><path d="M60 150V22h80v128z" fill="var(--brand)" /><path d="M74 38h20v16H74zM106 38h20v16h-20zM74 66h20v16H74zM106 66h20v16h-20zM74 94h20v16H74zM106 94h20v16h-20z" fill="var(--art-pale)" /><path d="M90 150v-26h20v26z" fill="var(--sign)" /></>,
  entrepot: <><path d="M20 150V72l80-34 80 34v78z" fill="var(--brand)" /><path d="M52 150V88h96v62z" fill="var(--art-pale)" /><path d="M60 150v-30h30v30zM94 150v-30h30v30zM77 116V88h30v28z" fill="var(--sign)" /></>,
  atelier: <><path d="M24 150V74l38-30v30l38-30v30l38-30v106z" fill="var(--brand)" /><path d="M150 150V20h16v130z" fill="var(--sign)" /><path d="M40 92h22v20H40zM74 92h22v20H74zM108 92h22v20h-22z" fill="var(--art-pale)" /></>,
  commerce: <><path d="M30 150V60h140v90z" fill="var(--brand)" /><path d="M22 60l12-28h132l12 28v16H22z" fill="var(--sign)" /><path d="M46 92h58v36H46zM118 92h34v58h-34z" fill="var(--art-pale)" /></>,
  chantier: <><path d="M70 150V12h14v138z" fill="var(--sign)" /><path d="M30 22h150v12H30z" fill="var(--sign)" /><path d="M150 34v34" stroke="var(--art-ink)" strokeWidth="4" /><path d="M128 68h44v22h-44zM96 150v-42h84v42z" fill="var(--brand)" /><path d="M108 120h16v16h-16zM140 120h16v16h-16z" fill="var(--art-pale)" /></>,
  autre: <><path d="M40 150V70l60-44 60 44v80z" fill="var(--brand)" /><path d="M84 150v-44h32v44z" fill="var(--sign)" /></>,
};
export const Building = ({ type }: { type: Site['siteType'] }) => <svg viewBox="0 0 200 150" aria-hidden="true">{buildings[type]}</svg>;
