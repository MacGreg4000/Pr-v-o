# TODO — Feuille de route

L'ordre est l'ordre de réalisation. Détails fonctionnels : `MODULES_V1.md`. Chaque étape a des critères d'acceptation (CA).

## Étape 0 — Valider avant de coder

- [ ] **0-1 Entretiens** : 8 à 10 personnes : 5-6 conseillers internes de secteurs différents, 2 dirigeants ou responsables RH qui décident de l'achat, 1-2 chefs d'équipe qui reçoivent des actions. Faire raconter la dernière visite et le temps passé sur le rapport avant de montrer quoi que ce soit. Guide et fiche de notes : `Présentation/guide-entretien.pdf`.
- [ ] **0-2 Concurrents** : démonstration de Safetify et PrevPilot. Vérifier le mode hors connexion, les droits par utilisateur, la facilité sur le terrain et le prix réel.
- [ ] **0-3 Juridique** : questions O5 et O6 de `DECISIONS.md`.
- [ ] **0-4 Charte et maquette** : maquette cliquable de 5 écrans dans le style de BTP-Report (À faire, site, visite, constat, rapport). Première version à montrer : `Présentation/maquette-preveo.html` et `Présentation/tableau-de-bord.html`, à corriger après les entretiens.
- [ ] **0-7 Essai du kit d'import** : 10 vrais documents, noms et données de santé retirés, passés dans une IA ; corriger le prompt selon les erreurs.
- [ ] **0-8 Contenu** : valider les checklists de départ d'`INVENTAIRES.md` et trancher O11.
- [ ] **0-5 Nom** : recherche BOIP et EUIPO, domaine.
- [ ] **0-6 Test technique jetable** : PDF de 30 constats et 60 photos sur un vrai téléphone, dans la webapp installée, sur iPhone et Android ; visite de 2 h en mode avion, téléphone redémarré, données intactes après 10 jours.

**CA pour continuer** : au moins 3 entreprises s'engagent sur un pilote payant, et le test 0-6 passe. Sinon, revoir la cible, le prix ou l'offre.

## Sprint 0 — Socle (`PROMPT.md`)

- [x] **S0-1** Monorepo, Docker Compose, intégration continue (exécutée sur GitHub à chaque envoi)
- [x] **S0-2** Base : 5 migrations, rôles, RLS — CA : les 19 contrôles de `SCHEMA.md` §8 sont des tests
- [x] **S0-3** API : comptes, connexion avec code, invitations, sessions, organisations, gardes, médias (module 12) (envoi réel d'e-mails non testé)
- [ ] **S0-4** Synchronisation — CA : tests de coupure, de rejeu, de conflit et d'écritures simultanées *Codé le 21/12/2026 (D45, D46) : rejeu, conflit et droits testés ; coupure réelle sur téléphone à essayer.*
- [ ] **S0-5** Webapp : installation avec animation guidée, connexion, données locales, file d'envoi, déconnexion protégée — CA : aucune donnée en attente perdue *En cours : connexion et service worker faits ; animation, données locales et file d'envoi à faire.*
- [x] **S0-6** Écran d'ordinateur : menu, accueil par rôle vide, membres et droits
- [x] **S0-7** Thème modifiable : `brand.ts`, composants, page `/design`, lint sans couleur en dur
- [ ] **S0-8** Validation complète

## V1 — Le terrain

- [x] **V1-1** Entreprise avec coordonnées et logo, sites, membres et droits (module 1)
- [ ] **V1-2** Visite de terrain (module 2) *Codé le 21/12/2026, à essayer sur le terrain.*
- [ ] **V1-3** Rapport et signature (module 3) *Codé : PDF sur l'appareil, signature, versions.*
- [ ] **V1-4** Actions, relances et lien de clôture (module 4) *Actions et relances par e-mail codées ; lien de clôture à faire.*
- [ ] **V1-5** À faire et échéances (module 5) *Codé.*
- [ ] **V1-6** Paramètres : échéances, inventaires à cocher, checklists, textes officiels (module 9) *Codé, checklists provisoires (D50).*
- [ ] **V1-7** Inventaires, contrôles avec checklist, rapport et tableau global (module 8) — CA : 40 échelles contrôlées et rapport émis en mode avion *Codé, CA à essayer.*
- [ ] **V1-8** Import de départ (module 10), à partir de `Kit import IA/4-verifier-import.mjs` — CA : vrais documents d'un pilote importés, « À trier » vidé en moins d'une heure *Codé (D49), testé sur l'exemple du kit.*
- [ ] **V1-9** Tableaux de bord par rôle, réglables par personne, et filtre par livre du Code partout (module 11) — CA : chaque chiffre égal à sa liste *Première version codée, à peaufiner.*
- [ ] **V1-10** Hiérarchie et remontée des retards (module 13) *Arbre et remontée par e-mail faits.*
- [ ] **V1-11** Exports PDF et tableur de toutes les listes et checklists (module 14) *Codé : toutes les listes, avec photos pour les actions et les inventaires.*
- [ ] **V1-13** Connexion d'une IA externe par MCP (module 15), après visites, rapports, actions et échéances ; à faire avant V1-12 — CA : ceux du module 15, essayés avec au moins deux IA *Codé (D47) ; essai avec deux IA à faire, nécessite l'adresse HTTPS du NAS.*
- [ ] **V1-12** Avant le pilote : VPS européen, DPA, restauration testée, purge, export complet des données d'une entreprise, relecture juridique

**CA de la V1** : 3 entreprises pilotes font leurs vraies visites pendant un mois sans perte de données et sans revenir à leur ancienne méthode.

Contenu à prévoir : checklists de départ rédigées par toi (bureau, entrepôt, atelier, commerce, chantier ; inventaires : `INVENTAIRES.md` §4). C'est ton expertise, et une vraie part de la valeur du produit.

## V1.1 — Les plans

- [ ] **V1.1-1** Analyse des risques et avis stratégique (module 6)
- [ ] **V1.1-2** PGP et PAA (module 7)
- [ ] **V1.1-3** Dossier d'inspection : export en un clic (plans, analyses, visites, actions)
- [ ] **V1.1-4** Interface et rapports en néerlandais

## Lancement commercial

- [ ] Prix confirmé par les pilotes, abonnement et facturation (Mollie ou Stripe)
- [ ] Page d'installation claire pour iPhone, Android et ordinateur
- [ ] Conditions générales, assurance responsabilité professionnelle, support
- [ ] Supervision, alertes et procédure de violation de données

## V2 — Selon la demande des clients

- [ ] Accidents du travail : fiche, rapport circonstancié et provisoire (analyse d'impact RGPD d'abord)
- [ ] CPPT : convocation, ordre du jour, PV
- [ ] Rapports mensuels, trimestriels et annuel du SIPP préremplis
- [ ] Avis obligatoires (« 3 feux verts »), document d'identification du SIPP
- [ ] Plans avec repères, repris de BTP-Report
- [ ] App native, si les mesures des pilotes le justifient (`ARCHITECTURE.md` §3)
- [x] Clés d'accès : Face ID, empreinte ou équivalent (étape 19)
- [ ] Connexion Microsoft 365 ou Google
- [ ] Dictée transformée en brouillon de constat, toujours validée par l'utilisateur
- [ ] Registre des faits de tiers, sans dossier individuel
