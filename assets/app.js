// Cliente web de convidados do Gather Buddy (/s/?c=CODIGO).
//
// Faz o caminho de quem foi convidado e não tem o app: entra na sessão com um
// apelido, informa de onde vai sair, opcionalmente diz o que está a fim, espera
// o host buscar, vota nos lugares e vê a escolha final.
//
// Sem dependências, sem rastreamento. Fala só com o backend do Gather Buddy
// (assets/config.js). Atualiza por polling — sem WebSocket.
(function (global) {
  "use strict";

  var API = ((global.GatherBuddyConfig && global.GatherBuddyConfig.apiBase) || "").replace(/\/+$/, "");
  var POLL_MS = 5000;
  var CATEGORIES = ["BAR", "RESTAURANT", "CAFE", "MUSIC", "DANCE", "CINEMA", "THEATRE", "BOWLING"];

  var TEXT = {
    pt: {
      loading: "Carregando…",
      notFoundTitle: "Sessão não encontrada",
      notFoundBody: "O código pode estar errado ou a sessão já expirou. Peça um link novo para quem convidou.",
      closedTitle: "Esta sessão já foi encerrada",
      closedBody: "O grupo já fez a busca. Peça para quem convidou criar uma nova sessão.",
      joinTitle: "Entrar na sessão",
      joinBody: "Diga como o grupo te chama. Depois você informa de onde vai sair.",
      nameLabel: "Seu nome",
      namePlaceholder: "Ex: Ana",
      join: "Entrar",
      joining: "Entrando…",
      privacy: "Seu nome e o ponto de partida que você informar vão para o servidor do Gather Buddy e ficam visíveis para quem tem o código desta sessão.",
      locationTitle: "De onde você vai sair?",
      locationBody: "O ponto de encontro é calculado a partir do ponto de partida de cada um.",
      useGps: "Usar minha localização",
      locating: "Localizando…",
      addressLabel: "Ou digite um endereço",
      addressPlaceholder: "Ex: Av. Paulista, 1000, São Paulo",
      useAddress: "Usar este endereço",
      searching: "Buscando…",
      addressNotFound: "Não achamos esse endereço. Tente incluir número, bairro ou cidade.",
      gpsDenied: "O navegador não liberou a localização. Você pode digitar um endereço.",
      gpsUnavailable: "Não conseguimos pegar sua localização. Tente de novo ou digite um endereço.",
      prefsTitle: "O que você está a fim?",
      prefsBody: "Opcional. Ajuda a escolher os lugares que aparecem para o grupo.",
      sendPrefs: "Enviar",
      skip: "Pular",
      waitingTitle: "Aguardando o grupo",
      waitingBody: "Quem criou a sessão busca os lugares quando todo mundo estiver pronto. Esta página atualiza sozinha.",
      people: "Participantes",
      you: "você",
      statusNoLocation: "Sem localização",
      statusReady: "Pronto",
      statusAdded: "Incluído pelo host",
      statusFar: "Longe do grupo",
      farOne: "{0} parece estar longe do resto do grupo. Vale conferir a localização.",
      farMany: "{0} parecem estar longe do resto do grupo. Vale conferir a localização.",
      farApart: "O grupo está a até {0} km de distância entre si. O ponto de encontro pode cair onde não há nada por perto.",
      usingAddress: "Seu ponto de partida: {0}",
      usingGps: "Seu ponto de partida: sua localização atual",
      changeLocation: "Trocar ponto de partida",
      resultsTitle: "Lugares para o grupo",
      resultsBody: "Marque o que você topa. Quem criou a sessão fecha a escolha depois dos votos.",
      widened: "Não achamos nada em {0}. A busca foi ampliada para {1}.",
      relaxed: "Não havia lugares do tipo escolhido por perto; estes são de outros tipos.",
      emptyTitle: "Nenhum lugar encontrado",
      emptySearched: "Procuramos em até {0} do ponto de encontro e não achamos nada. Vale conferir se a localização de todo mundo está certa.",
      emptyFarApart: "Os participantes estavam a até {0} km uns dos outros, então o ponto de encontro caiu longe de tudo.",
      like: "Topo",
      dislike: "Não topo",
      sendVotes: "Enviar votos",
      sending: "Enviando…",
      votesSentTitle: "Votos enviados",
      votesSentBody: "Agora é com quem criou a sessão: a escolha final aparece aqui.",
      finalTitle: "Lugar escolhido",
      finalWhen: "Quando: {0}",
      openMaps: "Abrir no Google Maps",
      directions: "Como chegar",
      ride: "Pedir Uber",
      call: "Ligar",
      website: "Site",
      going: "Quem vai",
      pendingTitle: "O grupo ainda está escolhendo",
      pendingBody: "A busca já foi feita e o lugar final ainda não foi fechado. Esta página mostra o combinado assim que ele sair.",
      fromYou: "{0} de você",
      rating: "Nota {0}",
      attribution: "Dados dos lugares: Google Maps",
      errorNetwork: "Sem conexão com o servidor. Confira sua internet e tente de novo.",
      errorRate: "Muitas tentativas em pouco tempo. Espere alguns segundos e tente de novo.",
      errorServer: "O servidor está indisponível no momento. Tente de novo em instantes.",
      errorGeneric: "Algo deu errado. Tente de novo.",
      errorNotParticipant: "Este navegador não está mais nesta sessão. Entre de novo.",
      cat: { BAR: "Bar", RESTAURANT: "Restaurante", CAFE: "Café", MUSIC: "Música ao vivo", DANCE: "Balada", CINEMA: "Cinema", THEATRE: "Teatro", BOWLING: "Boliche" }
    },
    en: {
      loading: "Loading…",
      notFoundTitle: "Session not found",
      notFoundBody: "The code may be wrong or the session has expired. Ask whoever invited you for a new link.",
      closedTitle: "This session has already ended",
      closedBody: "The group already ran the search. Ask whoever invited you to create a new session.",
      joinTitle: "Join the session",
      joinBody: "Tell the group what to call you. Then you'll say where you're leaving from.",
      nameLabel: "Your name",
      namePlaceholder: "e.g. Ana",
      join: "Join",
      joining: "Joining…",
      privacy: "Your name and the starting point you provide go to the Gather Buddy server and are visible to anyone with this session's code.",
      locationTitle: "Where are you leaving from?",
      locationBody: "The meeting point is calculated from everyone's starting point.",
      useGps: "Use my location",
      locating: "Locating…",
      addressLabel: "Or type an address",
      addressPlaceholder: "e.g. 5th Ave, New York, NY",
      useAddress: "Use this address",
      searching: "Searching…",
      addressNotFound: "We couldn't find that address. Try adding a number, neighborhood or city.",
      gpsDenied: "The browser didn't allow location. You can type an address instead.",
      gpsUnavailable: "We couldn't get your location. Try again or type an address.",
      prefsTitle: "What do you feel like?",
      prefsBody: "Optional. It helps pick the places shown to the group.",
      sendPrefs: "Send",
      skip: "Skip",
      waitingTitle: "Waiting for the group",
      waitingBody: "Whoever created the session searches for places once everyone is ready. This page updates by itself.",
      people: "Participants",
      you: "you",
      statusNoLocation: "No location",
      statusReady: "Ready",
      statusAdded: "Added by the host",
      statusFar: "Far from the group",
      farOne: "{0} seems to be far from the rest of the group. Worth checking the location.",
      farMany: "{0} seem to be far from the rest of the group. Worth checking the locations.",
      farApart: "The group is up to {0} km apart. The meeting point may land where there is nothing nearby.",
      usingAddress: "Your starting point: {0}",
      usingGps: "Your starting point: your current location",
      changeLocation: "Change starting point",
      resultsTitle: "Places for the group",
      resultsBody: "Mark what works for you. Whoever created the session makes the final pick after the votes.",
      widened: "We found nothing within {0}. The search was widened to {1}.",
      relaxed: "There were no places of the chosen type nearby; these are other types.",
      emptyTitle: "No places found",
      emptySearched: "We searched up to {0} from the meeting point and found nothing. Worth checking that everyone's location is right.",
      emptyFarApart: "Participants were up to {0} km apart, so the meeting point landed far from everything.",
      like: "I'm in",
      dislike: "Not for me",
      sendVotes: "Send votes",
      sending: "Sending…",
      votesSentTitle: "Votes sent",
      votesSentBody: "Now it's up to whoever created the session: the final pick will show up here.",
      finalTitle: "Chosen place",
      finalWhen: "When: {0}",
      openMaps: "Open in Google Maps",
      directions: "Directions",
      ride: "Get an Uber",
      call: "Call",
      website: "Website",
      going: "Who's going",
      pendingTitle: "The group is still choosing",
      pendingBody: "The search is done and the final place hasn't been picked yet. This page shows the plan as soon as it's set.",
      fromYou: "{0} from you",
      rating: "Rated {0}",
      attribution: "Place data: Google Maps",
      errorNetwork: "No connection to the server. Check your internet and try again.",
      errorRate: "Too many attempts in a short time. Wait a few seconds and try again.",
      errorServer: "The server is unavailable right now. Try again in a moment.",
      errorGeneric: "Something went wrong. Try again.",
      errorNotParticipant: "This browser is no longer in this session. Join again.",
      cat: { BAR: "Bar", RESTAURANT: "Restaurant", CAFE: "Café", MUSIC: "Live music", DANCE: "Club", CINEMA: "Cinema", THEATRE: "Theatre", BOWLING: "Bowling" }
    }
  };

  // ------------------------------------------------------------------ utilitários

  function parseCode(raw) {
    if (typeof raw !== "string") return null;
    var code = raw.trim().toUpperCase();
    return /^[A-Z0-9]{4,10}$/.test(code) ? code : null;
  }

  function fmt(template) {
    var args = arguments;
    return template.replace(/\{(\d)\}/g, function (_, i) { return String(args[Number(i) + 1]); });
  }

  /** Distância em metros (haversine). */
  function distanceMeters(a, b) {
    var rad = Math.PI / 180;
    var dLat = (b.latitude - a.latitude) * rad;
    var dLng = (b.longitude - a.longitude) * rad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function formatDistance(meters, lang) {
    if (meters >= 1000) {
      return (meters / 1000).toLocaleString(lang === "pt" ? "pt-BR" : "en", { maximumFractionDigits: 1 }) + " km";
    }
    return Math.round(meters) + " m";
  }

  /** Endereço legível de um lugar, com as mesmas chaves que o app Android usa. */
  function placeAddress(place) {
    var x = place.extra || {};
    var whole = x["addr:full"] || x.addr || x.address;
    if (whole) return whole;
    var line1 = [x["addr:street"] || x.street, x["addr:housenumber"] || x.housenumber].filter(Boolean).join(", ");
    var line2 = [x["addr:city"] || x.city || x["addr:suburb"] || x.suburb, x["addr:state"] || x.state].filter(Boolean).join(" - ");
    return [line1, line2].filter(Boolean).join(" • ") || null;
  }

  /** Link pra abrir o lugar no Google Maps (com o place id quando o lugar veio do Google). */
  function mapsUrl(place) {
    var id = String(place.externalId || "");
    var query = place.name || (place.location.latitude + "," + place.location.longitude);
    var url = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(query);
    if (id.indexOf("google/") === 0) url += "&query_place_id=" + encodeURIComponent(id.slice(7));
    return url;
  }

  /** Rota até o lugar no Google Maps, saindo de onde a pessoa estiver. */
  function directionsUrl(place) {
    var id = String(place.externalId || "");
    var url = "https://www.google.com/maps/dir/?api=1&destination=" +
      encodeURIComponent(place.location.latitude + "," + place.location.longitude);
    if (id.indexOf("google/") === 0) url += "&destination_place_id=" + encodeURIComponent(id.slice(7));
    return url;
  }

  /** Abre o Uber com o lugar como destino (link universal: app, ou site sem o app). */
  function rideUrl(place) {
    return "https://m.uber.com/ul/?action=setPickup&pickup=my_location" +
      "&dropoff[latitude]=" + encodeURIComponent(place.location.latitude) +
      "&dropoff[longitude]=" + encodeURIComponent(place.location.longitude) +
      (place.name ? "&dropoff[nickname]=" + encodeURIComponent(place.name) : "");
  }

  /** `tel:` só com dígitos e `+`; null se o lugar não tem telefone utilizável. */
  function phoneUrl(place) {
    var x = place.extra || {};
    var digits = String(x.phone || x["contact:phone"] || "").replace(/[^0-9+]/g, "");
    return digits.length >= 8 ? "tel:" + digits : null;
  }

  /** Site do lugar, sempre http(s) — o dado vem de terceiros. */
  function websiteUrl(place) {
    var x = place.extra || {};
    var raw = String(x.website || x["contact:website"] || "").split(";")[0].trim();
    if (!raw || /\s/.test(raw)) return null;
    return /^https?:\/\//i.test(raw) ? raw : "https://" + raw;
  }

  function isGooglePlace(place) {
    return String(place.externalId || "").indexOf("google/") === 0;
  }

  // ------------------------------------------------------------------ armazenamento local

  // Credencial de participante desta sessão neste navegador. Fica no
  // localStorage pra página poder ser recarregada sem perder o lugar.
  function storageKey(code) { return "gb.session." + code; }

  function loadSaved(storage, code) {
    try {
      var saved = JSON.parse(storage.getItem(storageKey(code)) || "null");
      return saved && saved.participantId && saved.participantToken ? saved : null;
    } catch (e) {
      return null;
    }
  }

  function save(storage, code, data) {
    try { storage.setItem(storageKey(code), JSON.stringify(data)); } catch (e) { /* modo privado: segue em memória */ }
  }

  function forget(storage, code) {
    try { storage.removeItem(storageKey(code)); } catch (e) { /* idem */ }
  }

  // ------------------------------------------------------------------ API

  function ApiError(status, detail, network) {
    this.status = status;
    this.detail = detail;
    this.network = !!network;
  }

  function request(fetchFn, method, path, options) {
    var opts = options || {};
    var headers = { Accept: "application/json" };
    if (opts.body !== undefined) headers["Content-Type"] = "application/json";
    if (opts.token) headers["X-Participant-Token"] = opts.token;
    return fetchFn(API + path, {
      method: method,
      headers: headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer"
    }).then(function (res) {
      if (res.status === 204) return null;
      return res.text().then(function (text) {
        var json = null;
        try { json = text ? JSON.parse(text) : null; } catch (e) { json = null; }
        if (!res.ok) throw new ApiError(res.status, json && json.detail);
        return json;
      });
    }, function () {
      throw new ApiError(0, null, true);
    });
  }

  function errorMessage(t, err) {
    if (!(err instanceof ApiError)) return t.errorGeneric;
    if (err.network) return t.errorNetwork;
    if (err.status === 429) return t.errorRate;
    if (err.status >= 500) return t.errorServer;
    // 400/403/409: o detalhe do backend é a explicação mais específica.
    if (err.status === 403) return t.errorNotParticipant;
    return err.detail || t.errorGeneric;
  }

  // ------------------------------------------------------------------ leituras da sessão

  function me(state) {
    if (!state.session || !state.saved) return null;
    var list = state.session.participants || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === state.saved.participantId) return list[i];
    return null;
  }

  function spreadWarning(t, session) {
    var spread = session.locationSpread;
    if (!spread || !spread.farApart) return null;
    var ids = spread.isolatedParticipantIds || [];
    var names = (session.participants || []).filter(function (p) { return ids.indexOf(p.id) >= 0; })
      .map(function (p) { return p.nickname; });
    if (names.length === 1) return fmt(t.farOne, names[0]);
    if (names.length > 1) return fmt(t.farMany, names.join(", "));
    return fmt(t.farApart, Math.round(spread.maxDistanceMeters / 1000));
  }

  /** Em que tela o convidado está, a partir do que o servidor diz. */
  function currentView(state) {
    if (state.missing) return "missing";
    if (!state.session) return "loading";
    var mine = me(state);
    if (!mine) {
      if (state.session.status === "OPEN") return "join";
      // Sessão encerrada vista por quem não participou: é o "card do
      // combinado" — o link que o grupo repassa com o lugar escolhido.
      if (state.session.pinnedPlaceExternalId) return "final";
      return state.session.resultSessionId ? "pending" : "closed";
    }
    if (state.session.status === "OPEN") {
      if (!mine.location || state.editingLocation) return "location";
      if (!state.saved.prefsDone) return "prefs";
      return "waiting";
    }
    if (state.session.pinnedPlaceExternalId) return "final";
    var votes = state.session.placeVotes || {};
    return Object.prototype.hasOwnProperty.call(votes, mine.id) ? "voted" : "results";
  }

  // ------------------------------------------------------------------ DOM

  function h(doc, tag, attrs, children) {
    var node = doc.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      var value = attrs[key];
      if (value === null || value === undefined || value === false) return;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key.indexOf("on") === 0) node.addEventListener(key.slice(2), value);
      else if (value === true) node.setAttribute(key, "");
      else node.setAttribute(key, value);
    });
    (children || []).forEach(function (child) { if (child) node.appendChild(child); });
    return node;
  }

  // ------------------------------------------------------------------ aplicação

  function start(doc, win) {
    var root = doc.getElementById("app");
    var lang = /^pt/i.test((win.navigator.language || "pt")) ? "pt" : "en";
    var t = TEXT[lang];
    doc.documentElement.lang = lang === "pt" ? "pt-BR" : "en";

    var storage = win.localStorage;
    var fetchFn = win.fetch.bind(win);
    var code = parseCode(new URLSearchParams(win.location.search || "").get("c") || "");
    var state = {
      code: code,
      missing: !code,
      session: null,
      search: null,
      saved: code ? loadSaved(storage, code) : null,
      error: null,
      busy: null,
      editingLocation: false,
      picks: {},      // externalId -> "LIKE" | "DISLIKE"
      categories: {}  // categoria -> true
    };
    var timer = null;

    function api(method, path, options) { return request(fetchFn, method, path, options); }
    function sessionPath(rest) { return "/api/v1/group-sessions/" + encodeURIComponent(state.code) + (rest || ""); }
    function participantPath(rest) { return sessionPath("/participants/" + encodeURIComponent(state.saved.participantId) + rest); }
    function persist() { save(storage, state.code, state.saved); }

    function fail(err) {
      state.busy = null;
      if (err instanceof ApiError && err.status === 404) {
        // A sessão sumiu (expirou): o que este navegador guarda virou lixo.
        forget(storage, state.code);
        state.saved = null;
        state.missing = true;
      } else {
        state.error = errorMessage(t, err);
      }
      render();
    }

    function setSession(session) {
      state.session = session;
      state.error = null;
      if (session.status === "CLOSED" && session.resultSessionId && !state.search) {
        return api("GET", "/api/v1/sessions/" + encodeURIComponent(session.resultSessionId)).then(function (search) {
          state.search = search;
        });
      }
      return Promise.resolve();
    }

    function refresh() {
      return api("GET", sessionPath()).then(setSession).then(function () {
        // Entrou por este navegador mas o participante não está mais na sessão.
        if (state.saved && !me(state)) {
          forget(storage, state.code);
          state.saved = null;
        }
        render();
      });
    }

    function schedulePoll() {
      win.clearTimeout(timer);
      var view = currentView(state);
      var live = view === "waiting" || view === "voted" || view === "results" || view === "location" ||
        view === "prefs" || view === "pending";
      if (!live || doc.hidden) return;
      timer = win.setTimeout(function () {
        // Não redesenha por cima de quem está digitando ou escolhendo.
        var now = currentView(state);
        var quiet = now === "waiting" || now === "voted" || now === "pending";
        api("GET", sessionPath()).then(setSession).then(function () {
          if (quiet || currentView(state) !== view) render(); else schedulePoll();
        }, function (err) {
          if (err instanceof ApiError && err.status === 404) fail(err); else schedulePoll();
        });
      }, POLL_MS);
    }

    // ---- ações

    function join(nickname) {
      state.busy = "join";
      state.error = null;
      render();
      api("POST", sessionPath("/join"), { body: { nickname: nickname } }).then(function (res) {
        state.saved = { participantId: res.participantId, participantToken: res.participantToken, nickname: nickname };
        persist();
        try { storage.setItem("gb.nickname", nickname); } catch (e) { /* segue */ }
        state.busy = null;
        return setSession(res.session).then(render);
      }).catch(fail);
    }

    function sendLocation(point, label) {
      return api("POST", participantPath("/location"), { token: state.saved.participantToken, body: { location: point } })
        .then(function (session) {
          state.saved.locationLabel = label;
          persist();
          state.editingLocation = false;
          state.busy = null;
          return setSession(session).then(render);
        });
    }

    function useGps() {
      if (!win.navigator.geolocation) { state.error = t.gpsUnavailable; render(); return; }
      state.busy = "gps";
      state.error = null;
      render();
      win.navigator.geolocation.getCurrentPosition(function (pos) {
        sendLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }, null).catch(fail);
      }, function (err) {
        state.busy = null;
        state.error = err && err.code === 1 ? t.gpsDenied : t.gpsUnavailable;
        render();
      }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
    }

    function useAddress(text) {
      state.busy = "address";
      state.error = null;
      render();
      api("POST", "/api/v1/geocode", { body: { address: text } }).then(function (found) {
        if (!found) {
          state.busy = null;
          state.error = t.addressNotFound;
          render();
          return null;
        }
        return sendLocation(found.location, found.formattedAddress || text);
      }).catch(fail);
    }

    function sendPrefs(skip) {
      var chosen = Object.keys(state.categories).filter(function (c) { return state.categories[c]; });
      var done = function () {
        state.saved.prefsDone = true;
        persist();
        state.busy = null;
        render();
      };
      if (skip || chosen.length === 0) { done(); return; }
      state.busy = "prefs";
      state.error = null;
      render();
      api("POST", participantPath("/votes"), { token: state.saved.participantToken, body: { votes: chosen } })
        .then(function (session) { return setSession(session).then(done); })
        .catch(fail);
    }

    function sendVotes() {
      var places = (state.search && state.search.places) || [];
      var votes = places.map(function (p) {
        return { externalId: p.externalId, direction: state.picks[p.externalId] || "SKIP" };
      });
      state.busy = "votes";
      state.error = null;
      render();
      api("POST", participantPath("/place-votes"), { token: state.saved.participantToken, body: { votes: votes } })
        .then(function (session) {
          state.busy = null;
          return setSession(session).then(render);
        })
        .catch(fail);
    }

    // ---- telas

    function title(text, small) { return h(doc, "h1", { class: small ? "small" : null, text: text }); }
    function para(text) { return h(doc, "p", { text: text }); }
    function errorBox() { return state.error ? h(doc, "div", { class: "error", role: "alert", text: state.error }) : null; }

    function button(label, kind, onClick, disabled) {
      return h(doc, "button", { class: "btn " + kind, type: "button", text: label, onclick: onClick, disabled: !!disabled });
    }

    function viewJoin() {
      var saved = "";
      try { saved = storage.getItem("gb.nickname") || ""; } catch (e) { saved = ""; }
      var input = h(doc, "input", { class: "text", type: "text", id: "nickname", maxlength: "40", autocomplete: "nickname", placeholder: t.namePlaceholder, value: saved });
      var submit = function () {
        var name = input.value.trim();
        if (name) join(name); else input.focus();
      };
      input.addEventListener("keydown", function (e) { if (e.key === "Enter") submit(); });
      return [
        title(t.joinTitle), para(t.joinBody),
        h(doc, "div", { class: "card stack" }, [
          h(doc, "label", { class: "field-label", for: "nickname", text: t.nameLabel }),
          input,
          errorBox(),
          button(state.busy === "join" ? t.joining : t.join, "btn-primary", submit, state.busy === "join")
        ]),
        h(doc, "p", { class: "note", text: t.privacy })
      ];
    }

    function viewLocation() {
      var busy = !!state.busy;
      var input = h(doc, "input", { class: "text", type: "text", id: "address", maxlength: "256", autocomplete: "street-address", placeholder: t.addressPlaceholder });
      var submit = function () {
        var text = input.value.trim();
        if (text.length >= 3) useAddress(text); else input.focus();
      };
      input.addEventListener("keydown", function (e) { if (e.key === "Enter") submit(); });
      return [
        title(t.locationTitle), para(t.locationBody),
        h(doc, "div", { class: "card stack" }, [
          button(state.busy === "gps" ? t.locating : t.useGps, "btn-primary", useGps, busy),
          h(doc, "label", { class: "field-label", for: "address", text: t.addressLabel }),
          input,
          errorBox(),
          button(state.busy === "address" ? t.searching : t.useAddress, "btn-ghost", submit, busy)
        ])
      ];
    }

    function viewPrefs() {
      var chips = CATEGORIES.map(function (c) {
        return h(doc, "button", {
          class: "chip", type: "button", text: t.cat[c], "aria-pressed": state.categories[c] ? "true" : "false",
          onclick: function (e) {
            state.categories[c] = !state.categories[c];
            e.currentTarget.setAttribute("aria-pressed", state.categories[c] ? "true" : "false");
          }
        });
      });
      return [
        title(t.prefsTitle), para(t.prefsBody),
        h(doc, "div", { class: "card stack" }, [
          h(doc, "div", { class: "chips" }, chips),
          errorBox(),
          button(state.busy === "prefs" ? t.sending : t.sendPrefs, "btn-primary", function () { sendPrefs(false); }, !!state.busy),
          button(t.skip, "btn-ghost", function () { sendPrefs(true); }, !!state.busy)
        ])
      ];
    }

    function peopleList() {
      var session = state.session;
      var spread = session.locationSpread || {};
      var isolated = spread.farApart ? (spread.isolatedParticipantIds || []) : [];
      var mine = me(state);
      var items = (session.participants || []).map(function (p) {
        var far = isolated.indexOf(p.id) >= 0;
        var status = !p.location ? t.statusNoLocation : far ? t.statusFar : p.addedByHost ? t.statusAdded : t.statusReady;
        var name = p.nickname + (mine && p.id === mine.id ? " (" + t.you + ")" : "");
        return h(doc, "li", {}, [
          h(doc, "span", { class: "who", text: name }),
          h(doc, "span", { class: "status" + (far ? " warn" : ""), text: status })
        ]);
      });
      return h(doc, "div", { class: "card" }, [
        h(doc, "div", { class: "label", text: t.people + " (" + items.length + ")" }),
        h(doc, "ul", { class: "people" }, items)
      ]);
    }

    function viewWaiting() {
      var warning = spreadWarning(t, state.session);
      var label = state.saved.locationLabel;
      return [
        title(t.waitingTitle), para(t.waitingBody),
        warning ? h(doc, "div", { class: "notice", text: warning }) : null,
        peopleList(),
        h(doc, "p", { class: "note", text: label ? fmt(t.usingAddress, label) : t.usingGps }),
        errorBox(),
        button(t.changeLocation, "btn-ghost", function () { state.editingLocation = true; state.error = null; render(); })
      ];
    }

    function placeCard(place, mine, votable, isFinal) {
      var metas = [];
      var address = placeAddress(place);
      var bits = [t.cat[place.category] || place.category];
      if (place.extra && place.extra.rating) bits.push(fmt(t.rating, place.extra.rating));
      if (mine && mine.location) bits.push(fmt(t.fromYou, formatDistance(distanceMeters(mine.location, place.location), lang)));
      metas.push(h(doc, "div", { class: "meta", text: bits.join(" · ") }));
      if (address) metas.push(h(doc, "div", { class: "meta", text: address }));

      var actions = null;
      if (votable) {
        var pick = state.picks[place.externalId];
        var make = function (direction, label) {
          return h(doc, "button", {
            class: "chip", type: "button", text: label, "aria-pressed": pick === direction ? "true" : "false",
            onclick: function () {
              state.picks[place.externalId] = state.picks[place.externalId] === direction ? null : direction;
              render();
            }
          });
        };
        actions = h(doc, "div", { class: "actions" }, [make("LIKE", t.like), make("DISLIKE", t.dislike)]);
      }
      return h(doc, "div", { class: "place" + (isFinal ? " final" : "") }, [
        h(doc, "h2", { text: place.name || t.cat[place.category] || "" }),
      ].concat(metas, [
        h(doc, "div", { class: "meta" }, [
          h(doc, "a", { href: mapsUrl(place), target: "_blank", rel: "noopener noreferrer", text: t.openMaps })
        ]),
        actions
      ]));
    }

    function searchNotes() {
      var search = state.search;
      if (!search) return null;
      var notes = [];
      if (search.requestedRadiusMeters && search.requestedRadiusMeters < search.radiusMeters) {
        notes.push(fmt(t.widened, formatDistance(search.requestedRadiusMeters, lang), formatDistance(search.radiusMeters, lang)));
      }
      if (search.categoriesRelaxed) notes.push(t.relaxed);
      return notes.length ? h(doc, "div", { class: "notice", text: notes.join(" ") }) : null;
    }

    function attribution(places) {
      return places.some(isGooglePlace) ? h(doc, "p", { class: "attribution", text: t.attribution }) : null;
    }

    function viewResults(voted) {
      var search = state.search;
      var places = (search && search.places) || [];
      var mine = me(state);
      if (!search) return [title(t.loading, true)];
      if (places.length === 0) {
        var spread = state.session.locationSpread;
        var why = spread && spread.farApart
          ? fmt(t.emptyFarApart, Math.round(spread.maxDistanceMeters / 1000))
          : fmt(t.emptySearched, formatDistance(search.radiusMeters, lang));
        return [title(t.emptyTitle, true), para(why)];
      }
      var head = voted ? [title(t.votesSentTitle, true), para(t.votesSentBody)] : [title(t.resultsTitle, true), para(t.resultsBody)];
      var cards = places.map(function (p) { return placeCard(p, mine, !voted, false); });
      return head.concat([
        searchNotes(),
        h(doc, "div", { class: "stack" }, cards),
        attribution(places),
        errorBox(),
        voted ? null : button(state.busy === "votes" ? t.sending : t.sendVotes, "btn-primary", sendVotes, !!state.busy)
      ]);
    }

    function viewFinal() {
      var places = (state.search && state.search.places) || [];
      var id = state.session.pinnedPlaceExternalId;
      var place = null;
      for (var i = 0; i < places.length; i++) if (places[i].externalId === id) place = places[i];
      if (!place) return [title(t.finalTitle, true), para(t.loading)];
      var when = state.session.scheduledFor
        ? new Date(state.session.scheduledFor).toLocaleString(lang === "pt" ? "pt-BR" : "en", { dateStyle: "full", timeStyle: "short" })
        : null;
      var link = function (label, href, action, primary) {
        return href ? h(doc, "a", {
          class: "btn " + (primary ? "btn-primary" : "btn-ghost"), href: href, text: label,
          target: "_blank", rel: "noopener noreferrer", "data-action": action
        }) : null;
      };
      var names = (state.session.participants || []).map(function (p) { return p.nickname; });
      return [
        title(t.finalTitle, true),
        when ? para(fmt(t.finalWhen, when)) : null,
        placeCard(place, me(state), false, true),
        attribution([place]),
        link(t.directions, directionsUrl(place), "directions", true),
        link(t.ride, rideUrl(place), "ride", false),
        link(t.call, phoneUrl(place), "call", false),
        link(t.website, websiteUrl(place), "website", false),
        names.length ? h(doc, "div", { class: "card" }, [
          h(doc, "div", { class: "label", text: t.going + " (" + names.length + ")" }),
          h(doc, "ul", { class: "people" }, names.map(function (n) {
            return h(doc, "li", {}, [h(doc, "span", { class: "who", text: n })]);
          }))
        ]) : null
      ];
    }

    function render() {
      var view = currentView(state);
      var parts;
      if (view === "missing") parts = [title(t.notFoundTitle, true), para(t.notFoundBody)];
      else if (view === "loading") parts = [title(t.loading, true), errorBox()];
      else if (view === "closed") parts = [title(t.closedTitle, true), para(t.closedBody)];
      else if (view === "pending") parts = [title(t.pendingTitle, true), para(t.pendingBody)];
      else if (view === "join") parts = viewJoin();
      else if (view === "location") parts = viewLocation();
      else if (view === "prefs") parts = viewPrefs();
      else if (view === "waiting") parts = viewWaiting();
      else if (view === "results") parts = viewResults(false);
      else if (view === "voted") parts = viewResults(true);
      else parts = viewFinal();

      root.setAttribute("data-view", view);
      while (root.firstChild) root.removeChild(root.firstChild);
      parts.forEach(function (node) { if (node) root.appendChild(node); });
      schedulePoll();
    }

    doc.addEventListener("visibilitychange", function () {
      if (doc.hidden) win.clearTimeout(timer);
      else if (state.code && !state.missing) refresh().catch(function () { schedulePoll(); });
    });

    render();
    if (state.code) refresh().catch(fail);
  }

  global.GatherBuddyApp = {
    start: start,
    parseCode: parseCode,
    distanceMeters: distanceMeters,
    formatDistance: formatDistance,
    placeAddress: placeAddress,
    mapsUrl: mapsUrl,
    directionsUrl: directionsUrl,
    rideUrl: rideUrl,
    phoneUrl: phoneUrl,
    websiteUrl: websiteUrl,
    currentView: currentView
  };

  if (typeof document !== "undefined" && document.getElementById("app")) {
    start(document, global);
  }
})(typeof window !== "undefined" ? window : globalThis);
