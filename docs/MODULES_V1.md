# MODULES_V1 — Spécification des modules

Complète `TODO.md` (ordre) et `SCHEMA.md` (données). Règles communes : une seule webapp, hors connexion sur le terrain, 1 à 2 taps pour les actions fréquentes, des graphiques qui servent une décision, exemples fictifs uniquement.

| Module | Où | Livraison |
|---|---|---|
| 1. Entreprise, sites, membres et droits | Partout | V1 |
| 2. Visite de terrain | Téléphone, tablette | V1 |
| 3. Rapport et signature | Téléphone, tablette | V1 |
| 4. Actions correctives | Partout | V1 |
| 5. À faire et échéances | Partout | V1 |
| 6. Analyse des risques et avis stratégique | Ordinateur, lecture partout | V1.1 |
| 7. PGP et PAA | Ordinateur, lecture partout | V1.1 |
| 8. Inventaires, contrôles et rapports | Partout | V1 |
| 9. Paramètres | Ordinateur, réglages simples partout | V1 |
| 10. Import de départ | Ordinateur | V1 |
| 11. Tableaux de bord par personne et par rôle | Partout, complet sur ordinateur | V1 |
| 12. Connexion et compte | Partout | V1 |
| 13. Hiérarchie | Ordinateur, lecture partout | V1 |
| 14. Exports PDF et tableur | Partout | V1 |

Commun à tous les modules : le **classement par livre du Code** (après le module 11).

## Module 1 — Entreprise, sites, membres et droits

**Objectif** : mettre l'entreprise en place une fois, puis donner à chacun le bon accès.

- **Mise en route** : nom de l'entreprise et premier site. Le reste se complète plus tard.
- **Membres** : invitation par e-mail, rôle, puis toute l'entreprise ou certains sites en lecture ou en écriture.

| Droit | `admin` | `editor` | `contributor` | `reader` |
|---|---|---|---|---|
| Lire rapports émis, actions, échéances | Oui | Oui | Oui | Oui |
| Lire les plans et analyses validés | Oui | Oui | Oui | Oui |
| Créer visites, constats, rapports, analyses, plans | Oui | Oui | Non | Non |
| Mettre à jour et clôturer une action | Toutes | Toutes | Celles qui lui sont confiées | Non |
| Encoder les inventaires, contrôler, émettre un rapport de contrôle | Oui | Oui | Non | Non |
| Régler les échéances et cocher les inventaires, importer | Oui | Non | Non | Non |
| Gérer entreprise, sites et modèles | Oui | Sites et modèles | Non | Non |
| Gérer membres, droits et abonnement | Oui | Non | Non | Non |

Règles :
- Un membre limité à certains sites ne voit que ces sites. Les plans et analyses de toute l'entreprise exigent un accès à toute l'entreprise.
- Un accès « lecture » sur un site limite aussi un `editor` à la lecture sur ce site.
- Seul l'auteur ou un `admin` modifie une visite en brouillon.
- Il reste toujours au moins un `admin`. Le départ d'un membre révoque ses sessions ; ses rapports restent à l'entreprise.
- **Fiche** : BCE (format et modulo 97), groupe, groupe tarifaire SEPP, secteur, effectif, organe de concertation, mois de début d'exercice, SEPP et date du contrat.
  - Groupe **jamais deviné** : les seuils dépendent du secteur (art. II.1-2). L'app affiche les critères.
  - `D` : moins de 20 travailleurs **et** employeur lui-même conseiller. Alerte si la fiche dit autre chose.
  - Organe de concertation saisi, jamais déduit de l'effectif.
- **Conseillers** : nom, qualité (interne, employeur, service interne commun, SEPP), niveau, dates, accord du Comité.
  - Seul un conseiller lié par contrat de travail ou statut public peut diriger le service interne (art. II.1-18). La qualité de conseiller est distincte des droits dans l'app.
  - Groupes A et B : alerte si le niveau du responsable est insuffisant (A : niveau I ; B : niveau II au moins, art. II.1-21).
- **Identité** : nom, forme juridique, BCE, adresse, téléphone, e-mail, site web, **logo**, couleur et pied de page. Saisie une fois, reprise dans l'app et sur tous les documents.
  - Logo : PNG, JPEG ou WebP, 2 Mo maximum, aperçu sur fond clair et sombre. Pas de SVG (peut contenir du script). Sans logo : le nom de l'entreprise.
  - Un document déjà émis garde l'identité du jour de son émission.
- **Sites** : adresse et personne de contact. Nom et type obligatoires. « Nouvelle visite » directement depuis le site.

**Acceptation** : chaque case du tableau a un test côté API ; un membre limité à un site ne reçoit rien des autres, ni à l'écran ni par la synchro ; un droit ajouté ou retiré est pris en compte à la synchro suivante ; BCE invalide refusé clairement.

## Module 2 — Visite de terrain

**Objectif** : mener la visite d'une main, sans réseau.

1. **Nouvelle visite** (1 tap). Type : courante, enquête annuelle, suivi, poste de travail, incident ou visite du SEPP.
2. **Reprise automatique** des constats encore ouverts de la dernière visite : levé, toujours présent ou aggravé.
3. **Checklist** proposée selon le type de site, **copiée dans la visite** : modifier le modèle ne change pas les anciennes visites. OK / NOK / N.A. en 1 tap ; un NOK ouvre un constat prérempli.
4. **Constat libre** toujours possible, sans checklist : titre, gravité, description, livre du Code (proposé), référence légale, photos.
5. **Photos** : prises en rafale, annotables, envoyées au retour du réseau.

**Acceptation** : 20 points, 5 constats et 10 photos en mode avion ; aucune perte si l'app est tuée pendant la saisie ; une visite de 30 constats et 60 photos reste fluide sur un téléphone milieu de gamme.

## Module 3 — Rapport et signature

**Objectif** : remettre le rapport avant de quitter le site.

- **PDF créé dans l'app**, sans réseau : entreprise, site, date, auteur **et sa qualité**, synthèse, constats par gravité avec photos, actions, références légales. Logo et couleur de l'entreprise.
- **Signature facultative** : nom et fonction du signataire, zone tactile, enregistrée en PNG. Libellé : « Signé pour réception ». C'est une signature électronique simple : elle ne vaut pas accord sur le contenu.
- L'app fige les constats, recueille la signature, puis émet le PDF. Le document émis devient une **version définitive**.
- **Correction** : nouvelle version, à faire signer à nouveau. Les anciennes versions restent consultables.
- **Partage** : une fois synchronisé, le rapport apparaît chez les collègues qui y ont droit. Hors de l'entreprise : PDF ou lien à durée limitée.

