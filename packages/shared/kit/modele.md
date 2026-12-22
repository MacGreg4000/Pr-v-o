---
preveo_import: 1
entreprise: 
numero_bce: 
date_extraction: 
---

# Fichier d'import Prévéo

> Ne pas modifier les titres de section, les colonnes ni leur ordre. Une information inconnue reste vide. « confiance » : sûr ou à vérifier.

## SITES

_type : bureau, entrepot, atelier, commerce, chantier, autre_

| ref | nom | type | rue | code_postal | commune | source | confiance |
|---|---|---|---|---|---|---|---|

## VISITES

_type : courante, enquête annuelle, suivi, poste de travail, incident, visite SEPP_

| ref | site | date | type | auteur | resume | source | confiance |
|---|---|---|---|---|---|---|---|

## CONSTATS

_gravite : faible, moyen, élevé, critique — livre : I à X, séparés par une espace — statut : ouvert, levé, à trier_

| ref | visite | titre | description | gravite | livre | reference_legale | statut | source | confiance |
|---|---|---|---|---|---|---|---|---|---|

## ACTIONS

_priorite : basse, moyenne, haute, urgente — statut : à faire, en cours, fait, à trier — « fait » exige une preuve_

| ref | titre | description | constat | element | site | responsable | echeance | priorite | statut | preuve | source | confiance |
|---|---|---|---|---|---|---|---|---|---|---|---|---|

## INVENTAIRE

_type : code du tableau « Codes d'inventaire » ci-dessous — etat : en service, hors service, retiré_

| ref | type | numero | libelle | site | emplacement | marque | modele | numero_serie | date_fabrication | mise_en_service | peremption | etat | source | confiance |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|

_Codes d'inventaire (les produits dangereux vont dans PRODUITS) :_ `LIFTING` Appareils et accessoires de levage, `LIFTS` Ascenseurs, `FALL_PPE` EPI antichute, `PPE` Autres EPI, `LADDERS` Échelles, escabeaux, marchepieds, `SCAFFOLDS` Échafaudages, `MACHINES` Machines et équipements de travail, `VEHICLES` Chariots et engins mobiles, `RACKS` Rayonnages, `CPE` Protections collectives, `FIRE` Équipements de lutte contre l'incendie, `ELECTRICAL` Installations électriques, `HVAC_GAS` Gaz, chauffage, climatisation, `PRESSURE` Appareils sous pression, `ASBESTOS` Amiante, `FIRST_AID` Matériel de premiers secours, `TRAINING` Formations et habilitations, `EMISSIONS` Points d'émission air et eau, `FUEL_TANKS` Dépôts de liquides inflammables, `OTHER` Autre inventaire.

## PRODUITS

_cmr : oui, non, vide si inconnu — unite : L, kg, m3, pièce — mentions_danger : codes séparés par une espace (H225 H319)_

| ref | libelle | site | emplacement | fournisseur | cas | mentions_danger | cmr | usage | quantite_max | unite | fds_revision | fds_recue | fds_langue | source | confiance |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|

## CONTROLES

_realise_par : interne, SECT, organisme agréé, fournisseur, expert — resultat : ok, remarques, refusé — une ligne par élément contrôlé_

| ref | element | controle | date | realise_par | organisme | resultat | remarques | fichier_rapport | source | confiance |
|---|---|---|---|---|---|---|---|---|---|---|

## A_TRIER

_ce que l'utilisateur doit décider_

| ref | question | contexte | lignes_liees | source |
|---|---|---|---|---|

## NON_LUS

_fichiers ignorés ou illisibles_

| fichier | raison |
|---|---|
