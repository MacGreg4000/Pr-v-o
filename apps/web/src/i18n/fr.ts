export const fr = {
  common: {
    save: 'Enregistrer', cancel: 'Annuler', close: 'Fermer', add: 'Ajouter', edit: 'Modifier', remove: 'Supprimer', export: 'Exporter', back: 'Retour', copy: 'Copier', copied: 'Copié', retry: 'Réessayer',
    loading: 'Chargement…', saved: 'Enregistré', name: 'Nom', email: 'Adresse e-mail', password: 'Mot de passe', none: 'Aucun', yes: 'Oui', no: 'Non',
  },
  tagline: 'La prévention de votre entreprise, au même endroit.',
  login: {
    title: 'Se connecter', submit: 'Se connecter', show: 'Afficher', hide: 'Masquer', shared: 'Ordinateur partagé : ne rien garder ici', forgot: 'Mot de passe oublié ?',
    codeTitle: 'Code de vérification', codeHelp: "Ouvrez votre application d'authentification et tapez le code à 6 chiffres. Vous pouvez aussi utiliser un code de secours.", code: 'Code', validate: 'Valider',
    forgotTitle: 'Mot de passe oublié', forgotSubmit: 'Recevoir un lien', sentTitle: 'Vérifiez vos e-mails', sent: "Si un compte existe pour cette adresse, un lien valable 30 minutes vient d'être envoyé.",
  },
  link: {
    welcome: 'Bienvenue', reset: 'Nouveau mot de passe', for: 'Compte : {{email}}', fullName: 'Votre nom', newPassword: 'Nouveau mot de passe', hint: '12 caractères au moins. Une phrase courte fonctionne très bien.', submit: 'Enregistrer mon mot de passe',
    done: 'Mot de passe enregistré. Vous pouvez vous connecter.', invalid: "Ce lien n'est plus valable. Demandez-en un nouveau.", toLogin: 'Aller à la connexion',
  },
  mfa: {
    title: 'Protégez votre compte', why: "Un administrateur a accès à toute l'entreprise. Un code à 6 chiffres est donc demandé en plus du mot de passe.",
    step1: "Installez une application d'authentification sur votre téléphone, par exemple Google Authenticator, Microsoft Authenticator ou Mots de passe d'Apple.", step2: 'Scannez ce code :', manual: 'Impossible de scanner ? Tapez cette clé :', step3: "Tapez le code affiché par l'application :", enable: 'Activer le code',
    recoveryTitle: 'Vos codes de secours', recovery: "Chaque code sert une seule fois, si vous perdez votre téléphone. Ils ne seront plus jamais affichés.", kept: 'Je les ai mis en lieu sûr', qr: 'Code à scanner',
    confirmTitle: 'Confirmez que c\'est bien vous', confirm: 'Modifier des droits demande un code récent.',
  },
  nav: { home: 'Accueil', teams: 'Équipes', sites: 'Sites', members: 'Membres', company: 'Entreprise', account: 'Compte', logout: 'Se déconnecter', main: 'Menu principal', organization: 'Entreprise affichée', light: 'Mode clair', dark: 'Mode sombre' },
  roles: { admin: 'Administrateur', editor: 'Conseiller en prévention', contributor: 'Responsable', reader: 'Lecture seule' },
  roleHelp: { admin: 'Gère tout, y compris les membres et les paramètres.', editor: 'Crée visites, rapports et inventaires.', contributor: 'Lit les rapports et met à jour les actions qui lui sont confiées.', reader: 'Consulte sans rien modifier.' },
  home: {
    seeAll: 'Tout voir', sitesCount: 'Sites', peopleCount: 'Personnes', unitsCount: 'Équipes et services', newSite: 'Nouveau site', invite: 'Inviter un collègue', newTeam: 'Nouvelle équipe', look: 'Logo et couleur', quick: 'Accès rapides',
    hello: 'Bonjour, {{name}}', setup: 'Mettez votre entreprise en route', progress: '{{done}} sur {{total}} étapes terminées', ready: 'Votre entreprise est prête', readySub: 'Les visites, inventaires et échéances arrivent dans les prochaines versions.',
    identity: "Coordonnées de l'entreprise", identitySub: 'Reprises en tête de tous vos documents', logo: 'Logo', logoSub: "Affiché dans l'app et sur les PDF", site: 'Premier site', siteSub: 'Bureau, atelier, entrepôt, chantier…', member: 'Premier collègue invité', memberSub: "Chacun avec son propre accès", team: 'Services et responsables', teamSub: 'Pour savoir qui suit quelles actions',
    done: 'Fait', todo: 'À faire', sites: 'Vos sites', team2: 'Votre équipe', noSite: "Aucun site ne vous est encore ouvert. Demandez à votre administrateur.", noTeam: "Vous n'êtes responsable d'aucune équipe.", managed: 'Personnes que vous suivez',
  },
  company: {
    title: 'Entreprise', sub: 'Ces informations figurent sur tous vos documents et exports.', identity: 'Coordonnées', legalForm: 'Forme juridique', bce: 'Numéro BCE', street: 'Rue et numéro', postalCode: 'Code postal', city: 'Ville', phone: 'Téléphone', website: 'Site web', websiteHint: 'Commence par https://', footer: 'Pied de page des documents',
    logo: 'Logo', logoSub: 'PNG, JPEG ou WebP, 2 Mo maximum.', logoAlt: 'Logo de {{name}}', chooseLogo: 'Choisir une image', noLogo: 'Votre logo',
    look: 'Apparence', lookSub: "Une seule couleur pilote toute l'app et les PDF.", defaultColor: 'Couleur de base', custom: 'Autre couleur', tooLight: 'Couleur trop claire : le texte blanc serait illisible.', colors: { blue: 'Bleu', teal: 'Bleu canard', green: 'Vert', orange: 'Orange', red: 'Rouge', pink: 'Rose', violet: 'Violet', graphite: 'Graphite' },
    prevention: 'Prévention', sector: 'Secteur', employees: 'Nombre de travailleurs', group: 'Groupe', groupHint: "À déterminer selon l'art. II.1-2 du Code : l'app ne le devine pas.", unknown: 'À compléter', consultation: 'Organe de concertation', consultations: { cppt: 'CPPT', union_delegation: 'Délégation syndicale', direct: 'Participation directe' }, sepp: 'Service externe (SEPP)',
    escalation: 'Remontée des retards', escalationHint: 'Nombre de jours de retard avant de prévenir le responsable. Vide : pas de remontée.',
  },
  sites: { title: 'Sites', sub: "Les lieux où travaillent vos équipes.", new: 'Nouveau site', edit: 'Modifier le site', type: 'Type', types: { bureau: 'Bureau', entrepot: 'Entrepôt', atelier: 'Atelier', commerce: 'Commerce', chantier: 'Chantier', autre: 'Autre' }, address: 'Adresse', contact: 'Personne de contact', contactPhone: 'Téléphone du contact', contactEmail: 'E-mail du contact', empty: 'Aucun site pour le moment.', confirmRemove: 'Supprimer le site « {{name}} » ?' },
  members: {
    title: 'Membres', sub: "Chacun a son propre accès, avec les droits qu'il lui faut.", invite: 'Inviter', inviteTitle: 'Inviter un collègue', send: "Envoyer l'invitation", role: 'Rôle', access: 'Accès', all: "Toute l'entreprise", assigned: 'Certains sites seulement', sitesCount_one: '{{count}} site', sitesCount_other: '{{count}} sites', status: 'État', active: 'Actif', invited: 'Invitation envoyée', code: 'Code', codeOn: 'Activé', codeOff: 'Non activé', lastLogin: 'Dernière connexion', never: 'Jamais',
    read: 'Lecture', write: 'Écriture', noAccess: 'Pas d\'accès', manage: 'Gérer', resend: "Renvoyer l'invitation", resetCode: 'Réinitialiser son code', remove: "Retirer l'accès", confirmRemove: "Retirer l'accès de {{name}} ? Ses rapports restent à l'entreprise.", confirmReset: 'Réinitialiser le code de {{name}} ? Ses appareils seront déconnectés.', invitedOk: 'Invitation envoyée',
    linkTitle: 'Lien à transmettre', linkHelp: "Aucun serveur d'e-mail n'est configuré. Envoyez vous-même ce lien à {{name}} : il sert une seule fois et expire dans 72 heures.", addedNoLink: 'Cette personne a déjà un compte : elle peut se connecter tout de suite.', noSite: "Créez d'abord un site.",
  },
  teams: {
    title: 'Équipes et hiérarchie', sub: 'Un responsable suit les actions de toutes les équipes placées sous lui.', new: 'Nouvelle équipe', edit: "Modifier l'équipe", kind: 'Type', kinds: { management: 'Direction', department: 'Service', team: 'Équipe', sipp: 'SIPP' }, parent: 'Rattachée à', manager: 'Responsable', noManager: 'Sans responsable', people: 'Membres', addPerson: 'Ajouter une personne', choose: 'Choisir…', jobTitle: 'Fonction', removePerson: 'Retirer {{name}} de cette équipe',
    unassigned: 'Personnes sans équipe', unassignedSub: 'Ouvrez une équipe pour les y ajouter.', sippWarning: 'Le responsable du SIPP doit relever directement de la direction (art. II.1-15 du Code).', escalation: 'Un retard sera signalé au responsable après {{days}} jours, puis au niveau supérieur. Actif dès que les actions seront disponibles.', noEscalation: 'La remontée des retards est désactivée.', law: 'Texte officiel', confirmRemove: 'Supprimer « {{name}} » ? Ses équipes et ses membres remontent au niveau supérieur.',
  },
  account: {
    title: 'Mon compte', profile: 'Mon profil', password: 'Changer mon mot de passe', current: 'Mot de passe actuel', next: 'Nouveau mot de passe', passwordDone: 'Mot de passe changé. Vos autres appareils sont déconnectés.', code: 'Code à 6 chiffres', codeOn: 'Votre compte est protégé par un code.', codeOff: 'Ajoutez un code pour protéger votre compte.', enable: 'Activer le code', disable: 'Désactiver le code', devices: 'Mes appareils', current2: 'Cet appareil', disconnect: 'Déconnecter', lastSeen: 'Vu le {{date}}', shared: 'Ordinateur partagé',
  },
  exports: { title: 'Exporter', rows_one: '{{count}} ligne', rows_other: '{{count}} lignes', pdf: 'PDF', pdfSub: 'Document prêt à envoyer, avec logo et coordonnées', xlsx: 'Tableur Excel', xlsxSub: 'Filtres et vraies dates', csv: 'CSV', csvSub: 'Format simple, lisible par tous les tableurs', by: 'Établi par', date: 'Date', document: 'Document', failed: "Le fichier n'a pas pu être créé." },
  update: { ready: 'Une nouvelle version est prête.', reload: 'Mettre à jour' },
  design: { title: 'Composants', sub: 'Page de travail : modifiez packages/ui-tokens/src/brand.ts et regardez ici.', radius: 'Arrondi', density: 'Densité' },
  errors: {
    invalid_credentials: 'Adresse ou mot de passe incorrect.', invalid_code: 'Code incorrect ou déjà utilisé.', too_many_attempts: "Trop d'essais. Attendez un peu avant de réessayer.", invalid_link: "Ce lien n'est plus valable.", invalid_password: 'Mot de passe actuel incorrect.', invalid_input: 'Vérifiez les champs remplis.', forbidden: "Votre rôle ne permet pas cette action.", not_found: "Élément introuvable. Il a peut-être été supprimé.", no_organization: "Votre compte n'a plus accès à aucune entreprise.",
    last_admin: "Il doit rester au moins un administrateur actif.", already_member: 'Cette personne est déjà membre.', already_active: 'Cette personne a déjà choisi son mot de passe.', invalid_sites: "Un des sites n'existe plus.", invalid_bce: 'Numéro BCE incorrect : vérifiez les chiffres.', invalid_image: 'Image illisible. Utilisez un PNG, un JPEG ou un WebP.', too_large: 'Fichier trop lourd : 2 Mo maximum.', unit_cycle: 'Une équipe ne peut pas dépendre de ses propres sous-équipes.', second_sipp: 'Il y a déjà un SIPP dans la hiérarchie.', root_unit: 'La direction reste tout en haut.', invalid_unit: 'Équipe introuvable.',
    mail_failed: "L'accès est créé, mais l'e-mail n'est pas parti. Utilisez « Renvoyer l'invitation ».", totp_mandatory: 'Le code est obligatoire pour votre rôle.', network: 'Connexion impossible. Vérifiez votre réseau.', internal: 'Une erreur est survenue. Réessayez.',
  },
};