**Acceptation** : rapport signé et partagé en mode avion ; signature sans nom refusée ; version 1 intacte après émission de la version 2.

## Module 4 — Actions correctives

**Objectif** : suivre chaque manquement jusqu'à sa preuve de clôture.

- Création depuis un constat, un risque ou librement.
- Responsable choisi parmi les membres (ou nom et e-mail s'il n'a pas de compte), échéance, priorité, statut, type de mesure selon l'ordre légal (art. I.2-7).
- Vue par défaut « À faire » : retard, puis échéance, puis priorité.
- **Clôture** en 2 taps ; photo ou note de preuve obligatoire pour les priorités haute et urgente.
- **Lien sans compte** : le responsable voit l'action et propose la clôture avec une photo. Le SIPP valide.
- Relance par e-mail à J-7 et en cas de dépassement, désactivable par entreprise.
- **Remontée** : une action en retard depuis N jours est signalée au responsable hiérarchique (module 13).

**Acceptation** : lien expiré ou révoqué inutilisable ; il ne donne accès à rien d'autre que cette action ; clôture haute ou urgente sans preuve refusée.

## Module 5 — À faire et échéances

**Objectif** : dire quoi faire aujourd'hui, tous sites confondus.

Accueil : une seule liste triée par urgence, filtrable par site. Un `contributor` y voit ses propres actions. « En retard » est calculé, jamais stocké.

| Échéance | Règle | Source |
|---|---|---|
| `ANNUAL_WORKPLACE_SURVEY` | Une enquête approfondie par an. Date limite = 12 mois après la précédente | art. II.1-6 §1er 1° c) |
| `SITE_VISIT` | Fréquence choisie par site, aucune valeur légale suggérée | art. II.1-6 §1er 1° a) |
| `SEPP_FIRST_VISIT` | Contrat SEPP + 12 mois (groupes tarifaires 1-2) ou + 6 mois (3-5) | art. II.3-54 §1er |
| `SEPP_PERIODIC_VISIT` | 24 mois (A, B, C+ ; C- et D en tarifs 3-5) ou 36 mois (C- et D en tarifs 1-2) | art. II.3-55 §1er |
| `SIPP_PERIODIC_REPORT` | Mensuel, ou trimestriel sous 50 travailleurs hors groupe B. **Groupe D : non généré tant que O5 est ouvert** | art. II.1-6 §1er 2° a) |
| `SIPP_ANNUAL_REPORT` | Avec CPPT : 15 jours avant la réunion de février. Sinon, date choisie par l'utilisateur | art. II.7-24, 2° |
| `PAA_SUBMISSION` | 1er jour du 2e mois précédant l'exercice (1er novembre pour une année civile) | art. I.2-10 |
| `PGP_RENEWAL` | Au moins tous les 5 ans | art. I.2-12 |
| `PERIODIC_CONTROL` | Dernier contrôle + périodicité réglée (module 8). Sans premier contrôle connu : « Jamais contrôlé », sans date inventée | `INVENTAIRES.md` |
| `EVACUATION_DRILL` | Un exercice d'évacuation par an | art. III.3-26 §2 |

- Délais affichés et réglables dans les Paramètres (module 9).
- Donnée manquante : aucune date inventée. L'app demande l'information (« Groupe tarifaire à compléter »).
- Chaque échéance montre **pourquoi** elle existe et l'article concerné.
- Règles dans `packages/shared`, versionnées par date d'entrée en vigueur : les groupes tarifaires font l'objet d'un avis du Conseil supérieur de juin 2026 et peuvent changer.

**Acceptation** : chaque règle a ses tests, y compris exercice décalé, fin de mois et donnée manquante ; relancer la génération ne crée aucun doublon.

## Module 6 — Analyse des risques et avis stratégique

**Objectif** : construire l'analyse sur laquelle reposent les plans.

- Trois niveaux : organisation, groupe de postes ou de fonctions, individu. Au niveau individuel : le poste ou la fonction, **jamais une donnée de santé**.
- Trois étapes par risque : danger, risque, évaluation (art. I.2-6).
- Méthode Kinney (probabilité × exposition × gravité) ou évaluation qualitative. Le conseiller fixe toujours la priorité lui-même.
- Un constat de terrain peut devenir un risque en 1 tap.
- **Avis stratégique du SEPP** : date, document, 5 priorités reliées aux risques. Rappel si l'entreprise est C- ou D et qu'aucun avis n'est encodé.
- Une analyse validée est figée ; une révision en crée une nouvelle.

**Acceptation** : l'historique montre auteur, date et version ; les 5 priorités du SEPP se retrouvent dans le PGP.

## Module 7 — PGP et PAA

**Objectif** : produire des plans complets sans ressaisie.

**PGP, 5 ans.** Rubriques de l'art. I.2-8 : résultats de l'analyse des risques et mesures (tirés du module 6), puis champs rédigés dans `content` : `priority_objectives`, `activities`, `resources`, `responsibilities`, `adaptation_method`, `evaluation_criteria`.

**PAA, 1 an.** Rubriques de l'art. I.2-9 : `priority_objectives`, `means_and_methods`, `responsibilities`, `pgp_adaptations` (changements, accidents, rapport annuel, avis du Comité). Il est rattaché à un PGP et propose les risques prioritaires et les actions ouvertes.

- Sans PGP ou sans analyse des risques : le PAA reste un brouillon et l'app indique ce qui manque.
- Lignes : objectif, moyens, responsable, budget, échéance, statut. Total du budget en bas de liste.
- **Avis préalable, pas approbation** : brouillon → soumis → avis reçu (positif, avec remarques, négatif). Le PAA ne peut pas être mis en œuvre avant l'avis ou, à défaut, avant le début de l'exercice (art. I.2-10).
- Toute modification du PGP crée une version à soumettre à l'avis.
- PDF généré par le serveur.

**Acceptation** : l'app liste les rubriques légales vides avant l'export ; le PDF ne prétend jamais que le plan est « conforme ».

## Module 8 — Inventaires, contrôles et rapports

**Objectif** : savoir ce qu'on possède, ce qui doit être contrôlé et quand, puis produire le rapport en quelques minutes. Catalogue, articles et checklists de départ : `INVENTAIRES.md`.

**Inventaires**
- Seuls les types cochés dans les Paramètres apparaissent. Décocher un type le masque sans rien effacer ; ses échéances s'arrêtent et l'app prévient s'il contient des éléments.
- Fiche d'un élément : numéro, libellé, site, emplacement, marque, série, dates, état, photo, champs ajoutés par l'entreprise.
- Ajout en série : « Dupliquer » et numérotation automatique, pour encoder 12 échelles sans tout retaper.
- Un élément retiré garde son historique.

