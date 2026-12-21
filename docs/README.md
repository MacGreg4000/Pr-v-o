# Prévéo — Application terrain pour la prévention en Belgique

> Nom provisoire, à vérifier (voir `DECISIONS.md`, O8). Statut : **avant développement**, demande à valider.

## 1. Vision

L'outil quotidien du **service interne de prévention (SIPP)** d'une entreprise belge : visite sans réseau, rapport immédiat, actions suivies jusqu'à leur preuve de clôture, échéances légales. Tous les rapports sont **stockés au même endroit et partagés entre les collègues**, chacun avec ses droits de lecture ou d'écriture.

**Promesse à tester :** « Toute la prévention de l'entreprise au même endroit, même sans réseau. »

### Utilisateurs, tous dans la même entreprise

| Profil | Rôle dans l'app | Usage |
|---|---|---|
| Conseiller en prévention, membres du SIPP | `editor` ou `admin` | Visites, rapports, analyses, plans |
| Responsable d'équipe, technicien, chef de site | `contributor` | Consulte, traite et clôture ses actions |
| Direction, membres du CPPT | `reader` | Consulte |

Premier client visé : une entreprise qui a un conseiller interne actif, plusieurs sites ou ateliers, et des rapports aujourd'hui en Word, Excel ou papier. L'employeur de moins de 20 travailleurs, lui-même conseiller (groupe D), est une cible secondaire.

**Hors cible** : consultants et cabinets qui suivent plusieurs clients.

## 2. Marché (recherche du 21/12/2026)

Le secteur n'est pas vide.

