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

## Cliente web de convidados (`/s/`)

Quem foi convidado e não tem o app (iPhone, computador, ou só não quer instalar) faz tudo pelo navegador:

1. entra com um nome;
2. informa de onde vai sair — a localização do navegador ou um endereço digitado;
3. opcionalmente marca o que está a fim;
4. espera o host buscar os lugares (a página atualiza sozinha, por polling a cada 5 s);
5. marca "Topo" / "Não topo" nos lugares e envia;
6. vê o lugar escolhido, com link para o Google Maps.

O que **não** tem: criar sessão, ser host, login, histórico, fotos e mapa. É só o papel de convidado.

**Card do combinado.** Depois que o host fixa o lugar, o mesmo endereço (`/s/?c=CODIGO`) mostra o
combinado para qualquer pessoa com o link, mesmo quem não participou: lugar, quando, quem vai e os
botões "Como chegar", "Pedir Uber" e, quando o lugar tem, "Ligar" e "Site". É o que o app compartilha
em "Compartilhar combinado". Os botões levam `data-action` para um dia dar para contar cliques.

Cuidados que valem manter:

- **Um backend só.** O endereço vem de `assets/config.js` e nunca da URL da página — um link não pode
  apontar o cliente para outro servidor. A `Content-Security-Policy` de `s/index.html` repete o mesmo
  endereço em `connect-src`; **mudou um, mude o outro** (há um teste que confere).
- **Nada de HTML vindo de fora.** Nomes de participantes e de lugares entram na página como texto.
- **Credencial no navegador.** O token de participante fica no `localStorage`, por sessão, para a página
  poder ser recarregada. Some quando a sessão expira (o backend responde 404).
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

O script faz o papel do host por HTTP (cria, inclui participante, finaliza, fixa o lugar) e confere, no
navegador do convidado, cada tela — incluindo nome malicioso exibido como texto, GPS negado e sessão
encerrada ou inexistente.

## Ver no navegador

Com o servidor acima no ar, abra <http://127.0.0.1:8901/j/?c=Q5YTS0>.
