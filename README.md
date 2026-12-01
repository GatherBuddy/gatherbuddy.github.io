# gatherbuddy.github.io

Site do Gather Buddy, publicado pelo GitHub Pages em <https://gatherbuddy.github.io/>.
HTML, CSS e JavaScript puros: sem build, sem dependências, sem rastreamento.

| Caminho | O que é |
|---|---|
| `/` | Página inicial, com um campo para quem recebeu só o código. |
| `/j/?c=CODIGO` | **Link de convite** de uma sessão. É o que o app compartilha e o que o QR code carrega. |
| `/assets/site.js` | Lê o código da URL e monta os links. Não faz chamada de rede. |
| `/assets/og.png` | Imagem da pré-visualização do link (WhatsApp etc.). |
| `/404.html` | Página de erro. |
| `.nojekyll` | Faz o Pages servir pastas que começam com ponto (`.well-known`). |

## Como o convite funciona

1. No lobby do app, "Convidar" compartilha `https://gatherbuddy.github.io/j/?c=CODIGO`.
2. Quem recebe abre o link:
   - **Android com o app e o link verificado** (ver abaixo): o app abre direto, com o código preenchido.
   - **Android sem verificação**: abre esta página; "Abrir no app" entrega o código ao app
     (`gatherbuddy://join?c=CODIGO`). Sem o app instalado, a página avisa.
   - **Outros aparelhos**: a página explica que por enquanto o app é só Android.
3. O app nunca entra na sessão sozinho: ele preenche o código e a pessoa toca em "Entrar".

O código aceito tem de 4 a 10 letras ou números. Qualquer outra coisa em `c=` cai em "convite incompleto".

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

## Testar localmente

```bash
python3 -m http.server 8901
```

Depois abra <http://127.0.0.1:8901/j/?c=Q5YTS0>.