| Concurrent | Positionnement | Prix publié |
|---|---|---|
| [PrevPilot](https://www.outil-conseiller-prevention.be/tarifs) | Suite QHSE belge pour PME, PGP/PAA, CPPT, EPI | 99, 249 ou 499 € HT/mois par entreprise, plus mise en route |
| [Safetify](https://www.worksafe-namur.be/fr/products/safetify-pilotez-votre-prevention-en-ligne-332390/) (Cohezio) | Gestion des risques, visites, checklists, app iOS | Pas de tarif récent trouvé |
| [PreventX](https://prevent-x.be/prijzen) | Service HSE et portail PME, inspections photo | Sur demande |
| [Plan Global de Prévention](https://www.plan-global-prevention.com/fr) | Générateur de PGP/PAA en PDF | 149 à 299 € par dossier |
| [SafetyCulture](https://www.g2.com/products/safetyculture-iauditor/pricing) | Inspections génériques mondiales | Environ 24 $/utilisateur/mois |

- **Différence visée** : terrain hors connexion, simplicité, partage entre collègues, droit belge.
- **Conséquence du choix de cible** : PrevPilot, Safetify et PreventX visent les mêmes entreprises. La concurrence est donc directe, et la différence doit se voir sur le terrain.
- **Limite** : l'absence de mode hors connexion sur les pages de PrevPilot et PreventX ne prouve pas qu'il n'existe pas. Safetify n'a pas été testé. Démonstrations à faire (`TODO.md`, étape 0).
- **Hypothèse de prix** : abonnement par entreprise selon sa taille, à partir de 49 €/mois, comptes en lecture gratuits pour que le partage ne soit pas freiné. Non validée.
- **Inconnue** : le nombre d'entreprises ayant un conseiller interne actif n'a pas été trouvé.

## 3. Cadre légal

Résumé fonctionnel. Détail et statut de vérification : `CHECKLIST_CONFORMITE.md`.

| Obligation | Source | Dans l'app |
|---|---|---|
| Analyse des risques à 3 niveaux : dangers, risques, évaluation | Code art. I.2-6 | `risk_assessments`, `risks` |
| Mesures dans l'ordre : éviter le risque, éviter le dommage, limiter le dommage | art. I.2-7 | `actions.measure_type` |
| **PGP** écrit, 5 ans, avec les résultats de l'analyse des risques | art. I.2-8 | Module 7 |
| **PAA** basé sur le PGP, soumis à l'avis du Comité au plus tard le 1er jour du 2e mois précédant l'exercice | art. I.2-9, I.2-10 | Module 7, échéance |
| **Avis stratégique** du SEPP et ses 5 priorités (groupes C et D sans conseiller de niveau I/II) | art. II.3-56, I.2-8 §1/1 | `strategic_advices` |
| **Visites fréquentes et systématiques** | art. II.1-6 §1er 1° a) | Fréquence choisie par site |
| **Enquête approfondie des lieux et postes au moins une fois par an** | art. II.1-6 §1er 1° c) | `visit_kind = 'annual_survey'`, échéance |
| Visites du SEPP : reconnaissance (6 ou 12 mois), puis tous les 24 ou 36 mois | art. II.3-54, II.3-55 | Échéances |
| Rapports mensuels ou trimestriels, rapport annuel du SIPP | art. II.1-6 §1er 2° | Échéances, puis module V2 |
| Groupes A, B, C, D ; niveau I/II exigé pour les groupes A et B | art. II.1-2, II.1-21 | `group_code`, `prevention_advisers` |
| Désignation du conseiller avec accord préalable du Comité | art. II.1-19 | `committee_agreed_on` |
| Accident du travail : fiche dès 4 jours d'incapacité, conservée 10 ans ; accident grave : rapport sous 10 jours | art. I.6-2 à I.6-12 | V2 |
| CPPT : réunion mensuelle, convocation 8 jours avant, PV | art. II.7-21, II.7-24 | V2 |
| Documentation du SIPP : appareils à contrôler par un SECT, liste et localisation des produits dangereux, points d'émission | art. II.1-6 §1er 1° h), annexe II.1-1 | Module 8 |
| Contrôles périodiques : incendie, levage, EPI antichute, amiante, équipements | `INVENTAIRES.md` | Module 8, échéances |
| Chantiers temporaires ou mobiles | AR du 25 janvier 2001 | Checklists `chantier` |
| RGPD : l'entreprise abonnée est responsable du traitement, l'éditeur est sous-traitant | RGPD art. 28, 32 | DPA, isolation, purge |

**Hors périmètre** : dossiers médicaux et dossiers psychosociaux individuels.

L'application aide le conseiller en prévention. Elle ne remplace ni son analyse, ni l'employeur, ni le SEPP, et ne garantit pas la conformité.

## 4. Principes UX

1. **Une seule webapp** : une main sur le terrain, grand écran au bureau. Installable, sans magasin d'applications.
2. **Hors connexion sur le terrain** une fois l'app installée, synchronisation silencieuse, aucune perte de données.
3. **1 à 2 taps** pour les actions fréquentes.
4. **Accueil selon le rôle**, réglable par personne. Moderne et visuel ; chaque graphique ouvre sa liste.
5. **Même design que BTP-Report** pour commencer, modifiable à un seul endroit : couleurs, thèmes clair et sombre, effet de verre, dégradés bleus, composants et couleurs de statut (`ARCHITECTURE.md` §2). Bons contrastes, zones tactiles d'au moins 44 px.
6. **Famille d'apps** : un utilisateur de BTP-Report doit se sentir chez lui dans Prévéo.
7. **Français d'abord, néerlandais prévu** : aucun texte en dur.

## 5. Fichiers

| Fichier | Contenu |
|---|---|
| `CLAUDE.md` | Règles permanentes pour Claude Code |
| `DECISIONS.md` | Choix faits, raisons, points ouverts |
| `ARCHITECTURE.md` | Webapp, API, connexion, synchro, sécurité, déploiement |
| `SCHEMA.md` | SQL des 6 migrations, exécuté et contrôlé |
| `INVENTAIRES.md` | Catalogue des inventaires, articles, périodicités, checklists de départ |
| `../Kit import IA/` | Prompt, modèle, exemple et vérificateur pour reprendre les anciens documents |
| `MODULES_V1.md` | Modules 1 à 14 et liens légaux |
| `CHECKLIST_CONFORMITE.md` | Références légales et leur statut |
| `TODO.md` | Feuille de route, à partir de la validation du marché |
| `PROMPT.md` | Étapes de construction du socle |

## 6. Prochaine étape

**Ne pas lancer `PROMPT.md` maintenant.** Commencer par l'étape 0 de `TODO.md` : entretiens, démonstrations des concurrents et maquette.
