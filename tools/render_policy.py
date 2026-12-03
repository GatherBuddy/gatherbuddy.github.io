#!/usr/bin/env python3
"""Gera privacidade/index.html a partir do PRIVACY_POLICY.md do app Android.

O texto da política mora num lugar só (o repositório do app). Esta página é a
versão pública dele: rode este script de novo sempre que o Markdown mudar.

    pip install markdown
    python3 tools/render_policy.py ../gather-buddy-android/PRIVACY_POLICY.md

Duas informações NÃO são copiadas do Markdown para o HTML: o nome do
controlador e o e-mail de contato. Elas entram na página a partir de
assets/config.js (legal.controller / legal.contact), para que publicar um dado
pessoal seja uma decisão explícita, feita num lugar só.
"""
import html
import pathlib
import re
import sys

import markdown

ROOT = pathlib.Path(__file__).resolve().parent.parent
EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
CONTROLLER = re.compile(
    r"(\*\*Controlador dos dados[^*]*\*\*)(.*?)(?=\n- |\n\n)", re.S
)
CONTACT_SLOT = '<span data-legal="contact"></span>'
CONTROLLER_SLOT = '<span data-legal="controller"></span>'

PAGE = """<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'">
  <meta name="theme-color" content="#0a0b0d">
  <meta name="color-scheme" content="dark">
  <title>{title}</title>
  <meta name="description" content="Como o Gather Buddy coleta, usa, guarda e compartilha dados pessoais.">
  <link rel="stylesheet" href="/assets/style.css">
</head>
<body>
  <main class="wide">
    <a class="brand" href="/"><span class="brand-mark" aria-hidden="true"></span>Gather Buddy</a>
    <p class="notice" data-legal-missing hidden>Página em preparação: o contato do responsável ainda não foi publicado.</p>
    <article class="prose">
{body}
    </article>
  </main>
  <footer><a href="/">Gather Buddy</a> · <a href="/excluir-conta/">Excluir conta</a></footer>

  <script src="/assets/config.js"></script>
  <script src="/assets/legal.js"></script>
</body>
</html>
"""


def render(source: str) -> str:
    text = CONTROLLER.sub(lambda m: m.group(1) + " " + CONTROLLER_SLOT + ".", source, count=1)
    if CONTROLLER_SLOT not in text:
        sys.exit("não achei a linha do controlador dos dados no Markdown")
    text = EMAIL.sub("%%CONTACT%%", text)
    # Linhas de rótulo seguidas ("**Última atualização:** …" / "**Versão do app:** …")
    # ficam uma embaixo da outra, não no mesmo parágrafo.
    text = re.sub(r"(^\*\*[^\n]*)\n(?=\*\*)", r"\1  \n", text, flags=re.M)

    body = markdown.markdown(text, extensions=["tables", "sane_lists"], output_format="html5")
    body = body.replace("%%CONTACT%%", CONTACT_SLOT)
    body = body.replace("<table>", '<div class="table-wrap"><table>').replace("</table>", "</table></div>")
    body = re.sub(r'<a href="(https?://[^"]+)"', r'<a rel="noopener noreferrer" href="\1"', body)

    leftover = EMAIL.search(body)
    if leftover:
        sys.exit("sobrou um e-mail no HTML gerado: " + leftover.group(0))

    title = re.search(r"<h1>(.*?)</h1>", body)
    page_title = html.unescape(re.sub(r"<[^>]+>", "", title.group(1))) if title else "Política de Privacidade — Gather Buddy"
    indented = "\n".join(("      " + line) if line else "" for line in body.splitlines())
    return PAGE.format(title=html.escape(page_title), body=indented)


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    source = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8")
    out = ROOT / "privacidade" / "index.html"
    out.write_text(render(source), encoding="utf-8")
    print("escrito:", out.relative_to(ROOT))


if __name__ == "__main__":
    main()
