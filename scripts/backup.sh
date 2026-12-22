#!/bin/sh
# Sauvegarde de la base et des photos. Tourne dans le conteneur « backup » (voir docker-compose.yml).
#   loop            chaque nuit, ou dès que possible si la machine était éteinte
#   now             tout de suite
#   list            sauvegardes disponibles
#   restore <nom>   remet une sauvegarde ; l'app doit être arrêtée
set -eu
umask 077
B=/backups STATUS=/status/backup.json
FILES="select storage_key || ' ' || size_bytes || ' ' || sha256 from media_files where storage_key is not null and sha256 is not null"

fail() { echo "ERREUR : $*" >&2; exit 1; }
sql() { psql -X -q -v ON_ERROR_STOP=1 -At "$@"; }
hash() { sha256sum "$1" | cut -d' ' -f1; }
status() { # résultat
  last=$(cat "$B/.derniere" 2>/dev/null || true)
  printf '{"ok":%s,"at":%s}\n' "$1" "${last:-null}" > "$STATUS.tmp"
  chmod 644 "$STATUS.tmp"; mv "$STATUS.tmp" "$STATUS"
}
# Charge une copie de la base dans une base à part : seule preuve qu'elle est utilisable.
load() { # fichier, base
  sql -d postgres -c "drop database if exists $2 with (force)" -c "create database $2"
  pg_restore --exit-on-error -d "$2" "$1"
}
# Copie les fichiers cités par la base, contrôlés par leur empreinte. Ils ne changent jamais : seuls les manquants sont copiés.
copy() { # liste, source, destination, « full » pour relire aussi ceux déjà présents
  bad=0
  while read -r key size sum; do
    case "$key" in *..*|/*) bad=$((bad + 1)); continue;; esac
    if [ -f "$3/$key" ] && [ "$(stat -c %s "$3/$key")" = "$size" ] && { [ "${4:-}" != full ] || [ "$(hash "$3/$key")" = "$sum" ]; }; then continue; fi
    if [ -f "$2/$key" ] && mkdir -p "$(dirname "$3/$key")" && cp "$2/$key" "$3/$key.tmp" && [ "$(hash "$3/$key.tmp")" = "$sum" ]; then
      mv "$3/$key.tmp" "$3/$key"
    else rm -f "$3/$key.tmp"; echo "Fichier absent ou abîmé : $key" >&2; bad=$((bad + 1)); fi
  done < "$1"
}

backup() {
  name=$(date +%Y-%m-%d_%H%M%S); tmp="$B/.en-cours"
  rm -rf "$tmp"; mkdir -p "$tmp" "$B/media"
  pg_dump -Fc -f "$tmp/base.dump"
  load "$tmp/base.dump" preveo_verif
  sql -d preveo_verif -c "$FILES" > "$tmp/fichiers.txt"
  sql -d postgres -c "drop database preveo_verif with (force)"
  (cd "$tmp" && sha256sum base.dump fichiers.txt > empreintes.txt)
  mv "$tmp" "$B/$name"
  date +%s > "$B/.jour" # La base du jour est faite, même si un fichier manque ensuite.
  copy "$B/$name/fichiers.txt" /media "$B/media"
  # Au-delà de la durée choisie, en gardant toujours les 7 plus récentes.
  names | sort -r | tail -n +8 | while read -r old; do
    if [ -n "$(find "$B/$old" -maxdepth 0 -mtime "+${BACKUP_DAYS:-30}")" ]; then rm -rf "${B:?}/$old"; fi
  done
  [ "$bad" = 0 ] || fail "$bad fichier(s) manquent dans la sauvegarde $name. La base, elle, est sauvegardée."
  date +%s > "$B/.derniere"
  echo "Sauvegarde $name terminée et relue : $(wc -l < "$B/$name/fichiers.txt") fichier(s), base de $(du -h "$B/$name/base.dump" | cut -f1)."
}
names() { ls "$B" | grep -E '^[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{6}$' || true; }

restore() {
  name=${1:-}; dir="$B/$name"
  names | grep -qx "$name" || fail "sauvegarde inconnue. Disponibles : $(names | tr '\n' ' ')"
  [ "$(sql -d postgres -c "select count(*) from pg_stat_activity where usename = 'preveo_app'")" = 0 ] || fail "l'app tourne encore. Lancer d'abord « docker compose stop web api backup »."
  (cd "$dir" && sha256sum -c empreintes.txt >/dev/null) || fail "la sauvegarde $name est abîmée."
  sql -d postgres -c "do \$\$ begin if not exists (select 1 from pg_roles where rolname = 'preveo_app') then create role preveo_app nologin nosuperuser nobypassrls; end if; end \$\$"
  # Tout est préparé et contrôlé à côté : en cas d'erreur, la base actuelle n'a pas bougé.
  load "$dir/base.dump" preveo_restaure
  copy "$dir/fichiers.txt" "$B/media" /media full
  chown -R 1000:1000 /media
  [ "$bad" = 0 ] || [ "${2:-}" = --sans-fichiers-manquants ] || fail "$bad fichier(s) introuvables, rien n'a été remplacé. Pour continuer sans eux : ajouter --sans-fichiers-manquants"
  sql -d postgres -c "drop database if exists preveo_avant with (force)"
  sql -d postgres -1 -c "alter database preveo rename to preveo_avant" -c "alter database preveo_restaure rename to preveo"
  echo "Sauvegarde $name remise en place. L'ancienne base reste dans « preveo_avant » jusqu'à la prochaine restauration."
}

locked() { exec 9> /status/verrou; flock -n 9 || fail "une sauvegarde ou une restauration est déjà en cours."; }

case "${1:-}" in
  now) locked
    # Sous-processus : une étape qui échoue arrête tout et l'échec est noté.
    if sh "$0" run; then status true; else status false; exit 1; fi ;;
  run) backup ;;
  list) names ;;
  restore) locked; restore "${2:-}" "${3:-}" ;;
  health) # Rien encore : la première est en cours.
    [ ! -f "$STATUS" ] || grep -q '"ok":true' "$STATUS" ;;
  loop)
    trap 'exit 0' TERM INT
    while :; do
      last=$(cat "$B/.jour" 2>/dev/null || echo 0); wait=300
      if [ "$last" = 0 ] || { [ "$(date -d "@$last" +%F)" != "$(date +%F)" ] && [ "$(date +%-H)" -ge "${BACKUP_HOUR:-2}" ]; }; then
        sh "$0" now || wait=3600 # Échec : nouvel essai dans une heure.
      fi
      sleep "$wait" & wait $! || true
    done ;;
  *) fail "commande inconnue. Au choix : now, list, restore <nom>." ;;
esac