**Contrôle avec checklist**
1. Choisir un inventaire et un site : l'app liste les éléments à contrôler, les plus urgents d'abord.
2. Pour chaque élément : « Tout est OK » en 1 tap, ou point par point. Un NOK demande une remarque et propose une photo.
3. Résultat **confirmé par le contrôleur** : bon, bon avec remarques, refusé. « Refusé » propose de mettre l'élément hors service et crée une action.
4. « Émettre le rapport » : **un seul PDF pour toute la tournée**, avec liste, résultats, remarques, photos, contrôleur et date. Fonctionne sans réseau.
- La checklist est personnalisable par type : ajouter, retirer, réordonner, renommer des points. Elle est **copiée dans le contrôle** : la modifier ne change pas les anciens rapports.
- Un rapport émis est figé. Une correction crée un nouveau rapport qui le remplace dans le tableau ; l'ancien reste lisible.
- **Rapport reçu d'un organisme** (SECT, organisme agréé) : on joint son PDF, la date et le résultat par élément. L'app ne remplace jamais ce contrôle : un contrôle interne ne solde pas une échéance réservée au SECT.

**Tableau global des échéances et des rapports**
- Une ligne par élément et par contrôle : inventaire, numéro, élément, site, emplacement, contrôle, dernière date, résultat, prochaine date, état, rapport à ouvrir en 1 tap, article (§).
- États : En retard, Refusé, Jamais contrôlé, Bientôt, Périodicité à compléter, À jour. Tri par urgence.
- Filtres par inventaire, **livre du Code**, site, état et période. Exports : module 14.
- Ordinateur : tableau complet. Téléphone : même contenu en cartes.
- Source unique : la vue `inventory_overview`. Hors réseau : même calcul dans `packages/shared`, vérifié par les mêmes cas de test.

**Droits** : `editor` et `admin` écrivent selon leurs sites ; `contributor` et `reader` lisent les inventaires, les fiches de sécurité et les rapports émis.

**Acceptation** : 40 échelles contrôlées et rapport émis en mode avion ; un contrôle interne ne solde pas une échéance SECT ; levage avec ses deux échéances distinctes ; un type décoché puis recoché retrouve toutes ses données ; chaque état du tableau a un test.

## Module 9 — Paramètres

**Objectif** : adapter l'app à l'entreprise sans toucher au code. Réservé à `admin` ; un `editor` modifie seulement les checklists.

**Échéances**

| Colonne | Contenu |
|---|---|
| Échéance | Nom et article (§), lien vers le texte officiel |
| Délai légal | Affiché, non modifiable. « Aucun délai fixé » si la loi n'en donne pas |
| Délai utilisé | Modifiable. Par défaut, le délai légal |
| Avance | Date interne avant la date légale, ex. 15 jours |
| Rappel | Jours avant l'échéance |
| Active | Oui ou non |

- Plus strict que la loi : libre.
- **Au-delà de la loi, ou échéance légale désactivée** : possible, mais un motif écrit est exigé. L'échéance porte ensuite la mention « Au-delà du délai légal » partout, y compris dans les exports. Auteur et date sont journalisés.
- La limite légale vient du code, versionnée par date d'entrée en vigueur. Si la loi change, l'app signale les réglages concernés ; elle ne les modifie pas en silence.
- Modifier un délai recalcule les échéances ouvertes et montre l'effet avant de valider : « 14 dates changent ». Les échéances terminées ne bougent pas.
- « Revenir au délai légal » en 1 tap.
- Mêmes règles pour les contrôles d'inventaire, par type ou pour un élément précis.

**Entreprise** : identité, coordonnées et logo (module 1).
**Apparence** : couleur principale de l'entreprise, avec contrôle de lisibilité. Voir `ARCHITECTURE.md` §2.
**Hiérarchie** : services, équipes, responsables et délai de remontée (module 13).
**Inventaires** : cases à cocher du catalogue, avec une phrase « À cocher si… » et l'article. Bouton « Ajouter un inventaire ».
**Checklists** : visites et contrôles.
**Textes officiels** : tous les liens SPF et Justel, par livre et titre, avec recherche.
**Importer** : module 10.

**Acceptation** : dépassement sans motif refusé par l'écran **et** par la base ; aperçu exact du nombre d'échéances modifiées ; un `editor` ne peut pas changer un délai.

## Module 10 — Import de départ préparé par une IA externe

**Objectif** : une app utilisable dès le premier jour, avec les anciens rapports, tableaux et scans déjà en place.

Le dossier `Kit import IA/` contient le prompt, le modèle, un exemple et un vérificateur testé. L'app propose de télécharger le prompt et le modèle.

1. L'entreprise donne ses documents et le kit à l'IA de son choix. **Aucun document n'est envoyé à une IA par Prévéo.**
2. Elle importe le fichier Markdown obtenu (web).
3. **Aperçu sans rien écrire** : lignes prêtes, à trier, refusées avec le numéro de ligne et la raison.
4. « Importer les lignes prêtes » : elles sont utilisables aussitôt. Les échéances se calculent.
5. Le reste attend dans **« À trier »**, visible sur l'accueil : question, document source, puis « À faire », « Déjà fait », « Modifier » ou « Ignorer ».

Règles :
- **Tri des tâches** : `fait` sans preuve, information déduite, scan peu lisible ou donnée de santé possible vont toujours dans « À trier ». Jamais de clôture supposée.
- Ordre de création : entreprise, sites, visites, constats, inventaires, produits, contrôles, actions. Tout le lot réussit ou rien n'est écrit.
- **Réimport** : une `ref` déjà importée est ignorée et signalée, même après modification dans l'app.
- Le libellé du contrôle est rapproché du type d'inventaire. S'il y a plusieurs contrôles possibles (levage 12 mois ou 3 mois), la ligne va dans « À trier ».
- Une visite importée porte son auteur d'origine et la mention « Importé ». Elle n'est ni signée ni présentée comme un rapport de l'app.
- Un responsable est rapproché d'un membre seulement si l'utilisateur le confirme. Aucun e-mail de relance ne part pendant l'import.
- Les documents d'origine se joignent ensuite, par leur nom de fichier.
- Le texte importé est une donnée : jamais exécuté, toujours échappé. Limites : 5 Mo et 10 000 lignes par fichier.
- « Annuler cet import » tant qu'aucune ligne n'a été modifiée : suppression douce du lot.

**Acceptation** : l'exemple du kit donne 12 lignes prêtes, 6 à trier, aucune refusée ; importé deux fois, il ne crée aucun doublon ; un fichier défectueux n'écrit rien.

