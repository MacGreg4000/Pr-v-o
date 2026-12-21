# INVENTAIRES — Catalogue, contrôles et checklists de départ

Complète le module 8 de `MODULES_V1.md`. Textes relus le 21/12/2026 dans le Code du bien-être au travail publié par le SPF Emploi (version du 13/06/2026) et dans les articles 280 et 281 du RGPT publiés par le SPF. Même légende que `CHECKLIST_CONFORMITE.md` : ✅ relu, 📄 non relu, ⚠️ à confirmer.

## 1. Ce que la loi demande au SIPP

L'annexe II.1-1 du Code fixe la documentation que le SIPP tient à jour (art. II.1-6 §1er 1° h) ✅. Trois points sont des inventaires :
- l'inventaire des appareils et machines à faire contrôler par un SECT ;
- la liste **et la localisation** des substances et mélanges dangereux utilisés ;
- la liste et les données des points d'émission polluant l'air et l'eau.

S'y ajoutent l'amiante, les équipements incendie et les autres contrôles ci-dessous.

## 2. Catalogue

« Proposé » = coché par défaut à la création de l'entreprise. Tout se coche et se décoche dans les Paramètres. Une périodicité vide reste **à compléter** : l'app ne l'invente pas.

| Code | Inventaire | Livre | Proposé | Contrôle | Périodicité | Fait par | Référence |
|---|---|---|---|---|---|---|---|
| `CHEMICALS` | Produits dangereux | VI | Oui | `SDS_REVIEW` Vérifier la fiche de sécurité | 12 mois, choix de l'app | Interne | ANN-II.1-1, VI.1-6, VI.1-27 ✅ |
| | | | | `CMR_RISK` Analyse des risques, si produit CMR | **12 mois, légal** | Interne | VI.2-3 ✅ |
| `LADDERS` | Échelles, escabeaux, marchepieds | IV | Oui | `PERIODIC` | À compléter : aucune durée dans le Code | Interne, personne compétente | IV.2-14, IV.5-5 ✅ |
| `FIRE` | Équipements incendie | III | Oui | `PERIODIC` | **12 mois, légal**, sauf règle plus stricte | Fournisseur ou interne | III.3-22, III.3-24 ✅ |
| `FIRST_AID` | Matériel de premiers secours | I | Oui | `PRESENCE` | À compléter : « régulièrement » | Interne | I.5-4 ✅ |
| `ELECTRICAL` | Installations électriques | III | Oui | `PERIODIC` | À compléter selon le RGIE | Organisme agréé | III.2-14 ✅ ; durée du RGIE 📄 |
| `MACHINES` | Machines et équipements de travail | IV | Oui | `PERIODIC` | À compléter | Interne ou externe | IV.2-14 ✅ |
| `LIFTING` | Appareils et accessoires de levage | IV | Non | `LIFTING_12M` Visite complète | **12 mois, légal** | SECT | RGPT-281 ✅ |
| | | | | `LIFTING_3M` Câbles, chaînes, crochets, freins | **3 mois, légal** ; jusqu'à 12 mois sur avis du SECT, pour un usage rare et des marchandises seules | SECT | RGPT-281 ✅ |
| `LIFTS` | Ascenseurs | IV | Non | `PERIODIC` | À compléter : l'art. 281 du RGPT ne s'y applique plus | SECT | AR du 9 mars 2003 📄 |
| `FALL_PPE` | EPI antichute | IX | Non | `PERIODIC` | **12 mois, légal**, et après chaque chute | SECT | IX.2-26 ✅ |
| `PPE` | Autres EPI | IX | Non | `EXPIRY` Date de péremption | Date du fabricant | Interne | IX.2-23 ✅ |
| `SCAFFOLDS` | Échafaudages | IV | Non | `CHECK` | À compléter | Personne compétente | IV.5-7, IV.5-13 ✅ |
| `VEHICLES` | Chariots et engins mobiles | IV | Non | `PERIODIC` | À compléter ; levage de personnes : voir `LIFTING` | Selon l'engin | IV.2-14 ✅ |
| `RACKS` | Rayonnages | IV | Non | `PERIODIC` | À compléter | Interne | IV.2-14 ⚠️ |
| `CPE` | Protections collectives | IX | Non | `PERIODIC` | Notice du fabricant | Personne compétente ou SECT | IX.1-19 ✅ |
| `HVAC_GAS` | Gaz, chauffage, climatisation | III | Non | `PERIODIC` | À compléter selon leur législation | Selon l'installation | III.3-22 §2 ✅ |
| `PRESSURE` | Appareils sous pression | IV | Non | `PERIODIC` | À compléter | À compléter | 📄 |
| `ASBESTOS` | Amiante | VI | Non | `UPDATE` Actualiser l'inventaire | **12 mois, légal**, et après tout changement | Interne ; expert pour l'établir ou l'étendre | VI.3-4, VI.3-6 ✅ |
| | | | | `CONDITION` Évaluer l'état, si amiante présent | **12 mois, légal** | Interne | VI.3-11 ✅ |
| `FUEL_TANKS` | Dépôts de liquides inflammables | III | Non | `TIGHTNESS` | À compléter selon le code de conception | Expert | III.5-22 ✅ |
| `EMISSIONS` | Points d'émission air et eau | II | Non | Aucun | — | — | ANN-II.1-1 ✅ |
| `TRAINING` | Formations et habilitations | I | Non | `FIRST_AID_REFRESH` Recyclage des secouristes | **12 mois, légal** ; 24 mois sous conditions | Institution reconnue | I.5-9 ✅ |
| | | | | `BA4_BA5` Compétence électrique | À compléter | Employeur | ANN-III.2-2 ✅ |
| `OTHER` | Inventaire créé par l'entreprise | Au choix | Non | Libre | Libre | Libre | Libre |

