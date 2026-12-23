# ARCHITECTURE — Prévéo

Architecture cible. Les raisons des choix et les points encore ouverts sont dans `DECISIONS.md`.

## 1. Vue d'ensemble

```
[Webapp installable]  React, téléphone + tablette + ordinateur
   ├─ en ligne : tout
   └─ hors réseau : visites, contrôles, actions (IndexedDB)  ── HTTPS ─► [web] Nginx ─ /api ─► [api] Fastify
                                                                                                │        │
                                                                                       [db] PostgreSQL   Stockage médias
```

**Une seule application web (PWA)**, une adresse, un compte, le même design partout. L'écran s'adapte :
- **Téléphone** : visites, constats, photos, signature, contrôles, « À faire ». Fonctionne sans réseau.
- **Ordinateur** : tableau de bord, analyses, inventaires, plans, import, membres. En ligne.

Une app native pourra venir plus tard **si un besoin réel le justifie** (voir §3) : l'API, la synchro et les règles de `packages/shared` ne changeraient pas.

## 2. Monorepo

pnpm workspaces, Node.js **26 LTS**, TypeScript strict.

```
preveo/
├── apps/
│   ├── web/             # React + Vite, PWA : téléphone et ordinateur
│   └── api/             # Fastify + Drizzle, migrations SQL
├── packages/
│   ├── shared/          # schémas zod, énumérations, legal-refs, règles d'échéances
│   ├── ui/              # composants React : boutons, panneaux, tableaux, graphiques
│   ├── exports/         # une définition de colonnes par liste → PDF, .xlsx, .csv
│   ├── report/          # modèles pdfmake : même code dans le navigateur et sur le serveur
│   └── ui-tokens/       # couleurs, espacements, rayons, statuts : charte de la famille
├── docker-compose.yml
├── .env.example
└── docs/
```

### Reprise de BTP-Report Visite
L'app sœur (`AppBTP/visite-chantier`) est une app Expo : ses composants d'écran ne tournent pas tels quels dans la webapp. On reprend donc son **design, ses parcours et sa logique**, réécrits en React web, sans modifier BTP-Report.

| Élément de BTP-Report | Usage dans Prévéo |
|---|---|
| `SignatureView`, `ZoomView`, `photo/annotate` | Même geste et même rendu, réécrits avec un canvas |
| `lib/reportHtml.ts`, `lib/report.ts` | Contenu et mise en page de référence pour `packages/report` |
| `theme/index.ts`, `components/ui.tsx` | Valeurs reprises dans `packages/ui-tokens` ; composants réécrits |
| Structure `i18n` | Reprise ; textes FR puis NL |
| Plans et repères | V2 |
| Schéma SQLite | À refaire selon `SCHEMA.md` |

### Charte commune
> **Remplacé par D43** : la partie visuelle ci-dessous n'est plus suivie, l'app reprend le design d'OpenBTP.

BTP-Report est la **référence visuelle** de la famille. `packages/ui-tokens` reprend `theme/index.ts` sans le modifier :

| Élément | Clair | Sombre |
|---|---|---|
| Fond / surface secondaire | `#FFFFFF` / `#F0F3F7` | `#07101D` / `#18283F` |
| Texte / texte discret | `#15181E` / `#7A8190` | `#F3F4F6` / `#9197A3` |
| Accent | `#0A5DB8` | `#5FA8F5` |
| Danger | `#C21E3A` | `#FF6B81` |
| Statuts ouvert, à reprendre, bloquant, levé | `#D99100` `#E2522B` `#C21E3A` `#1F9D61` | `#F2B531` `#FF7A4D` `#FF6B81` `#3FCB86` |

Rayons 10/16/22, espacements 4/8/16/24/32, composant `Glass`, couvertures en dégradé bleu (`coverGradient`, ici par site). Le statut est toujours accompagné d'un libellé, jamais de la couleur seule.

### Design modifiable
Le design actuel est **provisoire** et sera revu. Il doit pouvoir changer sans toucher aux écrans :

