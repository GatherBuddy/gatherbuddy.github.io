// Teste de aceitação: o produto visto por quem usa, do começo ao fim.
//
// Diferente dos outros dois testes de ponta a ponta, aqui os DOIS lados são
// navegadores de verdade (quem cria num Android, quem é convidado num iPhone,
// e um terceiro num computador), e a fonte de lugares é um Google Places
// simulado com cadastro de cenário (tests/google_places_stub.py): a banca que
// se diz bar, o restaurante que fechou, o ponto central longe de tudo.
//
// Cada linha da saída é um critério de aceitação: "ok" ou "FAIL".
//
//   backend em 127.0.0.1:8089 com PLACES_PROVIDER=google,
//   PLACES_GOOGLE_API_KEY=qualquer e -Dplaces.google.endpoint=http://127.0.0.1:8903
//   site em 127.0.0.1:8901  ·  python3 tests/google_places_stub.py
//
//   node tests/acceptance.js [pasta-para-capturas]
const { chromium, devices } = require('playwright');
const fs = require('fs');
const SITE = 'http://127.0.0.1:8901';
const API = 'http://127.0.0.1:8089';
const GOOGLE = 'http://127.0.0.1:8903';
const SHOTS = process.argv[2] || null;
const results = [];
const ok = (id, name, cond, extra) => {
  results.push((cond ? 'ok   ' : 'FAIL ') + id + '  ' + name + (cond || extra === undefined ? '' : '  -> ' + String(extra).slice(0, 300)));
};

