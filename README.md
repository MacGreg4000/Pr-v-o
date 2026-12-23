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

**Mettre à jour**, dans le même dossier. La première ligne fait une sauvegarde :

```bash
sudo docker compose exec backup sh /scripts/backup.sh now
sudo git pull --ff-only && sudo docker compose up -d --build --wait
```

Les données et `.env` sont conservés ; les migrations de la base s'appliquent seules.

`PUBLIC_URL` doit être l'adresse réellement ouverte, sinon les connexions sont refusées. À l'essai sur le réseau local, `http://adresse-ip:8088` fonctionne, mais les mots de passe circulent alors en clair et l'app ne s'installe pas sur un téléphone. Ne pas ouvrir le port 8088 sur la box.

Par défaut, hors NAS, l'app n'est visible que sur la machine où elle tourne.

## Sauvegarder et restaurer

Chaque nuit après 2 h, la base, les photos et les PDF sont copiés dans `backups/`, puis la copie de la base est rechargée à part pour prouver qu'elle est utilisable. Si la machine était éteinte, la sauvegarde se fait au démarrage. Elles sont gardées 30 jours. En cas d'échec, un message rouge s'affiche sur l'accueil des administrateurs. Réglages dans `.env` : `BACKUP_HOUR`, `BACKUP_DAYS`, `BACKUP_DIR` (le dossier doit exister).

**Ces copies restent sur la même machine.** Il faut aussi copier ailleurs, chiffré, le dossier `backups/` **et le fichier `.env`** (sans `AUTH_ENCRYPTION_KEY`, les codes à 6 chiffres sont perdus). Sur Synology : Hyper Backup, vers un disque USB ou un autre lieu, avec le chiffrement côté client.

Sauvegarder maintenant, puis voir la liste :

```bash
sudo docker compose exec backup sh /scripts/backup.sh now
sudo docker compose exec backup sh /scripts/backup.sh list
```

Restaurer. Tout ce qui a été encodé après cette sauvegarde disparaît de l'app :

```bash
sudo docker compose stop web api backup
sudo docker compose run --rm restore 2026-01-31_020000
sudo docker compose up -d --wait
```

La sauvegarde est contrôlée et chargée à côté avant de remplacer la base : en cas d'erreur, rien n'est remplacé. L'ancienne base reste sous le nom `preveo_avant` jusqu'à la restauration suivante.

Sur une machine neuve : installer l'app, remettre l'ancien `.env` et le contenu de `backups/`, lancer `sudo docker compose up -d --wait db`, puis les deux dernières commandes ci-dessus.

`corepack pnpm restore:test` rejoue tout cela sur des conteneurs séparés : à lancer chaque trimestre.

## Notifications

La clochette marche sans réglage. Pour les notifications push, chacun ouvre la clochette sur son appareil et touche « Activer sur cet appareil ». Il faut une adresse `https://`, et que le serveur puisse joindre Internet.

- **iPhone et iPad** : iOS 16.4 au moins, et l'app ajoutée à l'écran d'accueil, ouverte depuis son icône.
- Changer `AUTH_ENCRYPTION_KEY` oblige chacun à les réactiver.
- Un envoi refusé est noté dans `sudo docker compose logs api`.

## Rappels par e-mail

Un e-mail groupé par personne, du lundi au vendredi à partir de 7 h, seulement s'il y a du nouveau. Rien ne part sans les deux réglages ci-dessous.

1. Dans le `.env` du serveur, l'adresse du serveur d'e-mail et l'expéditeur que ce serveur autorise :

   ```
   SMTP_URL='smtps://utilisateur:mot-de-passe@smtp.exemple.test:465'
   MAIL_FROM='Prévéo <prevention@exemple.test>'
   ```

   Port 587 : écrire `smtp://` au lieu de `smtps://`. Dans l'utilisateur et le mot de passe, `@` s'écrit `%40`, `#` `%23`, `/` `%2F`, `:` `%3A` et `%` `%25`. Puis `sudo docker compose up -d --wait`.
2. Dans l'app, « Entreprise », onglet « Identité » : « M'envoyer un e-mail d'essai », puis « Envoyer les rappels aux membres ».

Dès que `SMTP_URL` est rempli, les invitations et les mots de passe oubliés partent aussi par e-mail. Chacun peut couper ses rappels dans « Mon compte ». `REMINDER_HOUR` change l'heure. Si l'envoi échoue, l'app réessaie toutes les heures ; la raison est dans `sudo docker compose logs api`.

Avant de vraies données : `SMTP_URL` renseigné et la copie des sauvegardes hors de la machine en place.