| Niveau | Fichier | Contient |
|---|---|---|
| 1. Marque | `ui-tokens/brand.ts` | Nom de l'app, logo, couleur principale, police, arrondi, densité |
| 2. Thème | `ui-tokens/theme.ts` | Couleurs par usage (`surface`, `accent`, `danger`…), clair et sombre, calculées à partir du niveau 1 |
| 3. Composants | `packages/ui` | Aspect de chaque composant, uniquement avec les variables du niveau 2 |
| 4. Mise en page | `web/src/config/navigation.ts`, `dashboards.ts` | Menus, ordre et blocs par rôle |

- Les écrans assemblent des composants. **Aucune couleur, taille ou police en dur** dans `apps/web` : une règle de lint le refuse.
- Le thème devient des variables CSS, chargées à l'ouverture : changer `brand.ts` change tout, PDF compris.
- **Page `/design`** (développement) : tous les composants, clair et sombre, avec réglages en direct. On y valide un nouveau design avant de l'appliquer.
- **Par entreprise cliente** : logo et couleur principale, dans les Paramètres. Le contraste avec le texte est calculé ; une couleur illisible est refusée. Les couleurs d'état (retard, bientôt, à jour) ne changent jamais.
- Tests visuels Playwright sur les écrans principaux : un changement involontaire se voit.

## 3. Hors réseau

- **PWA** : service worker (`vite-plugin-pwa`) pour les fichiers de l'app, **Dexie (IndexedDB)** pour les données. Le service worker ne met jamais en cache une réponse de l'API.
- **Installation demandée avant la première visite.** WebKit précise qu'une webapp ajoutée à l'écran d'accueil n'est pas soumise au même compteur que Safari, où les données locales sont effacées après 7 jours d'utilisation sans interaction avec le site. L'app appelle aussi `navigator.storage.persist()` et vérifie la réponse. Sources : https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/ et https://webkit.org/blog/14403/updates-to-storage-policy/ (2020 et 2023 : à revérifier avant le code).
- Non installée ou stockage non garanti : l'app le dit et demande de rester en ligne pour une visite.
- **Tables locales** : miroir des seules données utiles au terrain, plus `outbox` (mutations à envoyer), `media_queue` (fichiers à envoyer) et `meta` (curseurs).
- **Écriture locale d'abord** : la saisie et la ligne d'`outbox` sont écrites dans la même transaction IndexedDB.
- **Avant de partir** : bouton « Préparer la visite », qui télécharge le site, ses constats, la checklist et les inventaires, puis confirme « Prêt hors réseau ».
- **Photos** : `<input capture>`, redimensionnées à 1600 px maximum, cible 400 Ko, SHA-256 calculé avant la mise en file.
- **Mise à jour** : une nouvelle version attend la fin de la saisie en cours ; une migration locale ne supprime jamais l'`outbox`.
- **Bandeau d'état** discret : « Hors ligne — N éléments en attente » / « Synchronisé ».

### Quand passer à une app native ?
Si les pilotes montrent l'un de ces points : perte de données locale constatée, PDF impossible sur leurs téléphones, exigence de chiffrement propre à l'app, envoi en arrière-plan indispensable. À mesurer, pas à supposer.

## 4. Ordinateur

Même application, menu latéral, tableaux larges et graphiques (`Recharts`). Les pages de bureau se chargent à la demande : elles n'alourdissent pas le téléphone. En ligne uniquement, sauf consultation des derniers rapports ouverts.

## 5. Documents PDF

Un seul moteur, `pdfmake`, avec les mêmes modèles (`packages/report`) :

| Document | Généré par | Pourquoi |
|---|---|---|
| Rapport de visite | Le navigateur, dans un Web Worker | Remis sur place, même sans réseau |
| Rapport de contrôle d'inventaire | Le navigateur, dans un Web Worker | Même raison |
| PGP, PAA, registres, tableau global, dossier d'inspection | Le serveur | Longs, préparés au bureau |