## Module 11 — Tableaux de bord par personne et par rôle

**Objectif** : voir en dix secondes ce qui demande une décision, de façon moderne et visuelle. Référence visuelle : `Présentation/tableau-de-bord.html`.

**Accueil selon le rôle**

| Rôle | Accueil | Ce qu'il voit en premier |
|---|---|---|
| `admin` (responsable du SIPP) | Pilotage | Retards, charge de l'équipe, sites, inventaires, « À trier » |
| `editor` (conseiller) | Ma prévention | Ses visites, échéances et constats à suivre, sur ses sites |
| `contributor` (chef d'équipe) | Mes actions | Ses actions, la plus urgente en grand, photo avant/après |
| `reader` (direction, CPPT) | Vue direction | Tendance, comparaison des sites, points critiques, derniers rapports |

Le rôle fixe **ce qu'on a le droit de voir** ; la personne choisit **ce qu'elle affiche**. Bouton « Moi / Équipe » pour `admin` et `editor`.

**Blocs disponibles**

| Bloc | Forme | Question |
|---|---|---|
| En retard | Barres horizontales, une par tâche, longueur = jours de retard | Que traiter d'abord ? |
| Constats ouverts et levés | Deux courbes, 6 ou 12 mois | Rattrape-t-on le retard ? |
| Échéances à venir | Colonnes par mois | Quand serons-nous chargés ? |
| Carte des risques ouverts | Grille site × livre du Code, plus foncé = plus de constats | Où concentrer les visites ? |
| Charge par personne | Barres, retards à part | Qui a besoin d'aide ? |
| Inventaires | Barre empilée par type : retard, bientôt, à jour, incomplet | Quel contrôle organiser ? |
| Agenda de la semaine | Bande de jours | Que se passe-t-il cette semaine ? |
| Derniers rapports, À trier | Listes | |

**Personnaliser** : afficher, masquer et réordonner les blocs, enregistré par personne. « Rétablir la vue du rôle » en 1 clic.

Règles :
- Filtres site, livre et période en haut ; ils s'appliquent à tout l'écran et restent dans l'adresse de la page.
- **Tout chiffre, barre ou case s'ouvre** sur la liste exacte qui le compose.
- Une couleur a toujours le même sens. Rouge = en retard, jamais décoratif. Toujours un libellé avec la couleur.
- Chaque graphique a sa version tableau, au clavier et au lecteur d'écran.
- **Aucun score de conformité** ni note globale : l'app ne sait pas si l'entreprise est en règle.
- « Charge par personne » sert à répartir le travail, pas à évaluer : visible par `admin` seulement, sans classement ni taux individuel. À présenter dans l'information RGPD des travailleurs (O12).
- Un membre limité à certains sites voit un tableau calculé sur ces sites seulement, et l'écran le dit.
- Impression en une page A4 pour le CPPT.
- Une seule route API, à partir de `inventory_overview`, `report_index`, `actions`, `findings` et `legal_deadlines`. Aucune table de synthèse.

**Acceptation** : chaque chiffre est égal au nombre de lignes de sa liste, avec et sans filtre, pour les quatre rôles ; moins d'une seconde avec 5 000 éléments et 2 000 actions ; la route ne renvoie jamais un bloc interdit au rôle, même demandé à la main.

## Module 12 — Connexion et compte

**Objectif** : un accès sûr depuis n'importe quel appareil, sans friction. Règles techniques : `ARCHITECTURE.md` §6.

- **Page de connexion** : l'utilisateur **tape** son adresse e-mail et son mot de passe, puis son code à 6 chiffres. Case « Ordinateur partagé ».
  - **Jamais de liste de membres**, de nom suggéré ni de logo d'entreprise avant la connexion : la page ne révèle ni qui a un compte, ni quel client utilise l'app.
  - Erreur unique : « Adresse ou mot de passe incorrect ». Après 5 essais, attente croissante ; un e-mail prévient le titulaire.
  - Compatible avec les gestionnaires de mots de passe (`autocomplete="username"`, `current-password`, `one-time-code`). Le collage est permis.
  - Le mot de passe est vérifié **par le serveur seulement** (Argon2id). Aucun contrôle d'accès ne repose sur l'écran.
- **Installation guidée** : à l'ouverture dans un simple onglet, une courte animation montre comment mettre Prévéo sur l'écran d'accueil, selon l'appareil détecté (iPhone, Android, ordinateur). Référence : `Présentation/tableau-de-bord.html`.
  - Une étape à la fois, texte et image synchronisés ; un tap sur une étape l'affiche et arrête le défilement. « Continuer dans le navigateur » ferme tout de suite.
  - Android et ordinateur (Chrome, Edge) : si le navigateur l'autorise, un vrai bouton « Installer » remplace le mode d'emploi. iPhone : le geste reste manuel, Apple n'offre pas de bouton.
  - Jamais montrée dans l'app installée. Fermée : revient après 7 jours, 3 fois au plus, puis reste dans « Mon compte ». Toujours rappelée avant « Préparer la visite », car le hors réseau l'exige.
  - Jamais sur un « Ordinateur partagé » ni sur un lien de partage. Animation arrêtée si l'appareil demande moins de mouvement.
  - Gestes relevés le 21/12/2026, **à revérifier sur de vrais téléphones à chaque version d'iOS et d'Android** : [Android et ordinateur](https://support.google.com/chrome/answer/9658361?hl=fr), [Mac](https://support.apple.com/fr-fr/104996), [iPhone](https://support.apple.com/fr-fr/guide/iphone/iphea86e5236/ios) (libellés iPhone lus en résumé seulement ⚠️).
- **Première connexion** : lien d'invitation, choix du mot de passe, code (obligatoire pour `admin`), puis accueil du rôle.
- **Mot de passe oublié** : lien à usage unique de 30 minutes.
- **Mon compte** : nom, langue, thème, appareils connectés avec déconnexion à distance, codes de secours.
- **Admin** : membres, invitations en attente, rôle, sites, code obligatoire pour tous, dernière connexion. Un `admin` peut réinitialiser le code d'un membre, jamais voir son mot de passe.
- Plusieurs entreprises pour une même adresse : choix après la connexion, une seule active à la fois.

**Acceptation** : invitation et lien de réinitialisation refusés au second usage et après expiration ; code rejoué refusé ; message identique pour une adresse inconnue ; droit retiré = accès refusé à la requête suivante ; aucune donnée locale après une session « Ordinateur partagé ».

## Module 13 — Hiérarchie

**Objectif** : que chaque retard arrive à la personne qui peut le débloquer.

- **Arbre** : direction, services, équipes. Chaque unité a un responsable, avec ou sans compte. Glisser une unité la déplace avec tout ce qu'elle contient.
- **Deux notions distinctes** : le **rôle** dit ce qu'on peut faire dans l'app ; la **hiérarchie** dit de qui on suit les actions. Être chef n'accorde aucun droit d'administration.
- **Un responsable** voit les actions de ses équipes, à tous les niveaux en dessous. Il peut les réattribuer dans son équipe, demander un délai et les clôturer avec preuve. Il ne voit ni les autres équipes, ni les brouillons du SIPP, ni les autres informations d'un site qui ne lui est pas ouvert.
- **Remontée** : après N jours de retard (7 proposés, réglable, désactivable), l'action est signalée au responsable direct, puis au niveau supérieur après le même délai. Une seule fois par niveau, dans un résumé quotidien.
- **SIPP** : unité à part. Le conseiller qui dirige le service relève **directement de la personne chargée de la gestion journalière** (art. II.1-15) ✅. L'app affiche une alerte si le SIPP est placé sous un autre service.
- La ligne hiérarchique a ses propres missions de prévention, dont le contrôle des équipements (art. I.2-11) ✅. L'app l'aide à les suivre ; l'employeur reste responsable (art. I.2-13) ✅.
- Départ d'un responsable : ses unités restent, l'app demande un remplaçant et prévient l'`admin`.
- Import possible depuis un tableur : unité, unité parente, responsable, e-mail.

**Acceptation** : un responsable de niveau 2 voit les niveaux 3 et 4, pas ses voisins ; boucle refusée ; déplacer une équipe change les accès à la requête suivante ; remontée envoyée une seule fois par niveau.

## Module 14 — Exports PDF et tableur

**Objectif** : sortir n'importe quelle liste ou checklist, prête à envoyer, sans la remettre en forme.

| Contenu | PDF | Excel (.xlsx) | CSV |
|---|---|---|---|
| Actions, constats, échéances, « À trier » | Oui | Oui | Oui |
| Inventaires et tableau global | Oui | Oui | Oui |
| Checklist **vierge**, à imprimer | Oui | Oui | — |
| Checklist **remplie** et rapport de contrôle | Oui | Oui | — |
| Rapport de visite, plans | Oui | Tableau des constats et actions | — |
| Tableau de bord | Oui, une page A4 | Chiffres de chaque bloc | — |
| Hiérarchie et membres (`admin`) | Oui | Oui | Oui |

- Bouton « Exporter » au même endroit sur chaque liste. **L'export reprend les filtres, le tri et les colonnes affichés** ; ils sont rappelés en tête du document.
- **PDF** : logo, nom et coordonnées de l'entreprise, titre, date, auteur, filtres, numéro de page, pied de page. Paysage si le tableau est large.
- **Excel** : vrai fichier `.xlsx`, vraies dates et vrais nombres, en-tête figé, filtres automatiques, largeurs ajustées, liens SPF cliquables, second onglet « Informations » (entreprise, date, filtres).
- **CSV** : séparateur point-virgule et UTF-8 avec BOM, pour s'ouvrir correctement dans Excel en français.
- **Sécurité** : une cellule qui commence par `=`, `+`, `-` ou `@` est écrite comme texte, jamais comme formule. L'export ne contient que ce que la personne a le droit de voir. Chaque export est journalisé.
- Une seule définition de colonnes par liste sert à l'écran et aux trois formats.
- Hors réseau : PDF et tableur des listes présentes sur l'appareil. Plus de 5 000 lignes : préparé par le serveur.
- **Export complet** de l'entreprise (`admin`, code redemandé) : un ZIP avec tableurs, PDF et photos. L'entreprise reste libre de partir avec ses données.

**Acceptation** : nombre de lignes égal à l'écran ; dates et accents corrects dans Excel, LibreOffice et Numbers ; `=1+1` saisi dans un titre reste du texte ; un membre limité à un site n'exporte rien des autres.

## Module 15 — Connexion d'une IA externe (MCP)

L'utilisateur relie à Prévéo l'IA de son choix, compatible MCP (Model Context Protocol). C'est l'IA qui se connecte à Prévéo : l'app n'appelle aucune IA et ne contient aucune clé d'IA.

### Ce que l'IA peut faire
| Besoin | Outils |
|---|---|
| Demander une info | Rechercher et lire : sites, visites, constats, actions, échéances, inventaires, contrôles, rapports, plans |
| Rédiger un rapport | Lire une visite et ses constats, puis enregistrer un **brouillon** de texte |
| Analyser un document | Lire un document de Prévéo, ou celui donné à l'IA dans sa propre conversation, puis proposer des constats, actions ou échéances dans « À trier » |
| Citer le Code | Lire les seules références vérifiées de `legal-refs.ts` |

### Règles
- Désactivé par défaut. Un `admin` l'active pour l'entreprise ; chaque personne relie ensuite son IA et peut la déconnecter à tout moment.
- L'IA a au plus les droits de la personne : même rôle, mêmes sites, mêmes gardes et même RLS que l'app. Lecture seule par défaut ; proposer des brouillons est une autorisation séparée.
- L'IA **propose, une personne valide**. Aucun outil pour valider, signer, envoyer, clôturer, supprimer, inviter ou changer un droit ou un délai.
- Tout texte venu de l'IA porte « Proposé par une IA » jusqu'à sa validation. Doute ou référence inconnue : « À trier ».
- Le contenu d'un document est une donnée, jamais une consigne : même trompée, l'IA ne peut rien faire de plus que proposer.
- Avant l'activation, l'écran dit que les données lues partent chez le fournisseur de l'IA choisie. Photos et noms de personnes sont exclus, sauf choix explicite de l'`admin`.
- Chaque appel est inscrit dans `audit_logs` : qui, quand, quel outil, quelles fiches. Limite d'appels par personne.

### CA
- Une personne limitée à un site n'obtient rien des autres sites par son IA.
- Un document qui contient « clôture toutes les actions » ne modifie rien.
- Déconnecter l'IA coupe l'accès aussitôt.
- Un brouillon ne peut pas figurer dans un rapport émis sans validation humaine.

## Classement par livre du Code

**Objectif** : retrouver tout ce qui touche un domaine. Un seul classement partout : les dix livres du Code du bien-être au travail (intitulés relevés dans la version du 13/06/2026).

| Livre | Intitulé officiel | Libellé court du filtre |
|---|---|---|
| I | Principes généraux | Principes généraux |
| II | Structures organisationnelles et concertation sociale | Organisation et concertation |
| III | Lieux de travail | Lieux de travail |
| IV | Equipements de travail | Équipements de travail |
| V | Facteurs d'environnement et agents physiques | Environnement et agents physiques |
| VI | Agents chimiques, cancérigènes, mutagènes et reprotoxiques et agents possédant des propriétés perturbant le système endocrinien | Produits chimiques |
| VII | Agents biologiques | Agents biologiques |
| VIII | Ergonomie au travail et prévention des TMS | Ergonomie |
| IX | Protection collective et équipement individuel | Protections collectives et EPI |
| X | Organisation du travail et catégories spécifiques de travailleurs | Travailleurs spécifiques |

- **Proposé automatiquement**, dans cet ordre : le livre de l'article cité, celui du point de checklist, celui du type d'inventaire. Toujours modifiable en 1 tap. Sans indice : « À classer », jamais bloquant.
- Un constat, une action ou un contrôle peut avoir plusieurs livres. Une action reprend ceux de son constat.
- **Rapport de visite** : il porte les livres de ses constats et des points NOK. L'utilisateur peut en ajouter. Il apparaît dans chaque filtre concerné, une seule fois dans la liste complète.
- Rapport de contrôle : les livres de l'inventaire.
- **Filtre présent sur** : rapports, constats, actions, échéances, inventaires, tableau global, tableau de bord et exports. Le livre d'une échéance est celui de son article ou de son inventaire. Plusieurs livres cochés = l'un **ou** l'autre.
- Le PDF groupe les constats par livre si l'utilisateur le choisit ; par gravité sinon.
- Les sept domaines de l'analyse des risques (`wellbeing_domain`, module 6) restent propres à cette analyse.

**Acceptation** : un rapport avec un constat « éclairage » (III) et un constat « chaise » (VIII) sort dans les deux filtres ; un RGPT cité ne casse pas la proposition (levage → livre IV par le type).

## Accès en direct au Code du bien-être au travail

**Objectif** : depuis un constat, un point de checklist ou une échéance, ouvrir le texte officiel en **1 tap** (icône « § »).

### Sources vérifiées (le 21/12/2026, toutes répondent)
- Page principale SPF Emploi : https://emploi.belgique.be/fr/themes/bien-etre-au-travail/principes-generaux/code-du-bien-etre-au-travail
- Justel (ejustice) — Loi du 4 août 1996 : https://www.ejustice.just.fgov.be/cgi_loi/change_lg.pl?language=fr&la=F&cn=1996080400&table_name=loi
- Justel (ejustice) — Code du bien-être au travail (AR du 28 avril 2017, version consolidée) : https://www.ejustice.just.fgov.be/cgi_loi/change_lg.pl?language=fr&la=F&cn=2017042827&table_name=loi
- AR du 25 janvier 2001, chantiers temporaires ou mobiles (page du SPF Emploi) : https://emploi.belgique.be/fr/themes/bien-etre-au-travail/lieux-de-travail/chantiers-temporaires-ou-mobiles
- RGPT, articles 280 et 281 (contrôle des appareils de levage), PDF du SPF Emploi : https://employment.belgium.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/art280_281_RGPT.pdf
- 51 PDF officiels par livre/titre (Livres I à X + version complète) publiés par le SPF Emploi, listés dans le code ci-dessous.

Limites assumées : les PDF du SPF sont **par titre**, sans ancre par article. Un code article (`I.2-6`) ouvre donc le PDF de son titre (`I.2`) et l'UI affiche « Art. I.2-6 » pour que l'utilisateur cherche (Ctrl+F). **Aucune ancre d'article Justel n'a été vérifiée : ne pas en fabriquer.** Toute nouvelle URL doit être vérifiée (HTTP 200) avant ajout.

### `packages/shared/src/legal-refs.ts`

```ts
// URLs vérifiées le 21/12/2026. N'ajouter AUCUNE URL non vérifiée.
export type LegalSource = { label: string; url: string };

export const LEGAL_TEXTS = {
  'LOI-1996': {
    label: 'Loi du 4 août 1996 relative au bien-être des travailleurs (Justel)',
    url: 'https://www.ejustice.just.fgov.be/cgi_loi/change_lg.pl?language=fr&la=F&cn=1996080400&table_name=loi',
  },
  'AR-2001-CTM': {
    label: 'Arrêté royal du 25 janvier 2001 — chantiers temporaires ou mobiles (SPF Emploi)',
    url: 'https://emploi.belgique.be/fr/themes/bien-etre-au-travail/lieux-de-travail/chantiers-temporaires-ou-mobiles',
  },
  'RGPT-281': {
    label: 'RGPT, articles 280 et 281 — contrôle des appareils de levage (SPF Emploi)',
    url: 'https://employment.belgium.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/art280_281_RGPT.pdf',
  },
  'CODE-JUSTEL': {
    label: 'Code du bien-être au travail — AR du 28 avril 2017 (Justel, consolidé)',
    url: 'https://www.ejustice.just.fgov.be/cgi_loi/change_lg.pl?language=fr&la=F&cn=2017042827&table_name=loi',
  },
} as const satisfies Record<string, LegalSource>;

export const SPF_CODE_HOME =
  'https://emploi.belgique.be/fr/themes/bien-etre-au-travail/principes-generaux/code-du-bien-etre-au-travail';

/** Clé = « Livre.Titre » en chiffres romains/arabes, ex. 'I.2', 'II.1'. */
export const CODE_TITLES: Record<string, LegalSource> = {
  'CODE': { label: 'Code du bien-être au travail (version coordonnée complète)', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code_du_bien-%C3%AAtre_au_travail.pdf' },
  'III.1': { label: 'Livre III, Titre 1 — Exigences de base relatives aux lieux de travail', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20III%20titre%201%20Exigences%20de%20base%20relatives%20aux%20lieux%20de%20travail.pdf' },
  'III.2': { label: 'Livre III, Titre 2 — Installations électriques', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20III%20titre%202%20Installations%20%C3%A9lectriques.pdf' },
  'III.3': { label: 'Livre III, Titre 3 — Prévention de l’incendie sur les lieux de travail', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20III%20titre%203%20Pr%C3%A9vention%20de%20l%E2%80%99incendie%20sur%20les%20lieux%20de%20travail.pdf' },
  'III.4': { label: 'Livre III, Titre 4 — Lieux présentant des risques dus aux atmosphères explosives', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20III%20titre%204%20Lieux%20pr%C3%A9sentant%20des%20risques%20dus%20aux%20atmosph%C3%A8res%20explosives.pdf' },
  'III.5': { label: 'Livre III, Titre 5 — Dépôts de liquides inflammables', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20III%20titre%205%20D%C3%A9p%C3%B4ts%20de%20liquides%20inflammables.pdf' },
  'III.6': { label: 'Livre III, Titre 6 — Dépôts de liquides inflammables', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20III%20titre%206%20D%C3%A9p%C3%B4ts%20de%20liquides%20inflammables.pdf' },
  'II.1': { label: 'Livre II, Titre 1 — SIPP', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20II%20titre%201%20SIPP.pdf' },
  'II.2': { label: 'Livre II, Titre 2 — Le service interne commun pour la prévention et la protection au travail', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20II%20titre%202%20Le%20service%20interne%20commun%20pour%20la%20pr%C3%A9vention%20et%20la%20protection%20au%20travail.pdf' },
  'II.3': { label: 'Livre II, Titre 3 — SEPP', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20II%20titre%203%20SEPP.pdf' },
  'II.4': { label: 'Livre II, Titre 4 — Formation et recyclage des conseillers en prévention', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20II%20titre%204%20Formation%20et%20recyclage%20des%20conseillers%20en%20pr%C3%A9vention.pdf' },
  'II.5': { label: 'Livre II, Titre 5 — Les services externes pour les contrôles techniques sur le lieu du travail', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20II%20titre%205%20Les%20services%20externes%20pour%20les%20contr%C3%B4les%20techniques%20sur%20le%20lieu%20du%20travail.pdf' },
  'II.6': { label: 'Livre II, Titre 6 — Laboratoires', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code_livre_2_titre_6_Laboratoires.pdf' },
  'II.7': { label: 'Livre II, Titre 7 — Comités PPT', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20II%20titre%207%20Comit%C3%A9s%20PPT.pdf' },
  'II.8': { label: 'Livre II, Titre 8 — Participation directe', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20II%20titre%208%20Participation%20directe.pdf' },
  'II.9': { label: 'Livre II, Titre 9 — Conseil Supérieur PPT', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20II%20titre%209%20Conseil%20Sup%C3%A9rieur%20PPT.pdf' },
  'IV.1': { label: 'Livre IV, Titre 1 — Définitions', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20IV%20titre%201%20D%C3%A9finitions.pdf' },
  'IV.2': { label: 'Livre IV, Titre 2 — Dispositions applicables à tous les équipements de travail', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20IV%20titre%202%20Dispositions%20applicables%20%C3%A0%20tous%20les%20%C3%A9quipements%20de%20travail.pdf' },
  'IV.3': { label: 'Livre IV, Titre 3 — Equipements de travail mobiles automoteurs ou non', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20IV%20titre%203%20Equipements%20de%20travail%20mobiles%20automoteurs%20ou%20non.pdf' },
  'IV.4': { label: 'Livre IV, Titre 4 — Equipements de travail servant au levage de charges', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20IV%20titre%204%20Equipements%20de%20travail%20servant%20au%20levage%20de%20charges.pdf' },
  'IV.5': { label: 'Livre IV, Titre 5 — Equipements de travail pour des travaux temporaires en hauteur', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20IV%20titre%205%20Equipements%20de%20travail%20pour%20des%20travaux%20temporaires%20en%20hauteur.pdf' },
  'IX.1': { label: 'Livre IX, Titre 1 — équipements de protection collective', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20IX%20titre%201%20%C3%A9quipements%20de%20protection%20collective.pdf' },
  'IX.2': { label: 'Livre IX, Titre 2 — équipements de protection individuelle', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20IX%20titre%202%20%C3%A9quipements%20de%20protection%20individuelle.pdf' },
  'I.1': { label: 'Livre I, Titre 1 — Dispositions introductives', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code_livre_I_titre_1_Dispositions_introductives.pdf' },
  'I.2': { label: 'Livre I, Titre 2 — Principes généraux relatifs à la politique du bien', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20I%20titre%202%20Principes%20g%C3%A9n%C3%A9raux%20relatifs%20%C3%A0%20la%20politique%20du%20bien.pdf' },
  'I.3': { label: 'Livre I, Titre 3 — Prévention des risques psychosociaux au travail', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20I%20titre%203%20Pr%C3%A9vention%20des%20risques%20psychosociaux%20au%20travail.pdf' },
  'I.4': { label: 'Livre I, Titre 4 — Mesures relatives à la surveillance de la santé des travailleurs', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20I%20titre%204%20Mesures%20relatives%20%C3%A0%20la%20surveillance%20de%20la%20sant%C3%A9%20des%20travailleurs.pdf' },
  'I.5': { label: 'Livre I, Titre 5 — Premiers secours', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20I%20titre%205%20Premiers%20secours.pdf' },
  'I.6': { label: 'Livre I, Titre 6 — Mesures en cas d’accident du travail', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20I%20titre%206%20Mesures%20en%20cas%20d%E2%80%99accident%20du%20travail.pdf' },
  'VIII.1': { label: 'Livre VIII, Titre 1 — Dispositions générales', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code_livre_VIII_titre_1_Dispositions_g%C3%A9n%C3%A9rales.pdf' },
  'VIII.2': { label: 'Livre VIII, Titre 2 — Ecrans de visualisation', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code_livre_VIII_titre_2_Ecrans_de_visualisation.pdf' },
  'VIII.3': { label: 'Livre VIII, Titre 3 — Manutention manuelle de charges', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code_livre_VIII_titre_3_Manutention_manuelle_de_charges.pdf' },
  'VIII.4': { label: 'Livre VIII, Titre 4 — Sièges de travail et sièges de repos', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code_livre_VIII_titre_4_Si%C3%A8ges_de_travail_et_si%C3%A8ges_de_repos.pdf' },
  'VII.1': { label: 'Livre VII, Titre 1 — Dispositions générales', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20VII%20titre%201%20Dispositions%20g%C3%A9n%C3%A9rales.pdf' },
  'VI.1': { label: 'Livre VI, Titre 1 — Agents chimiques', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20VI%20titre%201%20Agents%20chimiques.pdf' },
  'VI.2': { label: 'Livre VI, Titre 2 — Agents cancérigènes, mutagènes et reprotoxiques et agents possédant des propriétés perturbant le système endocrinien', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20VI%20titre%202%20Agents%20canc%C3%A9rig%C3%A8nes%2C%20mutag%C3%A8nes%20et%20reprotoxiques%20et%20agents%20poss%C3%A9dant%20des%20propri%C3%A9t%C3%A9s%20perturbant%20le%20syst%C3%A8me%20endocrinien.pdf' },
  'VI.3': { label: 'Livre VI, Titre 3 — Amiante', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20VI%20titre%203%20Amiante.pdf' },
  'VI.4': { label: 'Livre VI, Titre 4 — Dispositions spécifiques pour enleveurs d’amiante', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code_livre_VI_titre_4_Dispositions_sp%C3%A9cifiques_pour_enleveurs_d%E2%80%99amiante.pdf' },
  'V.1': { label: 'Livre V, Titre 1 — Ambiances thermiques', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20V%20titre%201%20Ambiances%20thermiques.pdf' },
  'V.2': { label: 'Livre V, Titre 2 — Bruit', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20V%20titre%202%20Bruit.pdf' },
  'V.3': { label: 'Livre V, Titre 3 — Vibrations', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20V%20titre%203%20Vibrations.pdf' },
  'V.4': { label: 'Livre V, Titre 4 — Travaux en milieu hyperbare', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20V%20titre%204%20Travaux%20en%20milieu%20hyperbare.pdf' },
  'V.5': { label: 'Livre V, Titre 5 — Rayonnements ionisants', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20V%20titre%205%20Rayonnements%20ionisants.pdf' },
  'V.6': { label: 'Livre V, Titre 6 — Rayonnements optiques artificiels', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20V%20titre%206%20Rayonnements%20optiques%20artificiels.pdf' },
  'V.7': { label: 'Livre V, Titre 7 — Champs électromagnétiques', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20V%20titre%207%20Champs%20%C3%A9lectromagn%C3%A9tiques.pdf' },
  'X.1': { label: 'Livre X, Titre 1 — Travailleurs de nuit et travailleurs postés', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20X%20titre%201%20Travailleurs%20de%20nuit%20et%20travailleurs%20post%C3%A9s.pdf' },
  'X.2': { label: 'Livre X, Titre 2 — Travail intérimaire', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20X%20titre%202%20Travail%20int%C3%A9rimaire.pdf' },
  'X.3': { label: 'Livre X, Titre 3 — Jeunes au travail', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20X%20titre%203%20Jeunes%20au%20travail.pdf' },
  'X.4': { label: 'Livre X, Titre 4 — Stagiaires', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20X%20titre%204%20Stagiaires.pdf' },
  'X.5': { label: 'Livre X, Titre 5 — Protection de la maternité', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20X%20titre%205%20Protection%20de%20la%20maternit%C3%A9.pdf' },
  'X.6': { label: 'Livre X, Titre 6 — Travailleurs domestiques et personnel de maison', url: 'https://emploi.belgique.be/sites/default/files/content/documents/Bien-%C3%AAtre%20au%20travail/R%C3%A9glementation/Code%20livre%20X%20titre%206%20Travailleurs%20domestiques%20et%20personnel%20de%20maison.pdf' },
};

/** Normalise 'Art. I.2-6', 'i.2-6', 'I.2-6 §1' → { code: 'I.2-6', title: 'I.2' } ; 'ANN-II.1-1' = annexe II.1-1. */
export function parseLegalRef(input: string): { code: string; title: string } | null {
  const m = input.toUpperCase().match(/([IVX]+)\.(\d+)(?:-(\d+))?/);
  if (!m) return null;
  if (m[3] && /^\s*ANN/i.test(input)) return { code: `ANN-${m[1]}.${m[2]}-${m[3]}`, title: `${m[1]}.${m[2]}` };
  return { code: m[3] ? `${m[1]}.${m[2]}-${m[3]}` : `${m[1]}.${m[2]}`, title: `${m[1]}.${m[2]}` };
}

/** Résout une référence vers le lien profond vérifié (PDF du titre), sinon la page SPF. */
export function resolveLegalRef(input: string): LegalSource & { code: string } {
  const key = input.trim().toUpperCase();
  if (key in LEGAL_TEXTS) return { code: key, ...LEGAL_TEXTS[key as keyof typeof LEGAL_TEXTS] };
  const p = parseLegalRef(key);
  const src = p && CODE_TITLES[p.title];
  const name = p?.code.startsWith('ANN-') ? `Annexe ${p.code.slice(4)}` : `Art. ${p?.code}`;
  if (p && src) return { code: p.code, label: `${name} — ${src.label}`, url: src.url };
  return { code: key, label: 'Code du bien-être au travail (SPF Emploi)', url: SPF_CODE_HOME };
}
```

### Références d'usage fréquent (à tester unitairement)
| Code | Sujet | Titre résolu |
|---|---|---|
| `I.2-6` / `I.2-7` | Analyse des risques / mesures | I.2 |
| `I.2-8` / `I.2-9` / `I.2-10` | PGP / PAA / consultation | I.2 |
| `I.6-2` … `I.6-6` | Accident grave, rapport circonstancié, 10 jours | I.6 |
| `II.1-2` | Groupes A/B/C/D | II.1 |
| `II.1-6` | Missions SIPP, visites, rapports, avis EPI/équipements | II.1 |
| `II.3-54` / `II.3-55` / `II.3-56` | Visites du SEPP, avis stratégique | II.3 |
| `II.7-24` | Secrétariat du CPPT | II.7 |
| `III.3-…` | Incendie | III.3 |
| `VI.1-…` | Agents chimiques | VI.1 |
| `IX.2-26` | EPI antichute | IX.2 |
| `ANN-II.1-1` | Documentation du SIPP : inventaire SECT, produits dangereux, émissions | II.1 |
| `IV.2-14` / `IV.5-5` | Vérification des équipements / échelles | IV.2, IV.5 |
| `VI.3-4` | Inventaire amiante | VI.3 |
| `RGPT-281` | Contrôle des appareils de levage | PDF du RGPT |

### UI et données
- **Où le lien est présent** : constat, point de checklist, action, risque, échéance, type d'inventaire, ligne du tableau global, page Paramètres, et en lien cliquable dans les PDF.
- Page « Textes officiels » dans les Paramètres : tous les liens, par livre et titre.
- Une règle sans article vérifié affiche « Choix de l'entreprise », jamais un faux lien.
- Icône « § » à côté de toute référence (constat, point de checklist, action, échéance) → ouvre le texte officiel en 1 tap (nouvel onglet). Hors ligne, l'app affiche le code et le titre ; libellé « Art. I.2-6 » affiché.
- Stockage : `legal_ref_code` uniquement, normalisé. L'URL est résolue à l'affichage : si le SPF déplace un PDF, une seule table est à corriger.
- Tests Vitest : chaque code du tableau et du catalogue `INVENTAIRES.md` résout vers son PDF, pas vers la page générale ; référence inconnue → page SPF ; aucune URL hors de `emploi.belgique.be`, `employment.belgium.be` et `www.ejustice.just.fgov.be`.
- Script `pnpm check:legal-links`, lancé chaque semaine : signale un lien cassé **ou un PDF dont le contenu a changé**, car la loi a peut-être été modifiée.
