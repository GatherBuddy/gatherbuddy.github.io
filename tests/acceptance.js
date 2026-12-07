// Teste de aceitação: o produto visto por quem usa, do começo ao fim.
//
// Diferente dos outros dois testes de ponta a ponta, aqui os DOIS lados são
// navegadores de verdade (quem cria num Android, quem é convidado num iPhone,
// e um terceiro num computador), e a fonte de lugares é um Google Places
// simulado com cadastro de cenário (tests/google_places_stub.py): a banca que
// se diz bar, o restaurante que fechou, o bistrô que só abre no almoço, o
// ponto central longe de tudo.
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
    await btn(page, 'Criar encontro').click();
    await waitView(page, 'location');
    await btn(page, 'Usar minha localização').click();
    await waitView(page, 'prefs');
    return new URL(page.url()).searchParams.get('c');
  };
  const seeAll = async (page) => { await page.click('#see-others'); await page.waitForSelector('#send-votes'); };
  const goingLabel = (page, text, timeout = 10000) =>
    page.waitForFunction((t) => (document.querySelector('#going .label') || {}).textContent === t, text, { timeout });
  const stamp = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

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
  // quando: sexta que vem, às 20h
  const fridayLocal = await dani.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() + (((5 - d.getDay() + 7) % 7) || 7));
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T20:00`;
  });
  const fridayMs = await dani.evaluate((v) => new Date(v).getTime(), fridayLocal);
  await dani.click('[data-planned="custom"]');
  await dani.fill('#planned', fridayLocal);
  await shot(dani, 'criar');
  ok('Q1', 'criar pergunta "quando?" sem obrigar, e a tela cabe no celular sem rolagem lateral',
    (await dani.locator('[data-planned]').count()) === 3 && await noSideScroll(dani));
  await btn(dani, 'Criar encontro').click();
  await waitView(dani, 'location');
  const code = new URL(dani.url()).searchParams.get('c');
  ok('A1', 'quem cria faz tudo pelo site e recebe um código de encontro', /^[A-Z0-9]{4,10}$/.test(code || ''), dani.url());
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
  ok('Q2', 'a espera lembra para quando é o encontro', /Encontro para sexta-feira, .* 20:00\./.test(await dani.textContent('#planned-for')), await dani.textContent('#planned-for'));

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
  ok('Q2', 'a convidada também vê para quando é', /sexta-feira/.test(await bia.textContent('#planned-for')));

  // quem criou vê a convidada pronta, sem recarregar
  await dani.waitForFunction(() => document.querySelectorAll('.people li').length === 2, null, { timeout: 15000 });
  ok('A4', 'quem criou vê a convidada chegar sem recarregar a página', (await dani.textContent('.people')).includes('Bia'));
  ok('A4', 'buscar lugares liberado quando todo mundo tem localização', !(await dani.isDisabled('#find-places')));
  await dani.click('#find-places');
  await waitView(dani, 'results');
  await waitView(bia, 'results');
  await shot(dani, 'sugestao');
  ok('A4', 'a convidada vai sozinha pros lugares quando a busca termina', true);

  // ---- B. Qualidade da busca (mesmo encontro)
  let snap = (await call('GET', `/api/v1/group-sessions/${code}`)).json;
  const beforePin = snap;
  const search = (await call('GET', `/api/v1/sessions/${snap.resultSessionId}`)).json;
  const names = search.places.map((p) => p.name);
  const calls = await googleCalls();

  // ---- S. Primeiro uma sugestão, depois a lista
  const reason = await dani.textContent('.place .meta.reason');
  ok('S1', 'a busca termina numa sugestão só: o melhor lugar da lista, com o motivo',
    (await dani.textContent('h1')) === 'Sugestão para o grupo' && (await dani.locator('.place').count()) === 1 &&
    (await dani.textContent('.place h2')) === names[0] && reason.startsWith('Por quê: '), reason);
  ok('S1', 'o motivo é algo que dá pra conferir: a nota e que abre no horário', /nota .*4,\d/.test(reason) && reason.includes('abre no horário do encontro'), reason);
  ok('S1', '"Topo essa" e "Ver outras opções (4)" aparecem sem rolar a tela', (await dani.textContent('#see-others')) === 'Ver outras opções (4)' &&
    await dani.evaluate(() => document.getElementById('see-others').getBoundingClientRect().bottom <= window.innerHeight));
  await seeAll(dani);
  await shot(dani, 'resultados');
  ok('S3', 'a lista inteira fica a um toque da sugestão', (await dani.locator('.place').count()) === names.length);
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
  // ---- Q. O "quando" entra na busca
  const extraOf = (n) => (search.places.find((p) => p.name === n) || {}).extra || {};
  ok('Q3', 'encontro às 20h: o bistrô que só abre no almoço fica de fora; entra o que abre à noite, mesmo com nota menor',
    !names.includes('Bistrô Jardim') && names.includes('Parrilla Sul'), JSON.stringify(names));
  ok('Q3', 'o bar que fecha depois da meia-noite conta como aberto', extraOf('Empório dos Vinhos').openAtMeetup === 'true', JSON.stringify(extraOf('Empório dos Vinhos')));
  ok('Q4', 'lugar sem horário cadastrado não é descartado nem marcado', names.includes('Sala São Jorge') && extraOf('Sala São Jorge').openAtMeetup === undefined);
  ok('Q4', 'o filtro de horário não custou chamada extra ao Google', calls.length === 1);

  const lines = await dani.$$eval('.place', (els) => els.map((e) => ({
    name: e.querySelector('h2').textContent, what: e.querySelector('.meta.what').textContent,
    where: (e.querySelector('.meta.where') || {}).textContent || '',
  })));
  const line = (n) => lines.find((l) => l.name === n) || { what: '', where: '' };
  ok('B7', 'card em duas linhas: o que é, nota, avaliações e preço', line('Cantina da Nona').what === 'Restaurante · ★ 4,6 (1.840) · $$', line('Cantina da Nona').what);
  ok('B7', 'segunda linha: distância de mim e se abre no horário do encontro', / de você · Aberto no horário$/.test(line('Cantina da Nona').where), line('Cantina da Nona').where);
  ok('B7', 'encontro marcado para outro dia não diz "aberto agora"; sem horário cadastrado, não diz nada',
    lines.every((l) => !/agora/.test(l.where)) && !/horário/.test(line('Sala São Jorge').where), JSON.stringify(lines.map((l) => l.where)));
  ok('B7', 'endereço e mapa ficam em "Detalhes", fechado até tocar',
    (await dani.locator('.place details.more').count()) === names.length && !(await dani.locator('.place details.more a').first().isVisible()));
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
  ok('Q5', 'a data dita ao criar já vem preenchida na hora de fechar', (await dani.inputValue('#when')) === fridayLocal, await dani.inputValue('#when'));
  // a convidada aceita a sugestão com um toque
  await shot(bia, 'sugestao-no-iphone');
  ok('S2', 'a convidada vê a mesma sugestão', (await bia.textContent('.place.suggested h2')) === chosen && await noSideScroll(bia));
  await bia.click('#accept-suggestion');
  await waitView(bia, 'voted');
  snap = (await call('GET', `/api/v1/group-sessions/${code}`)).json;
  const biaId = snap.participants.find((p) => p.nickname === 'Bia').id;
  const biaVotes = snap.placeVotes[biaId] || [];
  ok('S2', '"Topo essa": um toque vota no sugerido, sem voto contra os outros',
    biaVotes.filter((v) => v.direction === 'LIKE').length === 1 && biaVotes.every((v) => v.direction === 'LIKE' || v.direction === 'SKIP') &&
    biaVotes.find((v) => v.direction === 'LIKE').externalId === search.places[0].externalId, JSON.stringify(biaVotes));
  await dani.waitForFunction(() => /Todo mundo votou/.test(document.getElementById('pending-votes').textContent), null, { timeout: 15000 });
  ok('A5', 'o placar de quem fecha atualiza sozinho quando a convidada vota',
    (await dani.locator('.place .likes').first().textContent()) === '2 pessoas topam' && (await dani.locator('.place h2').first().textContent()) === chosen);
  await shot(dani, 'placar-e-quando');
  await dani.locator('.place').first().locator('[data-action="pin"]').click();
  await waitView(dani, 'final');
  await shot(dani, 'combinado');
  ok('A6', 'quem criou fecha o lugar mais votado, com data e hora, sem digitar a data de novo', (await dani.locator('.place.final h2').textContent()) === chosen && (await dani.textContent('#app')).includes('20:00'));
  await waitView(bia, 'final', 20000);
  ok('A7', 'a convidada vê o combinado sozinha, com o horário', (await bia.locator('.place.final h2').textContent()) === chosen && (await bia.textContent('#app')).includes('20:00'));
  const calendar = await bia.getAttribute('[data-action="calendar"]', 'href');
  ok('A7', 'combinado oferece "adicionar à agenda" com início e fim certos', (calendar || '').includes(`dates=${stamp(fridayMs)}/${stamp(fridayMs + 2 * 3600 * 1000)}`), calendar);
  ok('A7', 'combinado oferece como chegar', (await bia.getAttribute('[data-action="directions"]', 'href')).startsWith('https://www.google.com/maps/dir/'));
  ok('A7', 'no combinado o endereço fica à vista, sem "Detalhes"', (await bia.locator('.place.final details').count()) === 0 && await bia.locator('.place.final .address').isVisible());

  // ---- P. Presença: "vou" com um toque, inclusive de quem só recebeu o link
  ok('P1', 'ninguém está confirmado só por ter votado', (await bia.textContent('#going .label')) === 'Quem vai (0)' && (await bia.textContent('#no-answer')) === 'Sem resposta: Dani, Bia.');
  await bia.click('[data-rsvp="yes"]');
  await goingLabel(bia, 'Quem vai (1)');
  ok('P1', 'participante confirma com um toque, sem digitar nada', (await bia.locator('#rsvp-name').count()) === 0 && (await bia.getAttribute('[data-rsvp="yes"]', 'aria-pressed')) === 'true');
  await shot(bia, 'combinado-da-convidada');

  // um terceiro, no computador, abre o link do combinado sem ter participado
  const caio = await person({ viewport: { width: 1280, height: 800 } }, SE);
  await caio.goto(`${SITE}/s/?c=${code}`);
  await waitView(caio, 'final');
  ok('A8', 'quem recebe o link do combinado vê lugar, horário e quem já confirmou, sem participar',
    (await caio.locator('.place.final h2').textContent()) === chosen && (await caio.textContent('#app')).includes('20:00') &&
    JSON.stringify(await caio.$$eval('#going .people .who', (els) => els.map((e) => e.textContent))) === JSON.stringify(['Bia']));
  await caio.fill('#rsvp-name', 'Caio');
  await caio.click('[data-rsvp="yes"]');
  await goingLabel(caio, 'Quem vai (2)');
  ok('P2', 'quem só recebeu o link confirma presença com nome e um toque, sem informar localização',
    JSON.stringify(await caio.$$eval('#going .people .who', (els) => els.map((e) => e.textContent))) === JSON.stringify(['Bia', 'Caio']) &&
    (await caio.locator('#going .remove').count()) === 0);
  await shot(caio, 'combinado-no-computador');
  await goingLabel(dani, 'Quem vai (2)', 30000);
  ok('P3', 'o combinado de quem criou atualiza sozinho, e só ela pode tirar da lista o nome de um visitante',
    (await dani.locator('#going .remove').count()) === 1 && (await dani.getAttribute('#going .remove', 'aria-label')) === 'Tirar Caio da lista');
  await dani.click('[data-rsvp="no"]');
  await goingLabel(dani, 'Quem vai (2)');
  await dani.waitForSelector('#not-going');
  ok('P4', '"não vou" também fica registrado, à parte', (await dani.textContent('#not-going')) === 'Não vão: Dani.' && (await dani.locator('#no-answer').count()) === 0);
  await shot(dani, 'combinado-com-presenca');

  // ---- F. Privacidade (mesmo encontro)
  snap = (await call('GET', `/api/v1/group-sessions/${code}`)).json;
  const twoDecimals = (v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-9;
  ok('F1', 'antes de fechar, o ponto de cada pessoa sai arredondado (~1 km) pra quem lê o encontro',
    beforePin.participants.every((p) => twoDecimals(p.location.latitude) && twoDecimals(p.location.longitude)), JSON.stringify(beforePin.participants.map((p) => p.location)));
  ok('F2', 'a distância do grupo sai em quilômetros inteiros', beforePin.locationSpread.maxDistanceMeters % 1000 === 0, beforePin.locationSpread.maxDistanceMeters);
  ok('F3', 'o ponto central sai arredondado', twoDecimals(search.centroid.latitude) && twoDecimals(search.centroid.longitude), JSON.stringify(search.centroid));
  ok('F4', 'nenhum token na leitura pública do encontro, nem com a lista de presença', snap.rsvps.length === 3 && !/token/i.test(JSON.stringify(snap)));
  ok('F5', 'fechado o lugar, o servidor apaga a localização de todo mundo', snap.participants.every((p) => p.location === null), JSON.stringify(snap.participants.map((p) => p.location)));
  ok('F5', 'o combinado fica guardado até 12 h depois da data marcada, e não mais',
    Date.parse(snap.scheduledFor) === fridayMs && Date.parse(snap.expiresAt) === fridayMs + 12 * 3600 * 1000, JSON.stringify([snap.scheduledFor, snap.expiresAt]));
  ok('F5', 'mesmo sem a localização no servidor, cada um continua vendo a distância "de você"', / de você/.test(await bia.textContent('.place.final .meta.where')));

  // ---- R. Marcar de novo com o mesmo grupo
  await bia.click('#again');
  await waitView(bia, 'create');
  await shot(bia, 'marcar-de-novo');
  ok('R1', 'quem participou marca o próximo: a tela só pergunta quando', (await bia.textContent('h1')) === 'Marcar de novo' && (await bia.locator('#nickname').count()) === 0);
  await bia.click('[data-planned="tonight"]');
  await bia.click('#create-next');
  await waitView(bia, 'location');
  const nextCode = new URL(bia.url()).searchParams.get('c');
  const next = (await call('GET', `/api/v1/group-sessions/${nextCode}`)).json;
  ok('R1', 'nasce um encontro novo, com o mesmo raio, e quem marcou vira quem cria',
    nextCode !== code && next.status === 'OPEN' && next.radiusMeters === beforePin.radiusMeters && next.participants.map((p) => p.nickname).join() === 'Bia' && !!next.plannedFor,
    JSON.stringify([next.status, next.radiusMeters, next.participants.map((p) => p.nickname), next.plannedFor]));
  await dani.waitForSelector('#next-meetup', { timeout: 30000 });
  await shot(dani, 'combinado-aponta-pro-proximo');
  ok('R2', 'o combinado antigo passa a apontar para o próximo encontro, sem recarregar', (await dani.getAttribute('[data-action="next"]', 'href')) === `/s/?c=${nextCode}`);
  ok('R2', 'com o próximo já marcado, o botão de marcar de novo some', (await dani.locator('#again').count()) === 0);
  await dani.click('[data-action="next"]');
  await waitView(dani, 'join');
  ok('R3', 'um toque leva para o novo encontro, com o nome de antes já preenchido', new URL(dani.url()).searchParams.get('c') === nextCode && (await dani.inputValue('#nickname')) === 'Dani');
  await dani.click('button.btn-primary');
  await waitView(dani, 'location');
  ok('R3', 'entrar no novo encontro pede só o ponto de partida', (await dani.textContent('h1')) === 'De onde você vai sair?');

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
  // F2: mover o próprio ponto dentro da mesma célula não muda o que o encontro devolve
  const reading1 = (await leoAt({ latitude: -23.4412, longitude: -46.9387 })).json.locationSpread;
  const reading2 = (await leoAt({ latitude: -23.4379, longitude: -46.9421 })).json.locationSpread;
  ok('F2', 'mexer no próprio ponto não serve de régua pra achar o dos outros', JSON.stringify(reading1) === JSON.stringify(reading2), JSON.stringify([reading1, reading2]));
  await leoAt(SITIO_2);
  await rita.waitForFunction(() => { const b = document.getElementById('find-places'); return b && !b.disabled; }, null, { timeout: 15000 });
  await rita.click('#find-places');
  await waitView(rita, 'results', 40000);
  const notice = await rita.textContent('.notice');
  await seeAll(rita);
  await shot(rita, 'longe-de-tudo');
  const farNames = await placeNames(rita);
  const farCalls = await googleCalls();
  ok('C1', 'ponto central sem nada em 8 km: a lista não vem vazia', farNames.length === 3, JSON.stringify(farNames));
  ok('C1', 'os lugares são os do centrinho mais próximo', ['Churrascaria do Trevo', 'Pizzaria Estação', 'Bar da Praça'].every((n) => farNames.includes(n)), JSON.stringify(farNames));
  ok('C2', 'já na sugestão, a tela explica que veio da região com opções mais próxima, com a distância', /região com opções mais próxima, a 1[12],\d km/.test(notice), notice);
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
  await seeAll(solo);
  const soloSnap = (await call('GET', `/api/v1/group-sessions/${soloCode}`)).json;
  const soloSearch = (await call('GET', `/api/v1/sessions/${soloSnap.resultSessionId}`)).json;
  const soloNames = soloSearch.places.map((p) => p.name);
  ok('D1', 'quiz pulado: só restaurante, bar e café', soloSearch.places.length === 5 && soloSearch.places.every((p) => ['RESTAURANT', 'BAR', 'CAFE'].includes(p.category)), JSON.stringify(soloSearch.places.map((p) => p.category)));
  ok('D2', 'quiz pulado: nada de sala de concerto ou balada; a banca continua fora', !soloNames.some((n) => ['Sala São Jorge', 'Balada Trovão', 'Bar do Zezinho'].includes(n)), JSON.stringify(soloNames));
  ok('D3', 'sozinho, a lista não inventa "quem vem de mais longe"', (await solo.locator('.place .fair').count()) === 0 && (await solo.locator('#fair-common').count()) === 0);
  const soloWhere = await solo.$$eval('.place', (els) => els.map((e) => e.querySelector('h2').textContent + ': ' + ((e.querySelector('.meta.where') || {}).textContent || '')));
  const closedNow = soloSearch.places.filter((p) => p.extra.openNow === 'false').map((p) => p.name);
  ok('D4', 'sem data marcada, o card diz aberto agora / fechado agora', soloWhere.some((w) => w.endsWith('Aberto agora')) &&
    closedNow.every((n) => soloWhere.some((w) => w.startsWith(n + ': ') && w.endsWith('Fechado agora'))) &&
    soloSearch.places.every((p) => p.extra.openAtMeetup === undefined), JSON.stringify(soloWhere));

  // =====================================================================
  // E. Só existe um lugar, e é ruim: melhor ele que nada
  // =====================================================================
  await googleReset();
  const lost = (await call('POST', '/api/v1/group-sessions', { body: { hostNickname: 'Nilo', radiusMeters: 2000, suggestedCategories: [], placesLimit: 5, hostLocation: ERMO } })).json;
  const lostFinal = await call('POST', `/api/v1/group-sessions/${lost.session.id}/finalize`, { headers: { 'X-Host-Token': lost.hostToken } });
  const lostPlaces = lostFinal.json.searchSession.places.map((p) => p.name);
  ok('E1', 'só há um lugar em 50 km e ele é ruim: a lista traz ele, não fica vazia', lostFinal.status === 200 && lostPlaces.length === 1 && lostPlaces[0] === 'Bar do Fim do Mundo', JSON.stringify(lostPlaces));
  ok('E2', 'mesmo no pior caso, no máximo seis chamadas ao Google', (await googleCalls()).length <= 6, (await googleCalls()).length);

  // o mesmo lugar, agora com data: segunda ao meio-dia, e ele só abre de quinta a domingo à noite
  await googleReset();
  const monday = new Date();
  do { monday.setUTCDate(monday.getUTCDate() + 1); } while (monday.getUTCDay() !== 1);
  monday.setUTCHours(15, 0, 0, 0); // 12h em São Paulo
  const shut = (await call('POST', '/api/v1/group-sessions', { body: {
    hostNickname: 'Nilo', radiusMeters: 2000, suggestedCategories: [], placesLimit: 5, hostLocation: ERMO,
    plannedFor: monday.toISOString(), plannedUtcOffsetMinutes: -180,
  } })).json;
  const shutFinal = await call('POST', `/api/v1/group-sessions/${shut.session.id}/finalize`, { headers: { 'X-Host-Token': shut.hostToken } });
  const shutPlaces = shutFinal.json.searchSession.places;
  ok('Q6', 'se o único lugar em 50 km está fechado no horário, a lista traz ele assim mesmo, avisando que está fechado',
    shutFinal.status === 200 && shutPlaces.length === 1 && shutPlaces[0].name === 'Bar do Fim do Mundo' && shutPlaces[0].extra.openAtMeetup === 'false',
    JSON.stringify(shutPlaces.map((p) => [p.name, p.extra.openAtMeetup])));
  ok('Q6', 'procurar lugar aberto não estoura o teto de chamadas ao Google', (await googleCalls()).length <= 6, (await googleCalls()).length);
  const past = await call('POST', '/api/v1/group-sessions', { body: { hostNickname: 'Nilo', radiusMeters: 2000, suggestedCategories: [], placesLimit: 5, hostLocation: ERMO,
    plannedFor: new Date(Date.now() + 61 * 86400000).toISOString(), plannedUtcOffsetMinutes: -180 } });
  ok('Q7', 'data a mais de 60 dias é recusada com erro claro, em vez de aceita e ignorada', past.status === 400, past.status);

  // o app Android fecha o lugar sem mandar data: vale a que foi dita em "quando?"
  const appPin = await call('POST', `/api/v1/group-sessions/${shut.session.id}/pinned-place`, {
    headers: { 'X-Host-Token': shut.hostToken }, body: { externalId: shutPlaces[0].externalId } });
  const mondayMs = monday.getTime();
  ok('Q8', 'fechar o lugar sem informar data (como o app faz) usa a data dita em "quando?": o combinado tem data e dura até 12 h depois dela',
    appPin.status === 200 && Date.parse(appPin.json.scheduledFor) === mondayMs && Date.parse(appPin.json.expiresAt) === mondayMs + 12 * 3600 * 1000,
    JSON.stringify([appPin.status, appPin.json.scheduledFor, appPin.json.expiresAt]));

  ok('G1', 'nenhum erro de console em nenhuma tela, em nenhum dos navegadores', consoleErrors.length === 0, consoleErrors[0]);

  await browser.close();
  console.log(results.join('\n'));
  const failed = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`${results.length - failed} ok, ${failed} falhas`);
  if (failed) process.exit(1);
})().catch((e) => { console.log(results.join('\n')); console.error('ERR ' + e.message.split('\n')[0]); process.exit(1); });
