---
preveo_import: 1
entreprise: Entreprise Exemple SRL
numero_bce: 0000.000.000
date_extraction: 2026-12-21
---

# Fichier d'import Prévéo

> Ne pas modifier les titres de section, les colonnes ni leur ordre. Une information inconnue reste vide. « confiance » : sûr ou à vérifier.
> Données fictives.

## SITES

_type : bureau, entrepot, atelier, commerce, chantier, autre_

| ref | nom | type | rue | code_postal | commune | source | confiance |
|---|---|---|---|---|---|---|---|
| SITE-001 | Atelier Nord | atelier | Rue de l'Exemple 1 | 1000 | Bruxelles | rapport-2026-05.pdf p1 | sûr |

## VISITES

_type : courante, enquête annuelle, suivi, poste de travail, incident, visite SEPP_

| ref | site | date | type | auteur | resume | source | confiance |
|---|---|---|---|---|---|---|---|
| VIS-001 | SITE-001 | 2026-05-12 | courante | Claire D. | Visite de l'atelier | rapport-2026-05.pdf p1 | sûr |
| VIS-002 | SITE-001 | 2026-10-06 | suivi | Claire D. | Contrôle des remarques de mai | rapport-2026-10.pdf p1 | sûr |

## CONSTATS

_gravite : faible, moyen, élevé, critique — livre : I à X, séparés par une espace — statut : ouvert, levé, à trier_

| ref | visite | titre | description | gravite | livre | reference_legale | statut | source | confiance |
|---|---|---|---|---|---|---|---|---|---|
| CON-001 | VIS-001 | Issue de secours encombrée | Palettes devant la porte arrière | élevé | III |  | levé | rapport-2026-05.pdf p2 ; rapport-2026-10.pdf p1 | sûr |
| CON-002 | VIS-001 | Carter de scie manquant | Scie à ruban sans protection | critique | IV |  | ouvert | rapport-2026-05.pdf p3 ; rapport-2026-10.pdf p2 | sûr |
| CON-003 | VIS-001 | Éclairage faible au magasin |  | moyen | III |  | à trier | rapport-2026-05.pdf p4 | sûr |

## ACTIONS

_priorite : basse, moyenne, haute, urgente — statut : à faire, en cours, fait, à trier — « fait » exige une preuve_

| ref | titre | description | constat | element | site | responsable | echeance | priorite | statut | preuve | source | confiance |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ACT-001 | Dégager l'issue de secours |  | CON-001 |  | SITE-001 | Marc L. | 2026-05-19 | haute | fait | Photo de la porte dégagée, rapport-2026-10.pdf p1 | rapport-2026-05.pdf p2 | sûr |
| ACT-002 | Remplacer le carter de la scie |  | CON-002 | INV-003 | SITE-001 | Marc L. | 2026-06-30 | urgente | à faire |  | rapport-2026-10.pdf p2 | sûr |
| ACT-003 | Vérifier l'éclairage du magasin | Absent du rapport d'octobre | CON-003 |  | SITE-001 |  |  | moyenne | à trier |  | rapport-2026-05.pdf p4 | sûr |

## INVENTAIRE

_type : code du tableau « Codes d'inventaire » ci-dessous — etat : en service, hors service, retiré_

| ref | type | numero | libelle | site | emplacement | marque | modele | numero_serie | date_fabrication | mise_en_service | peremption | etat | source | confiance |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| INV-001 | LADDERS | E-01 | Échelle coulissante 6 m | SITE-001 | Local matériel | MarqueExemple |  |  | 2021-03-15 | 2021-04-01 |  | en service | materiel.xlsx onglet Échelles | sûr |
| INV-002 | LADDERS | E-02 | Escabeau 5 marches | SITE-001 | Bureau atelier |  |  |  |  |  |  | hors service | materiel.xlsx onglet Échelles | sûr |
| INV-003 | MACHINES | M-07 | Scie à ruban | SITE-001 | Zone découpe |  |  |  |  |  |  | en service | materiel.xlsx onglet Machines | sûr |
| INV-004 | FIRE | X-01 | Extincteur poudre 6 kg | SITE-001 | Entrée |  |  |  |  |  |  | en service | extincteurs-scan.pdf p1 | à vérifier |

## PRODUITS

_cmr : oui, non, vide si inconnu — unite : L, kg, m3, pièce — mentions_danger : codes séparés par une espace (H225 H319)_

| ref | libelle | site | emplacement | fournisseur | cas | mentions_danger | cmr | usage | quantite_max | unite | fds_revision | fds_recue | fds_langue | source | confiance |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| PRO-001 | Dégraissant Exemple | SITE-001 | Armoire ventilée | Fournisseur Exemple |  | H225 H319 | non | Nettoyage des pièces | 20 | L | 2023-02-10 | 2023-03-01 | fr | fds-degraissant.pdf p1 | sûr |

## CONTROLES

_realise_par : interne, SECT, organisme agréé, fournisseur, expert — resultat : ok, remarques, refusé — une ligne par élément contrôlé_

| ref | element | controle | date | realise_par | organisme | resultat | remarques | fichier_rapport | source | confiance |
|---|---|---|---|---|---|---|---|---|---|---|
| CTL-001 | INV-001 | Contrôle visuel | 2026-02-03 | interne |  | ok |  |  | materiel.xlsx onglet Échelles | sûr |
| CTL-002 | INV-004 | Contrôle annuel | 2026-01-20 | fournisseur | Société Exemple | remarques | Étiquette à remplacer | extincteurs-scan.pdf | extincteurs-scan.pdf p1 | à vérifier |

## A_TRIER

_ce que l'utilisateur doit décider_

| ref | question | contexte | lignes_liees | source |
|---|---|---|---|---|
| TRI-001 | L'éclairage du magasin a-t-il été corrigé ? | Remarque de mai, absente du rapport d'octobre | ACT-003 | rapport-2026-05.pdf p4 |
| TRI-002 | Le numéro X-01 est-il bien lu ? | Scan peu lisible | INV-004 | extincteurs-scan.pdf p1 |

## NON_LUS

_fichiers ignorés ou illisibles_

| fichier | raison |
|---|---|
| photo-floue.jpg | illisible |
