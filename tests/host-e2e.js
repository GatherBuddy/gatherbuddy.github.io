// Ponta a ponta de quem CRIA a sessão pelo navegador, contra o backend de verdade.
// O host é um Chromium real; a convidada ("Bia") é este script falando HTTP.
const { chromium, devices } = require('playwright');
const SITE = 'http://127.0.0.1:8901';
const API = 'http://127.0.0.1:8089';
const results = [];
const ok = (name, cond, extra) => { results.push((cond ? 'ok   ' : 'FAIL ') + name + (cond || extra === undefined ? '' : '  -> ' + extra)); };

async function call(method, path, { body, headers } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(headers || {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

const SP_CENTRO = { latitude: -23.5505, longitude: -46.6333 };
const SP_PINHEIROS = { latitude: -23.567, longitude: -46.702 };

(async () => {
  const browser = await chromium.launch();
  const newContext = async (opts = {}) => {
    const ctx = await browser.newContext({
      ...devices['Pixel 7'],
      locale: opts.locale || 'pt-BR',
      timezoneId: 'America/Sao_Paulo',
      bypassCSP: true, // a CSP da página aponta pro backend de produção; aqui é o local
      geolocation: SP_CENTRO,
      permissions: ['geolocation', 'clipboard-read', 'clipboard-write'],
    });
    await ctx.addInitScript((api) => { window.GatherBuddyConfig = { apiBase: api }; }, API);
    return ctx;
  };
  const view = (page) => page.getAttribute('#app', 'data-view');
  const waitView = (page, name, timeout = 15000) =>
    page.waitForFunction((v) => document.getElementById('app').getAttribute('data-view') === v, name, { timeout });
  const btn = (page, name) => page.getByRole('button', { name, exact: true });

  const ctx = await newContext();
  const page = await ctx.newPage();
  let dialogs = 0;
  page.on('dialog', (d) => { dialogs++; d.dismiss(); });
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));

  // ---- da home até a tela de criar
  await page.goto(SITE + '/');
  ok('home: botão de criar sessão', (await page.getAttribute('#create-session', 'href')) === '/s/?new=1');
  await page.click('#create-session');
  await waitView(page, 'create');
  ok('criar: título', (await page.textContent('h1')) === 'Criar uma sessão');
  ok('criar: 2 km vem marcado', (await page.getAttribute('[data-radius="2000"]', 'aria-pressed')) === 'true');

  await btn(page, 'Criar sessão').click();
  ok('criar: sem nome não envia', (await view(page)) === 'create');

  await page.fill('#nickname', 'Dani');
  await page.click('[data-radius="5000"]');
  ok('criar: trocar o raio não apaga o nome', (await page.inputValue('#nickname')) === 'Dani');
  ok('criar: só um raio marcado', (await page.locator('[data-radius][aria-pressed="true"]').count()) === 1);
  await btn(page, 'Criar sessão').click();
  await waitView(page, 'location');

  const url = new URL(page.url());
  const code = url.searchParams.get('c');
  ok('criar: a URL vira a da sessão', /^[A-Z0-9]{4,10}$/.test(code || '') && !url.searchParams.has('new'), page.url());
  let snap = (await call('GET', `/api/v1/group-sessions/${code}`)).json;
  ok('criar: sessão no servidor com o raio escolhido', snap.radiusMeters === 5000 && snap.placesLimit === 5 && snap.participants.length === 1 && snap.participants[0].nickname === 'Dani', JSON.stringify(snap));

  // ---- o host também diz de onde sai
  await btn(page, 'Usar minha localização').click();
  await waitView(page, 'prefs');
  await btn(page, 'Pular').click();
  await waitView(page, 'waiting');
  ok('espera: título de quem criou', (await page.textContent('h1')) === 'Chame o grupo');
  ok('espera: link do convite', (await page.textContent('#invite-link')) === `127.0.0.1:8901/j/?c=${code}`, await page.textContent('#invite-link'));
  ok('espera: sozinho e localizado, já dá pra buscar', !(await page.isDisabled('#find-places')));

  await btn(page, 'Copiar link').click();
  await btn(page, 'Link copiado').waitFor({ timeout: 5000 });
  ok('espera: copiar link põe o convite na área de transferência', (await page.evaluate(() => navigator.clipboard.readText())) === `${SITE}/j/?c=${code}`);

  // ---- recarregar não perde o papel de host nem cria outra sessão
  await page.reload();
  await waitView(page, 'waiting');
  ok('recarregar: continua host', await page.locator('#invite-card').isVisible() && new URL(page.url()).searchParams.get('c') === code);

  // ---- convidada entra sem localização: a busca trava e a tela diz quem falta
  const bia = (await call('POST', `/api/v1/group-sessions/${code}/join`, { body: { nickname: 'Bia' } })).json;
  const biaAuth = { 'X-Participant-Token': bia.participantToken };
  await page.waitForSelector('#missing-locations', { timeout: 15000 });
  ok('espera: avisa quem falta', (await page.textContent('#missing-locations')).includes('Bia'));
  ok('espera: buscar travado enquanto falta alguém', await page.isDisabled('#find-places'));

  await call('POST', `/api/v1/group-sessions/${code}/participants/${bia.participantId}/location`, { body: { location: SP_PINHEIROS }, headers: biaAuth });
  await page.waitForFunction(() => { const b = document.getElementById('find-places'); return b && !b.disabled; }, null, { timeout: 15000 });
  ok('espera: buscar liberado quando todo mundo tem localização', (await page.locator('#missing-locations').count()) === 0);

  snap = (await call('GET', `/api/v1/group-sessions/${code}`)).json;
  const biaView = snap.participants.find((p) => p.id === bia.participantId);
  ok('privacidade: o ponto da convidada sai arredondado', biaView.location.latitude === -23.57 && biaView.location.longitude === -46.7, JSON.stringify(biaView.location));

  // ---- sem o token de host ninguém busca nem fecha
  ok('segurança: finalize sem token de host é recusado', (await call('POST', `/api/v1/group-sessions/${code}/finalize`, { headers: { 'X-Host-Token': 'nao-sou-o-host' } })).status === 403);

  // ---- buscar lugares
  await page.click('#find-places');
  await waitView(page, 'results');
  ok('resultados: 3 lugares', (await page.locator('.place').count()) === 3);
  ok('resultados: texto de quem fecha', (await page.textContent('#app p')).includes('é você quem fecha'));
  ok('resultados: distância "de você"', /de você/.test(await page.locator('.place .meta').first().textContent()));
  const names = await page.locator('.place h2').allTextContents();
  const picked = names[1];

  await page.locator('.place').nth(1).getByRole('button', { name: 'Topo', exact: true }).click();
  await btn(page, 'Enviar votos').click();
  await waitView(page, 'voted');
  ok('placar: título', (await page.textContent('h1')) === 'Feche o lugar');
  ok('placar: diz quem falta votar, pelo nome', (await page.textContent('#pending-votes')).includes('Faltam votar: Bia'), await page.textContent('#pending-votes'));
  ok('placar: cada lugar diz quanto anda quem vem de mais longe',
    (await page.locator('.place .fair').count()) === 3 &&
    /Quem vem de mais longe anda ~\d+ km|Todo mundo a menos de 1 km/.test(await page.locator('.place .fair').first().textContent()),
    await page.locator('.place .fair').first().textContent());

  // quando: o campo guarda o valor mesmo com a página se atualizando sozinha
  await page.fill('#when', '2026-12-31T20:00');
  await page.locator('h1').click(); // tira o foco do campo
  await page.waitForTimeout(6500);  // passa um ciclo de atualização (5 s)
  ok('quando: o valor sobrevive à atualização automática', (await page.inputValue('#when')) === '2026-12-31T20:00', await page.inputValue('#when'));
  ok('placar: o mais votado vem primeiro', (await page.locator('.place h2').first().textContent()) === picked);
  ok('placar: "1 pessoa topa"', (await page.locator('.place .likes').first().textContent()) === '1 pessoa topa');
  ok('placar: quem não tem voto diz isso', (await page.locator('.place .likes').nth(2).textContent()) === 'Ninguém marcou ainda');
  ok('placar: um botão de fechar por lugar', (await page.locator('[data-action="pin"]').count()) === 3);

  // ---- a convidada vota; o placar do host atualiza sozinho
  const search = (await call('GET', `/api/v1/sessions/${snap.resultSessionId || (await call('GET', `/api/v1/group-sessions/${code}`)).json.resultSessionId}`)).json;
  const byName = (n) => search.places.find((p) => p.name === n);
  const votes = search.places.map((p) => ({ externalId: p.externalId, direction: p.name === picked ? 'LIKE' : 'DISLIKE' }));
  const voted = await call('POST', `/api/v1/group-sessions/${code}/participants/${bia.participantId}/place-votes`, { body: { votes }, headers: biaAuth });
  ok('convidada votou', voted.status === 200, JSON.stringify(voted.json));
  await page.waitForFunction(() => { const el = document.querySelector('.place .likes'); return el && el.textContent === '2 pessoas topam'; }, null, { timeout: 15000 });
  ok('placar: atualiza sozinho e avisa que todo mundo votou', (await page.textContent('#pending-votes')).includes('Todo mundo votou'), await page.textContent('#pending-votes'));

  // ---- fecha o lugar
  ok('segurança: fechar sem token de host é recusado', (await call('POST', `/api/v1/group-sessions/${code}/pinned-place`, { body: { externalId: byName(picked).externalId }, headers: { 'X-Host-Token': 'nao-sou-o-host' } })).status === 403);
  await page.locator('.place').first().locator('[data-action="pin"]').click();
  await waitView(page, 'final');
  ok('combinado: é o lugar escolhido', (await page.locator('.place.final h2').textContent()) === picked);
  snap = (await call('GET', `/api/v1/group-sessions/${code}`)).json;
  ok('combinado: registrado no servidor', snap.pinnedPlaceExternalId === byName(picked).externalId);
  ok('combinado: data e hora chegaram no servidor (20h de São Paulo = 23h UTC)', snap.scheduledFor === '2026-12-31T23:00:00Z', snap.scheduledFor);
  ok('combinado: mostra quando', (await page.textContent('#app')).includes('Quando:') && (await page.textContent('#app')).includes('20:00'));
  const calendar = await page.getAttribute('[data-action="calendar"]', 'href');
  ok('combinado: link pra agenda com início e fim', calendar.startsWith('https://calendar.google.com/calendar/render?action=TEMPLATE') &&
    calendar.includes('dates=20261231T230000Z/20270101T010000Z') && calendar.includes(encodeURIComponent(`/s/?c=${code}`)), calendar);
  ok('combinado: nome com HTML aparece como texto', (await page.locator('.place.final b').count()) === 0);

  const canShare = await page.evaluate(() => typeof navigator.share === 'function');
  if (!canShare) {
    await page.locator('[data-action="share"]').click();
    await btn(page, 'Link copiado').waitFor({ timeout: 5000 });
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    ok('combinado: compartilhar copia texto + link', clip.includes(picked) && clip.endsWith(`${SITE}/s/?c=${code}`), clip);
  } else {
    ok('combinado: botão de compartilhar presente', (await page.locator('[data-action="share"]').count()) === 1);
  }

  // ---- quem recebe o link do combinado vê o lugar, sem ter participado
  const otherCtx = await newContext();
  const other = await otherCtx.newPage();
  await other.goto(`${SITE}/s/?c=${code}`);
  await waitView(other, 'final');
  ok('link do combinado: mostra o lugar pra quem não participou', (await other.locator('.place.final h2').textContent()) === picked);
  ok('link do combinado: sem controles de host', (await other.locator('[data-action="pin"]').count()) === 0);
  await otherCtx.close();

  // ---- sessão que não existe: oferece criar; /s/ puro não cria nada sozinho
  await page.goto(`${SITE}/s/?c=ZZZZ99`);
  await waitView(page, 'missing');
  ok('não encontrada: oferece criar', (await page.getAttribute('[data-action="create"]', 'href')) === '/s/?new=1');
  await page.goto(`${SITE}/s/`);
  ok('/s/ sem código não abre a criação', (await view(page)) === 'missing');

  // ---- nome com HTML é só texto
  await page.goto(`${SITE}/s/?new=1`);
  await waitView(page, 'create');
  await page.fill('#nickname', '<img src=x onerror=alert(1)>');
  await btn(page, 'Criar sessão').click();
  await waitView(page, 'location');
  await btn(page, 'Usar minha localização').click();
  await waitView(page, 'prefs');
  await btn(page, 'Pular').click();
  await waitView(page, 'waiting');
  ok('nome com HTML: aparece como texto', (await page.locator('.people .who').first().textContent()).startsWith('<img src=x onerror=alert(1)>') && (await page.locator('.people img').count()) === 0 && dialogs === 0);
  // O 404 da sessão ZZZZ99 é esperado; o navegador o registra como erro de rede.
  const unexpected = consoleErrors.filter((m) => !/status of 404/.test(m));
  ok('host: nenhum erro de console', unexpected.length === 0, unexpected[0]);
  await ctx.close();

  // ---- em inglês
  const enCtx = await newContext({ locale: 'en-US' });
  const en = await enCtx.newPage();
  await en.goto(`${SITE}/s/?new=1`);
  await waitView(en, 'create');
  ok('inglês: título de criar', (await en.textContent('h1')) === 'Create a session');
  ok('inglês: botão', (await en.getByRole('button', { name: 'Create session', exact: true }).count()) === 1);
  await en.goto(`${SITE}/`);
  ok('inglês: botão de criar na home', (await en.textContent('#create-session')) === 'Create a session');
  await enCtx.close();

  await browser.close();
  console.log(results.join('\n'));
  if (results.some((r) => r.startsWith('FAIL'))) process.exit(1);
})().catch((e) => { console.log(results.join('\n')); console.error('ERR ' + e.message.split('\n')[0]); process.exit(1); });
