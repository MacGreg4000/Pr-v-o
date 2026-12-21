import type { SiteType } from './model.ts';

export const CODE_BOOKS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'] as const;
export type CodeBook = (typeof CODE_BOOKS)[number];
export const PERFORMERS = ['internal', 'sect', 'approved_body', 'supplier', 'expert'] as const;
export type Performer = (typeof PERFORMERS)[number];

export type ChecklistItem = { key: string; label: string; codeBooks: CodeBook[] };
type Control = { code: string; label: string; months: number | null; legalMax?: number; by: Performer; basis: 'legal' | 'company' | 'manufacturer'; ref: string | null };
/** Contrôle qui ne vise que les produits notés CMR. */
export const CMR_ONLY = 'CMR_RISK';
export type InventoryDefinition = { code: string; label: string; book: CodeBook; enabled: boolean; hint: string; controls: Control[]; checklist: string[] };

const periodic = (by: Performer, ref: string | null, months: number | null = null, legal = false, label = 'Contrôle périodique'): Control =>
  ({ code: 'PERIODIC', label, months, ...(legal && months ? { legalMax: months } : {}), by, basis: legal ? 'legal' : 'company', ref });
const legal = (code: string, label: string, months: number, by: Performer, ref: string): Control => ({ code, label, months, legalMax: months, by, basis: 'legal', ref });
const SHORT = ['Identification lisible', 'Bon état visible', 'Protections en place', 'Dernier rapport disponible'];

