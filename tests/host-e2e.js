// Ponta a ponta de quem CRIA o encontro pelo navegador, contra o backend de verdade.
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
  ok('home: botão de criar encontro', (await page.getAttribute('#create-session', 'href')) === '/s/?new=1');
  await page.click('#create-session');
  await waitView(page, 'create');
  ok('criar: título', (await page.textContent('h1')) === 'Criar um encontro');
  ok('criar: 2 km vem marcado', (await page.getAttribute('[data-radius="2000"]', 'aria-pressed')) === 'true');

  await btn(page, 'Criar encontro').click();
  ok('criar: sem nome não envia', (await view(page)) === 'create');

  await page.fill('#nickname', 'Dani');
  await page.click('[data-radius="5000"]');
  ok('criar: trocar o raio não apaga o nome', (await page.inputValue('#nickname')) === 'Dani');
  ok('criar: só um raio marcado', (await page.locator('[data-radius][aria-pressed="true"]').count()) === 1);

  // ---- "quando?": opcional, uma resposta só
  ok('quando: três opções, nenhuma marcada, campo de data escondido', (await page.locator('[data-planned]').count()) === 3 &&
    (await page.locator('[data-planned][aria-pressed="true"]').count()) === 0 && !(await page.locator('#planned').isVisible()));
  ok('quando: às 13h de São Paulo a segunda opção é "Hoje à noite"', ['Hoje à noite', 'Amanhã à noite'].includes(await page.textContent('[data-planned="tonight"]')));
  await page.click('[data-planned="now"]');
  await page.click('[data-planned="custom"]');
  ok('quando: marcar outra troca a resposta e mostra o campo de data', (await page.locator('[data-planned][aria-pressed="true"]').count()) === 1 &&
    (await page.getAttribute('[data-planned="custom"]', 'aria-pressed')) === 'true' && await page.locator('#planned').isVisible());
  const plannedLocal = await page.evaluate(() => {
    const d = new Date(Date.now() + 3 * 86400000);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T20:00`;
  });
  const plannedIso = await page.evaluate((v) => new Date(v).toISOString(), plannedLocal);
  await page.fill('#planned', plannedLocal);
  ok('quando: mexer na data não apaga o nome', (await page.inputValue('#nickname')) === 'Dani');
  if (process.env.GB_SHOTS) await page.screenshot({ path: process.env.GB_SHOTS + '/criar.png', fullPage: true });
  await btn(page, 'Criar encontro').click();
  await waitView(page, 'location');

  const url = new URL(page.url());
  const code = url.searchParams.get('c');
  ok('criar: a URL vira a do encontro', /^[A-Z0-9]{4,10}$/.test(code || '') && !url.searchParams.has('new'), page.url());
  let snap = (await call('GET', `/api/v1/group-sessions/${code}`)).json;
  ok('criar: encontro no servidor com o raio escolhido', snap.radiusMeters === 5000 && snap.placesLimit === 5 && snap.participants.length === 1 && snap.participants[0].nickname === 'Dani', JSON.stringify(snap));
  ok('quando: data e fuso de quem marcou chegaram no servidor (20h de São Paulo, UTC-3)',
    Date.parse(snap.plannedFor) === Date.parse(plannedIso) && snap.plannedUtcOffsetMinutes === -180, JSON.stringify([snap.plannedFor, snap.plannedUtcOffsetMinutes]));

  // ---- o host também diz de onde sai
  await btn(page, 'Usar minha localização').click();
  await waitView(page, 'prefs');
  await btn(page, 'Pular').click();
  await waitView(page, 'waiting');
  ok('espera: título de quem criou', (await page.textContent('h1')) === 'Chame o grupo');
  const plannedNote = await page.textContent('#planned-for');
  ok('espera: lembra para quando é o encontro', plannedNote.startsWith('Encontro para ') && plannedNote.includes('20:00'), plannedNote);
  ok('espera: link do convite', (await page.textContent('#invite-link')) === `127.0.0.1:8901/j/?c=${code}`, await page.textContent('#invite-link'));
  ok('espera: sozinho e localizado, já dá pra buscar', !(await page.isDisabled('#find-places')));

  await btn(page, 'Copiar link').click();
  await btn(page, 'Link copiado').waitFor({ timeout: 5000 });
  ok('espera: copiar link põe o convite na área de transferência', (await page.evaluate(() => navigator.clipboard.readText())) === `${SITE}/j/?c=${code}`);

  // ---- recarregar não perde o papel de host nem cria outro encontro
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
  ok('sugestão: quem criou também vê primeiro uma sugestão só', (await page.textContent('h1')) === 'Sugestão para o grupo' && (await page.locator('.place').count()) === 1);
  ok('sugestão: encontro marcado para daqui a dias não diz "aberto agora"', !/agora/.test(await page.textContent('.place')));
  await page.click('#see-others');
  await page.waitForSelector('#send-votes');
  ok('resultados: 3 lugares', (await page.locator('.place').count()) === 3);
  ok('resultados: texto de quem fecha', (await page.textContent('#app p')).includes('é você quem fecha'));
  ok('resultados: distância "de você"', /de você/.test(await page.locator('.place .meta.where').first().textContent()));
  const names = await page.locator('.place h2').allTextContents();
  const picked = names[1];

  await page.locator('.place').nth(1).getByRole('button', { name: 'Topo', exact: true }).click();
  await page.click('#send-votes');
  await waitView(page, 'voted');
  ok('placar: título', (await page.textContent('h1')) === 'Feche o lugar');
  ok('placar: diz quem falta votar, pelo nome', (await page.textContent('#pending-votes')).includes('Faltam votar: Bia'), await page.textContent('#pending-votes'));
  ok('placar: diz quanto anda quem vem de mais longe (por lugar, ou uma vez só se for igual em todos)',
    (await page.locator('.place .fair').count()) === 3 || /quem vem de mais longe anda ~\d+ km|menos de 1 km/.test(await page.textContent('#fair-common')));

  // quando: a data dita na criação já vem preenchida; o host pode trocar
  ok('quando: o campo de fechar já vem com a data dita ao criar', (await page.inputValue('#when')) === plannedLocal, await page.inputValue('#when'));
  // o campo guarda o valor mesmo com a página se atualizando sozinha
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
  ok('combinado: o servidor apagou a localização de todo mundo e guarda o combinado até 12 h depois da data',
    snap.participants.every((p) => p.location === null) && snap.expiresAt === '2027-01-01T11:00:00Z', JSON.stringify([snap.participants.map((p) => p.location), snap.expiresAt]));
  ok('combinado: "de você" continua para quem criou', /de você/.test(await page.textContent('.place.final .meta.where')));
  if (process.env.GB_SHOTS) await page.screenshot({ path: process.env.GB_SHOTS + '/combinado-host.png', fullPage: true });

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

  // ---- presença: quem criou responde, um visitante confirma e o host pode tirá-lo da lista
  await page.click('[data-rsvp="yes"]');
  await page.waitForFunction(() => document.querySelector('#going .label').textContent === 'Quem vai (1)', null, { timeout: 10000 });
  ok('vou: quem criou confirma com um toque', (await page.textContent('#no-answer')) === 'Sem resposta: Bia.');
  await other.fill('#rsvp-name', 'Caio');
  await other.click('[data-rsvp="yes"]');
  await other.waitForFunction(() => document.querySelector('#going .label').textContent === 'Quem vai (2)', null, { timeout: 10000 });
  ok('vou: visitante não vê botão de tirar ninguém', (await other.locator('#going .remove').count()) === 0);
  // o combinado também se atualiza sozinho, num ritmo mais lento (20 s)
  await page.waitForFunction(() => document.querySelector('#going .label').textContent === 'Quem vai (2)', null, { timeout: 30000 });
  ok('vou: o combinado de quem criou atualiza sozinho e só o visitante tem botão de tirar',
    (await page.locator('#going .remove').count()) === 1 && (await page.getAttribute('#going .remove', 'aria-label')) === 'Tirar Caio da lista');
  await page.click('#going .remove');
  await page.waitForFunction(() => document.querySelector('#going .label').textContent === 'Quem vai (1)', null, { timeout: 10000 });
  snap = (await call('GET', `/api/v1/group-sessions/${code}`)).json;
  ok('vou: quem criou tirou o visitante da lista', snap.rsvps.length === 1 && snap.rsvps[0].nickname === 'Dani', JSON.stringify(snap.rsvps));
  ok('segurança: tirar alguém da lista sem token de host é recusado',
    (await call('DELETE', `/api/v1/group-sessions/${code}/rsvps/${snap.rsvps[0].id}`, { headers: { 'X-Host-Token': 'nao-sou-o-host' } })).status === 403);
  await otherCtx.close();

  // ---- marcar de novo com o mesmo grupo, já dizendo quando
  await page.click('#again');
  await waitView(page, 'create');
  await page.click('[data-planned="tonight"]');
  if (process.env.GB_SHOTS) await page.screenshot({ path: process.env.GB_SHOTS + '/marcar-de-novo.png', fullPage: true });
  await page.click('#create-next');
  await waitView(page, 'location');
  const nextCode = new URL(page.url()).searchParams.get('c');
  const next = (await call('GET', `/api/v1/group-sessions/${nextCode}`)).json;
  const tonight = await page.evaluate(() => { const d = new Date(); d.setHours(20, 0, 0, 0); if (new Date().getHours() >= 19) d.setDate(d.getDate() + 1); return d.toISOString(); });
  ok('marcar de novo: encontro novo com o mesmo raio e a data escolhida', nextCode !== code && next.radiusMeters === 5000 && next.participants[0].nickname === 'Dani' &&
    Date.parse(next.plannedFor) === Date.parse(tonight) && next.plannedUtcOffsetMinutes === -180, JSON.stringify([next.radiusMeters, next.plannedFor, tonight]));
  snap = (await call('GET', `/api/v1/group-sessions/${code}`)).json;
  ok('marcar de novo: o encontro antigo aponta para o novo', snap.nextSessionId === nextCode);
  ok('marcar de novo: quem usou GPS não ganha "mesmo ponto de antes"', (await page.locator('#same-start').count()) === 0);
  await btn(page, 'Usar minha localização').click();
  await waitView(page, 'prefs');
  ok('marcar de novo: continua host no encontro novo', !!(await page.evaluate((c) => JSON.parse(localStorage.getItem('gb.session.' + c)).hostToken, nextCode)));

  // ---- encontro que não existe: oferece criar; /s/ puro não cria nada sozinho
  await page.goto(`${SITE}/s/?c=ZZZZ99`);
  await waitView(page, 'missing');
  ok('não encontrada: oferece criar', (await page.getAttribute('[data-action="create"]', 'href')) === '/s/?new=1');
  await page.goto(`${SITE}/s/`);
  ok('/s/ sem código não abre a criação', (await view(page)) === 'missing');

  // ---- nome com HTML é só texto
  await page.goto(`${SITE}/s/?new=1`);
  await waitView(page, 'create');
  await page.fill('#nickname', '<img src=x onerror=alert(1)>');
  await btn(page, 'Criar encontro').click();
  await waitView(page, 'location');
  await btn(page, 'Usar minha localização').click();
  await waitView(page, 'prefs');
  await btn(page, 'Pular').click();
  await waitView(page, 'waiting');
  ok('nome com HTML: aparece como texto', (await page.locator('.people .who').first().textContent()).startsWith('<img src=x onerror=alert(1)>') && (await page.locator('.people img').count()) === 0 && dialogs === 0);
  ok('lembrar de mim: o nome usado antes já vem preenchido ao criar de novo', (await page.evaluate(() => localStorage.getItem('gb.nickname'))) === '<img src=x onerror=alert(1)>');

  // ---- "Topo essa": um toque aceita a sugestão e já manda o voto
  await page.click('#find-places');
  await waitView(page, 'results');
  const soloCode = new URL(page.url()).searchParams.get('c');
  const suggestedName = await page.textContent('.place.suggested h2');
  await page.click('#accept-suggestion');
  await waitView(page, 'voted');
  const solo = (await call('GET', `/api/v1/group-sessions/${soloCode}`)).json;
  const soloSearch = (await call('GET', `/api/v1/sessions/${solo.resultSessionId}`)).json;
  const soloVotes = Object.values(solo.placeVotes)[0];
  const liked = soloVotes.filter((v) => v.direction === 'LIKE');
  ok('"Topo essa": um toque manda LIKE no sugerido e nada contra os outros', soloVotes.length === 3 && liked.length === 1 &&
    liked[0].externalId === soloSearch.places[0].externalId && soloSearch.places[0].name === suggestedName &&
    soloVotes.filter((v) => v.direction === 'SKIP').length === 2, JSON.stringify(soloVotes));
  ok('"Topo essa": quem criou cai direto no placar, com o sugerido na frente', (await page.textContent('h1')) === 'Feche o lugar' &&
    (await page.locator('.place h2').first().textContent()) === suggestedName && (await page.locator('.place .likes').first().textContent()) === '1 pessoa topa');
  ok('sem data ao criar: o campo de fechar vem vazio', (await page.inputValue('#when')) === '');
  // O 404 do encontro ZZZZ99 é esperado; o navegador o registra como erro de rede.
  const unexpected = consoleErrors.filter((m) => !/status of 404/.test(m));
  ok('host: nenhum erro de console', unexpected.length === 0, unexpected[0]);
  await ctx.close();

  // ---- em inglês
  const enCtx = await newContext({ locale: 'en-US' });
  const en = await enCtx.newPage();
  await en.goto(`${SITE}/s/?new=1`);
  await waitView(en, 'create');
  ok('inglês: título de criar', (await en.textContent('h1')) === 'Create a meetup');
  ok('inglês: botão', (await en.getByRole('button', { name: 'Create meetup', exact: true }).count()) === 1);
  ok('inglês: "When?" com as três opções', JSON.stringify(await en.locator('[data-planned]').allTextContents()).replace('Tomorrow night', 'Tonight') === JSON.stringify(['Now', 'Tonight', 'Another date']));
  await en.goto(`${SITE}/`);
  ok('inglês: botão de criar na home', (await en.textContent('#create-session')) === 'Create a meetup');
  await enCtx.close();

  await browser.close();
  console.log(results.join('\n'));
  console.log(results.filter((r) => r.startsWith('ok')).length + ' ok, ' + results.filter((r) => r.startsWith('FAIL')).length + ' falhas');
  if (results.some((r) => r.startsWith('FAIL'))) process.exit(1);
})().catch((e) => { console.log(results.join('\n')); console.error('ERR ' + e.message.split('\n')[0]); process.exit(1); });
