# gatherbuddy.github.io

Site do Gather Buddy, publicado pelo GitHub Pages em <https://gatherbuddy.github.io/>.
HTML, CSS e JavaScript puros: sem build, sem dependências, sem rastreamento.

| Caminho | O que é |
|---|---|
| `/` | Página inicial, com um campo para quem recebeu só o código. |
| `/j/?c=CODIGO` | **Link de convite** de um encontro. É o que o app compartilha e o que o QR code carrega. |
| `/s/?c=CODIGO` | **Cliente web**: cria e participa de um encontro pelo navegador, sem instalar o app. |
| `/assets/site.js` | Página inicial e convite: lê o código da URL e monta os links. Não faz chamada de rede. |
| `/assets/app.js` | O cliente web. Fala só com o backend de `assets/config.js`. |
| `/assets/config.js` | Endereço do backend. |
| `/tests/` | Testes de navegador (ver "Testes"). |
| `/assets/og.png` | Imagem da pré-visualização do link (WhatsApp etc.). |
| `/404.html` | Página de erro. |
| `.nojekyll` | Faz o Pages servir pastas que começam com ponto (`.well-known`). |

## Como o convite funciona

1. No lobby do app, "Convidar" compartilha `https://gatherbuddy.github.io/j/?c=CODIGO`.
2. Quem recebe abre o link:
   - **Android com o app e o link verificado** (ver abaixo): o app abre direto, com o código preenchido.
   - **Android sem verificação**: abre esta página; "Abrir no app" entrega o código ao app
     (`gatherbuddy://join?c=CODIGO`). Sem o app instalado, a página avisa.
   - **Outros aparelhos, ou sem o app**: "Entrar pelo navegador" leva ao cliente web.
3. O app nunca entra no encontro sozinho: ele preenche o código e a pessoa toca em "Entrar".

O código aceito tem de 4 a 10 letras ou números. Qualquer outra coisa em `c=` cai em "convite incompleto".

## Cliente web (`/s/`)

Dá para usar o Gather Buddy inteiro pelo navegador — iPhone, computador, ou quem só não quer instalar.
Na tela a palavra é sempre **encontro**; no código e na API continua `session`.

**Quem foi convidado** (`/s/?c=CODIGO`):

1. entra com um nome;
2. informa de onde vai sair — a localização do navegador ou um endereço digitado. O último endereço
   digitado fica guardado no navegador e volta como "Mesmo ponto de antes" no encontro seguinte;