- **Risque à tester en premier** : un rapport de 30 constats et 60 photos sur un téléphone milieu de gamme. Prévoir des vignettes réduites. Si le téléphone ne suit pas : PDF complet créé par le serveur au retour du réseau, et résumé signé sur place.
- Logo et coordonnées de l'entreprise sur chaque document, copiés à l'émission.
- **Tableurs** : `.xlsx` et `.csv` par `packages/exports` (module 14). Bibliothèque à choisir au moment du code : maintenue, sans faille connue, utilisable dans le navigateur (O13).
- Le PDF émis est envoyé au serveur comme média et devient une version figée (`visit_reports`).

## 6. Comptes, organisations et isolation

- **Organisation** = l'entreprise abonnée. Elle possède ses rapports, ses membres et ses modèles.
- **Entité** (`company_id`) : une seule par défaut, créée avec l'organisation et jamais montrée. Un groupe peut en avoir plusieurs ; le sélecteur n'apparaît qu'à partir de deux.
- **Rôles** : `admin`, `editor`, `contributor`, `reader`. Détail des droits dans `MODULES_V1.md`, module 1.
- **Périmètre** : toute l'entreprise, ou seulement certains sites, en lecture ou en écriture (`access_grants`).
- **Changement de droits** : le serveur augmente `access_version`. L'appareil envoie d'abord ses données en attente, puis recharge tout son périmètre et efface ce qu'il n'a plus le droit de voir. Sans cela, un site nouvellement partagé n'apparaîtrait pas, car ses lignes sont plus anciennes que le curseur.
- Un envoi préparé hors ligne puis refusé car le droit a été retiré est signalé et conservé pour un administrateur, pas perdu.
- **Connexion** : e-mail et mot de passe, puis **code à 6 chiffres (TOTP)**. Obligatoire pour `admin`, proposé aux autres, imposable à tous par l'entreprise. Dix codes de secours à usage unique, seul leur hash est gardé.
- **Face ID ou empreinte** (clés d'accès, WebAuthn) : activation avec le mot de passe, puis connexion sans mot de passe ni code. Le serveur ne garde qu'une clé publique ; chaque question posée à l'appareil ne sert qu'une fois, pendant 5 minutes. La clé est liée au nom de domaine de `PUBLIC_URL` : en changer oblige chacun à réactiver. Il faut https et un nom de domaine, pas une adresse IP.
- **Invitation et mot de passe oublié** : lien par e-mail à usage unique, valable 72 h et 30 min. La réponse est identique que l'adresse existe ou non.
- **Sessions** : jeton aléatoire opaque, stocké haché en base et révocable. Cookie HttpOnly/Secure/SameSite=Lax, contrôle de l'en-tête `Origin` sur chaque écriture. 30 jours glissants ; 12 h et aucune donnée locale si « Ordinateur partagé » est coché.
- **Mes appareils** : liste des sessions, déconnexion à distance. Changer de mot de passe ferme les autres sessions.
- **Mots de passe** : Argon2id, 12 caractères minimum. Limite de tentatives par compte **et** par adresse IP.
- **Nouvelle confirmation du code** avant de changer des droits, exporter toute l'entreprise ou régler une échéance au-delà de la loi.
- **Plus tard, à la demande** : clés d'accès (passkeys), connexion Microsoft 365 ou Google de l'entreprise.
- **Hiérarchie** (`org_units`) : la garde ajoute aux actions visibles celles des personnes renvoyées par `managed_users`. Elle n'ouvre ni site, ni rapport, ni administration.
- **Trois barrières** contre les fuites entre entreprises abonnées :
  1. la garde de l'API vérifie l'appartenance et l'accès à l'entreprise ;
  2. le RLS PostgreSQL filtre par organisation ;
  3. les clés étrangères composites interdisent les rattachements croisés.
- Une ressource d'une autre organisation répond **404**, pas 403.
- **Pas de super-administrateur** lisant les données des clients. Le support passe par un accès accordé par le client et journalisé.

## 7. Synchronisation

Routes : `GET /api/companies/:companyId/sync?since=<n>&limit=500` et `POST /api/companies/:companyId/sync`.

**Réception.** Le curseur est `sync_version`, un entier croissant attribué sous verrou : aucune ligne ne peut être sautée. Le serveur renvoie les lignes dans l'ordre, le nouveau curseur et `hasMore`. Les modèles de l'organisation et le catalogue de l'éditeur ont leurs propres routes, car ils n'appartiennent pas à une entreprise.

**Envoi.** Une mutation = `{ id, entity, op, row_id, base_revision, changes }`, où `changes` ne contient que les champs modifiés. Lots de 200 maximum, dans une transaction ; une mutation refusée n'annule pas les autres.

**Conflits.** Jamais de « dernier arrivé gagne » :

| Situation | Résultat |
|---|---|
| Mutation déjà reçue (`sync_mutations`) | Même réponse que la première fois |
| `base_revision` = révision du serveur | Appliquée |
| Révision différente, champs différents | Fusionnée |
| Révision différente, même champ | La valeur du serveur reste, la valeur reçue va dans `sync_conflicts` et l'utilisateur choisit |
| Suppression d'une ligne modifiée entre-temps | Conflit, pas de suppression silencieuse |

`sync_mutations` est purgée après 90 jours. Un appareil resté hors ligne plus longtemps passe par une resynchronisation complète, après envoi de ses données en attente.

**Liste blanche.** Le serveur n'accepte que les entités et champs prévus. `organization_id` et `company_id` viennent toujours de la garde. `legal_deadlines` : seuls le statut et les notes sont modifiables. `visit_reports` : création seule. `inspections` : plus aucune modification une fois émis. `deadline_settings`, `control_schedules` et `inventory_types`, `org_units`, `org_unit_members` et `companies` : `admin` seulement, `legal_max_months` et `exceeds_legal` toujours calculés par le serveur.

**Fichiers.** `PUT /api/companies/:companyId/media/:id`, après création de la ligne `media_files`. Le serveur contrôle taille, type réel et SHA-256. Un renvoi identique est ignoré.

**Déclencheurs** : retour du réseau, ouverture de l'app, toutes les 60 s à l'écran, 3 s après une saisie. Attente croissante en cas d'erreur. Ne pas promettre d'envoi quand l'app est fermée.

## 8. Protection des données sur l'appareil

**Règle absolue : aucune donnée non synchronisée n'est effacée sans un choix explicite de l'utilisateur.**

- **Déconnexion** : si des éléments sont en attente, l'app propose de synchroniser d'abord. Abandonner les données exige une confirmation qui indique leur nombre.
- **Inactivité** (`LOCAL_DATA_TTL_DAYS`) : l'app se verrouille et demande une reconnexion. Elle n'efface que ce qui est déjà synchronisé.
- **Appareil perdu** : révocation de la session côté serveur. Au contact suivant, l'app efface ses données. Hors ligne, la protection repose sur le verrouillage et le chiffrement du téléphone : **un navigateur ne chiffre pas lui-même les données locales**. C'est le principal recul face à une app native. En contrepartie, l'appareil ne garde que les sites choisis et les visites récentes, et efface photos et rapports une fois envoyés et confirmés.
- Bandeau « Évitez les visages reconnaissables » sur la prise de photo.
- Aucun dossier médical ni dossier psychosocial individuel (secret professionnel).

## 9. Partage

- **Dans l'entreprise : partage par défaut.** Un rapport synchronisé est visible par les collègues selon leur rôle et leurs sites. Personne n'a à l'envoyer.
- **Brouillons** : une visite en cours est visible des `editor` et `admin` seulement. `contributor` et `reader` voient les rapports émis.
- **Vers l'extérieur** (sous-traitant, SEPP, inspection) : PDF, ou lien sans compte vers **un seul** rapport ou une seule action, avec durée, révocation et trace. Jeton aléatoire de 256 bits, seul son hash est stocké, page non indexée, tentatives limitées.
- **Entre entreprises abonnées** : aucun partage. Une entreprise ne voit jamais les données d'une autre.

### Import de départ
Route web réservée à `admin` : lecture du Markdown, aperçu dans `import_rows`, puis application dans une seule transaction. Le module de lecture (`packages/shared/src/import.ts`) part du vérificateur du kit. Prévéo n'appelle aucune IA : ni clé, ni envoi de documents.

### IA externe (MCP)
Module 15. Une route `/mcp` dans l'API existante, en HTTP, avec le SDK MCP officiel : pas de serveur de plus. Elle appelle les mêmes services que les routes web, donc les mêmes gardes et le même RLS. Autorisation par OAuth : la personne se connecte à Prévéo et accepte ; aucun mot de passe n'est donné à l'IA. Jetons courts, révocables, stockés hachés. Une IA hébergée en ligne doit pouvoir joindre l'adresse HTTPS depuis Internet : à vérifier sur le NAS. Version du protocole et clients acceptés à vérifier au moment de coder. Nouvelle migration pour les connexions et les brouillons.

## 10. Déploiement

Un seul `docker-compose.yml`, trois services (`db`, `api`, `web`) ; seul `web` publie un port.

- `db` : `postgres:16-alpine`, volume dédié, jamais exposée.
- `api` : image Node 26 multi-étapes, sans état. Migrations au démarrage avec `MIGRATION_DATABASE_URL`, puis fonctionnement avec `DATABASE_URL` (`preveo_app`). Échec de migration = pas de démarrage.
- `web` : Nginx, fichiers statiques et relais `/api`.
- **Stockage médias** derrière une interface (`put`, `get`, `delete`) : disque local d'abord, stockage S3 européen ensuite.
- **Tâches planifiées** (échéances, relances, purge) protégées par une clé unique dans PostgreSQL (`reminders_sent` pour les relances), pour qu'une seule instance les exécute.

### Paliers

| Palier | Hébergement | Condition |
|---|---|---|
| 1. Développement et tests internes | Synology DS923+ | Données fictives ou les tiennes |
| 2. Premier client pilote | VPS européen | **Avant** toute donnée d'un tiers : DPA signé, sauvegardes hors site, supervision |
| 3. Croissance | Base gérée, stockage S3, plusieurs `api` | Quand les mesures le justifient |

Le passage de 1 à 2 = restaurer la sauvegarde, copier les médias, changer le `.env`. Rien dans le code ne dépend de Synology.

### Sauvegardes
`pg_dump -Fc` quotidien, rechargé aussitôt dans une base à part, et copie des médias manquants, contrôlés par empreinte ; conservés 30 jours (`scripts/backup.sh`, procédure dans le README). La copie chiffrée hors site reste à faire par l'hébergeur (Hyper Backup sur Synology). **Une restauration est testée** avant le premier pilote, puis chaque trimestre. Une demande d'effacement est rejouée après toute restauration.

## 11. `.env.example`

```dotenv
APP_PORT=8088
PUBLIC_URL=https://preveo.exemple.test
POSTGRES_DB=preveo
POSTGRES_USER=preveo_admin
POSTGRES_PASSWORD=change-moi-long
APP_DB_PASSWORD=change-moi-long-aussi
DATABASE_URL=postgres://preveo_app:change-moi-long-aussi@db:5432/preveo
MIGRATION_DATABASE_URL=postgres://preveo_admin:change-moi-long@db:5432/preveo
ADMIN_EMAIL=admin@exemple.test
ADMIN_PASSWORD=change-moi-12-caracteres-min
AUTH_ENCRYPTION_KEY=32-octets-aleatoires-en-base64
STORAGE_DRIVER=disk
MEDIA_DIR=/data/media
SMTP_URL=
LOCAL_DATA_TTL_DAYS=14
```
