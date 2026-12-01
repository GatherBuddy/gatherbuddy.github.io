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

  await browser.close();
  console.log(results.join('\n'));
  if (results.some(r => r.startsWith('FAIL'))) process.exit(1);
})().catch(e => { console.log(results.join('\n')); console.error('ERR ' + e.message.split('\n')[0]); process.exit(1); });
