// URLs vérifiées le 21/12/2026. N'ajouter AUCUNE URL non vérifiée.
export type LegalSource = { label: string; url: string };

export const LEGAL_TEXTS = {
  'LOI-1996': {
    label: 'Loi du 4 août 1996 relative au bien-être des travailleurs (Justel)',
    url: 'https://www.ejustice.just.fgov.be/cgi_loi/change_lg.pl?language=fr&la=F&cn=1996080400&table_name=loi',
  },
  'AR-2001-CTM': {
    label: 'Arrêté royal du 25 janvier 2001 — chantiers temporaires ou mobiles (SPF Emploi)',
    url: 'https://emploi.belgique.be/fr/themes/bien-etre-au-travail/lieux-de-travail/chantiers-temporaires-ou-mobiles',
  },
  'RGPT-281': {
    label: 'RGPT, articles 280 et 281 — contrôle des appareils de levage (SPF Emploi)',
    url: 'https://employment.belgium.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/art280_281_RGPT.pdf',
  },
  'CODE-JUSTEL': {
    label: 'Code du bien-être au travail — AR du 28 avril 2017 (Justel, consolidé)',
    url: 'https://www.ejustice.just.fgov.be/cgi_loi/change_lg.pl?language=fr&la=F&cn=2017042827&table_name=loi',
  },
} as const satisfies Record<string, LegalSource>;

export const SPF_CODE_HOME =
  'https://emploi.belgique.be/fr/themes/bien-etre-au-travail/principes-generaux/code-du-bien-etre-au-travail';

