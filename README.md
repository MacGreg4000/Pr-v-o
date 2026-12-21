# Prévéo

La prévention d'une entreprise, tenue par son SIPP. Webapp unique pour ordinateur et téléphone. Nom provisoire.

## Démarrer

Il faut Docker et Node 22.18 ou plus.

```bash
node scripts/init-env.mjs
```

```bash
docker compose up -d --build --wait
```

Ouvrir http://localhost:8088. L'adresse et le mot de passe de l'administratrice sont dans `.env` (`ADMIN_EMAIL`, `ADMIN_PASSWORD`). Un code à 6 chiffres est demandé dès la première connexion : préparer une application d'authentification.

En développement, `SEED_DEMO=true` ajoute des personnes fictives, avec le même mot de passe : `sophie.v` (lecture), `karim.b` (conseiller), `marc.l`, `nadia.k` et `tom.v` (responsables), toutes en `@exemple.test`.

Arrêter sans rien perdre : `docker compose stop`. **`docker compose down -v` efface toutes les données.**

## Changer le design

Tout part de `packages/ui-tokens/src/brand.ts` : nom, couleur, arrondis, densité, police. Les composants sont dans `packages/ui`. Aucun écran ne contient de couleur ni de police : `pnpm lint` le refuse.

Voir tous les composants d'un coup : `pnpm --filter @preveo/web dev`, puis http://localhost:5173/design.

Les textes sont dans `apps/web/src/i18n/fr.ts`.

## Organisation

| Dossier | Contenu |
|---|---|
| `apps/api` | Serveur Fastify, migrations PostgreSQL |
| `apps/web` | Webapp React |
| `packages/shared` | Droits, formats échangés, textes officiels |
| `packages/exports` | PDF, tableur et CSV à partir d'une même liste |
| `packages/ui`, `packages/ui-tokens` | Composants et thème |
| `docs` | Décisions, schéma, modules, feuille de route |

## Vérifier

`corepack pnpm install`, puis :

- `corepack pnpm check` : types, style, tests. Docker doit tourner, une base jetable est créée.
- `corepack pnpm e2e` : parcours complet dans Chrome, sur des conteneurs séparés, effacés à la fin. `E2E_BROWSER` indique un autre navigateur Chromium.

## Installer sur le NAS (port 8088)

Sur l'ordinateur, avec l'adresse exacte tapée dans le navigateur, sans `/` final :

```bash
node scripts/init-env.mjs nas https://preveo.exemple.test
```

1. Dans `.env.nas`, remplacer `ORGANIZATION_NAME`, `ADMIN_NAME` et `ADMIN_EMAIL` **avant** le premier démarrage : ils ne sont lus qu'une fois.
2. Sur le NAS, cloner le dépôt, puis y copier `.env.nas` sous le nom `.env`. Ce fichier n'est jamais dans Git.
3. Sur le NAS, dans ce dossier : `docker compose up -d --build --wait`.
4. Diriger le proxy https du NAS vers `http://localhost:8088`.

**Mettre à jour**, dans le même dossier, après une sauvegarde de la base :

```bash
git pull --ff-only && docker compose up -d --build --wait
```

Les données et `.env` sont conservés ; les migrations de la base s'appliquent seules.

`PUBLIC_URL` doit être l'adresse réellement ouverte, sinon les connexions sont refusées. À l'essai sur le réseau local, `http://adresse-ip:8088` fonctionne, mais les mots de passe circulent alors en clair et l'app ne s'installe pas sur un téléphone. Ne pas ouvrir le port 8088 sur la box.

Par défaut, hors NAS, l'app n'est visible que sur la machine où elle tourne.

Avant de vraies données : `SMTP_URL` renseigné, des sauvegardes de la base et des médias, et une copie de `AUTH_ENCRYPTION_KEY` conservée ailleurs.
