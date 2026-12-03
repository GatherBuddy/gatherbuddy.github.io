const { chromium, devices } = require('playwright');
const base = 'http://127.0.0.1:8901';
const results = [];
const ok = (name, cond, extra) => { results.push((cond ? 'ok   ' : 'FAIL ') + name + (extra ? '  -> ' + extra : '')); };

(async () => {
  const browser = await chromium.launch();

  const android = await browser.newContext({ ...devices['Pixel 7'], locale: 'pt-BR' });
  let dialogs = 0;
  const visible = (page, sel) => page.locator(sel).isVisible();

  // 1. convite válido no Android
  let page = await android.newPage();
  page.on('dialog', d => { dialogs++; d.dismiss(); });
  await page.goto(base + '/j/?c=q5yts0');
  ok('convite: seção visível', await visible(page, '#invite'));
  ok('convite: código em maiúsculas', (await page.textContent('#code')) === 'Q5YTS0');
  const href = await page.getAttribute('#open-app', 'href');
  ok('convite: botão abrir no app visível', await visible(page, '#open-app'));
  ok('convite: intent correto', href === 'intent://join?c=Q5YTS0#Intent;scheme=gatherbuddy;package=com.gatherbuddy.android;S.browser_fallback_url=' + encodeURIComponent(base + '/j/?c=Q5YTS0&app=0') + ';end', href);
  ok('convite: aviso "só Android" oculto', !(await visible(page, '#android-only')));
  ok('convite: aviso "não instalado" oculto', !(await visible(page, '#not-installed')));
  ok('convite: "em breve" visível e botão da loja oculto', (await visible(page, '[data-coming-soon]')) && !(await visible(page, '[data-play-link]')));
  ok('convite: título da aba com o código', (await page.title()).includes('Q5YTS0'));
  ok('convite: entrar pelo navegador aponta pro cliente web', (await page.getAttribute('#join-web', 'href')) === '/s/?c=Q5YTS0');
  ok('convite: no Android o app é o botão principal', (await page.getAttribute('#join-web', 'class')) === 'btn btn-ghost');

  // 2. voltou sem o app instalado
  await page.goto(base + '/j/?c=Q5YTS0&app=0');
  ok('sem app: aviso "não instalado" visível', await visible(page, '#not-installed'));
  ok('sem app: o navegador vira o botão principal', (await page.getAttribute('#join-web', 'class')) === 'btn btn-primary');

  // 3. código pelo hash
  await page.goto(base + '/j/#abc123');
  ok('hash: código lido', (await page.textContent('#code')) === 'ABC123');

  // 4. inválidos / tentativa de injeção
  for (const bad of ['/j/', '/j/?c=', '/j/?c=ab', '/j/?c=' + encodeURIComponent('<img src=x onerror=alert(1)>'), '/j/?c=' + encodeURIComponent('ABC"><script>alert(1)</script>'), '/j/?c=ABCDEFGHIJK']) {
    await page.goto(base + bad);
    ok('inválido ' + bad.slice(0, 28), (await visible(page, '#invalid')) && !(await visible(page, '#invite')));
  }
  ok('nenhum alert disparado', dialogs === 0);

  // 5. copiar código
  await android.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  await page.goto(base + '/j/?c=Q5YTS0');
  await page.click('#copy-code');
  await page.waitForTimeout(200);
  ok('copiar: texto do botão muda', (await page.textContent('#copy-code')) === 'Código copiado');
  ok('copiar: área de transferência', (await page.evaluate(() => navigator.clipboard.readText())) === 'Q5YTS0');

  // 6. início: entrar com código
  await page.goto(base + '/');
  ok('início: título', (await page.textContent('h1')).includes('ponto de encontro'));
  await page.fill('#code-input', 'x');
  await page.click('button[type=submit]');
  await page.waitForTimeout(200);
  ok('início: código curto não navega', page.url() === base + '/');
  await page.fill('#code-input', ' abc123 ');
  await page.click('button[type=submit]');
  await page.waitForURL('**/j/?c=ABC123');
  ok('início: navega pro convite', (await page.textContent('#code')) === 'ABC123');
  await android.close();

  // 7. desktop em inglês
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-US' });
  page = await desktop.newPage();
  await page.goto(base + '/j/?c=Q5YTS0');
  ok('desktop: botão abrir no app oculto', !(await visible(page, '#open-app')));
  ok('desktop: entrar pelo navegador é o botão principal', (await page.getAttribute('#join-web', 'class')) === 'btn btn-primary');
  await page.click('#join-web');
  await page.waitForURL('**/s/?c=Q5YTS0');
  ok('desktop: o botão leva ao cliente web', true);
  await page.goto(base + '/j/?c=Q5YTS0');
  ok('desktop: aviso "só Android" em inglês', (await page.textContent('#android-only')).includes('Android-only'));
  ok('desktop: título em inglês', (await page.textContent('#invite h1')) === "You're invited");
  ok('desktop: lang do documento', (await page.getAttribute('html', 'lang')) === 'en');
  const r404 = await page.goto(base + '/nao-existe');
  ok('404 do servidor local', r404.status() === 404);
  await desktop.close();

  // 8. sem estouro horizontal em tela estreita
  const narrow = await browser.newContext({ viewport: { width: 320, height: 640 }, locale: 'pt-BR', userAgent: devices['Pixel 7'].userAgent });
  page = await narrow.newPage();
  await page.goto(base + '/j/?c=ABCDEFGHIJ&app=0');
  ok('320px: sem rolagem horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await narrow.close();

  // 9. páginas legais: política de privacidade e exclusão de conta
  const legalPages = [['/privacidade/', 'Política de Privacidade'], ['/excluir-conta/', 'Excluir sua conta']];
  const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

  // 9a. sem contato configurado: a página avisa e não inventa nada
  const blank = await browser.newContext({ ...devices['Pixel 7'], locale: 'pt-BR' });
  await blank.addInitScript(() => { window.GatherBuddyConfig = { legal: { controller: '', contact: '' } }; });
  page = await blank.newPage();
  const cspErrors = [];
  page.on('console', m => { if (m.type() === 'error') cspErrors.push(m.text()); });
  for (const [path, title] of legalPages) {
    const res = await page.goto(base + path);
    ok(path + ' responde 200', res.status() === 200);
    ok(path + ' título', (await page.textContent('h1')).includes(title));
    ok(path + ' código-fonte sem e-mail', !EMAIL_RE.test(await res.text()));
    ok(path + ' sem contato: aviso visível', await visible(page, '[data-legal-missing]'));
    ok(path + ' sem contato: "a definir"', (await page.textContent('[data-legal="contact"]')) === 'a definir');
    ok(path + ' 412px: sem rolagem horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  }
  ok('excluir-conta sem contato: botão de e-mail oculto', !(await visible(page, '[data-legal-mailto]')));
  await page.goto(base + '/privacidade/');
  ok('privacidade: as 3 tabelas da política', (await page.locator('.prose table').count()) === 3);
  ok('privacidade: 12 seções', (await page.locator('.prose h2').count()) === 12);
  ok('privacidade: links externos com noopener', await page.evaluate(() => Array.from(document.querySelectorAll('.prose a[href^="http"]')).every(a => a.rel.includes('noopener'))));
  ok('páginas legais: nenhum erro de console (CSP)', cspErrors.length === 0, cspErrors[0]);
  await blank.close();

  // 9b. com contato configurado
  const filled = await browser.newContext({ ...devices['Pixel 7'], locale: 'pt-BR' });
  await filled.addInitScript(() => { window.GatherBuddyConfig = { legal: { controller: 'Fulana de Tal', contact: 'contato@exemplo.com' } }; });
  page = await filled.newPage();
  await page.goto(base + '/privacidade/');
  ok('privacidade com contato: aviso oculto', !(await visible(page, '[data-legal-missing]')));
  ok('privacidade com contato: controlador', (await page.textContent('[data-legal="controller"]')) === 'Fulana de Tal');
  ok('privacidade com contato: os dois e-mails viram link', (await page.locator('[data-legal="contact"] a[href="mailto:contato@exemplo.com"]').count()) === 2);
  await page.goto(base + '/excluir-conta/');
  ok('excluir-conta com contato: botão com assunto', (await page.getAttribute('[data-legal-mailto]', 'href')) === 'mailto:contato@exemplo.com?subject=Excluir%20conta');
  ok('excluir-conta com contato: botão visível', await visible(page, '[data-legal-mailto]'));
  ok('excluir-conta: link pra política', (await page.getAttribute('.prose a[href="/privacidade/"]', 'href')) === '/privacidade/');
  await filled.close();

  // 9c. contato malformado não vira link nem HTML
  const hostile = await browser.newContext({ ...devices['Pixel 7'], locale: 'pt-BR' });
  await hostile.addInitScript(() => { window.GatherBuddyConfig = { legal: { controller: '<img src=x onerror=alert(1)>', contact: 'a@b.c"><img src=x onerror=alert(1)>' } }; });
  page = await hostile.newPage();
  let legalDialogs = 0;
  page.on('dialog', d => { legalDialogs++; d.dismiss(); });
  await page.goto(base + '/excluir-conta/');
  ok('contato malformado: tratado como ausente', (await page.textContent('[data-legal="contact"]')) === 'a definir');
  ok('contato malformado: nenhuma tag injetada', (await page.locator('.prose img').count()) === 0 && legalDialogs === 0);
  ok('controlador com HTML aparece como texto', (await page.textContent('[data-legal="controller"]')) === '<img src=x onerror=alert(1)>');
  await hostile.close();

  // 9d. rodapé da home e do convite levam à política
  const footerCtx = await browser.newContext({ locale: 'en-US' });
  page = await footerCtx.newPage();
  await page.goto(base + '/');
  ok('home: rodapé com link de privacidade traduzido', (await page.textContent('footer a[href="/privacidade/"]')) === 'Privacy');
  await page.goto(base + '/j/?c=Q5YTS0');
  ok('convite: rodapé com link de privacidade', (await page.locator('footer a[href="/privacidade/"]').count()) === 1);
  await footerCtx.close();

  await browser.close();
  console.log(results.join('\n'));
  if (results.some(r => r.startsWith('FAIL'))) process.exit(1);
})().catch(e => { console.log(results.join('\n')); console.error('ERR ' + e.message.split('\n')[0]); process.exit(1); });