/** Catalogue de docs/INVENTAIRES.md §2. « months: null » = périodicité à compléter : l'app ne l'invente pas. */
export const INVENTORY_CATALOG: InventoryDefinition[] = [
  { code: 'CHEMICALS', label: 'Produits dangereux', book: 'VI', enabled: true, hint: 'Produits avec un pictogramme de danger', controls: [{ code: 'SDS_REVIEW', label: 'Demander au fournisseur si une fiche plus récente existe', months: 12, by: 'internal', basis: 'company', ref: 'VI.1-27' }, legal('CMR_RISK', 'Analyse des risques (produit CMR)', 12, 'internal', 'VI.2-3')],
    checklist: ['Produit encore utilisé', 'Emplacement exact', "Étiquette lisible, y compris sur les récipients transvasés", 'Fiche de sécurité disponible sur place', 'Version demandée au fournisseur', 'Stockage et rétention adaptés', 'Incompatibles séparés', 'EPI indiqués disponibles'] },
  { code: 'LADDERS', label: 'Échelles, escabeaux, marchepieds', book: 'IV', enabled: true, hint: 'Tout moyen de monter', controls: [periodic('internal', 'IV.5-5')],
    checklist: ['Numéro lisible', 'Montants droits, sans fissure', 'Échelons fixés, propres, non glissants', 'Pieds antidérapants présents', 'Blocages et charnières en état', "Sangle ou limiteur d'écartement en état", 'Pictogrammes et charge maximale lisibles', 'Rangement correct'] },
  { code: 'FIRE', label: 'Équipements incendie', book: 'III', enabled: true, hint: 'Extincteurs, dévidoirs, détection', controls: [periodic('supplier', 'III.3-22', 12, true)],
    checklist: ['À sa place et visible', 'Accès dégagé', 'Signalisation présente', 'Pression dans la zone verte', 'Scellé intact', 'Flexible en état', 'Date du dernier contrôle visible'] },
  { code: 'FIRST_AID', label: 'Matériel de premiers secours', book: 'I', enabled: true, hint: 'Boîtes de secours, défibrillateur', controls: [{ code: 'PRESENCE', label: 'Vérifier la présence et le contenu', months: null, by: 'internal', basis: 'company', ref: 'I.5-4' }],
    checklist: ["Contenu complet selon la liste de l'entreprise", 'Dates de péremption', 'Emplacement signalé', 'Accès libre', 'Coordonnées des secouristes à jour'] },
  { code: 'ELECTRICAL', label: 'Installations électriques', book: 'III', enabled: true, hint: 'Installation du bâtiment', controls: [periodic('approved_body', 'III.2-14')], checklist: SHORT },
  { code: 'MACHINES', label: 'Machines et équipements de travail', book: 'IV', enabled: true, hint: 'Machines fixes et outils électriques', controls: [periodic('internal', 'IV.2-14')],
    checklist: ['Protecteurs en place', "Arrêt d'urgence testé", 'Commandes identifiées', 'Câbles et prises en état', 'Pas de fuite', 'Instructions affichées', 'Consignation possible'] },
  { code: 'LIFTING', label: 'Appareils et accessoires de levage', book: 'IV', enabled: false, hint: 'Ponts, palans, élingues, crochets', controls: [legal('LIFTING_12M', 'Visite complète', 12, 'sect', 'RGPT-281'), legal('LIFTING_3M', 'Câbles, chaînes, crochets, freins', 3, 'sect', 'RGPT-281')], checklist: SHORT },
  { code: 'LIFTS', label: 'Ascenseurs', book: 'IV', enabled: false, hint: 'Ascenseurs et monte-charge', controls: [periodic('sect', null)], checklist: SHORT },
  { code: 'FALL_PPE', label: 'EPI antichute', book: 'IX', enabled: false, hint: 'Harnais, longes, points d’ancrage', controls: [periodic('sect', 'IX.2-26', 12, true)],
    checklist: ['Numéro et notice présents', 'Sangles et coutures intactes', 'Connecteurs fonctionnels', 'Indicateur de chute intact', 'Rapport du SECT de moins de 12 mois'] },
  { code: 'PPE', label: 'Autres EPI', book: 'IX', enabled: false, hint: 'Casques, gants, chaussures, masques', controls: [{ code: 'EXPIRY', label: 'Vérifier la date de péremption', months: null, by: 'internal', basis: 'manufacturer', ref: 'IX.2-23' }], checklist: SHORT },
  { code: 'SCAFFOLDS', label: 'Échafaudages', book: 'IV', enabled: false, hint: 'Fixes ou roulants', controls: [{ code: 'CHECK', label: 'Vérification', months: null, by: 'internal', basis: 'company', ref: 'IV.5-7' }], checklist: SHORT },
  { code: 'VEHICLES', label: 'Chariots et engins mobiles', book: 'IV', enabled: false, hint: 'Chariots élévateurs, transpalettes, nacelles', controls: [periodic('internal', 'IV.2-14')], checklist: SHORT },
  { code: 'RACKS', label: 'Rayonnages', book: 'IV', enabled: false, hint: 'Rayonnages à palettes', controls: [periodic('internal', 'IV.2-14')],
    checklist: ['Montants et lisses sans déformation', 'Goupilles présentes', 'Charge maximale affichée', 'Fixation au sol', 'Protections de pied en place'] },
  { code: 'CPE', label: 'Protections collectives', book: 'IX', enabled: false, hint: 'Garde-corps, filets, aspirations', controls: [{ ...periodic('internal', 'IX.1-19'), basis: 'manufacturer' }], checklist: SHORT },
  { code: 'HVAC_GAS', label: 'Gaz, chauffage, climatisation', book: 'III', enabled: false, hint: 'Chaudières, climatiseurs, conduites de gaz', controls: [periodic('approved_body', 'III.3-22')], checklist: SHORT },
  { code: 'PRESSURE', label: 'Appareils sous pression', book: 'IV', enabled: false, hint: 'Compresseurs, réservoirs', controls: [periodic('expert', null)], checklist: SHORT },
  { code: 'ASBESTOS', label: 'Amiante', book: 'VI', enabled: false, hint: 'À vérifier pour chaque bâtiment', controls: [legal('UPDATE', "Actualiser l'inventaire", 12, 'internal', 'VI.3-4'), legal('CONDITION', "Évaluer l'état", 12, 'internal', 'VI.3-11')], checklist: SHORT },
  { code: 'FUEL_TANKS', label: 'Dépôts de liquides inflammables', book: 'III', enabled: false, hint: 'Citernes, stockages', controls: [{ code: 'TIGHTNESS', label: "Contrôle d'étanchéité", months: null, by: 'expert', basis: 'company', ref: 'III.5-22' }], checklist: SHORT },
  { code: 'EMISSIONS', label: "Points d'émission air et eau", book: 'II', enabled: false, hint: 'Cheminées, rejets', controls: [], checklist: SHORT },
  { code: 'TRAINING', label: 'Formations et habilitations', book: 'I', enabled: false, hint: 'Secouristes, BA4/BA5, caristes', controls: [legal('FIRST_AID_REFRESH', 'Recyclage des secouristes', 12, 'approved_body', 'I.5-9'), { code: 'BA4_BA5', label: 'Compétence électrique', months: null, by: 'internal', basis: 'company', ref: 'ANN-III.2-2' }], checklist: SHORT },
];
export const inventoryDefinition = (code: string) => INVENTORY_CATALOG.find((d) => d.code === code);
export const toItems = (labels: readonly string[], book: CodeBook): ChecklistItem[] => labels.map((label, i) => ({ key: `p${i + 1}`, label, codeBooks: [book] }));

