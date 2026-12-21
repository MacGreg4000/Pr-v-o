# PROMPT — Construction du socle par Claude Code

> **À lancer seulement quand l'étape 0 de `TODO.md` est validée.** Exécuter les étapes une par une et s'arrêter après chacune.

## 1. Prompt à donner

```text
Tu construis le socle de « Prévéo », une webapp installable (PWA), hors connexion sur le terrain et complète sur ordinateur, pour
le service interne de prévention (SIPP) des entreprises belges, avec partage entre collègues. Lis entièrement CLAUDE.md puis, dans docs/ :
README, DECISIONS, ARCHITECTURE, SCHEMA, MODULES_V1, INVENTAIRES, CHECKLIST_CONFORMITE, TODO.

RÈGLES
1. Respecte la stack de CLAUDE.md. Lis la documentation des versions installées avant
   d'utiliser une API : ne te fie pas à ta mémoire.
2. Le SQL de docs/SCHEMA.md est la source de vérité. Signale toute modification.
3. organization_id et company_id viennent de la garde serveur, jamais du client.
   L'API se connecte avec preveo_app, jamais avec l'administrateur de la base.
4. Aucune donnée non synchronisée n'est effacée sans choix explicite de l'utilisateur.
5. Données fictives uniquement. Aucun secret dans le code. Aucun dossier médical ni
   psychosocial individuel.
6. N'invente ni URL légale, ni article, ni échéance. Une règle marquée 📄 ou ⚠️ dans la
   checklist ne génère rien automatiquement.
7. Reprends le design et la logique de BTP-Report Visite (AppBTP/visite-chantier), sans modifier ce projet.
8. Aucun texte d'interface en dur : tout passe par i18n.
9. À la fin de chaque étape : lance les vérifications, montre la sortie, commit
   « etape-N: … », puis attends.
10. En cas de doute, prends l'option la plus simple et note-la dans docs/DECISIONS.md.
```

## 2. Étapes

### Étape 1 — Monorepo
- Structure d'`ARCHITECTURE.md` §2, TypeScript strict, ESLint, Prettier, Vitest, intégration continue.
- `packages/shared` : schémas zod et énumérations de `SCHEMA.md`, `legal-refs.ts` de `MODULES_V1.md` avec ses tests.
- `docker-compose.yml`, Dockerfiles, `.env.example`, `.gitignore` (`volumes/`, `.env`).

**Vérifier** : `pnpm -r typecheck && pnpm -r test` ; `docker compose --env-file .env.example config`.

### Étape 2 — Base de données
- 5 migrations de `SCHEMA.md` en migrations Drizzle personnalisées, schéma TypeScript équivalent.
- `migrate.ts` : migrations avec la connexion administrateur, puis `LOGIN` et mot de passe de `preveo_app`.
- Première organisation et son propriétaire depuis l'environnement ; mot de passe de moins de 12 caractères refusé. Données fictives en développement seulement.

**Vérifier** : base vierge, second passage sans effet, 41 tables et 2 vues dans `public`, les 19 contrôles de `SCHEMA.md` §8 en tests automatiques.

### Étape 3 — API
- Configuration validée au démarrage, erreurs `{ error: { code, message } }`, `GET /api/health`.
- Le démarrage échoue si l'utilisateur de `DATABASE_URL` est superutilisateur ou contourne le RLS.
- Connexion avec code TOTP, codes de secours, invitation, mot de passe oublié, déconnexion, `/me`, liste et révocation des sessions (module 12).
- Transaction par requête avec contexte d'organisation (`SCHEMA.md` §7).
- Organisations, entreprises, sites, conseillers ; BCE modulo 97.
- Médias via l'interface de stockage : type réel, taille et SHA-256 contrôlés.

**Vérifier** : accès croisé refusé entre organisations **et** entre sites non autorisés ; tableau des droits du module 1 entièrement testé ; session révoquée refusée aussitôt ; code rejoué et lien déjà utilisé refusés ; écriture avec un autre `Origin` refusée.

### Étape 4 — Synchronisation
- Réception et envoi selon `ARCHITECTURE.md` §7, un module sans dépendance à React, testé seul.

**Vérifier** : réponse perdue puis renvoi ; deux appareils modifiant des champs différents, puis le même ; suppression contre modification ; 20 envois simultanés sans ligne sautée ni blocage ; champ interdit refusé ; site ajouté puis retiré à un membre.

### Étape 5 — Webapp
- PWA installable, Dexie, `navigator.storage.persist()`, écran d'installation, « Préparer la visite ».
- Connexion, accueil vide par rôle (sélecteur d'entité seulement s'il y en a plusieurs), bandeau d'état.
- File d'envoi, file de médias, déconnexion protégée, mode « Ordinateur partagé ».
- Page de connexion : e-mail et mot de passe tapés, code, mot de passe oublié. Aucune liste de membres.
- `packages/ui-tokens` et `packages/ui`, page `/design`, thèmes clair et sombre, lint qui refuse toute couleur en dur. Point de départ : design de BTP-Report.
- Vérifier : changer la couleur principale et le nom dans `brand.ts` change toute l'app et les PDF, sans autre modification.

**Vérifier** sur un iPhone et un Android réels : mode avion, app tuée pendant une saisie, mise à jour avec données en attente, déconnexion avec données en attente, session révoquée.

### Étape 6 — Rapport PDF
- `packages/report` : modèles pdfmake A4, utilisés par le navigateur (Web Worker) et par le serveur.
- Génération hors réseau, envoi, version figée, consultation.

**Vérifier** : 30 constats et 60 photos sur un vrai téléphone, durée et mémoire notées dans `DECISIONS.md`.

### Étape 7 — Ordinateur et validation
- Ordinateur : entreprise avec coordonnées et logo, sites, hiérarchie, membres et droits, rapports.
- `packages/exports` avec une première liste (membres) en PDF, `.xlsx` et `.csv`.
- Déploiement complet sur le NAS et guide d'installation, sauvegarde **et restauration** testées.

## 3. Definition of Done

- [ ] Typecheck, build et tests verts
- [ ] Les 19 contrôles de `SCHEMA.md` §8 automatisés
- [ ] L'API refuse de démarrer avec un compte contournant le RLS
- [ ] Aucun accès croisé entre organisations ni vers un site non autorisé
- [ ] Droit ajouté ou retiré appliqué à la synchro suivante, sans perdre de données en attente
- [ ] Aucune ligne sautée lors d'écritures simultanées ; renvoi sans doublon ni faux conflit
- [ ] Aucune donnée en attente perdue (app tuée, déconnexion, inactivité)
- [ ] Installation, stockage garanti et refus propre du hors réseau vérifiés sur iPhone et Android
- [ ] Aucune réponse de l'API dans le cache du service worker
- [ ] Rapport créé et partagé en mode avion
- [ ] Seul `APP_PORT` publié ; base inaccessible de l'extérieur
- [ ] Restauration d'une sauvegarde réussie
- [ ] Aucune donnée réelle, aucun secret, aucun texte d'interface en dur
- [ ] `DECISIONS.md` à jour
