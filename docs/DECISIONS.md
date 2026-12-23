# DECISIONS — Choix faits et points ouverts

Journal des décisions. Ajouter une ligne à chaque choix structurant. La version initiale du dossier (avant le 21/12/2026) est conservée dans `dossier-claude-code-prevention.zip`.

## Décisions du 21/12/2026

| # | Décision | Raison | Remplace |
|---|---|---|---|
| D1 | Cible : le SIPP dans son entreprise, pas les consultants | Décision de Grégory du 21/12/2026 | Consultant multi-clients |
| D2 | Mobile en Expo, web en ligne pour le bureau | Rapport remis sans réseau, reprise de BTP-Report, stockage local plus fiable | PWA React + Dexie |
| D3 | Organisation abonnée au-dessus de l'entité juridique | Isolation entre abonnés ; permet les groupes sans refonte. Entité unique invisible à l'écran | `company_id` seul |
| D4 | RLS + clés composites en plus de la garde API | Un seul oubli de filtre exposerait un autre client | Garde API seule |
| D5 | Curseur `sync_version` attribué sous verrou | `updated_at` peut sauter des lignes lors d'écritures simultanées | Curseur `updated_at` |
| D6 | Fusion par champ et conflits conservés | Un vieux téléphone écrasait des données plus récentes | Dernier arrivé gagne |
| D7 | Jamais d'effacement de données non synchronisées | La purge à 14 jours pouvait détruire des visites | Purge automatique totale |
| D8 | PDF de visite sur l'appareil, plans sur le serveur | Remise sur place | Tout sur le serveur |
| D9 | Rapports versionnés, signature liée à une version | Une signature doit porter sur un document figé | Signature sur la visite |
| D10 | Analyse des risques avant PGP/PAA | Le PGP doit contenir l'évaluation des risques (art. I.2-8) et le PAA se base sur le PGP (art. I.2-9) | PAA tiré des seules actions |
| D11 | Enquête annuelle approfondie = échéance | Art. II.1-6 §1er 1° c) | « Pas de visite annuelle » |
| D12 | Droits par rôle et par site, en lecture ou en écriture | Les rapports sont partagés entre collègues | Rôles `owner`, `advisor`, `viewer` |
| D13 | Sessions révocables en base | Téléphone perdu | JWT de 30 jours |
| D14 | Node 26 LTS | Node 20 n'est plus maintenu | Node 20 |
| D15 | VPS européen avant toute donnée d'un tiers | Disponibilité, sauvegardes et responsabilité de sous-traitant | NAS pour les premiers clients |
| D16 | Partage par défaut dans l'entreprise, aucun entre entreprises | Décision de Grégory du 21/12/2026 | Partage explicite uniquement |
| D17 | Design identique à BTP-Report : verre, dégradés bleus et couleurs de statut compris | Décision de Grégory du 21/12/2026 ; famille d'apps | Prévéo sans verre ni dégradé |
| D18 | Abonnement par entreprise, lecteurs gratuits (hypothèse) | Faire payer chaque lecteur freinerait le partage | Prix par professionnel |
| D19 | Inventaires, paramètres et import de départ dans la V1 | Demande de Grégory : tout doit être utilisable dès le départ | Équipements minimaux, sans écran de réglage |
| D20 | Délai légal affiché et bloqué ; délai utilisé modifiable, avec motif s'il dépasse la loi | Réglable sans masquer une obligation | Périodicité libre |
| D21 | Une checklist par type d'inventaire, un seul rapport par tournée | Contrôler 40 échelles ne doit pas produire 40 PDF | Contrôle élément par élément |
| D22 | Tableau global calculé par une vue, jamais stocké | Une seule vérité, toujours à jour | Table de synthèse |
| D23 | Import en Markdown préparé par une IA externe ; doute = « À trier » | L'entreprise choisit son IA, et rien n'est clôturé par supposition | Encodage manuel |
| D24 | Registres nominatifs de santé exclus, même quand la loi les impose | Secret professionnel et données de santé | — |
| D25 | Un seul classement visible : les dix livres du Code, plusieurs possibles par objet | Demande de Grégory ; langage connu des conseillers | `wellbeing_domain` sur les constats |
| D26 | Tableau de bord sur le web, « À faire » sur mobile | Demande de Grégory ; chaque chiffre ouvre sa liste, aucun score | Même accueil partout |
| D27 | **Une seule webapp installable (PWA)** pour téléphone et ordinateur ; app native plus tard si besoin | Décision de Grégory du 21/12/2026 : un seul code, accès partout, pas de magasin d'applications | D2 : Expo + web. Prix accepté : pas de chiffrement propre à l'app ni d'envoi en arrière-plan |
| D28 | Un seul moteur PDF, `pdfmake`, dans le navigateur et sur le serveur | Une mise en page à maintenir au lieu de deux | D8 : `expo-print` |
| D29 | Tableau de bord visuel par rôle, réglable par personne, sans score de conformité | Décision de Grégory du 21/12/2026 | D26 |
| D30 | Code à 6 chiffres obligatoire pour `admin`, imposable à tous | Accès depuis tout navigateur : le mot de passe seul ne suffit plus | Mot de passe seul |
| D31 | Animation d'installation à l'ouverture dans un navigateur simple | Demande de Grégory ; l'installation protège aussi les données hors réseau | Simple texte d'aide |
| D32 | Page de connexion où l'on tape e-mail et mot de passe ; aucune liste de membres | Décision de Grégory du 21/12/2026 ; ne révèle aucun compte | Choix d'une personne |
| D33 | Hiérarchie en arbre, séparée des rôles | Demande de Grégory ; être chef ne doit pas donner de droits d'administration | Responsable simple sur l'action |
| D34 | Design provisoire, entièrement piloté par `ui-tokens` et des composants | Demande de Grégory : il sera revu. Complète D17 | Styles dans les écrans |
| D35 | Tout export en PDF et tableur, avec identité de l'entreprise, à partir d'une seule définition de colonnes | Demande de Grégory | CSV seul |
| D36 | Écriture `.xlsx` par notre propre code (`packages/exports`), environ 100 lignes sans dépendance | Nos tableaux sont simples ; rien à surveiller ni à mettre à jour. Clôt O13 | SheetJS, ExcelJS |
| D37 | Freins de connexion en mémoire : 30 s après 5 échecs, doublés jusqu'à 15 min | Un seul serveur API en V1 ; à passer en base ou Redis avant d'en lancer deux. Un redémarrage les remet à zéro | Verrouillage définitif du compte |
| D38 | Node exécute directement le TypeScript de l'API | Pas d'étape de compilation, traces d'erreur exactes. Interdit `enum` et `namespace` | Compilation `tsc` ou `esbuild` |
| D39 | Sans serveur d'e-mail, le lien d'invitation s'affiche à l'administrateur ; celui de réinitialisation va dans le journal du serveur | Essayer l'app à la maison sans rien configurer | E-mail obligatoire dès le départ |
| D40 | Base codée avant les entretiens de l'étape 0 | Décision de Grégory du 21/12/2026. L'étape 0 reste à faire avant les modules métier | Tout attendre |
| D41 | Direction visuelle « Signalisation » : grands aplats, lettrage routier (Barlow), personnages casqués, états en formes de panneaux, menu en haut, ni cartes ni dégradés. **Rejetée par Grégory, remplacée par D43** | Il a jugé la première version monotone, conventionnelle et reconnaissable comme faite par une IA | D17 : design de BTP-Report |
| D42 | `ADMIN_CODE_REQUIRED=false` rend le code à 6 chiffres facultatif pour les administrateurs | Demande de Grégory pour les essais. Obligatoire par défaut ; à remettre avant toute donnée réelle. Assouplit D30 | Code toujours obligatoire |
| D43 | Design d'OpenBTP repris : verre clair ou bleu nuit, dégradés, cartes arrondies, barre latérale flottante, Inter. Couleur dominante au choix de chaque entreprise, tout le reste en est calculé | Demande de Grégory du 21/12/2026. Remplace D41 et D17 | « Signalisation » (D41) |
| D44 | Serveur MCP dans l'API pour relier l'IA choisie par l'utilisateur : aide à la rédaction, analyse de documents, questions. L'IA propose des brouillons, une personne valide | Demande de Grégory du 21/12/2026. Prévéo n'appelle toujours aucune IA (D23). Modalités du module 15 à valider par Grégory | IA intégrée avec notre clé |
| D45 | Saisie sans réseau : chaque appareil garde ses données dans IndexedDB (Dexie), une file d'envoi rejouable, des fichiers envoyés avant les lignes qui les citent. Curseur `sync_version`, clé de droits pour tout recharger quand les droits changent, fusion champ par champ et conflit gardé quand un même champ a changé des deux côtés | Visites dans des caves et ateliers sans réseau ; aucun « dernier arrivé gagne » | Écriture directe à l'API |
| D46 | Un élément refusé par le serveur reste sur l'appareil jusqu'au choix de la personne ; la déconnexion annonce le nombre d'éléments perdus avant d'effacer | Règle « ne jamais effacer une donnée non synchronisée sans choix explicite » | Effacement silencieux |
| D47 | Connexion IA : OAuth avec PKCE, jeton d'une heure renouvelé, désactivée par défaut, ouverte par un administrateur. Mêmes droits qu'à l'écran ; noms remplacés par « Personne 1 » sauf accord, aucune photo ; l'IA ne fait que lire et proposer (constat, action, résumé), une personne accepte ou refuse. Couper l'accès révoque toutes les connexions | Précise D44 | Clé d'API copiée à la main |
| D48 | PDF au design de l'app : Inter, bandeau en dégradé et couleurs calculées depuis la couleur dominante de l'entreprise (`printPalette`, même calcul que l'écran) | Demande de Grégory du 21/12/2026 | PDF neutre |
| D49 | Import tout ou rien : aperçu sans écriture, une ligne refusée bloque tout, les doutes vont dans « À trier », un réimport ignore les lignes déjà créées. Un contrôle importé est marqué « import » et cite son rapport d'origine faute de PDF | Règles d'import du dossier | Import partiel |
| D50 | Checklists de visite et d'inventaire livrées comme propositions à corriger par Grégory ; périodicités inconnues laissées « à compléter » | Aucune périodicité inventée | Checklists fermées |
| D51 | Design D43 inchangé, plus une couleur secondaire réglable par entreprise (menu actif, raccourci principal, progression, personnes). Sans choix : orange, ou turquoise si la principale est déjà rouge ou orange. Texte noir ou blanc calculé | Demandes de Grégory du 22/12/2026 : plus de contraste sans refaire le design, puis couleur réglable | Menu sombre et fonds neutres, refusés le 22/12/2026 |
| D52 | PDF en style document : fond blanc, texte noir, couleur de l'entreprise en accent, constats numérotés. Remplace D48 | Demande de Grégory du 21/12/2026 | Bandeau en dégradé |
| D53 | Relecture de sécurité : une fiche ne change pas de parent ; PDF, signature et preuve cités ne se suppriment pas ; propositions d'IA limitées aux sites de la personne ; un nouveau mot de passe coupe les IA connectées ; adresse réelle du visiteur transmise par le proxy | Défauts trouvés le 22/12/2026, chaque règle de droits a son test | — |
| D54 | Sauvegarde chaque nuit dans `backups/`, base rechargée à part pour la vérifier, 30 jours gardés, échec affiché aux administrateurs. Non chiffrée sur place ; la copie hors site chiffrée est faite par Hyper Backup | Une sauvegarde jamais relue ne vaut rien ; chiffrer à côté de la clé n'apporte rien | Chiffrement et envoi hors site par l'app |
| D55 | Rappels par e-mail : un message groupé par personne, du lundi au vendredi, seulement s'il y a du nouveau (J-7, dès le retard, puis chaque lundi). Désactivés tant que l'administrateur ne les active pas ; réglage séparé pour les personnes sans compte ; chacun peut couper les siens. La remontée se compte en jours de retard : une action déjà très en retard prévient tous les niveaux au premier passage. Chaque raison d'écrire est notée avant l'envoi et effacée si l'envoi échoue | Un e-mail identique chaque jour finit ignoré ; la clé unique en base empêche les doublons, même avec deux serveurs |
| D56 | Clochette dans l'app et notifications push (standard Web Push), indépendantes des e-mails : action confiée, action terminée, et chaque matin de semaine les retards, échéances et contrôles nouveaux, une ligne par rubrique. Push activé par chacun, appareil par appareil, jamais sur un ordinateur partagé ; se déconnecter l'arrête. Clés du serveur dérivées de `AUTH_ENCRYPTION_KEY`. Envoi seulement vers Google, Apple, Mozilla et Microsoft ; le contenu est chiffré pour l'appareil | Aucun réglage sur le serveur ; un abonnement libre permettrait de faire appeler n'importe quelle adresse au serveur |
| D57 | L'envoi d'e-mails reste généraliste : n'importe quel fournisseur SMTP, réglé dans `.env`. Rien de propre à Microsoft ou à Google | L'app sera installée chez des clients différents |
| D58 | PDF refaits dans l'esprit de BTP-Report : bloc de titre à la couleur de l'entreprise, répartition en chiffres, fiches numérotées avec leurs photos sans recadrage. Une seule mise en page pour les listes et les rapports. Une photo absente du PDF est annoncée dans la fiche. Remplace D52 | Demande de Grégory du 23/12/2026 : photos absentes, style trop pauvre | Tableau seul, D52 |
| D59 | Les photos des constats partent vers le serveur avant la clôture de la visite, qui n'accepte plus de photo ensuite | Défaut trouvé le 23/12/2026 : photos prises juste avant l'émission, ou hors réseau, refusées | Accepter des photos après la clôture |
| D60 | Page de connexion en relief doux (creusé et bombé), dans la couleur dominante ; pas d'onglet « S'inscrire », car l'accès se fait par invitation. Déconnexion toujours visible : en haut à droite sur ordinateur, dans « Plus » et « Compte » sur téléphone | Demande de Grégory du 23/12/2026 | Icône sans nom dans la barre |
| D61 | Connexion par clé d'accès (Face ID, empreinte ou équivalent), activée appareil par appareil avec le mot de passe. Elle remplace le mot de passe et le code à 6 chiffres. Changer le mot de passe, ou la réinitialisation du code par un administrateur, retire toutes les clés. Jamais sur un ordinateur partagé | Accord de Grégory du 23/12/2026 ; l'appareil et la personne sont vérifiés ensemble, et la clé ne répond qu'à l'adresse de l'app | Code demandé en plus de Face ID ; activation sans mot de passe |
| D62 | Icône au bouclier fournie par Grégory (`apps/web/public/icon.svg`), partout à la place du casque. Ses couleurs deviennent celles de base : turquoise en principale, bleu ciel en secondaire, anthracite pour le mode sombre de toutes les entreprises. Chaque entreprise garde ses couleurs si elle en a choisi. Turquoise foncé à `#0b827a` pour porter du texte blanc. Modifie D43 et D51 | Demande de Grégory du 23/12/2026 | Turquoise clair de l'icône sous les textes : illisible |
| D63 | Menu en cinq rubriques, avec des onglets en haut de page : « À faire » (Actions, Échéances), « Entreprise » (Sites, Équipes, Membres, Identité), « Réglages » (Délais et checklists, Import, IA externe). Le panneau « Plus » disparaît. Sans couleur secondaire choisie, une marque turquoise garde un seul dégradé, turquoise vers bleu, et des icônes blanches pour le menu, les raccourcis et les boutons : le bleu ciel de D62 est retiré. Une couleur secondaire choisie par l'entreprise s'applique toujours. Bouton PDF direct sur chaque liste, et sur chaque action et chaque visite avec rapport. Modifie D60 et D62 | Retours de Grégory du 23/12/2026 | Panneau « Plus » : trop de pages cachées. Bleu ciel à côté du turquoise : boutons dépareillés |
| D64 | Logo en deux versions : claire (`icon-light.svg`, `shield-light.svg`) en mode clair, sombre en mode sombre. L'icône du téléphone et de l'onglet est la claire (choix de Grégory). Un seul bouton d'export par liste : « PDF » donne toute la liste, sans filtre ; sa flèche ouvre le choix du contenu (filtres de la page repris, plus d'autres) et du format (PDF, Excel, CSV). Un extrait indique toujours sa sélection dans le document et dans le nom du fichier | Demande de Grégory du 23/12/2026 | « PDF » limité aux filtres de la page : on pouvait envoyer un extrait en croyant envoyer tout |
| D65 | « Carte » : second onglet d'Accueil. Chaque fiche est une bulle reliée à celles qu'elle cite, calculée sur l'appareil à partir des données déjà synchronisées : mêmes droits que les listes, utilisable sans réseau, consultation seule. Départ par domaine ou par site, branches dépliables sur téléphone, PDF A4 paysage de la vue. Une branche prend l'état de son élément le plus urgent ; équipes et personnes restent neutres, sans compteur d'actions (O12) | Demande et maquette validées par Grégory | Carte dessinée à la main : fausse dès la première fiche modifiée. Tout afficher d'un coup : illisible au-delà de quelques dizaines de fiches |

