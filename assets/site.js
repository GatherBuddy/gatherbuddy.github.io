// Sem dependências, sem rastreamento, sem chamada de rede: tudo que estas
// páginas fazem é ler o código do convite da URL e montar os links.
(function (global) {
  "use strict";

  var APP_PACKAGE = "com.gatherbuddy.android";
  var APP_SCHEME = "gatherbuddy";
  // Endereço da ficha na Google Play. Vazio enquanto o app não foi publicado:
  // as páginas mostram "em breve" no lugar do botão.
  var PLAY_URL = "";

  var TEXT = {
    pt: {
      inviteTitle: "Você foi convidado",
      inviteBody: "Abra no Gather Buddy para dizer de onde você vai sair e votar no lugar do encontro.",
      sessionLabel: "Código do encontro",
      openApp: "Abrir no app",
      copyCode: "Copiar código",
      copied: "Código copiado",
      getApp: "Baixar na Google Play",
      comingSoon: "Ainda não tem o app? Ele chega em breve à Google Play.",
      notInstalled: "Não achamos o Gather Buddy neste aparelho. Você pode entrar pelo navegador, aqui embaixo, sem instalar nada.",
      androidOnly: "O app do Gather Buddy por enquanto é só para Android — mas dá para participar pelo navegador, sem instalar nada.",
      joinWeb: "Entrar pelo navegador",
      invalidTitle: "Convite incompleto",
      invalidBody: "Este link não tem um código de encontro válido. Peça para quem convidou mandar o link de novo.",
      homeTitle: "O ponto de encontro justo pra todo mundo",
      homeBody: "Cada um diz de onde vai sair, o app acha o meio do caminho e o grupo escolhe o lugar junto.",
      step1: "Alguém cria o encontro e manda o link para o grupo.",
      step2: "Cada pessoa informa de onde vai sair e o que está a fim.",
      step3: "O app sugere lugares no meio do caminho e o grupo vota.",
      haveCode: "Recebeu um código?",
      codePlaceholder: "Ex: Q5YTS0",
      enter: "Entrar no encontro",
      footer: "Gather Buddy",
      privacy: "Privacidade",
      createSession: "Criar um encontro"
    },
    en: {
      inviteTitle: "You're invited",
      inviteBody: "Open it in Gather Buddy to say where you're leaving from and vote on where to meet.",
      sessionLabel: "Meetup code",
      openApp: "Open in the app",
      copyCode: "Copy code",
      copied: "Code copied",
      getApp: "Get it on Google Play",
      comingSoon: "Don't have the app yet? It's coming soon to Google Play.",
      notInstalled: "We couldn't find Gather Buddy on this device. You can join in the browser, right below, with nothing to install.",
      androidOnly: "The Gather Buddy app is Android-only for now — but you can take part in the browser, with nothing to install.",
      joinWeb: "Join in the browser",
      invalidTitle: "Incomplete invite",
      invalidBody: "This link has no valid meetup code. Ask whoever invited you to send it again.",
      homeTitle: "A fair meeting point for everyone",
      homeBody: "Everyone says where they're leaving from, the app finds the middle and the group picks the place together.",
      step1: "Someone creates the meetup and sends the link to the group.",
      step2: "Each person says where they're leaving from and what they feel like.",
      step3: "The app suggests places in the middle and the group votes.",
      haveCode: "Got a code?",
      codePlaceholder: "e.g. Q5YTS0",
      enter: "Join meetup",
      footer: "Gather Buddy",
      privacy: "Privacy",
      createSession: "Create a meetup"
    }
  };

  /** Código de encontro válido (4 a 10 letras/números), em maiúsculas; senão null. */
  function parseCode(raw) {
    if (typeof raw !== "string") return null;
    var code = raw.trim().toUpperCase();
    return /^[A-Z0-9]{4,10}$/.test(code) ? code : null;
  }

  /** Lê o código de `?c=CODE` (formato do convite) ou de `#CODE`. */
  function codeFromLocation(loc) {
    var fromQuery = null;
    try {
      fromQuery = new URLSearchParams(loc.search || "").get("c");
    } catch (e) {
      fromQuery = null;
    }
    return parseCode(fromQuery) || parseCode((loc.hash || "").replace(/^#/, ""));
  }

  function inviteUrl(origin, code) {
    return origin + "/j/?c=" + encodeURIComponent(code);
  }

  /** Cliente web de convidados: participa do encontro sem instalar o app. */
  function webClientUrl(code) {
    return "/s/?c=" + encodeURIComponent(code);
  }

  /**
   * Link que o Chrome do Android entrega direto ao app. Se o app não estiver
   * instalado, o navegador volta para `fallbackUrl` em vez de abrir a loja.
   */
  function intentUrl(code, fallbackUrl) {
    return "intent://join?c=" + encodeURIComponent(code) +
      "#Intent;scheme=" + APP_SCHEME +
      ";package=" + APP_PACKAGE +
      ";S.browser_fallback_url=" + encodeURIComponent(fallbackUrl) +
      ";end";
  }

  function language(nav) {
    var lang = ((nav && (nav.language || (nav.languages && nav.languages[0]))) || "pt").toLowerCase();
    return lang.indexOf("pt") === 0 ? "pt" : "en";
  }

  function isAndroid(nav) {
    return /Android/i.test((nav && nav.userAgent) || "");
  }

  /** Preenche todo elemento com `data-t="chave"` no idioma do aparelho. */
  function translate(doc, lang) {
    var t = TEXT[lang];
    doc.documentElement.lang = lang === "pt" ? "pt-BR" : "en";
    var nodes = doc.querySelectorAll("[data-t]");
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute("data-t");
      if (t[key]) nodes[i].textContent = t[key];
    }
    var fields = doc.querySelectorAll("[data-t-placeholder]");
    for (var j = 0; j < fields.length; j++) {
      var k = fields[j].getAttribute("data-t-placeholder");
      if (t[k]) fields[j].setAttribute("placeholder", t[k]);
    }
    return t;
  }

  function show(el, visible) {
    if (el) el.hidden = !visible;
  }

  function setUpPlayLinks(doc) {
    var links = doc.querySelectorAll("[data-play-link]");
    for (var i = 0; i < links.length; i++) {
      if (PLAY_URL) links[i].setAttribute("href", PLAY_URL);
      show(links[i], !!PLAY_URL);
    }
    var soon = doc.querySelectorAll("[data-coming-soon]");
    for (var j = 0; j < soon.length; j++) show(soon[j], !PLAY_URL);
  }

  function initInvite(doc, win) {
    var t = translate(doc, language(win.navigator));
    var code = codeFromLocation(win.location);
    var valid = doc.getElementById("invite");
    var invalid = doc.getElementById("invalid");
    show(valid, !!code);
    show(invalid, !code);
    setUpPlayLinks(doc);
    if (!code) return;

    doc.getElementById("code").textContent = code;
    doc.title = "Gather Buddy · " + code;

    var android = isAndroid(win.navigator);
    var open = doc.getElementById("open-app");
    show(open, android);
    show(doc.getElementById("android-only"), !android);
    if (android) {
      // `app=0` marca a volta de uma tentativa que não achou o app instalado.
      var fallback = inviteUrl(win.location.origin, code) + "&app=0";
      open.setAttribute("href", intentUrl(code, fallback));
    }
    var cameBack = new URLSearchParams(win.location.search || "").get("app") === "0";
    show(doc.getElementById("not-installed"), android && cameBack);

    // Sem o app (ou fora do Android) o caminho principal é o navegador.
    var web = doc.getElementById("join-web");
    web.setAttribute("href", webClientUrl(code));
    web.className = "btn " + (android && !cameBack ? "btn-ghost" : "btn-primary");

    var copy = doc.getElementById("copy-code");
    copy.addEventListener("click", function () {
      var done = function () {
        copy.textContent = t.copied;
        win.setTimeout(function () { copy.textContent = t.copyCode; }, 2000);
      };
      if (win.navigator.clipboard && win.navigator.clipboard.writeText) {
        win.navigator.clipboard.writeText(code).then(done, function () {});
      }
    });
  }

  function initHome(doc, win) {
    translate(doc, language(win.navigator));
    setUpPlayLinks(doc);
    var form = doc.getElementById("code-form");
    var input = doc.getElementById("code-input");
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var code = parseCode(input.value);
      if (!code) {
        input.focus();
        return;
      }
      win.location.href = inviteUrl(win.location.origin, code);
    });
  }

  global.GatherBuddySite = {
    parseCode: parseCode,
    codeFromLocation: codeFromLocation,
    inviteUrl: inviteUrl,
    webClientUrl: webClientUrl,
    intentUrl: intentUrl,
    language: language,
    isAndroid: isAndroid,
    initInvite: initInvite,
    initHome: initHome
  };
})(typeof window !== "undefined" ? window : globalThis);
