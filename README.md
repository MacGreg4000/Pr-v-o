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

## Ouvrir à d'autres appareils

Par défaut l'app n'est visible que sur cette machine. Pour l'ouvrir, il faut une adresse **https** (Tailscale, Cloudflare Tunnel ou proxy) : renseigner `PUBLIC_URL` avec cette adresse, sinon les connexions sont refusées. Sans https, l'app ne peut pas être installée sur un téléphone.

Avant de vraies données : `APP_ENV=production`, `SEED_DEMO=false`, une base neuve, `SMTP_URL` renseigné, et une copie de `AUTH_ENCRYPTION_KEY` conservée ailleurs.