async function call(method, path, { body, headers } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(headers || {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}
const googleCalls = async () => (await fetch(GOOGLE + '/_calls')).json();
const googleReset = () => fetch(GOOGLE + '/_reset', { method: 'POST' });

// De onde cada pessoa sai, em cada cenário.
const SE = { latitude: -23.5505, longitude: -46.6333 };          // cidade, lado A
const VILA = { latitude: -23.5874, longitude: -46.6576 };        // cidade, lado B
const CENTRO = { latitude: -23.5690, longitude: -46.6455 };      // no meio dos lugares da cidade
const SITIO_1 = { latitude: -23.40, longitude: -46.90 };         // longe de tudo
const SITIO_2 = { latitude: -23.44, longitude: -46.94 };
const ERMO = { latitude: -22.0, longitude: -47.9 };

(async () => {
  const browser = await chromium.launch();
  const consoleErrors = [];
  const person = async (device, geolocation, extra = {}) => {
    const ctx = await browser.newContext({
      ...device, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', bypassCSP: true,
      geolocation, permissions: ['geolocation', 'clipboard-read', 'clipboard-write'], ...extra,
    });
    await ctx.addInitScript((api) => { window.GatherBuddyConfig = { apiBase: api }; }, API);
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error' && !/status of 404/.test(m.text())) consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));
    return page;
  };
  const waitView = (page, name, timeout = 30000) =>
    page.waitForFunction((v) => document.getElementById('app').getAttribute('data-view') === v, name, { timeout });
  const btn = (page, name) => page.getByRole('button', { name, exact: true });
  let shotNumber = 0;
  const shot = async (page, name) => {
    if (!SHOTS) return;
    fs.mkdirSync(SHOTS, { recursive: true });
    shotNumber += 1;
    await page.screenshot({ path: `${SHOTS}/${String(shotNumber).padStart(2, '0')}-${name}.png`, fullPage: true });
  };
  const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  const placeNames = (page) => page.$$eval('.place h2', (els) => els.map((e) => e.textContent));
  const createAsHost = async (page, name) => {
    await page.goto(SITE + '/s/?new=1');
    await waitView(page, 'create');
    await page.fill('#nickname', name);
    await btn(page, 'Criar sessão').click();
    await waitView(page, 'location');
    await btn(page, 'Usar minha localização').click();
    await waitView(page, 'prefs');
    return new URL(page.url()).searchParams.get('c');
  };

  // =====================================================================
  // A. Jornada completa: sexta à noite, duas pessoas na cidade
  // =====================================================================
  await googleReset();
  const dani = await person(devices['Pixel 7'], SE);
  await dani.goto(SITE + '/');
  await shot(dani, 'home');
  ok('A1', 'página inicial sem rolagem lateral no celular', await noSideScroll(dani));
  await dani.click('#create-session');
  await waitView(dani, 'create');
  await dani.fill('#nickname', 'Dani');
  await shot(dani, 'criar');
  await btn(dani, 'Criar sessão').click();
  await waitView(dani, 'location');
  const code = new URL(dani.url()).searchParams.get('c');
  ok('A1', 'quem cria faz tudo pelo site e recebe um código de sessão', /^[A-Z0-9]{4,10}$/.test(code || ''), dani.url());
  await shot(dani, 'de-onde-voce-sai');
  await btn(dani, 'Usar minha localização').click();
  await waitView(dani, 'prefs');

  // quiz de quem criou: comer e beber, clima tranquilo, até $$$
  await dani.click('[data-category="RESTAURANT"]');
  await dani.click('[data-category="BAR"]');
  await dani.click('[data-pref="vibe:chill"]');
  await dani.click('[data-pref="budget:high"]');
  ok('A3', 'quiz: dá pra marcar mais de uma coisa em "o que fazer"',
    (await dani.locator('[data-category][aria-pressed="true"]').count()) === 2);
  await shot(dani, 'quiz');
  ok('A3', 'quiz sem rolagem lateral no celular', await noSideScroll(dani));
  await btn(dani, 'Enviar').click();
  await waitView(dani, 'waiting');
  await shot(dani, 'lobby-de-quem-criou');
  const invite = 'http://' + (await dani.textContent('#invite-link'));
  ok('A2', 'quem criou vê o link do convite pra mandar ao grupo', invite === `${SITE}/j/?c=${code}`, invite);

  // a convidada abre o link no iPhone e entra pelo navegador
  const bia = await person(devices['iPhone 13'], VILA);
  await bia.goto(invite);
  await shot(bia, 'convite-no-iphone');
  ok('A2', 'convite no iPhone oferece entrar pelo navegador como ação principal',
    (await bia.getAttribute('#join-web', 'class')) === 'btn btn-primary');
  await bia.click('#join-web');
  await waitView(bia, 'join');
  await bia.fill('#nickname', 'Bia');
  await bia.click('button.btn-primary');
  await waitView(bia, 'location');
  await btn(bia, 'Usar minha localização').click();
  await waitView(bia, 'prefs');
  await bia.click('[data-category="RESTAURANT"]');
  await bia.click('[data-category="MUSIC"]');
  await bia.click('[data-pref="vibe:chill"]');
  await btn(bia, 'Enviar').click();
  await waitView(bia, 'waiting');
  await shot(bia, 'espera-da-convidada');
  ok('A2', 'convidada entra, diz de onde sai e responde o quiz sem instalar nada', (await bia.textContent('h1')) === 'Aguardando o grupo');

  // quem criou vê a convidada pronta, sem recarregar
  await dani.waitForFunction(() => document.querySelectorAll('.people li').length === 2, null, { timeout: 15000 });
  ok('A4', 'quem criou vê a convidada chegar sem recarregar a página', (await dani.textContent('.people')).includes('Bia'));
  ok('A4', 'buscar lugares liberado quando todo mundo tem localização', !(await dani.isDisabled('#find-places')));
  await dani.click('#find-places');
  await waitView(dani, 'results');
  await waitView(bia, 'results');
  await shot(dani, 'resultados');
  ok('A4', 'a convidada vai sozinha pra lista de lugares quando a busca termina', true);

  // ---- B. Qualidade da busca (mesma sessão)
  let snap = (await call('GET', `/api/v1/group-sessions/${code}`)).json;
  const search = (await call('GET', `/api/v1/sessions/${snap.resultSessionId}`)).json;
  const names = search.places.map((p) => p.name);
  const calls = await googleCalls();
  ok('B1', 'a lista veio do Google, sem cair no fallback', search.places.length > 0 && search.places.every((p) => p.externalId.startsWith('google/')), JSON.stringify(names));
  ok('B1', 'o Google aceitou o pedido (nenhum 400) e uma chamada bastou na cidade', calls.length === 1 && !calls[0].rejected, JSON.stringify(calls));
  ok('B1', 'pedido por tipo PRINCIPAL e em português', Array.isArray(calls[0].includedPrimaryTypes) && calls[0].includedTypes === null && calls[0].languageCode === 'pt-BR', JSON.stringify(calls[0]));
  ok('B2', 'a banca "Bar do Zezinho" não aparece', !names.includes('Bar do Zezinho'), JSON.stringify(names));
  ok('B3', 'fora: bar com 3 avaliações, restaurante que fechou, fast-food e nota baixa',
    !names.some((n) => ['Boteco Novo', 'Restaurante Que Fechou', 'Burger Rápido', 'Restaurante Nota Baixa'].includes(n)), JSON.stringify(names));
  ok('B4', 'teto de gasto "até $$$": o restaurante $$$$ não aparece', !names.includes('Le Très Cher'), JSON.stringify(names));
  ok('B5', 'clima tranquilo: a balada sai, a sala de concerto fica', !names.includes('Balada Trovão') && names.includes('Sala São Jorge'), JSON.stringify(names));
  const byCategory = (c) => search.places.filter((p) => p.category === c).length;
  ok('B6', 'múltipla escolha: a lista tem comer, beber e música, na proporção dos votos (3, 1, 1)',
    byCategory('RESTAURANT') === 3 && byCategory('BAR') === 1 && byCategory('MUSIC') === 1, JSON.stringify(search.places.map((p) => p.category)));
  ok('B6', 'no bar, o clima desempata: bar de vinhos em vez do pub', names.includes('Empório dos Vinhos') && !names.includes('Pub do Centro'), JSON.stringify(names));
  const metas = await dani.$$eval('.place', (els) => els.map((e) => e.textContent));
  ok('B7', 'card mostra nota com número de avaliações', metas.some((m) => /Nota 4,6 \(1\.840 avaliações\)/.test(m)), metas[0]);
  ok('B7', 'card mostra aberto agora / fechado agora', metas.some((m) => m.includes('Aberto agora')) && metas.some((m) => m.includes('Fechado agora')));
  ok('B7', 'a lista diz quanto anda quem vem de mais longe — uma vez só quando é igual em todos os lugares',
    /quem vem de mais longe anda ~\d+ km/.test(await dani.textContent('#fair-common')) && (await dani.locator('.place .fair').count()) === 0,
    await dani.textContent('#fair-common'));
  ok('B8', 'o primeiro lugar vem marcado como a melhor opção para o grupo',
    (await dani.locator('.place.suggested').count()) === 1 && (await dani.locator('.place').first().locator('.tag').textContent()) === 'Melhor opção para o grupo');
  ok('B7', 'lista sem rolagem lateral no celular', await noSideScroll(dani));

  // ---- votação e fechamento
  const chosen = (await placeNames(dani))[0];
  ok('B8', 'o botão de enviar votos fica à vista sem rolar a lista até o fim', await dani.evaluate(() => {
    const box = document.getElementById('send-votes').getBoundingClientRect();
    return window.scrollY === 0 && box.top >= 0 && box.bottom <= window.innerHeight;
  }));
  await dani.locator('.place').first().getByRole('button', { name: 'Topo', exact: true }).click();
  ok('B8', 'o botão diz quantos lugares foram marcados', (await dani.textContent('#send-votes')) === 'Enviar votos (1)', await dani.textContent('#send-votes'));
  await dani.click('#send-votes');
  await waitView(dani, 'voted');
  ok('A5', 'quem fecha vê, pelo nome, quem ainda falta votar', (await dani.textContent('#pending-votes')).includes('Faltam votar: Bia'), await dani.textContent('#pending-votes'));
  await bia.locator('.place', { has: bia.locator('h2', { hasText: chosen }) }).getByRole('button', { name: 'Topo', exact: true }).click();
  await shot(bia, 'votando');
  await bia.click('#send-votes');
  await waitView(bia, 'voted');
  await dani.waitForFunction(() => /Todo mundo votou/.test(document.getElementById('pending-votes').textContent), null, { timeout: 15000 });
  ok('A5', 'o placar de quem fecha atualiza sozinho quando a convidada vota',
    (await dani.locator('.place .likes').first().textContent()) === '2 pessoas topam' && (await dani.locator('.place h2').first().textContent()) === chosen);
  await dani.fill('#when', '2026-12-11T20:00');
  await shot(dani, 'placar-e-quando');
  await dani.locator('.place').first().locator('[data-action="pin"]').click();
  await waitView(dani, 'final');
  await shot(dani, 'combinado');
  ok('A6', 'quem criou fecha o lugar mais votado, com data e hora', (await dani.locator('.place.final h2').textContent()) === chosen && (await dani.textContent('#app')).includes('20:00'));
  await waitView(bia, 'final', 20000);
  ok('A7', 'a convidada vê o combinado sozinha, com o horário', (await bia.locator('.place.final h2').textContent()) === chosen && (await bia.textContent('#app')).includes('20:00'));
  const calendar = await bia.getAttribute('[data-action="calendar"]', 'href');
  ok('A7', 'combinado oferece "adicionar à agenda" com início e fim certos', (calendar || '').includes('dates=20261211T230000Z/20261212T010000Z'), calendar);
  ok('A7', 'combinado oferece como chegar', (await bia.getAttribute('[data-action="directions"]', 'href')).startsWith('https://www.google.com/maps/dir/'));
  await shot(bia, 'combinado-da-convidada');

  // um terceiro, no computador, abre o link do combinado sem ter participado
  const caio = await person({ viewport: { width: 1280, height: 800 } }, SE);
  await caio.goto(`${SITE}/s/?c=${code}`);
  await waitView(caio, 'final');
  ok('A8', 'quem recebe o link do combinado vê lugar, horário e quem vai, sem participar',
    (await caio.locator('.place.final h2').textContent()) === chosen && (await caio.textContent('#app')).includes('Dani') && (await caio.textContent('#app')).includes('Bia'));
  await shot(caio, 'combinado-no-computador');

  // ---- F. Privacidade (mesma sessão)
  snap = (await call('GET', `/api/v1/group-sessions/${code}`)).json;
  const twoDecimals = (v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-9;
  ok('F1', 'o ponto de cada pessoa sai arredondado (~1 km) pra quem lê a sessão',
    snap.participants.every((p) => twoDecimals(p.location.latitude) && twoDecimals(p.location.longitude)), JSON.stringify(snap.participants.map((p) => p.location)));
  ok('F2', 'a distância do grupo sai em quilômetros inteiros', snap.locationSpread.maxDistanceMeters % 1000 === 0, snap.locationSpread.maxDistanceMeters);
  ok('F3', 'o ponto central sai arredondado', twoDecimals(search.centroid.latitude) && twoDecimals(search.centroid.longitude), JSON.stringify(search.centroid));
  ok('F4', 'nenhum token na leitura pública da sessão', !/token/i.test(JSON.stringify(snap)));

  // =====================================================================
  // C. Meio do caminho no meio do nada: sempre achar
  // =====================================================================
  await googleReset();
  const rita = await person(devices['Pixel 7'], SITIO_1);
  const farCode = await createAsHost(rita, 'Rita');
  await rita.click('[data-category="RESTAURANT"]');
  await rita.click('[data-category="BAR"]');
  await btn(rita, 'Enviar').click();
  await waitView(rita, 'waiting');
  const leo = (await call('POST', `/api/v1/group-sessions/${farCode}/join`, { body: { nickname: 'Léo' } })).json;
  const leoAuth = { 'X-Participant-Token': leo.participantToken };
  const leoAt = (point) => call('POST', `/api/v1/group-sessions/${farCode}/participants/${leo.participantId}/location`, { body: { location: point }, headers: leoAuth });
  // F2: mover o próprio ponto dentro da mesma célula não muda o que a sessão devolve
  const reading1 = (await leoAt({ latitude: -23.4412, longitude: -46.9387 })).json.locationSpread;
  const reading2 = (await leoAt({ latitude: -23.4379, longitude: -46.9421 })).json.locationSpread;
  ok('F2', 'mexer no próprio ponto não serve de régua pra achar o dos outros', JSON.stringify(reading1) === JSON.stringify(reading2), JSON.stringify([reading1, reading2]));
  await leoAt(SITIO_2);
  await rita.waitForFunction(() => { const b = document.getElementById('find-places'); return b && !b.disabled; }, null, { timeout: 15000 });
  await rita.click('#find-places');
  await waitView(rita, 'results', 40000);
  await shot(rita, 'longe-de-tudo');
  const farNames = await placeNames(rita);
  const farCalls = await googleCalls();
  ok('C1', 'ponto central sem nada em 8 km: a lista não vem vazia', farNames.length === 3, JSON.stringify(farNames));
  ok('C1', 'os lugares são os do centrinho mais próximo', ['Churrascaria do Trevo', 'Pizzaria Estação', 'Bar da Praça'].every((n) => farNames.includes(n)), JSON.stringify(farNames));
  const notice = await rita.textContent('.notice');
  ok('C2', 'a tela explica que veio da região com opções mais próxima, com a distância', /região com opções mais próxima, a 1[12],\d km/.test(notice), notice);
  ok('C3', 'lugares de outra cidade (a 32 km) não entram', !farNames.some((n) => ['Cantina da Nona', 'Sushi Liberdade', 'Empório dos Vinhos'].includes(n)), JSON.stringify(farNames));
  ok('C4', 'o lugar ruim do centrinho fica de fora', !farNames.includes('Lanchonete Ruim'), JSON.stringify(farNames));
  ok('C2', 'longe de tudo, cada lugar diz quanto anda quem vem de mais longe (os valores diferem)',
    (await rita.locator('.place .fair').count()) === 3 && (await rita.locator('#fair-common').count()) === 0);
  ok('C5', 'quatro chamadas ao Google, nenhuma recusada (teto: seis)', farCalls.length === 4 && farCalls.every((c) => !c.rejected), JSON.stringify(farCalls.map((c) => c.rejected || `${c.rank}@${c.radius}`)));
  ok('C5', 'uma das chamadas pede os mais próximos em 50 km', farCalls.some((c) => c.rank === 'DISTANCE' && c.radius === 50000));

  // =====================================================================
  // D. Todo mundo pulou o quiz: comer e beber
  // =====================================================================
  await googleReset();
  const solo = await person(devices['Pixel 7'], CENTRO);
  const soloCode = await createAsHost(solo, 'Sol');
  await btn(solo, 'Pular').click();
  await waitView(solo, 'waiting');
  await solo.click('#find-places');
  await waitView(solo, 'results');
  const soloSnap = (await call('GET', `/api/v1/group-sessions/${soloCode}`)).json;
  const soloSearch = (await call('GET', `/api/v1/sessions/${soloSnap.resultSessionId}`)).json;
  const soloNames = soloSearch.places.map((p) => p.name);
  ok('D1', 'quiz pulado: só restaurante, bar e café', soloSearch.places.length === 5 && soloSearch.places.every((p) => ['RESTAURANT', 'BAR', 'CAFE'].includes(p.category)), JSON.stringify(soloSearch.places.map((p) => p.category)));
  ok('D2', 'quiz pulado: nada de sala de concerto ou balada; a banca continua fora', !soloNames.some((n) => ['Sala São Jorge', 'Balada Trovão', 'Bar do Zezinho'].includes(n)), JSON.stringify(soloNames));
  ok('D3', 'sozinho, a lista não inventa "quem vem de mais longe"', (await solo.locator('.place .fair').count()) === 0 && (await solo.locator('#fair-common').count()) === 0);

  // =====================================================================
  // E. Só existe um lugar, e é ruim: melhor ele que nada
  // =====================================================================
  await googleReset();
  const lost = (await call('POST', '/api/v1/group-sessions', { body: { hostNickname: 'Nilo', radiusMeters: 2000, suggestedCategories: [], placesLimit: 5, hostLocation: ERMO } })).json;
  const lostFinal = await call('POST', `/api/v1/group-sessions/${lost.session.id}/finalize`, { headers: { 'X-Host-Token': lost.hostToken } });
  const lostPlaces = lostFinal.json.searchSession.places.map((p) => p.name);
  ok('E1', 'só há um lugar em 50 km e ele é ruim: a lista traz ele, não fica vazia', lostFinal.status === 200 && lostPlaces.length === 1 && lostPlaces[0] === 'Bar do Fim do Mundo', JSON.stringify(lostPlaces));
  ok('E2', 'mesmo no pior caso, no máximo seis chamadas ao Google', (await googleCalls()).length <= 6, (await googleCalls()).length);

  ok('G1', 'nenhum erro de console em nenhuma tela, em nenhum dos navegadores', consoleErrors.length === 0, consoleErrors[0]);

  await browser.close();
  console.log(results.join('\n'));
  const failed = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`${results.length - failed} ok, ${failed} falhas`);
  if (failed) process.exit(1);
})().catch((e) => { console.log(results.join('\n')); console.error('ERR ' + e.message.split('\n')[0]); process.exit(1); });