3. opcionalmente responde o quiz: o que quer fazer (várias opções), o clima e até quanto topa gastar;
4. espera quem criou buscar os lugares (a página atualiza sozinha, por polling a cada 5 s);
5. recebe **uma sugestão** — o primeiro lugar da lista, com o motivo ("tem a melhor nota da lista; é onde
   quem vem de mais longe anda menos; abre no horário"). "Topo essa" vota com um toque; "Ver outras
   opções" abre a lista inteira, com "Topo" / "Não topo" em cada lugar;
6. vê o lugar escolhido e responde "Vou" ou "Não vou".

**Quem cria o encontro** (`/s/?new=1`, o botão "Criar um encontro" da página inicial):

1. dá um nome, escolhe o raio da busca e, se quiser, diz **quando** (Agora, Hoje à noite, Outra data). Com
   a data, a busca deixa de fora o lugar que se sabe fechado nesse horário. A URL vira a do encontro,
   então recarregar não cria outro;
2. informa de onde sai, como todo mundo;
3. copia ou compartilha o link do convite e acompanha quem já entrou;
4. busca os lugares quando todos têm localização (o botão fica travado e diz quem falta);
5. vota e, no placar ("2 pessoas topam", com o nome de quem ainda falta votar), fecha o lugar. A data dita
   ao criar já vem preenchida; dá para trocar. Com data, o combinado ganha o botão "Adicionar à agenda".

O token de host fica no `localStorage` desse navegador: só ele busca e fecha.

O que **não** tem no navegador: incluir pessoas por endereço, login, histórico, fotos e mapa.

**Cards.** Nome e duas linhas: o que é, nota, número de avaliações e faixa de preço; distância de quem
está olhando e se abre no horário. Endereço, trajeto do grupo e o link do mapa ficam em "Detalhes".

**Card do combinado.** Depois que o lugar é fechado, o mesmo endereço (`/s/?c=CODIGO`) mostra o
combinado para qualquer pessoa com o link, mesmo quem não participou: lugar, quando, quem vai e os
botões "Como chegar", "Pedir Uber" e, quando o lugar tem, "Ligar" e "Site". É o que o app compartilha
em "Compartilhar combinado". Os botões levam `data-action` para um dia dar para contar cliques.

- **"Vou".** Quem participou responde com um toque. Quem só abriu o link informa um nome e responde — sem
  localização, sem entrar no encontro. Quem criou pode tirar da lista o nome de um visitante.
- **Dura até a data.** O combinado fica no ar até 12 horas depois da data marcada (72 horas depois de criado,
  se não há data; no máximo 30 dias). Ao fechar o lugar, o servidor apaga a localização de todo mundo.
- **"Marcar de novo com o mesmo grupo".** Qualquer participante cria o próximo encontro a partir do
  combinado, com o mesmo raio. O combinado antigo passa a mostrar "Ir para o próximo encontro", então o
  link que o grupo já tem leva ao novo.
- Nesta tela a página se atualiza a cada 20 s.

Cuidados que valem manter:

- **Um backend só.** O endereço vem de `assets/config.js` e nunca da URL da página — um link não pode
  apontar o cliente para outro servidor. A `Content-Security-Policy` de `s/index.html` repete o mesmo
  endereço em `connect-src`; **mudou um, mude o outro** (há um teste que confere).
- **Nada de HTML vindo de fora.** Nomes de participantes e de lugares entram na página como texto.
- **Credencial no navegador.** Os tokens (de participante, de host e o da resposta de presença de quem só
  abriu o link) ficam no `localStorage`, por encontro, para a página poder ser recarregada. Somem quando o
  encontro expira (o backend responde 404) ou, de qualquer jeito, 35 dias depois de salvos.
- **Ponto de partida.** O backend só devolve o ponto de cada pessoa arredondado (~1 km), e apaga todos
  quando o lugar é fechado. O exato de quem está usando fica no `localStorage` dele, só para a distância
  "de você".
- **O que mais fica no navegador:** o nome usado da última vez (`gb.nickname`) e o último endereço digitado
  como ponto de partida, com a coordenada (`gb.lastStart`). Localização por GPS não é guardada para a
  próxima vez. Nada disso vai para outro lugar que não o backend, e só quando a pessoa usa.
- **CORS.** O backend só aceita esta origem se `APP_ALLOWED_ORIGINS` tiver `https://gatherbuddy.github.io`
  (é o default do deploy).

## Páginas legais (`/privacidade/` e `/excluir-conta/`)

A Google Play pede as duas: o endereço da política de privacidade e um link
web onde a pessoa pede a exclusão da conta.

- `/privacidade/` é gerada a partir do `PRIVACY_POLICY.md` do repositório do
  app — o texto mora lá. Depois de mudar o Markdown:

  ```bash
  pip install markdown
  python3 tools/render_policy.py ../gather-buddy-android/PRIVACY_POLICY.md
  ```

- `/excluir-conta/` é escrita à mão, aqui.

O nome de quem responde pelos dados e o e-mail de contato **não** estão no
HTML: vêm de `legal.controller` e `legal.contact`, em `assets/config.js`. Com
os dois vazios as páginas mostram "Página em preparação" e "a definir".
Preencha antes de informar esses endereços na Play Console.

## Fazer o link abrir direto no app (Android App Links)

Enquanto o arquivo abaixo não existir, o link abre esta página primeiro — funciona, com um toque a mais.

Crie `.well-known/assetlinks.json` com a impressão digital SHA-256 do certificado que assina o app:

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.gatherbuddy.android",
      "sha256_cert_fingerprints": ["AA:BB:…:FF"]
    }
  }
]
```

- App publicado na Play: use a impressão da **chave de assinatura de apps** (Play Console → Configuração → Integridade do app).
- Build de debug: `./gradlew signingReport` no projeto Android mostra a da sua máquina (cada máquina tem a sua).
- Dá para listar mais de uma impressão no mesmo arquivo.

## Quando o app for publicado

Preencha `PLAY_URL` no começo de `assets/site.js` com o endereço da ficha na Google Play. O aviso
"em breve" some e aparece o botão de baixar.

## Testes

Os testes abrem um Chromium de verdade (Playwright). O site precisa estar servido em `127.0.0.1:8901`:

```bash
python3 -m http.server 8901 --bind 127.0.0.1
```

**Página inicial e convite** — só o site, sem backend:

```bash
node tests/invite-check.js
```

**Cliente web de ponta a ponta** — precisa do backend do Gather Buddy rodando em `127.0.0.1:8089` com
`APP_ALLOWED_ORIGINS=http://127.0.0.1:8901`, `GEOCODING_PROVIDER=fake`, `PLACES_PROVIDER=osm` e
`PLACES_OSM_ENDPOINT=http://127.0.0.1:8902/api/interpreter`, mais o servidor falso de lugares:

```bash
python3 tests/overpass_stub.py
```

```bash
node tests/guest-e2e.js
```

```bash
node tests/host-e2e.js
```

**Teste de aceitação** — o produto visto por quem usa. Os dois lados são navegadores de verdade (quem cria
num Android, a convidada num iPhone, um terceiro no computador) e a fonte de lugares é um Google Places
simulado (`tests/google_places_stub.py`), que valida o pedido como o Google valida e tem um cadastro de
cenário: a banca que se diz bar, o restaurante que fechou, o bistrô que só abre no almoço, o ponto central
longe de tudo. Precisa do backend
com `PLACES_PROVIDER=google`, `PLACES_GOOGLE_API_KEY=qualquer` e `-Dplaces.google.endpoint=http://127.0.0.1:8903`:

```bash
python3 tests/google_places_stub.py
```

```bash
node tests/acceptance.js /tmp/capturas
```

Cada linha da saída é um critério de aceitação (`ok` ou `FAIL`), agrupado por letra: A jornada completa,
B qualidade da busca, C sempre achar um lugar, D quiz pulado, E só existe lugar ruim, F privacidade,
G erros de console, S sugestão antes da lista, Q o "quando" na busca, P presença ("vou"), R marcar de novo
com o mesmo grupo. O segundo argumento, opcional, é a pasta onde as telas são capturadas.

`guest-e2e.js`: o script faz o papel do host por HTTP (cria, inclui participante, finaliza, fixa o lugar)
e confere, no navegador do convidado, cada tela — incluindo nome malicioso exibido como texto, GPS negado,
encontro encerrado ou inexistente, a sugestão e a lista, o "vou" de participante e de visitante e o
"marcar de novo".

`host-e2e.js`: o inverso. O navegador cria o encontro dizendo quando, convida, busca, vota e fecha o lugar;
o script faz a convidada por HTTP e confere que sem o token de host o backend recusa buscar, fechar e tirar
alguém da lista de presença. `GB_SHOTS=/pasta` nos dois grava capturas das telas novas.

## Ver no navegador

Com o servidor acima no ar, abra <http://127.0.0.1:8901/j/?c=Q5YTS0>.
