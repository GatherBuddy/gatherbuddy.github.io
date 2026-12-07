# gatherbuddy.github.io

Site do Gather Buddy, publicado pelo GitHub Pages em <https://gatherbuddy.github.io/>.
HTML, CSS e JavaScript puros: sem build, sem dependências, sem rastreamento.

| Caminho | O que é |
|---|---|
| `/` | Página inicial, com um campo para quem recebeu só o código. |
| `/j/?c=CODIGO` | **Link de convite** de uma sessão. É o que o app compartilha e o que o QR code carrega. |
| `/s/?c=CODIGO` | **Cliente web de convidados**: participa da sessão pelo navegador, sem instalar o app. |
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
3. O app nunca entra na sessão sozinho: ele preenche o código e a pessoa toca em "Entrar".

O código aceito tem de 4 a 10 letras ou números. Qualquer outra coisa em `c=` cai em "convite incompleto".

## Cliente web (`/s/`)

Dá para usar o Gather Buddy inteiro pelo navegador — iPhone, computador, ou quem só não quer instalar.

**Quem foi convidado** (`/s/?c=CODIGO`):

1. entra com um nome;
2. informa de onde vai sair — a localização do navegador ou um endereço digitado;
3. opcionalmente responde o quiz: o que quer fazer (várias opções), o clima e até quanto topa gastar;
4. espera o host buscar os lugares (a página atualiza sozinha, por polling a cada 5 s);
5. marca "Topo" / "Não topo" nos lugares e envia;
6. vê o lugar escolhido, com link para o Google Maps.

**Quem cria a sessão** (`/s/?new=1`, o botão "Criar uma sessão" da página inicial):

1. dá um nome e escolhe o raio da busca — a URL vira a da sessão, então recarregar não cria outra;
2. informa de onde sai, como todo mundo;
3. copia ou compartilha o link do convite e acompanha quem já entrou;
4. busca os lugares quando todos têm localização (o botão fica travado e diz quem falta);
5. vota e, no placar ("2 pessoas topam", com o nome de quem ainda falta votar), fecha o lugar — podendo dizer
   quando vai ser. Com data, o combinado ganha o botão "Adicionar à agenda".

O token de host fica no `localStorage` desse navegador: só ele busca e fecha.

O que **não** tem no navegador: incluir pessoas por endereço, login, histórico, fotos e mapa.

**Card do combinado.** Depois que o host fixa o lugar, o mesmo endereço (`/s/?c=CODIGO`) mostra o
combinado para qualquer pessoa com o link, mesmo quem não participou: lugar, quando, quem vai e os
botões "Como chegar", "Pedir Uber" e, quando o lugar tem, "Ligar" e "Site". É o que o app compartilha
em "Compartilhar combinado". Os botões levam `data-action` para um dia dar para contar cliques.

Cuidados que valem manter:

- **Um backend só.** O endereço vem de `assets/config.js` e nunca da URL da página — um link não pode
  apontar o cliente para outro servidor. A `Content-Security-Policy` de `s/index.html` repete o mesmo
  endereço em `connect-src`; **mudou um, mude o outro** (há um teste que confere).
- **Nada de HTML vindo de fora.** Nomes de participantes e de lugares entram na página como texto.
- **Credencial no navegador.** Os tokens (de participante e, para quem criou, de host) ficam no
  `localStorage`, por sessão, para a página poder ser recarregada. Somem quando a sessão expira (o
  backend responde 404).
- **Ponto de partida.** O backend só devolve o ponto de cada pessoa arredondado (~1 km). O exato de quem
  está usando fica no `localStorage` dele, só para a distância "de você".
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
cenário: a banca que se diz bar, o restaurante que fechou, o ponto central longe de tudo. Precisa do backend
com `PLACES_PROVIDER=google`, `PLACES_GOOGLE_API_KEY=qualquer` e `-Dplaces.google.endpoint=http://127.0.0.1:8903`:

```bash
python3 tests/google_places_stub.py
```

```bash
node tests/acceptance.js /tmp/capturas
```

Cada linha da saída é um critério de aceitação (`ok` ou `FAIL`), agrupado por letra: A jornada completa,
B qualidade da busca, C sempre achar um lugar, D quiz pulado, E só existe lugar ruim, F privacidade,
G erros de console. O segundo argumento, opcional, é a pasta onde as telas são capturadas.

`guest-e2e.js`: o script faz o papel do host por HTTP (cria, inclui participante, finaliza, fixa o lugar)
e confere, no navegador do convidado, cada tela — incluindo nome malicioso exibido como texto, GPS negado
e sessão encerrada ou inexistente.

`host-e2e.js`: o inverso. O navegador cria a sessão, convida, busca, vota e fecha o lugar; o script faz a
convidada por HTTP e confere que sem o token de host o backend recusa buscar e fechar.

## Ver no navegador

Com o servidor acima no ar, abra <http://127.0.0.1:8901/j/?c=Q5YTS0>.
