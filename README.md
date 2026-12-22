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

Tout part de `packages/ui-tokens/src/brand.ts` : nom, couleur dominante, deuxième couleur, écart de teinte du dégradé, arrondis, densité, police. Chaque entreprise peut choisir sa propre couleur dominante dans Entreprise → Apparence : dégradés, fonds, textes et ombres en sont calculés. Les composants sont dans `packages/ui`. Aucun écran ne contient de couleur ni de police : `pnpm lint` le refuse.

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

### Code à 6 chiffres pendant les essais

Il est obligatoire pour les administrateurs. Pour le rendre facultatif, mettre `ADMIN_CODE_REQUIRED=false` dans `.env`, relancer `docker compose up -d --wait`, puis le désactiver dans Compte. À remettre à `true` avant toute donnée réelle : l'app est alors protégée par le seul mot de passe.

## Installer sur le NAS (port 8088)

Sur Synology, toutes les commandes se lancent avec `sudo`. Rien d'autre que Docker et Git n'est nécessaire. L'adresse est celle tapée dans le navigateur, sans `/` final.

```bash
cd /volume1/docker
sudo git clone https://github.com/MacGreg4000/Pr-v-o.git preveo
cd preveo
sudo docker run --rm -v "$PWD":/app -w /app node:26-alpine node scripts/init-env.mjs nas https://preveo.exemple.test
sudo mv .env.nas .env
sudo vi .env
sudo docker compose up -d --build --wait
```

Dans `.env`, remplacer `ORGANIZATION_NAME`, `ADMIN_NAME` et `ADMIN_EMAIL` **avant** le premier démarrage : ils ne sont lus qu'une fois. Diriger ensuite le proxy https vers `http://localhost:8088`.

**Mettre à jour**, dans le même dossier, après une sauvegarde de la base :

```bash
sudo git pull --ff-only && sudo docker compose up -d --build --wait
```

Les données et `.env` sont conservés ; les migrations de la base s'appliquent seules.

`PUBLIC_URL` doit être l'adresse réellement ouverte, sinon les connexions sont refusées. À l'essai sur le réseau local, `http://adresse-ip:8088` fonctionne, mais les mots de passe circulent alors en clair et l'app ne s'installe pas sur un téléphone. Ne pas ouvrir le port 8088 sur la box.

Par défaut, hors NAS, l'app n'est visible que sur la machine où elle tourne.

Avant de vraies données : `SMTP_URL` renseigné, des sauvegardes de la base et des médias, et une copie de `AUTH_ENCRYPTION_KEY` conservée ailleurs.
