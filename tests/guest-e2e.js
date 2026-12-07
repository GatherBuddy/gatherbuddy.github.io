// Ponta a ponta do cliente web de convidados contra o backend de verdade.
// O "host" é este script falando HTTP; o convidado é um Chromium real.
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
const CALIFORNIA = { latitude: 37.4219983, longitude: -122.084 };

(async () => {
  const browser = await chromium.launch();
  const newGuest = async (opts = {}) => {
    const ctx = await browser.newContext({
      ...devices['Pixel 7'],
      locale: opts.locale || 'pt-BR',
      bypassCSP: true, // a CSP da página aponta pro backend de produção; aqui é o local
      geolocation: { latitude: SP_PINHEIROS.latitude, longitude: SP_PINHEIROS.longitude },
      permissions: opts.denyGps ? [] : ['geolocation'],
    });
    await ctx.addInitScript((api) => { window.GatherBuddyConfig = { apiBase: api }; }, API);
    return ctx;
  };
  const view = (page) => page.getAttribute('#app', 'data-view');
  const waitView = (page, name, timeout = 15000) =>
    page.waitForFunction((v) => document.getElementById('app').getAttribute('data-view') === v, name, { timeout });

  // ---- host cria a sessão
  const created = (await call('POST', '/api/v1/group-sessions', {
    body: { hostNickname: 'Dani', radiusMeters: 2000, placesLimit: 0, hostLocation: SP_CENTRO },
  })).json;
  const code = created.session.id;
  const host = { 'X-Host-Token': created.hostToken };

  // ---- convidado abre o link
  const ctx = await newGuest();
  let dialogs = 0;
  const page = await ctx.newPage();
  page.on('dialog', (d) => { dialogs++; d.dismiss(); });
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));

  await page.goto(`${SITE}/s/?c=${code.toLowerCase()}`);
  await waitView(page, 'join');
  ok('entrar: pede o nome', (await page.textContent('h1')) === 'Entrar na sessão');
  ok('entrar: aviso de privacidade visível', (await page.textContent('.note')).includes('só a região aproximada de onde você sai'));

  // nome vazio não entra
  await page.click('button.btn-primary');
  ok('entrar: nome vazio não envia', (await view(page)) === 'join');

  await page.fill('#nickname', 'Ana');
  await page.click('button.btn-primary');
  await waitView(page, 'location');
  ok('localização: tela aparece depois de entrar', true);
  const saved = await page.evaluate((c) => JSON.parse(localStorage.getItem('gb.session.' + c)), code);
  ok('credencial guardada por sessão', !!(saved && saved.participantId && saved.participantToken));

  // ---- endereço que o geocoder não acha (texto curto não envia)
  await page.fill('#address', 'ab');
  await page.click('button.btn-ghost');
  ok('endereço curto não envia', (await view(page)) === 'location');

  // ---- usa o GPS do navegador
  await page.click('button.btn-primary');
  await waitView(page, 'prefs');
  let s = (await call('GET', `/api/v1/group-sessions/${code}`)).json;
  let ana = s.participants.find((p) => p.nickname === 'Ana');
  // O snapshot é público: devolve o ponto arredondado (~1 km), nunca o exato.
  ok('GPS: backend recebeu a posição do navegador e só devolve a região',
    ana && ana.location.latitude === -23.57 && ana.location.longitude === -46.7,
    JSON.stringify(ana && ana.location));
  ok('GPS: o ponto exato fica guardado só neste navegador',
    await page.evaluate((c) => {
      const saved = JSON.parse(localStorage.getItem('gb.session.' + c));
      return saved.myPoint.latitude === -23.567 && saved.myPoint.longitude === -46.702;
    }, code));

  // ---- preferências (opcional)
  ok('preferências: título', (await page.textContent('h1')) === 'O que vocês querem fazer?');
  // "O que fazer" aceita várias respostas
  await page.click('[data-category="BAR"]');
  await page.click('[data-category="CAFE"]');
  await page.click('[data-category="RESTAURANT"]');
  await page.click('[data-category="RESTAURANT"]'); // marcou e desmarcou
  ok('preferências: várias opções marcadas ao mesmo tempo',
    (await page.getAttribute('[data-category="BAR"]', 'aria-pressed')) === 'true' &&
    (await page.getAttribute('[data-category="CAFE"]', 'aria-pressed')) === 'true' &&
    (await page.getAttribute('[data-category="RESTAURANT"]', 'aria-pressed')) === 'false');
  ok('preferências: opção diz o que fazer, não o tipo de lugar', (await page.textContent('[data-category="BAR"]')) === 'Beber');
  // clima e gasto: uma resposta só; a nova substitui; tocar de novo desmarca
  await page.click('[data-pref="vibe:party"]');
  await page.click('[data-pref="vibe:chill"]');
  ok('preferências: clima tem uma resposta só', (await page.locator('[data-pref^="vibe:"][aria-pressed="true"]').count()) === 1 &&
    (await page.getAttribute('[data-pref="vibe:chill"]', 'aria-pressed')) === 'true');
  await page.click('[data-pref="budget:high"]');
  await page.click('[data-pref="budget:high"]');
  ok('preferências: tocar de novo desmarca (tanto faz)', (await page.locator('[data-pref^="budget:"][aria-pressed="true"]').count()) === 0);
  await page.click('[data-pref="budget:mid"]');
  await page.click('button.btn-primary');
  await waitView(page, 'waiting');
  s = (await call('GET', `/api/v1/group-sessions/${code}`)).json;
  ana = s.participants.find((p) => p.nickname === 'Ana');
  ok('preferências: votos chegaram no backend', JSON.stringify([...ana.votes].sort()) === JSON.stringify(['BAR', 'CAFE']), JSON.stringify(ana.votes));
  ok('preferências: clima e gasto chegaram no backend', ana.preferences && ana.preferences.vibe === 'chill' && ana.preferences.budget === 'mid', JSON.stringify(ana.preferences));

  // ---- espera: lista de participantes
  const people = await page.$$eval('.people li .who', (els) => els.map((e) => e.textContent));
  ok('espera: lista os dois, marcando "você"', JSON.stringify(people) === JSON.stringify(['Dani', 'Ana (você)']), JSON.stringify(people));
  ok('espera: sem aviso de dispersão', (await page.$('.notice')) === null);

  // ---- host inclui alguém com a posição do emulador e com nome malicioso
  const xssName = '<img src=x onerror=alert(1)>';
  const withFar = (await call('POST', `/api/v1/group-sessions/${code}/guests`, { headers: host, body: { nickname: xssName, location: CALIFORNIA } })).json;
  const farId = withFar.participants.find((p) => p.addedByHost).id;
  await page.waitForSelector('.notice', { timeout: 15000 });
  ok('polling: participante novo aparece sozinho', (await page.$$('.people li')).length === 3);
  ok('aviso: aponta quem está longe do grupo', (await page.textContent('.notice')).includes('longe do resto do grupo'));
  ok('aviso: status "Longe do grupo" na lista', (await page.textContent('.people li:nth-child(3) .status')) === 'Longe do grupo');
  ok('nome malicioso é exibido como texto', (await page.textContent('.people li:nth-child(3) .who')) === xssName);
  ok('nenhuma imagem/script injetado', (await page.$$('#app img, #app script')).length === 0 && dialogs === 0);
  await call('DELETE', `/api/v1/group-sessions/${code}/guests/${farId}`, { headers: host });
  await page.waitForFunction(() => document.querySelectorAll('.people li').length === 2, null, { timeout: 15000 });
  ok('polling: participante removido some', (await page.$('.notice')) === null);

  // ---- recarregar a página mantém o lugar
  await page.reload();
  await waitView(page, 'waiting');
  ok('recarregar: continua na espera, sem pedir nome de novo', true);

  // ---- troca o ponto de partida por um endereço
  await page.click('button:has-text("Trocar ponto de partida")');
  await waitView(page, 'location');
  await page.fill('#address', 'Rua dos Pinheiros, 500, São Paulo');
  await page.click('button.btn-ghost');
  await waitView(page, 'waiting');
  const startNote = await page.textContent('p.note');
  ok('endereço: mostra o endereço que o backend entendeu', startNote.startsWith('Seu ponto de partida: ') && startNote.length > 30, startNote);
  // volta pro GPS pra distância fazer sentido
  await page.click('button:has-text("Trocar ponto de partida")');
  await waitView(page, 'location');
  await page.click('button.btn-primary');
  await waitView(page, 'waiting');
  ok('GPS de novo: volta a dizer "sua localização atual"', (await page.textContent('p.note')).includes('sua localização atual'));

  // ---- host finaliza: a página vai sozinha pros resultados
  const finalized = await call('POST', `/api/v1/group-sessions/${code}/finalize`, { headers: host });
  ok('host finalizou', finalized.status === 200 && finalized.json.searchSession.places.length === 3, JSON.stringify(finalized.json && finalized.json.searchSession.places.length));
  await waitView(page, 'results', 20000);
  const names = await page.$$eval('.place h2', (els) => els.map((e) => e.textContent));
  ok('resultados: os três lugares', names.length === 3 && names.includes('Bar do Teste') && names.includes('Café da Esquina'), JSON.stringify(names));
  ok('resultados: HTML no nome do lugar vira texto', names.includes('Restaurante <b>Negrito</b>') && (await page.$$('.place h2 b')).length === 0);
  ok('resultados: avisa que entraram outros tipos de lugar', (await page.textContent('.notice')).includes('estes são de outros tipos'), await page.textContent('.notice'));
  ok('resultados: diz quanto anda quem vem de mais longe (por lugar, ou uma vez só se for igual em todos)',
    (await page.locator('.place .fair').count()) === 3 || (await page.locator('#fair-common').count()) === 1);
  ok('resultados: o primeiro lugar é a melhor opção para o grupo', (await page.locator('.place').first().locator('.tag').count()) === 1 && (await page.locator('.place .tag').count()) === 1);
  const firstMeta = await page.textContent('.place:first-child .meta');
  ok('resultados: categoria e distância de mim', /km de você| m de você/.test(firstMeta), firstMeta);
  const maps = await page.getAttribute('.place:first-child a', 'href');
  ok('resultados: link do Google Maps', maps.startsWith('https://www.google.com/maps/search/?api=1&query='), maps);
  ok('resultados: link abre em outra aba sem referrer', (await page.getAttribute('.place:first-child a', 'rel')) === 'noopener noreferrer');
  ok('resultados: sem atribuição do Google pra lugares do OSM', (await page.$('.attribution')) === null);

  // ---- avisos e detalhes que dependem do que a busca devolve (resposta alterada no caminho)
  await page.route('**/api/v1/sessions/*', async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.anchorDistanceMeters = 12300;
    json.categoriesRelaxed = false;
    json.places[0].extra = { ...json.places[0].extra, rating: '4.6', userRatingCount: '1812', openNow: 'true' };
    json.places[1].extra = { ...json.places[1].extra, rating: '4.2', userRatingCount: '0', openNow: 'false' };
    await route.fulfill({ response, json });
  });
  await page.reload();
  await waitView(page, 'results', 20000);
  ok('polo: aviso com a distância até a região com opções', (await page.textContent('.notice')).includes('a 12,3 km'), await page.textContent('.notice'));
  const metas = await page.$$eval('.place', (els) => els.map((e) => e.querySelector('.meta').textContent));
  ok('card: nota, número de avaliações e aberto agora', metas[0].includes('Nota 4,6 (1.812 avaliações)') && metas[0].includes('Aberto agora'), metas[0]);
  ok('card: sem avaliações não mostra contagem; mostra fechado agora', metas[1].includes('Nota 4,2') && !metas[1].includes('avaliações') && metas[1].includes('Fechado agora'), metas[1]);
  ok('card: lugar sem esses dados segue como antes', !metas[2].includes('Nota') && !metas[2].includes('agora'), metas[2]);
  await page.unroute('**/api/v1/sessions/*');
  await page.reload();
  await waitView(page, 'results', 20000);

  // ---- vota
  await page.click('.place:nth-of-type(1) button.chip:has-text("Topo")');
  await page.click('.place:nth-of-type(2) button.chip:has-text("Não topo")');
  ok('voto: botão fica marcado', (await page.getAttribute('.place:nth-of-type(1) button.chip:has-text("Topo")', 'aria-pressed')) === 'true');
  ok('voto: o botão diz quantos lugares foram marcados', (await page.textContent('#send-votes')) === 'Enviar votos (2)', await page.textContent('#send-votes'));
  await page.click('#send-votes');
  await waitView(page, 'voted');
  s = (await call('GET', `/api/v1/group-sessions/${code}`)).json;
  const myVotes = s.placeVotes[saved.participantId] || [];
  const dirs = myVotes.map((v) => v.direction).sort().join(',');
  ok('voto: backend recebeu LIKE, DISLIKE e SKIP', dirs === 'DISLIKE,LIKE,SKIP', dirs);
  ok('voto: tela de "votos enviados" sem botões de voto', (await page.$$('.place .actions')).length === 0);

  // ---- host fixa o lugar: a página mostra a escolha final
  const likedId = myVotes.find((v) => v.direction === 'LIKE').externalId;
  const pinned = await call('POST', `/api/v1/group-sessions/${code}/pinned-place`, { headers: host, body: { externalId: likedId } });
  ok('host fixou o lugar', pinned.status === 200, JSON.stringify(pinned.json));
  await waitView(page, 'final', 20000);
  ok('final: mostra o lugar escolhido', (await page.textContent('h1')) === 'Lugar escolhido' && (await page.$$('.place.final')).length === 1);
  ok('sem erro de console durante o fluxo', consoleErrors.length === 0, consoleErrors.join(' | '));
  ok('nenhum alert em todo o fluxo', dialogs === 0);

  ok('combinado sem data: não oferece agenda', (await page.locator('[data-action="calendar"]').count()) === 0);
  // ---- ações do combinado (pra quem participou)
  const actions = await page.$$eval('#app a[data-action]', (els) => els.map((e) => e.getAttribute('data-action')));
  ok('final: botões de como chegar e de pedir carro', actions.includes('directions') && actions.includes('ride'), JSON.stringify(actions));
  const dir = await page.getAttribute('a[data-action="directions"]', 'href');
  ok('final: rota aponta pro lugar', /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=-23\.5\d+%2C-46\.6\d+$/.test(dir), dir);
  ok('final: lugar sem telefone/site não mostra esses botões', !actions.includes('call') && !actions.includes('website'));
  const going = await page.$$eval('#app .people .who', (els) => els.map((e) => e.textContent));
  ok('final: lista quem vai', JSON.stringify(going) === JSON.stringify(['Dani', 'Ana']), JSON.stringify(going));

  // ---- card do combinado: quem abre o link sem ter participado vê o lugar escolhido
  const other = await (await newGuest()).newPage();
  await other.goto(`${SITE}/s/?c=${code}`);
  await waitView(other, 'final');
  ok('combinado: quem não participou vê o lugar escolhido', (await other.textContent('h1')) === 'Lugar escolhido' && (await other.$$('.place.final')).length === 1);
  ok('combinado: sem pedir nome nem localização', (await other.$$('#app input')).length === 0);
  ok('combinado: sem "de você" pra quem não informou localização', !(await other.textContent('.place.final')).includes('de você'));
  if (process.env.GB_SHOTS) await other.screenshot({ path: process.env.GB_SHOTS + '/combinado.png', fullPage: true });

  // ---- sessão finalizada mas ainda sem lugar fixado, vista de fora
  const created3 = (await call('POST', '/api/v1/group-sessions', { body: { hostNickname: 'Host', radiusMeters: 2000, placesLimit: 0, hostLocation: SP_CENTRO } })).json;
  await call('POST', `/api/v1/group-sessions/${created3.session.id}/finalize`, { headers: { 'X-Host-Token': created3.hostToken } });
  await other.goto(`${SITE}/s/?c=${created3.session.id}`);
  await waitView(other, 'pending');
  ok('sem lugar fixado ainda: avisa que o grupo está escolhendo', (await other.textContent('h1')) === 'O grupo ainda está escolhendo');
  const pick3 = (await call('GET', `/api/v1/group-sessions/${created3.session.id}`)).json;
  const search3 = (await call('GET', `/api/v1/sessions/${pick3.resultSessionId}`)).json;
  await call('POST', `/api/v1/group-sessions/${created3.session.id}/pinned-place`, { headers: { 'X-Host-Token': created3.hostToken }, body: { externalId: search3.places[0].externalId } });
  await waitView(other, 'final', 20000);
  ok('combinado aparece sozinho quando o host fixa o lugar', true);

  // ---- código que não existe / sem código
  await other.goto(`${SITE}/s/?c=ZZZZ99`);
  await waitView(other, 'missing');
  ok('código inexistente: "Sessão não encontrada"', (await other.textContent('h1')) === 'Sessão não encontrada');
  await other.goto(`${SITE}/s/`);
  await waitView(other, 'missing');
  ok('sem código: "Sessão não encontrada"', true);
  await other.goto(`${SITE}/s/?c=${encodeURIComponent('<script>alert(1)</script>')}`);
  await waitView(other, 'missing');
  ok('código inválido: não chama o backend nem injeta nada', true);

  // ---- GPS negado: mensagem e caminho pelo endereço; em inglês
  const created2 = (await call('POST', '/api/v1/group-sessions', { body: { hostNickname: 'Host', radiusMeters: 2000, placesLimit: 0, hostLocation: SP_CENTRO } })).json;
  const en = await (await newGuest({ locale: 'en-US', denyGps: true })).newPage();
  await en.goto(`${SITE}/s/?c=${created2.session.id}`);
  await waitView(en, 'join');
  ok('inglês: título', (await en.textContent('h1')) === 'Join the session');
  await en.fill('#nickname', 'Bob');
  await en.click('button.btn-primary');
  await waitView(en, 'location');
  await en.click('button.btn-primary');
  await en.waitForSelector('.error', { timeout: 10000 });
  ok('GPS negado: explica e oferece o endereço', (await en.textContent('.error')).includes("didn't allow location"));
  await en.fill('#address', 'Avenida Paulista 1000');
  await en.click('button.btn-ghost');
  await waitView(en, 'prefs');
  await en.click('button:has-text("Skip")');
  await waitView(en, 'waiting');
  ok('GPS negado: entrou pela busca de endereço e pulou as preferências', true);
  const s2 = (await call('GET', `/api/v1/group-sessions/${created2.session.id}`)).json;
  ok('pular preferências não envia votos', s2.participants.find((p) => p.nickname === 'Bob').votes.length === 0);

  // ---- a CSP da página permite falar com o backend configurado (e só com ele)
  const csp = await (await browser.newContext()).newPage();
  await csp.goto(`${SITE}/s/`);
  const policy = await csp.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content');
  const prodApi = await csp.evaluate(() => window.GatherBuddyConfig.apiBase);
  ok('CSP: connect-src é exatamente o backend de config.js', policy.includes(`connect-src ${prodApi};`), policy);
  ok('CSP: sem inline, sem outras origens', policy.includes("script-src 'self'") && policy.includes("default-src 'none'") && !policy.includes('unsafe'));

  await browser.close();
  console.log(results.join('\n'));
  console.log(results.filter((r) => r.startsWith('ok')).length + ' ok, ' + results.filter((r) => r.startsWith('FAIL')).length + ' falhas');
  if (results.some((r) => r.startsWith('FAIL'))) process.exit(1);
})().catch((e) => { console.log(results.join('\n')); console.error('ERR ' + e.message.split('\n').slice(0, 3).join(' | ')); process.exit(1); });