Notes :
- **Livre** : livre du Code proposé par défaut, modifiable par type ou par élément. Ascenseurs, rayonnages et appareils sous pression sont classés au livre IV par choix de l'app.
- **Amiante** : demander à chaque entreprise si le bâtiment est concerné. L'obligation d'inventaire vise tous les bâtiments de l'employeur, sauf exceptions de l'art. VI.3-4 ; ne jamais conclure « pas concerné » à sa place.
- **« Légal »** : limite maximale. L'entreprise peut toujours contrôler plus souvent. Aller au-delà demande un motif écrit.
- **IV.2-14** : les résultats sont consignés et tenus à disposition ; un équipement utilisé hors de l'entreprise est accompagné d'une preuve de sa dernière vérification. Le PDF sur le téléphone, ouvert par QR code, est prévu en V2.

### Exclus de l'app
Le registre des premiers secours (il nomme les victimes, art. I.5-6 §3), les registres nominatifs d'exposition (amiante VI.3-29, CMR VI.2-12, agents biologiques VII.1-10) et les listes de vaccination. Ils touchent à la santé des personnes. L'app peut seulement rappeler qu'ils existent.

## 3. Produits dangereux : règles

- **Champs** : nom, site et emplacement, fournisseur, usage, quantité maximale, mentions de danger (codes H), CAS, CMR oui/non, fiche de sécurité (PDF, langue, date de révision, date de réception).
- **Aucune durée de validité légale de la fiche de sécurité n'a été trouvée.** Sa mise à jour revient au fournisseur (REACH, art. 31 §9 📄). Les 12 mois sont donc un rappel interne : « demander au fournisseur s'il existe une version plus récente ». L'app ne dit jamais qu'une fiche est « périmée ».
- **Nouvelle version reçue** : l'app garde l'ancienne, compare les codes H et, s'ils changent, crée l'action « Revoir l'analyse des risques » (art. VI.1-7 : analyse actualisée en cas de changement) ✅.
- **Accès** : la fiche de sécurité est lisible par tous les membres du site, y compris `reader`, même hors réseau (art. VI.1-27 : accès des travailleurs) ✅.
- **Conservation** : 10 ans après la dernière utilisation selon REACH art. 36 📄, à confirmer avec le juriste (O6). Un produit retiré est archivé, jamais effacé.
- CMR non déterminé : l'app le demande. Elle ne le déduit pas des codes H.

## 4. Checklists de départ

Points **proposés**, à valider par Grégory avant livraison. Réponse OK / NOK / Sans objet. Chaque entreprise les copie, les modifie et en ajoute.

| Inventaire | Points |
|---|---|
| Échelles, escabeaux | Numéro lisible · Montants droits, sans fissure · Échelons fixés, propres, non glissants · Pieds antidérapants présents · Blocages et charnières en état · Sangle ou limiteur d'écartement en état · Pictogrammes et charge maximale lisibles · Rangement correct |
| Produits dangereux | Produit encore utilisé · Emplacement exact · Étiquette lisible, y compris sur les récipients transvasés · Fiche de sécurité disponible sur place · Version demandée au fournisseur · Stockage et rétention adaptés · Incompatibles séparés · EPI indiqués disponibles |
| Équipements incendie | À sa place et visible · Accès dégagé · Signalisation présente · Pression dans la zone verte · Scellé intact · Flexible en état · Date du dernier contrôle visible |
| Premiers secours | Contenu complet selon la liste de l'entreprise · Dates de péremption · Emplacement signalé · Accès libre · Coordonnées des secouristes à jour |
| Machines | Protecteurs en place · Arrêt d'urgence testé · Commandes identifiées · Câbles et prises en état · Pas de fuite · Instructions affichées · Consignation possible |
| EPI antichute | Numéro et notice présents · Sangles et coutures intactes · Connecteurs fonctionnels · Indicateur de chute intact · Rapport du SECT de moins de 12 mois |
| Rayonnages | Montants et lisses sans déformation · Goupilles présentes · Charge maximale affichée · Fixation au sol · Protections de pied en place |
| Autres types | Modèle court : identification lisible, bon état visible, protections en place, dernier rapport disponible |