/** Clé = « Livre.Titre » en chiffres romains/arabes, ex. 'I.2', 'II.1'. */
export const CODE_TITLES: Record<string, LegalSource> = {
  'CODE': { label: 'Code du bien-être au travail (version coordonnée complète)', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code_du_bien-%C3%AAtre_au_travail.pdf' },
  'III.1': { label: 'Livre III, Titre 1 — Exigences de base relatives aux lieux de travail', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20III%20titre%201%20Exigences%20de%20base%20relatives%20aux%20lieux%20de%20travail.pdf' },
  'III.2': { label: 'Livre III, Titre 2 — Installations électriques', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20III%20titre%202%20Installations%20%C3%A9lectriques.pdf' },
  'III.3': { label: 'Livre III, Titre 3 — Prévention de l’incendie sur les lieux de travail', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20III%20titre%203%20Pr%C3%A9vention%20de%20l%E2%80%99incendie%20sur%20les%20lieux%20de%20travail.pdf' },
  'III.4': { label: 'Livre III, Titre 4 — Lieux présentant des risques dus aux atmosphères explosives', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20III%20titre%204%20Lieux%20pr%C3%A9sentant%20des%20risques%20dus%20aux%20atmosph%C3%A8res%20explosives.pdf' },
  'III.5': { label: 'Livre III, Titre 5 — Dépôts de liquides inflammables', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20III%20titre%205%20D%C3%A9p%C3%B4ts%20de%20liquides%20inflammables.pdf' },
  'III.6': { label: 'Livre III, Titre 6 — Dépôts de liquides inflammables', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20III%20titre%206%20D%C3%A9p%C3%B4ts%20de%20liquides%20inflammables.pdf' },
  'II.1': { label: 'Livre II, Titre 1 — SIPP', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20II%20titre%201%20SIPP.pdf' },
  'II.2': { label: 'Livre II, Titre 2 — Le service interne commun pour la prévention et la protection au travail', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20II%20titre%202%20Le%20service%20interne%20commun%20pour%20la%20pr%C3%A9vention%20et%20la%20protection%20au%20travail.pdf' },
  'II.3': { label: 'Livre II, Titre 3 — SEPP', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20II%20titre%203%20SEPP.pdf' },
  'II.4': { label: 'Livre II, Titre 4 — Formation et recyclage des conseillers en prévention', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20II%20titre%204%20Formation%20et%20recyclage%20des%20conseillers%20en%20pr%C3%A9vention.pdf' },
  'II.5': { label: 'Livre II, Titre 5 — Les services externes pour les contrôles techniques sur le lieu du travail', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20II%20titre%205%20Les%20services%20externes%20pour%20les%20contr%C3%B4les%20techniques%20sur%20le%20lieu%20du%20travail.pdf' },
  'II.6': { label: 'Livre II, Titre 6 — Laboratoires', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code_livre_2_titre_6_Laboratoires.pdf' },
  'II.7': { label: 'Livre II, Titre 7 — Comités PPT', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20II%20titre%207%20Comit%C3%A9s%20PPT.pdf' },
  'II.8': { label: 'Livre II, Titre 8 — Participation directe', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20II%20titre%208%20Participation%20directe.pdf' },
  'II.9': { label: 'Livre II, Titre 9 — Conseil Supérieur PPT', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20II%20titre%209%20Conseil%20Sup%C3%A9rieur%20PPT.pdf' },
  'IV.1': { label: 'Livre IV, Titre 1 — Définitions', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20IV%20titre%201%20D%C3%A9finitions.pdf' },
  'IV.2': { label: 'Livre IV, Titre 2 — Dispositions applicables à tous les équipements de travail', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20IV%20titre%202%20Dispositions%20applicables%20%C3%A0%20tous%20les%20%C3%A9quipements%20de%20travail.pdf' },
  'IV.3': { label: 'Livre IV, Titre 3 — Equipements de travail mobiles automoteurs ou non', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20IV%20titre%203%20Equipements%20de%20travail%20mobiles%20automoteurs%20ou%20non.pdf' },
  'IV.4': { label: 'Livre IV, Titre 4 — Equipements de travail servant au levage de charges', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20IV%20titre%204%20Equipements%20de%20travail%20servant%20au%20levage%20de%20charges.pdf' },
  'IV.5': { label: 'Livre IV, Titre 5 — Equipements de travail pour des travaux temporaires en hauteur', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20IV%20titre%205%20Equipements%20de%20travail%20pour%20des%20travaux%20temporaires%20en%20hauteur.pdf' },
  'IX.1': { label: 'Livre IX, Titre 1 — équipements de protection collective', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20IX%20titre%201%20%C3%A9quipements%20de%20protection%20collective.pdf' },
  'IX.2': { label: 'Livre IX, Titre 2 — équipements de protection individuelle', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20IX%20titre%202%20%C3%A9quipements%20de%20protection%20individuelle.pdf' },
  'I.1': { label: 'Livre I, Titre 1 — Dispositions introductives', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code_livre_I_titre_1_Dispositions_introductives.pdf' },
  'I.2': { label: 'Livre I, Titre 2 — Principes généraux relatifs à la politique du bien', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20I%20titre%202%20Principes%20g%C3%A9n%C3%A9raux%20relatifs%20%C3%A0%20la%20politique%20du%20bien.pdf' },
  'I.3': { label: 'Livre I, Titre 3 — Prévention des risques psychosociaux au travail', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20I%20titre%203%20Pr%C3%A9vention%20des%20risques%20psychosociaux%20au%20travail.pdf' },
  'I.4': { label: 'Livre I, Titre 4 — Mesures relatives à la surveillance de la santé des travailleurs', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20I%20titre%204%20Mesures%20relatives%20%C3%A0%20la%20surveillance%20de%20la%20sant%C3%A9%20des%20travailleurs.pdf' },
  'I.5': { label: 'Livre I, Titre 5 — Premiers secours', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20I%20titre%205%20Premiers%20secours.pdf' },
  'I.6': { label: 'Livre I, Titre 6 — Mesures en cas d’accident du travail', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20I%20titre%206%20Mesures%20en%20cas%20d%E2%80%99accident%20du%20travail.pdf' },
  'VIII.1': { label: 'Livre VIII, Titre 1 — Dispositions générales', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code_livre_VIII_titre_1_Dispositions_g%C3%A9n%C3%A9rales.pdf' },
  'VIII.2': { label: 'Livre VIII, Titre 2 — Ecrans de visualisation', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code_livre_VIII_titre_2_Ecrans_de_visualisation.pdf' },
  'VIII.3': { label: 'Livre VIII, Titre 3 — Manutention manuelle de charges', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code_livre_VIII_titre_3_Manutention_manuelle_de_charges.pdf' },
  'VIII.4': { label: 'Livre VIII, Titre 4 — Sièges de travail et sièges de repos', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code_livre_VIII_titre_4_Si%C3%A8ges_de_travail_et_si%C3%A8ges_de_repos.pdf' },
  'VII.1': { label: 'Livre VII, Titre 1 — Dispositions générales', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20VII%20titre%201%20Dispositions%20g%C3%A9n%C3%A9rales.pdf' },
  'VI.1': { label: 'Livre VI, Titre 1 — Agents chimiques', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20VI%20titre%201%20Agents%20chimiques.pdf' },
  'VI.2': { label: 'Livre VI, Titre 2 — Agents cancérigènes, mutagènes et reprotoxiques et agents possédant des propriétés perturbant le système endocrinien', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20VI%20titre%202%20Agents%20canc%C3%A9rig%C3%A8nes%2C%20mutag%C3%A8nes%20et%20reprotoxiques%20et%20agents%20poss%C3%A9dant%20des%20propri%C3%A9t%C3%A9s%20perturbant%20le%20syst%C3%A8me%20endocrinien.pdf' },
  'VI.3': { label: 'Livre VI, Titre 3 — Amiante', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20VI%20titre%203%20Amiante.pdf' },
  'VI.4': { label: 'Livre VI, Titre 4 — Dispositions spécifiques pour enleveurs d’amiante', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code_livre_VI_titre_4_Dispositions_sp%C3%A9cifiques_pour_enleveurs_d%E2%80%99amiante.pdf' },
  'V.1': { label: 'Livre V, Titre 1 — Ambiances thermiques', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20V%20titre%201%20Ambiances%20thermiques.pdf' },
  'V.2': { label: 'Livre V, Titre 2 — Bruit', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20V%20titre%202%20Bruit.pdf' },
  'V.3': { label: 'Livre V, Titre 3 — Vibrations', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20V%20titre%203%20Vibrations.pdf' },
  'V.4': { label: 'Livre V, Titre 4 — Travaux en milieu hyperbare', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20V%20titre%204%20Travaux%20en%20milieu%20hyperbare.pdf' },
  'V.5': { label: 'Livre V, Titre 5 — Rayonnements ionisants', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20V%20titre%205%20Rayonnements%20ionisants.pdf' },
  'V.6': { label: 'Livre V, Titre 6 — Rayonnements optiques artificiels', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20V%20titre%206%20Rayonnements%20optiques%20artificiels.pdf' },
  'V.7': { label: 'Livre V, Titre 7 — Champs électromagnétiques', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20V%20titre%207%20Champs%20%C3%A9lectromagn%C3%A9tiques.pdf' },
  'X.1': { label: 'Livre X, Titre 1 — Travailleurs de nuit et travailleurs postés', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20X%20titre%201%20Travailleurs%20de%20nuit%20et%20travailleurs%20post%C3%A9s.pdf' },
  'X.2': { label: 'Livre X, Titre 2 — Travail intérimaire', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20X%20titre%202%20Travail%20int%C3%A9rimaire.pdf' },
  'X.3': { label: 'Livre X, Titre 3 — Jeunes au travail', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20X%20titre%203%20Jeunes%20au%20travail.pdf' },
  'X.4': { label: 'Livre X, Titre 4 — Stagiaires', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20X%20titre%204%20Stagiaires.pdf' },
  'X.5': { label: 'Livre X, Titre 5 — Protection de la maternité', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20X%20titre%205%20Protection%20de%20la%20maternit%C3%A9.pdf' },
  'X.6': { label: 'Livre X, Titre 6 — Travailleurs domestiques et personnel de maison', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20X%20titre%206%20Travailleurs%20domestiques%20et%20personnel%20de%20maison.pdf' },
};

/** Normalise 'Art. I.2-6', 'i.2-6', 'I.2-6 §1' → { code: 'I.2-6', title: 'I.2' } ; 'ANN-II.1-1' = annexe II.1-1. */
export function parseLegalRef(input: string): { code: string; title: string } | null {
  const m = input.toUpperCase().match(/([IVX]+)\.(\d+)(?:-(\d+))?/);
  if (!m) return null;
  if (m[3] && /^\s*ANN/i.test(input)) return { code: `ANN-${m[1]}.${m[2]}-${m[3]}`, title: `${m[1]}.${m[2]}` };
  return { code: m[3] ? `${m[1]}.${m[2]}-${m[3]}` : `${m[1]}.${m[2]}`, title: `${m[1]}.${m[2]}` };
}

/** Résout une référence vers le lien profond vérifié (PDF du titre), sinon la page SPF. */
export function resolveLegalRef(input: string): LegalSource & { code: string } {
  const key = input.trim().toUpperCase();
  if (key in LEGAL_TEXTS) return { code: key, ...LEGAL_TEXTS[key as keyof typeof LEGAL_TEXTS] };
  const p = parseLegalRef(key);
  const src = p && CODE_TITLES[p.title];
  const name = p?.code.startsWith('ANN-') ? `Annexe ${p.code.slice(4)}` : `Art. ${p?.code}`;
  if (p && src) return { code: p.code, label: `${name} — ${src.label}`, url: src.url };
  return { code: key, label: 'Code du bien-être au travail (SPF Emploi)', url: SPF_CODE_HOME };
}
