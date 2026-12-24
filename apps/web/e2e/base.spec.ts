import { readFileSync } from 'node:fs';
import { type Browser, expect, type Page, test } from '@playwright/test';
import { Secret, TOTP } from 'otpauth';

const PASSWORD = process.env.E2E_PASSWORD!;
const ADMIN = 'claire.d@exemple.test';
const SHOTS = process.env.E2E_SHOTS;
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true, animations: 'disabled' }); };
const totp = (secret: string) => new TOTP({ secret: Secret.fromBase32(secret) });

/** Toute erreur de la console ou de la politique de sécurité fait échouer le test. */
async function open(browser: Browser, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
  const page = await context.newPage();
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) problems.push(m.text()); });
  return { page, context, problems };
}
async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto('/');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
}
/** Ouvre une page par le menu, puis par son onglet quand la rubrique en compte plusieurs. */
const GROUP: Record<string, string> = { Carte: 'Accueil', Actions: 'À faire', Échéances: 'À faire', Sites: 'Entreprise', Équipes: 'Entreprise', Membres: 'Entreprise', Identité: 'Entreprise', 'Délais et checklists': 'Réglages', Import: 'Réglages' };
async function go(page: Page, name: string) {
  await page.locator('.rail').getByRole('link', { name: name === 'Compte' ? /^Compte, / : (GROUP[name] ?? name), exact: true }).click();
  if (GROUP[name]) await page.getByRole('navigation', { name: 'Pages de cette rubrique' }).getByRole('link', { name, exact: true }).click();
}
const noOverflow = async (page: Page) => {
  await expect(page.getByText('Chargement…')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
};

test('de la première connexion aux exports', async ({ browser }) => {
  const { page, problems } = await open(browser);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Bienvenue' })).toBeVisible();
  // Aucun nom de membre ni d'entreprise avant la connexion.
  expect(await page.locator('body').innerText()).not.toMatch(/Claire|Karim|Sophie|Marc|Entreprise Exemple/);
  await shot(page, '01-connexion');
  await signIn(page, ADMIN, 'mauvais');
  await expect(page.getByRole('alert')).toHaveText('Adresse ou mot de passe incorrect.');

  await signIn(page, ADMIN);
  await expect(page.getByRole('heading', { name: 'Protégez votre compte' })).toBeVisible();
  const secret = await page.getByTestId('secret').innerText();
  await expect(page.getByRole('img', { name: 'Code à scanner' })).toBeVisible();
  await shot(page, '02-code');
  await page.getByLabel("Tapez le code affiché par l'application :").fill(totp(secret).generate());
  await page.getByRole('button', { name: 'Activer le code' }).click();
  await expect(page.getByTestId('recovery').locator('li')).toHaveCount(10);
  const recovery = await page.getByTestId('recovery').locator('li').allInnerTexts();
  await page.getByLabel('Je les ai mis en lieu sûr').check();
  await page.getByRole('button', { name: 'Fermer' }).click();
  await expect(page.getByRole('heading', { name: 'Bonjour, Claire' })).toBeVisible();
  await expect(page.getByText('étapes terminées')).toBeVisible();
  await noOverflow(page);
  await shot(page, '03-accueil');

  await test.step('entreprise : logo, couleur, BCE', async () => {
    await go(page, 'Identité');
    await page.getByTestId('logo').setInputFiles('public/icon-512.png');
    await expect(page.locator('.logo-box img')).toBeVisible();
    expect(await page.locator('.brand img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
    const palette = (name: string) => page.getByRole('group', { name, exact: true });
    const css = (name: string) => page.evaluate((n) => document.documentElement.style.getPropertyValue(n), name);
    await palette('Couleur principale').getByRole('button', { name: 'Vert' }).click();
    await expect.poll(() => css('--brand')).toBe('#15803d');
    await palette('Couleur secondaire').getByRole('button', { name: 'Violet' }).click();
    await expect.poll(() => css('--second')).toContain('#6d3fe0');
    expect(await css('--on-second')).toBe('#ffffff');
    await palette('Couleur secondaire').getByLabel('Autre couleur').fill('#ffffff');
    await palette('Couleur secondaire').getByLabel('Autre couleur').blur();
    await expect(page.getByRole('alert')).toContainText('trop proche du blanc');
    await palette('Couleur secondaire').getByRole('button', { name: 'Jaune' }).click();
    await expect.poll(() => css('--second')).toContain('#facc15');
    await page.reload();
    await expect.poll(() => css('--second')).toContain('#facc15');
    await expect(palette('Couleur secondaire').getByRole('button', { name: 'Jaune' })).toHaveAttribute('aria-pressed', 'true');
    await shot(page, '04-couleurs');
    await palette('Couleur secondaire').getByRole('button', { name: 'Choix automatique' }).click();
    await expect.poll(() => css('--second')).toContain('#ff8a1f');
    // Sans serveur d'e-mail, l'écran le dit et ne propose pas d'essai.
    await expect(page.getByText("Aucun serveur d'e-mail n'est réglé")).toBeVisible();
    await expect(page.getByRole('button', { name: "M'envoyer un e-mail d'essai" })).toHaveCount(0);
    await page.getByLabel('Envoyer les rappels aux membres').click();
    await expect(page.getByLabel("Aussi aux responsables d'action sans compte")).not.toBeChecked();
    await page.getByLabel('Numéro BCE').fill('0123456700');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('alert')).toContainText('Numéro BCE incorrect');
    await page.getByLabel('Numéro BCE').fill('0000.000.000');
    await page.getByLabel('Téléphone').fill('02 000 00 00');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.locator('.toast')).toHaveText('Enregistré');
    await noOverflow(page);
    await shot(page, '04-entreprise');
  });

  await test.step('sites', async () => {
    await go(page, 'Sites');
    await page.getByRole('button', { name: 'Nouveau site' }).click();
    await page.getByLabel('Nom', { exact: true }).fill('=1+1 Écluse');
    await page.getByLabel('Type').selectOption('chantier');
    await page.getByLabel('Code postal').fill('5000');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('cell', { name: '=1+1 Écluse' })).toBeVisible();
    await shot(page, '05-sites');
    for (const [name, ext, magic] of [['PDF', 'pdf', '%PDF'], ['Tableur Excel', 'xlsx', 'PK'], ['CSV', 'csv', '\ufeffNom;Type']] as const) {
      await page.getByRole('button', { name: /^Choisir le contenu/ }).click();
      const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('dialog').getByRole('button', { name: new RegExp(name) }).click()]);
      expect(file.suggestedFilename()).toMatch(new RegExp(`^sites-\\d{4}-\\d\\d-\\d\\d\\.${ext}$`));
      const data = readFileSync((await file.path())!);
      expect(data.toString('utf8').startsWith(magic)).toBe(true);
      if (ext === 'csv') expect(data.toString('utf8')).toContain("'=1+1 Écluse;Chantier;5000");
      if (SHOTS) await file.saveAs(`${SHOTS}/sites.${ext}`);
    }
  });

  let link = '';
  await test.step('inviter un collègue limité à un site', async () => {
    await go(page, 'Membres');
    await page.getByRole('button', { name: 'Inviter' }).click();
    await page.getByLabel('Nom', { exact: true }).fill('Lina T.');
    await page.getByLabel('Adresse e-mail').fill('lina.t@exemple.test');
    await page.getByLabel('Rôle').selectOption('editor');
    await page.getByLabel('Accès').selectOption('assigned');
    await page.getByLabel('Atelier Nord').selectOption('write');
    await shot(page, '14-dialogue');
    // Le serveur réclame un code récent : l'app le demande, puis reprend l'envoi sans rien perdre.
    await page.route('**/api/members', (route) => (route.request().method() === 'POST' ? route.fulfill({ status: 403, json: { error: { code: 'confirm_code_required' } } }) : route.fallback()), { times: 1 });
    await page.route('**/api/me/confirm', (route) => route.fulfill({ json: { ok: true } }), { times: 1 });
    await page.getByRole('button', { name: "Envoyer l'invitation" }).click();
    await page.getByRole('dialog', { name: "Confirmez que c'est bien vous" }).getByLabel('Code').fill('000000');
    await page.getByRole('button', { name: 'Valider' }).click();
    link = await page.getByTestId('invite-link').inputValue();
    expect(link).toMatch(/\/lien#[\w-]{43}$/);
    await page.getByRole('button', { name: 'Fermer' }).click();
    await expect(page.getByRole('row', { name: /Lina T\./ })).toContainText('Invitation envoyée');
    await noOverflow(page);
    await shot(page, '06-membres');
  });

  await test.step('hiérarchie', async () => {
    await go(page, 'Équipes');
    await page.getByRole('button', { name: 'Nouvelle équipe' }).click();
    await page.getByLabel('Nom', { exact: true }).fill('Équipe montage');
    await page.getByLabel('Type').selectOption('team');
    await page.getByLabel('Rattachée à').selectOption({ label: 'Production' });
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await page.getByRole('button', { name: /^Équipe montage/ }).click();
    await page.getByLabel('Ajouter une personne').selectOption({ label: 'Lina T.' });
    await page.getByLabel('Fonction').fill('Monteuse');
    await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await expect(page.getByRole('dialog').getByText('Monteuse')).toBeVisible();
    await page.getByRole('button', { name: 'Fermer' }).click();
    // Le SIPP doit rester sous la direction : l'app prévient, sans bloquer.
    await page.getByRole('button', { name: /^SIPP/ }).click();
    await page.getByLabel('Rattachée à').selectOption({ label: 'Logistique' });
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByText('relever directement de la direction')).toBeVisible();
    await page.getByRole('button', { name: /^SIPP/ }).click();
    await page.getByLabel('Rattachée à').selectOption({ label: 'Direction' });
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByText('relever directement de la direction')).toBeHidden();
    await noOverflow(page);
    await shot(page, '07-equipes');
  });

  await test.step("l'invitée choisit son mot de passe et ne voit que son site", async () => {
    const guest = await open(browser, { viewport: { width: 390, height: 844 }, colorScheme: 'dark' });
    await guest.page.goto(link);
    await expect(guest.page.getByRole('heading', { name: 'Bienvenue' })).toBeVisible();
    expect(guest.page.url()).not.toContain('#');
    await guest.page.getByLabel('Nouveau mot de passe').fill('phrase-de-lina-2027');
    await guest.page.getByRole('button', { name: 'Enregistrer mon mot de passe' }).click();
    await guest.page.getByRole('button', { name: 'Aller à la connexion' }).click();
    await expect(guest.page.getByRole('heading', { name: 'Bienvenue' })).toBeVisible();
    await noOverflow(guest.page);
    await shot(guest.page, '13-telephone-connexion');
    await signIn(guest.page, 'lina.t@exemple.test', 'phrase-de-lina-2027');
    await expect(guest.page.getByRole('heading', { name: 'Bonjour, Lina' })).toBeVisible();
    await shot(guest.page, '08-telephone-accueil');
    await go(guest.page, 'Sites');
    // Les onglets réservés aux administrateurs n'apparaissent pas.
    await expect(guest.page.getByRole('navigation', { name: 'Pages de cette rubrique' }).getByRole('link')).toHaveText(['Sites', 'Équipes']);
    await expect(guest.page.getByText('Atelier Nord')).toBeVisible();
    await expect(guest.page.getByText('Entrepôt Est')).toHaveCount(0);
    await expect(guest.page.getByRole('button', { name: 'Modifier' })).toBeVisible();
    await expect(guest.page.getByRole('button', { name: 'Nouveau site' })).toHaveCount(0);
    await noOverflow(guest.page);
    await shot(guest.page, '09-telephone-sites');
    await go(guest.page, 'Équipes');
    await noOverflow(guest.page);
    await shot(guest.page, '10-telephone-equipes');
    await guest.page.goto('/entreprise');
    await expect(guest.page.getByRole('heading', { name: 'Bonjour, Lina' })).toBeVisible();
    await guest.page.goto(link);
    await guest.page.reload();
    await expect(guest.page.getByText("n'est plus valable")).toBeVisible();
    expect(guest.problems).toEqual([]);
    await guest.context.close();
  });

  await test.step('nouvelle connexion avec un code de secours', async () => {
    // Écran bas : la déconnexion reste visible, et le menu entier tient sans se chevaucher.
    await page.setViewportSize({ width: 1280, height: 560 });
    const bottom = await page.locator('.rail nav').evaluate((n) => n.getBoundingClientRect().bottom), top = await page.locator('.rail-end').evaluate((n) => n.getBoundingClientRect().top);
    expect(bottom).toBeLessThan(top);
    await expect(page.locator('.rail .bubble')).toHaveCount(9);
    await expect(page.getByRole('button', { name: 'Se déconnecter' })).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.account')).toBeInViewport({ ratio: 1 });
    await shot(page, '24-ecran-bas');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: 'Se déconnecter' }).click();
    // La déconnexion envoie d'abord ce qui attend sur l'appareil.
    await expect(page.getByRole('heading', { name: 'Bienvenue' })).toBeVisible();
    await signIn(page, ADMIN);
    await page.getByLabel('Code', { exact: true }).fill(recovery[0]!);
    await shot(page, '11-connexion-code');
    await page.getByRole('button', { name: 'Valider' }).click();
    await expect(page.getByRole('heading', { name: 'Bonjour, Claire' })).toBeVisible();
    await page.getByRole('link', { name: 'Claire D.' }).click();
    await expect(page.getByText('Cet appareil', { exact: true })).toBeVisible();
    await noOverflow(page);
    await shot(page, '12-compte');
    // Aucune largeur ne doit faire déborder un écran d'administrateur, qui a le menu le plus long.
    for (const width of [360, 768, 900, 1100, 1920]) {
      await page.setViewportSize({ width, height: 844 });
      for (const [link, path] of [['Accueil', '/'], ['Équipes', '/equipes'], ['Sites', '/sites'], ['Membres', '/membres'], ['Identité', '/entreprise']] as const) {
        await go(page, link);
        await expect(page).toHaveURL(new RegExp(`${path}$`));
        await expect(page.locator('.page-head')).toBeVisible();
        await noOverflow(page);
        if (path === '/membres' || path === '/' || path === '/entreprise') await shot(page, `15-${width}${path.replace('/', '-')}`);
      }
    }
  });
  await test.step('mode sombre, couleurs et accès rapides', async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const scheme = () => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
    for (const [name, color] of [['Orange', '#c2410c'], ['Violet', '#6d3fe0'], ['Graphite', '#475569'], ['Bleu', '#1f6bff'], ['Bleu canard', '#0b827a']] as const) {
      await go(page, 'Identité');
      await page.getByRole('group', { name: 'Couleur principale' }).getByRole('button', { name, exact: true }).click();
      await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue('--brand'))).toBe(color);
      await go(page, 'Accueil');
      await expect(page.getByText('étapes terminées').or(page.getByText('Vos sites')).first()).toBeVisible();
      await shot(page, `16-${name}`);
    }
    await page.getByRole('button', { name: 'Mode sombre' }).click();
    await shot(page, '17-sombre-accueil');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Bonjour, Claire' })).toBeVisible();
    expect(await scheme()).toBe('dark');
    await go(page, 'Équipes');
    await expect(page.getByRole('button', { name: /^SIPP/ })).toBeVisible();
    await shot(page, '17-sombre-equipes');
    await page.getByRole('button', { name: 'Mode clair' }).click();
    expect(await scheme()).toBe('light');
    await go(page, 'Accueil');
    await page.getByRole('link', { name: 'Nouvelle visite' }).click();
    await expect(page.getByRole('dialog', { name: 'Nouvelle visite' })).toBeVisible();
    await expect(page).toHaveURL(/\/visites\?nouveau$/);
    await page.getByRole('button', { name: 'Fermer' }).click();
  });
  await test.step('visite, constat et rapport PDF', async () => {
    await go(page, 'Visites');
    await page.getByRole('button', { name: 'Nouvelle visite' }).first().click();
    await page.getByRole('button', { name: 'Commencer' }).click();
    await expect(page.getByText('Checklist')).toBeVisible();
    await page.getByRole('radio', { name: 'OK', exact: true }).first().click();
    await page.getByRole('radio', { name: 'NOK', exact: true }).nth(1).click();
    await page.getByRole('dialog', { name: 'Constat' }).getByTestId('photos').setInputFiles('public/icon-512.png');
    await expect(page.getByRole('dialog', { name: 'Constat' }).locator('.thumb img')).toHaveCount(1);
    await page.getByRole('dialog', { name: 'Constat' }).getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByText('1 constat')).toBeVisible();
    await noOverflow(page);
    await shot(page, '18-visite');
    await page.getByRole('button', { name: 'Terminer et émettre le rapport' }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('dialog').getByRole('button', { name: 'Émettre le rapport' }).click();
    const report = await download;
    expect(report.suggestedFilename()).toMatch(/\.pdf$/);
    expect(readFileSync(await report.path()).toString('latin1').split('/DCTDecode').length - 1).toBe(1);
    if (SHOTS) await report.saveAs(`${SHOTS}/visite.pdf`);
    // La photo part avant la clôture : sinon le serveur la refuse.
    await expect(page.locator('.sync-pill')).toContainText('Synchronisé', { timeout: 20_000 });
    await expect(page.getByText('Terminée').or(page.getByText('Rapports')).first()).toBeVisible();
    await shot(page, '19-visite-emise');
    // Le rapport s'ouvre aussi depuis la liste des visites.
    await go(page, 'Visites');
    const [fromList] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^PDF : / }).first().click()]);
    expect(readFileSync(await fromList.path()).toString('latin1', 0, 4)).toBe('%PDF');
    await shot(page, '29-visites');
  });
  await test.step('photos : dès la création d\'une action, sur téléphone', async () => {
    const phone = await open(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const p = phone.page;
    await signIn(p, 'karim.b@exemple.test');
    await expect(p.getByRole('heading', { name: 'Bonjour, Karim' })).toBeVisible();
    await expect(p.getByRole('button', { name: 'Se déconnecter' })).toBeInViewport({ ratio: 1 });
    // Face ID ou empreinte : un lecteur simulé par le navigateur, qui reconnaît toujours la personne.
    const cdp = await phone.context.newCDPSession(p);
    await cdp.send('WebAuthn.enable');
    const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
    await go(p, 'Équipes');
    await noOverflow(p);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/25-telephone-onglets.png` });
    await go(p, 'Compte');
    await p.getByRole('button', { name: "Activer Face ID ou l'empreinte" }).click();
    const ask = p.getByRole('dialog');
    await ask.getByLabel('Mot de passe actuel').fill('mauvais');
    await ask.getByRole('button', { name: "Activer Face ID ou l'empreinte" }).click();
    await expect(ask.getByRole('alert')).toHaveText('Mot de passe actuel incorrect.');
    await ask.getByLabel('Mot de passe actuel').fill(PASSWORD);
    await ask.getByRole('button', { name: "Activer Face ID ou l'empreinte" }).click();
    await expect(p.getByText('activé le')).toBeVisible();
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/26-faceid-compte.png`, fullPage: true });
    await p.getByRole('button', { name: 'Se déconnecter' }).last().click();
    const ring = p.getByRole('button', { name: "Utiliser Face ID ou l'empreinte" });
    await expect(ring).toBeVisible();
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/27-faceid.png` });
    // La personne n'est pas reconnue : rien ne s'ouvre, et le message dit quoi faire.
    await cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: false });
    await ring.click();
    await expect(p.getByRole('alert')).toContainText("Rien n'a été reconnu");
    await cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: true });
    await ring.click();
    // L'app rouvre la page quittée.
    await expect(p.getByRole('heading', { name: 'Mon compte' })).toBeVisible();
    await expect(p.getByText('utilisé le')).toBeVisible();
    await go(p, 'Actions');
    const dialog = p.getByRole('dialog');
    await p.getByRole('button', { name: 'Nouvelle action' }).click();
    await expect(dialog.getByRole('button', { name: 'Prendre une photo' })).toBeVisible();
    // La galerie : plusieurs photos, et surtout pas l'appareil photo imposé.
    expect(await dialog.getByTestId('photos').evaluate((i: HTMLInputElement) => [i.multiple, i.hasAttribute('capture')])).toEqual([true, false]);
    await dialog.getByLabel('Action', { exact: true }).fill('Réparer le garde-corps');
    await dialog.getByTestId('photos').setInputFiles({ name: 'photo.heic', mimeType: 'image/heic', buffer: Buffer.from('illisible') });
    await expect(dialog.getByRole('alert')).toContainText('ne peut pas être lue');
    // Revenir de la galerie sans choisir ne ferme pas la fiche.
    await dialog.getByTestId('photos').evaluate((i) => i.dispatchEvent(new Event('cancel', { bubbles: true })));
    await expect(dialog.getByLabel('Action', { exact: true })).toHaveValue('Réparer le garde-corps');
    await dialog.getByTestId('photos').setInputFiles(['public/icon-512.png', 'public/icon-192.png']);
    await expect(dialog.locator('.thumb img')).toHaveCount(2);
    await noOverflow(p);
    // Pas « shot » : une capture de page entière coupe l'émulation tactile.
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/22-action-photos.png` });
    await expect(dialog.getByRole('button', { name: 'Prendre une photo' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Enregistrer' }).click();
    // Créée et clôturée d'un coup, avec sa preuve.
    await p.getByRole('button', { name: 'Nouvelle action' }).click();
    await dialog.getByLabel('Action', { exact: true }).fill('Dégager la sortie');
    await dialog.getByRole('radio', { name: 'Urgente' }).click();
    await dialog.getByRole('radio', { name: 'Faite' }).click();
    await dialog.getByTestId('proof').setInputFiles('public/icon-192.png');
    await expect(dialog.locator('.thumb img')).toHaveCount(1);
    await dialog.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(p.locator('.sync-pill')).toContainText('Synchronisé', { timeout: 20_000 });
    // Un équipement : photo à la création, puis une autre sur la fiche existante.
    await go(p, 'Inventaires');
    await p.locator('a[href^="/inventaires/"]').first().click();
    await p.getByRole('button', { name: 'Nouvel élément' }).first().click();
    await dialog.getByLabel('Désignation').fill('Extincteur du hall');
    await dialog.getByTestId('photos').setInputFiles('public/icon-512.png');
    await expect(dialog.locator('.thumb img')).toHaveCount(1);
    await noOverflow(p);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/23-equipement-photos.png` });
    await dialog.getByRole('button', { name: 'Enregistrer' }).click();
    await p.locator('button.line', { hasText: 'Extincteur du hall' }).click();
    await expect(dialog.locator('.thumb img')).toHaveCount(1);
    await dialog.getByTestId('photos').setInputFiles('public/icon-192.png');
    await expect(dialog.locator('.thumb img')).toHaveCount(2);
    await dialog.getByRole('button', { name: 'Fermer' }).click();
    const sheet = new URL(p.url()).pathname;
    await expect(p.locator('.sync-pill')).toContainText('Synchronisé', { timeout: 20_000 });
    // Vues depuis un autre appareil : elles sont donc bien arrivées sur le serveur.
    await page.reload();
    await expect(page.locator('.sync-pill')).toBeVisible();
    await go(page, 'Actions');
    await page.locator('button.line', { hasText: 'Réparer le garde-corps' }).click();
    const images = page.getByRole('dialog').locator('.thumb img');
    await expect(images).toHaveCount(2);
    await expect.poll(() => images.evaluateAll((l) => l.every((i) => (i as HTMLImageElement).naturalWidth > 0))).toBe(true);
    await expect(page.getByRole('button', { name: 'Prendre une photo' })).toBeHidden();
    // Et elles sont dans le PDF des actions.
    await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
    // La flèche reprend les filtres de la page, et le fichier porte le nom de la sélection.
    await page.getByRole('button', { name: /^Choisir le contenu/ }).click();
    await expect(page.getByRole('dialog').getByLabel('État')).toHaveValue('open');
    await shot(page, '30-export-choix');
    const [chosen] = await Promise.all([page.waitForEvent('download'), page.getByRole('dialog').getByRole('button', { name: /^PDF/ }).click()]);
    expect(chosen.suggestedFilename()).toMatch(/^actions-.*ouvertes.*\.pdf$/);
    // Le PDF d'une seule action, puis celui de la liste : un geste chacun.
    for (const [name, file] of [[/^PDF : Réparer le garde-corps/, 'action.pdf'], ['PDF de toute la liste : Actions', 'liste-actions.pdf']] as const) {
      const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name }).click()]);
      expect(readFileSync(await d.path()).toString('latin1', 0, 4)).toBe('%PDF');
      if (SHOTS) await d.saveAs(`${SHOTS}/${file}`);
    }
    await shot(page, '28-actions');
    await page.getByRole('button', { name: /^Choisir le contenu/ }).click();
    const actionsPdf = page.waitForEvent('download');
    await page.getByRole('dialog').getByRole('button', { name: /^PDF/ }).click();
    const pdf = await actionsPdf;
    expect(readFileSync(await pdf.path()).toString('latin1').split('/DCTDecode').length - 1).toBe(2);
    if (SHOTS) await pdf.saveAs(`${SHOTS}/actions.pdf`);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('radio', { name: 'Clôturées' }).click();
    await page.locator('button.line', { hasText: 'Dégager la sortie' }).click();
    await expect(page.getByRole('dialog').locator('.thumb img')).toHaveCount(1);
    await page.getByRole('button', { name: 'Fermer' }).click();
    await go(page, 'Inventaires');
    await page.getByRole('button', { name: /^Choisir le contenu/ }).click();
    const [inventory] = await Promise.all([page.waitForEvent('download'), page.getByRole('dialog').getByRole('button', { name: /^PDF/ }).click()]);
    expect(readFileSync(await inventory.path()).toString('latin1').split('/DCTDecode').length - 1).toBe(2);
    if (SHOTS) await inventory.saveAs(`${SHOTS}/inventaire.pdf`);
    await page.goto(sheet);
    await page.locator('button.line', { hasText: 'Extincteur du hall' }).click();
    await expect(images).toHaveCount(2);
    await expect.poll(() => images.evaluateAll((l) => l.every((i) => (i as HTMLImageElement).naturalWidth > 0))).toBe(true);
    await images.first().locator('xpath=ancestor::span[1]').getByRole('button', { name: 'Supprimer' }).click();
    await expect(images).toHaveCount(1);
    await page.getByRole('button', { name: 'Fermer' }).click();
    expect(phone.problems).toEqual([]);
    await phone.context.close();
  });
  await test.step("carte de l'entreprise : suivre les liens, à traiter, PDF et téléphone", async () => {
    await go(page, 'Carte');
    const center = page.locator('.map-center h2');
    await expect(center).toHaveText('Entreprise Exemple SRL');
    await noOverflow(page);
    await page.waitForTimeout(1100);
    await shot(page, '31-carte');
    await page.locator('.orb', { hasText: /^Actions/ }).click();
    await expect(center).toHaveText('Actions');
    await page.locator('.orb', { hasText: 'Réparer le garde-corps' }).first().click();
    await expect(center).toHaveText('Réparer le garde-corps');
    await expect(center).toBeFocused();
    await page.goBack();
    await expect(center).toHaveText('Actions');
    await page.getByRole('button', { name: 'Par site' }).click();
    await page.locator('.orb', { hasText: 'Écluse' }).first().click();
    await expect(page.locator('.orb', { hasText: /^Visites/ })).toBeVisible();
    await page.waitForTimeout(1100);
    await shot(page, '32-carte-site');
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PDF', exact: true }).click()]);
    expect(file.suggestedFilename()).toMatch(/^carte-de-l-entreprise-1-1-ecluse-.*\.pdf$/);
    if (SHOTS) await file.saveAs(`${SHOTS}/carte.pdf`);
    await page.getByRole('button', { name: 'À traiter seulement' }).click();
    await expect(page.locator('.orb:not(.late, .soon, .more)')).toHaveCount(0);
    await page.getByRole('button', { name: 'Par domaine' }).click();
    await page.getByRole('button', { name: 'À traiter seulement' }).click();
    await page.setViewportSize({ width: 1030, height: 760 });
    await page.getByRole('button', { name: 'Mode sombre' }).click();
    await noOverflow(page);
    await page.waitForTimeout(1100);
    await shot(page, '34-carte-sombre');
    await page.getByRole('button', { name: 'Mode clair' }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Figer' }).click();
    await expect(page.locator('.orbit')).toHaveClass(/still/);
    await page.getByRole('button', { name: 'Déplier Sites' }).click();
    await expect(page.locator('.map-tall .leaf').first()).toBeVisible();
    await noOverflow(page);
    await page.waitForTimeout(1100);
    await shot(page, '33-carte-telephone');
    await page.setViewportSize({ width: 1440, height: 900 });
  });
  await test.step('notifications : clochette, activation et message reçu', async () => {
    await go(page, 'Actions');
    await page.locator('button.line', { hasText: 'Réparer le garde-corps' }).click();
    await page.getByRole('dialog').getByLabel('Confiée à').selectOption({ label: 'Karim B.' });
    // La pastille dit encore « Synchronisé » juste après le clic : on attend l'envoi lui-même.
    await Promise.all([page.waitForResponse((r) => /\/api\/sync/.test(r.url()) && r.request().method() === 'POST' && (r.request().postData() ?? '').includes('assigneeUserId') && r.ok()), page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click()]);
    await expect(page.locator('.sync-pill')).toContainText('Synchronisé', { timeout: 20_000 });
    const phone = await open(browser, { viewport: { width: 390, height: 844 }, permissions: ['notifications'] });
    const p = phone.page;
    // Le service du navigateur n'est pas appelé : l'abonnement est imité, tout le reste est réel.
    await p.addInitScript(() => {
      let active = false;
      const key = (n: number, first: number) => btoa(String.fromCharCode(first, ...new Uint8Array(n - 1).fill(1))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
      const fake = { toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/essai', keys: { p256dh: key(65, 4), auth: key(16, 1) } }), unsubscribe: async () => { active = false; return true; } } as unknown as PushSubscription;
      PushManager.prototype.subscribe = async () => { active = true; return fake; };
      PushManager.prototype.getSubscription = async () => (active ? fake : null);
    });
    await signIn(p, 'karim.b@exemple.test');
    await expect(p.locator('.bell-count')).toHaveText('1');
    await noOverflow(p);
    await p.getByRole('button', { name: 'Notifications : 1 non lue' }).click();
    const dialog = p.getByRole('dialog', { name: 'Notifications' });
    await expect(dialog.getByRole('button', { name: /Une action vous est confiée/ })).toContainText('Réparer le garde-corps');
    await dialog.getByRole('button', { name: 'Activer sur cet appareil' }).click();
    await expect(dialog.getByText('Cet appareil vous prévient')).toBeVisible();
    await shot(p, '24-telephone-notifications');
    await dialog.getByRole('button', { name: 'Désactiver sur cet appareil' }).click();
    await expect(dialog.getByRole('button', { name: 'Activer sur cet appareil' })).toBeVisible();
    await dialog.getByRole('button', { name: /Une action vous est confiée/ }).click();
    await expect(p.getByRole('dialog').getByLabel('Action', { exact: true })).toHaveValue('Réparer le garde-corps');
    await expect(p.locator('.bell-count')).toHaveCount(0);
    // Message livré au service worker : il s'affiche, et le toucher ouvre la page sans fermer une fiche ouverte.
    const cdp = await phone.context.newCDPSession(p);
    const registered = new Promise<string>((done) => cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { const r = e.registrations.find((x) => !x.isDeleted); if (r) done(r.registrationId); }));
    await cdp.send('ServiceWorker.enable');
    await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await cdp.send('ServiceWorker.deliverPushMessage', { origin: new URL(p.url()).origin, registrationId: await registered, data: JSON.stringify({ id: 'e2e', title: 'Essai reçu', body: 'Détail', url: '/echeances', unread: 1 }) });
    const received = () => p.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => [n.title, n.body, n.data.url]));
    await expect.poll(received).toEqual([['Essai reçu', 'Détail', '/echeances']]);
    const worker = phone.context.serviceWorkers()[0]!;
    const touch = () => worker.evaluate(async () => {
      const sw = globalThis as unknown as { registration: ServiceWorkerRegistration; clients: { matchAll(o: object): Promise<{ postMessage(m: unknown): void }[]> } };
      for (const c of await sw.clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage({ type: 'open', url: '/echeances' });
    });
    await touch();
    await p.waitForTimeout(300);
    await expect(p.getByRole('dialog').getByLabel('Action', { exact: true })).toBeVisible();
    await p.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
    await touch();
    await expect(p).toHaveURL(/\/echeances$/);
    // Ouverture à froid depuis une notification.
    await p.goto('/?cloche=1');
    await expect(dialog).toBeVisible();
    await expect(p).toHaveURL(/\/$/);
    expect(phone.problems).toEqual([]);
    await phone.context.close();
  });
  await test.step("prompts d'import à copier", async () => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await go(page, 'Import');
    await page.getByRole('button', { name: 'Copier', exact: true }).first().click();
    await expect(page.getByRole('button', { name: 'Copié' })).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain("N'invente rien");
    expect(copied).toContain('preveo_import: 1'); // le modèle suit les consignes
    // Un fichier refusé remplit la demande de correction.
    await page.locator('input[type=file]').setInputFiles({ name: 'mauvais.md', mimeType: 'text/markdown', buffer: Buffer.from('# rien') });
    await expect(page.getByText(/erreurs? du fichier ouvert/)).toBeVisible();
    await noOverflow(page);
    await shot(page, '20-import');
    await page.setViewportSize({ width: 390, height: 844 });
    await noOverflow(page);
    await shot(page, '21-import-telephone');
  });
  await test.step('carte : beaucoup de fiches, toutes reliées au même site', async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const sent = await page.evaluate(async () => {
      const sites = await (await fetch('/api/sites')).json(), list = Array.isArray(sites) ? sites : sites.sites, siteId = list.find((x: { name: string }) => x.name.includes('Écluse')).id;
      const mutations = Array.from({ length: 10 }, (_, i) => ({ id: crypto.randomUUID(), entity: 'actions', rowId: crypto.randomUUID(), base: null, op: 'write', changes: { siteId, title: `Action en nombre ${i + 1}` } }));
      const r = await (await fetch('/api/sync', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ clientId: crypto.randomUUID(), mutations }) })).json();
      return r.results.map((x: { status: string }) => x.status);
    });
    expect(sent).toEqual(Array(10).fill('ok'));
    await page.reload();
    await go(page, 'Carte');
    const near = page.locator('.orb:not(.leaf)'), sites = page.locator('.orb.leaf', { hasText: 'Écluse' });
    await expect(near.filter({ hasText: /^Actions/ })).toContainText('11');
    const start = await page.locator('.orb').count();
    /** Bulles qui se chevauchent, une fois arrivées à leur place. */
    const crowded = async () => { await page.waitForTimeout(1100); return near.evaluateAll((all) => { const b = all.map((x) => x.getBoundingClientRect()); return b.flatMap((x, i) => b.slice(i + 1).filter((y) => Math.hypot(x.x - y.x, x.y - y.y) < x.width)).length; }); };
    await near.filter({ hasText: /^Actions/ }).click();
    await expect(near).toHaveCount(8);
    // Le même site est au bout de chaque branche : une bulle par branche, chacune à sa place.
    const linked = await sites.count();
    expect(linked).toBeGreaterThan(5);
    // Le mouvement mène chaque bulle à sa place, sans saut à l'arrivée.
    const jumps = await page.locator('[data-spot]').evaluateAll((all) => all.filter((x) => { const a = x.getAnimations()[0]?.effect as KeyframeEffect | undefined, end = a?.getKeyframes().at(-1); return end && (end.left !== (x as HTMLElement).style.left || end.top !== (x as HTMLElement).style.top); }).length);
    expect(jumps).toBe(0);
    expect(await crowded()).toBe(0);
    expect(new Set(await sites.evaluateAll((all) => all.map((x) => { const b = x.getBoundingClientRect(); return `${Math.round(b.x)} ${Math.round(b.y)}`; }))).size).toBe(linked);
    await page.getByRole('button', { name: 'Suivantes' }).click();
    await expect(page.getByText('9 à 11 sur 11')).toBeVisible();
    await expect(near).toHaveCount(3);
    expect(await crowded()).toBe(0);
    await noOverflow(page);
    await shot(page, '35-carte-pages');
    await page.getByRole('button', { name: 'Précédentes' }).click();
    await expect(near).toHaveCount(8);
    await page.getByRole('button', { name: 'Par domaine' }).click();
    await expect(page.locator('.orb')).toHaveCount(start);
  });
  expect(problems).toEqual([]);
});
