# CLAUDE.md — Instructions permanentes (projet Prévéo)

À placer à la racine du dépôt, les autres fichiers dans `docs/`.

## Avant tout code
- Vérifier que l'étape 0 de `TODO.md` est validée. Sinon, demander confirmation.
- Lire : `README.md`, `DECISIONS.md`, `ARCHITECTURE.md`, `SCHEMA.md`, `MODULES_V1.md`, `INVENTAIRES.md`, `CHECKLIST_CONFORMITE.md`, `TODO.md`, `PROMPT.md`.

## Langue
Réponses, commentaires et interface en français ; noms de code en anglais. Textes d'interface via i18n (FR, puis NL).

## Stack (aucune substitution sans accord)
TypeScript strict · pnpm workspaces · Node 26 LTS · Fastify · Drizzle (postgres.js) · PostgreSQL 16 · React + Vite en PWA (`vite-plugin-pwa`) · Dexie (IndexedDB) · Recharts · zod · Argon2id · pdfmake (navigateur et serveur) · Vitest · Playwright · un seul `docker-compose.yml`.

## Règles UX de Grégory
- **Une seule webapp**, téléphone et ordinateur. Très rapide, le moins de taps possible. Pas d'app native sans décision de Grégory.
- Accueil par rôle, réglable par personne, moderne et visuel (`Présentation/tableau-de-bord.html`). Chaque graphique répond à une question et ouvre sa liste. Aucun score de conformité.
- **Design d'OpenBTP** (D43 ; référence : `OpenBTP/src/app/globals.css`, à ne pas modifier) : verre, dégradés, cartes arrondies, barre latérale flottante, menu en bas sur téléphone. Chaque entreprise choisit sa couleur dominante, dont tout le reste est calculé. Aucune couleur, taille ou police en dur, tout vient de `packages/ui-tokens` et `packages/ui` (`ARCHITECTURE.md` §2).
- Zones tactiles d'au moins 44 px.
- Toute liste ou checklist a un export PDF et tableur, avec logo et coordonnées de l'entreprise.

## Données et sécurité
- Deux niveaux : `organization_id` (entreprise abonnée) et `company_id` (entité juridique, unique et invisible par défaut), toujours issus de la garde serveur.
- Rapports partagés entre collègues selon le rôle (`admin`, `editor`, `contributor`, `reader`) et les sites autorisés. Droits toujours vérifiés par le serveur, synchro comprise. Rien n'est partagé entre abonnés.
- Connexion par e-mail et mot de passe tapés, vérifiés par le serveur. Jamais de liste de membres avant connexion.
- Rôle et hiérarchie sont distincts : être responsable n'accorde aucun droit d'administration.
- L'API utilise `preveo_app`. Ne jamais désactiver ni contourner le RLS.
- Curseur de synchro : `sync_version`. Jamais `updated_at`. Jamais « dernier arrivé gagne ».
- Hors réseau seulement si l'app est installée et le stockage garanti ; sinon le dire. Le service worker ne met jamais l'API en cache.
- Ne jamais effacer une donnée non synchronisée sans choix explicite.
- Données fictives uniquement (« Entreprise Exemple SRL », BCE 0000.000.000, `@exemple.test`). Aucun secret dans le code.
- Aucun dossier médical ni psychosocial individuel.

## Rappels juridiques
- N'inventer ni article, ni URL, ni échéance. Statut des références : `CHECKLIST_CONFORMITE.md`.
- Sigles **SIPP / SEPP**. Groupes A/B/C+/C-/D, où C+ et C- sont notre convention.
- Cible : le SIPP dans l'entreprise. Le conseiller du SIPP a un contrat de travail ou un statut public (art. II.1-18).
- **Enquête approfondie au moins une fois par an** (art. II.1-6 §1er 1° c), en plus des visites fréquentes sans périodicité chiffrée.
- PGP et PAA reposent sur l'analyse des risques et, pour C- et D, sur l'avis stratégique du SEPP.
- Le PAA reçoit un avis préalable, pas une approbation. `has_cppt`, `consultation_body` et le groupe sont saisis, jamais déduits.
- Délai légal jamais modifiable ; dépassement = motif écrit. Périodicité inconnue = « à compléter ».
- Une fiche de sécurité n'est jamais dite « périmée » : aucune durée légale trouvée.
- Classement unique : les dix livres du Code (`code_books`), proposé puis modifiable.
- Import : jamais de tâche clôturée sans preuve, tout doute va dans « À trier ».
- Ne jamais écrire qu'un document ou une entreprise est « conforme ».

## Méthode
- Une étape à la fois ; vérifications lancées et montrées ; commit `etape-N: …`.
- Ne pas modifier une migration appliquée : en créer une nouvelle.
- Tout choix structurant va dans `DECISIONS.md`.