## Points ouverts

O2, O3, O4 et O9 ont été tranchés le 21/12/2026 (D1, D16, D17), O13 aussi (D36).

| # | Question | À trancher par | Avant |
|---|---|---|---|
| O1 | La demande existe-t-elle au prix visé ? | Entretiens (`TODO.md`, étape 0) | Tout code produit |
| O5 | Rapport trimestriel du SIPP pour le groupe D ? L'art. II.1-6 vise les employeurs de moins de 50 travailleurs hors groupe B, l'art. II.1-9 ne parle que du groupe C | Juriste ou SPF Emploi | Moteur d'échéances |
| O6 | Durées de conservation des photos et rapports de visite | Juriste | Premier pilote |
| O11 | Périodicités à confirmer : RGIE, ascenseurs, appareils sous pression, rayonnages ; REACH art. 31 et 36 | SECT ou juriste, textes officiels | Catalogue livré aux clients |
| O10 | Quelle IA conseiller aux clients pour l'import et la connexion MCP, avec quel contrat (données de l'entreprise, hébergement, pas d'entraînement) ? | Juriste | Premier pilote |
| O7 | Sans objet tant qu'il n'y a pas d'app native (D27). Rouvrir avant toute publication sur l'App Store : règles 3.1.3 sur la vente d'abonnement | — | App native |
| O12 | « Charge par personne » : information des travailleurs et avis éventuel du CPPT ou de la délégation avant activation ? | Juriste | Premier pilote |
| O8 | Nom : « Prévéo » est proche de Preventeo et de PrevPilot | Recherche BOIP et EUIPO | Logo et domaine |