/** Points proposés pour une visite, à relire par le conseiller en prévention. Chaque entreprise les modifie dans les Paramètres. */
const COMMON: [CodeBook, string][] = [
  ['III', 'Voies de circulation et sorties dégagées'], ['III', 'Sorties de secours signalées et ouvrables'], ['III', 'Extincteurs accessibles et signalés'], ['III', 'Éclairage suffisant'],
  ['III', 'Sols propres, secs et sans trou'], ['III', 'Installation électrique sans défaut visible'], ['I', 'Boîte de secours complète et accessible'], ['III', 'Sanitaires et réfectoire propres'],
];
const BY_SITE: Record<SiteType, [CodeBook, string][]> = {
  bureau: [['VIII', 'Sièges et écrans réglables et bien réglés'], ['V', 'Température et aération correctes'], ['III', 'Câbles rangés, pas de multiprise en série'], ['VIII', 'Rangements lourds à hauteur accessible']],
  entrepot: [['IV', 'Rayonnages sans déformation, charge affichée'], ['IV', 'Chariots contrôlés et en bon état'], ['III', 'Piétons et engins séparés'], ['VIII', 'Aides à la manutention disponibles'], ['IX', 'Chaussures de sécurité portées'], ['III', 'Quais protégés contre les chutes']],
  atelier: [['IV', 'Protecteurs des machines en place'], ['IV', "Arrêts d'urgence accessibles et testés"], ['VI', 'Produits dangereux étiquetés et sur rétention'], ['VI', 'Aspiration des poussières et fumées en marche'], ['V', 'Bruit : protections disponibles et portées'], ['IX', 'EPI adaptés et portés'], ['IV', 'Appareils de levage contrôlés']],
  commerce: [['III', 'Réserve rangée, hauteurs stables'], ['IV', 'Échelles et marchepieds en bon état'], ['VIII', 'Manutention des colis organisée'], ['III', 'Accès du public sans risque de chute']],
  chantier: [['IV', 'Échafaudages et échelles stables et contrôlés'], ['IX', 'Protections contre les chutes en place'], ['IX', 'Casque, chaussures et gilet portés'], ['III', 'Zone balisée et fermée au public'], ['IV', 'Outils électriques et câbles en état'], ['IV', 'Tranchées et fouilles protégées'], ['III', 'Déchets évacués, circulation dégagée']],
  autre: [['IV', 'Équipements de travail en bon état'], ['IX', 'EPI nécessaires disponibles et portés']],
};
export const defaultVisitChecklist = (type: SiteType): ChecklistItem[] => [...COMMON, ...BY_SITE[type]].map(([book, label], i) => ({ key: `p${i + 1}`, label, codeBooks: [book] }));
