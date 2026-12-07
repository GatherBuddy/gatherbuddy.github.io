// Cliente web de convidados do Gather Buddy (/s/?c=CODIGO).
//
// Faz o caminho de quem foi convidado e não tem o app: entra no encontro com um
// apelido, informa de onde vai sair, opcionalmente diz o que está a fim, espera
// o host buscar, vota nos lugares, vê a escolha final e diz se vai.
//
// Sem dependências, sem rastreamento. Fala só com o backend do Gather Buddy
// (assets/config.js). Atualiza por polling — sem WebSocket.
(function (global) {
  "use strict";

  var API = ((global.GatherBuddyConfig && global.GatherBuddyConfig.apiBase) || "").replace(/\/+$/, "");
  var POLL_MS = 5000;
  // No combinado só muda quem vai: não precisa do mesmo ritmo.
  var FINAL_POLL_MS = 20000;
  // Credenciais de encontros antigos saem do navegador depois disto.
  var KEEP_MS = 35 * 24 * 60 * 60 * 1000;
  // Mesma ordem e mesmos valores do quiz do app Android.
  var CATEGORIES = ["RESTAURANT", "BAR", "CAFE", "DANCE", "MUSIC", "CINEMA", "THEATRE", "BOWLING"];
  var VIBES = ["chill", "party", "fancy", "casual"];
  var BUDGETS = ["low", "mid", "high"];
  // Mesmas opções e padrões da tela de criar encontro do app Android.
  var RADII = [500, 1000, 2000, 5000];
  var DEFAULT_RADIUS = 2000;
  var PLACES_LIMIT = 5;

  var TEXT = {
    pt: {
      loading: "Carregando…",
      notFoundTitle: "Não achamos esse encontro",
      notFoundBody: "O código pode estar errado ou o encontro já expirou. Peça um link novo para quem convidou.",
      closedTitle: "Não dá mais para entrar neste encontro",
      closedBody: "O grupo já buscou os lugares. Peça para quem convidou criar um novo encontro.",
      joinTitle: "Entrar no encontro",
      joinBody: "Diga como o grupo te chama. Depois você informa de onde vai sair.",
      nameLabel: "Seu nome",
      namePlaceholder: "Ex: Ana",
      join: "Entrar",
      joining: "Entrando…",
      privacy: "Seu nome e o ponto de partida que você informar vão para o servidor do Gather Buddy. Quem tem o código deste encontro vê seu nome e só a região aproximada de onde você sai. A localização é apagada quando o lugar é combinado, ou em 24 horas.",
      createTitle: "Criar um encontro",
      createBody: "Você cria, manda o link para o grupo e cada um diz de onde vai sair. Ninguém precisa instalar nada.",
      radiusLabel: "Procurar lugares em até",
      create: "Criar encontro",
      creating: "Criando…",
      createInstead: "Criar um encontro",
      plannedLabel: "Quando? (opcional)",
      plannedHint: "Com a data, a busca só traz lugar que abre nesse horário.",
      plannedNow: "Agora",
      plannedTonight: "Hoje à noite",
      plannedTomorrow: "Amanhã à noite",
      plannedCustom: "Outra data",
      plannedFor: "Encontro para {0}.",
      suggestionTitle: "Sugestão para o grupo",
      suggestionBody: "Entre os lugares encontrados, este é o melhor para todo mundo. Você topa?",
      why: "Por quê: {0}.",
      whyBestRating: "tem a melhor nota da lista ({0})",
      whyRating: "nota {0}",
      whyFairest: "é onde quem vem de mais longe anda menos (~{0} km)",
      whyNear: "fica a menos de 1 km de todo mundo",
      whyOpen: "abre no horário do encontro",
      whyBalance: "melhor equilíbrio entre avaliação e distância",
      acceptSuggestion: "Topo essa",
      seeOthers: "Ver outras opções ({0})",
      details: "Detalhes",
      openAtMeetup: "Aberto no horário",
      closedAtMeetup: "Fechado no horário",
      free: "Grátis",
      rsvpQuestion: "Você vai?",
      rsvpYes: "Vou",
      rsvpNo: "Não vou",
      rsvpGoing: "Quem vai ({0})",
      rsvpNobody: "Ninguém confirmou ainda.",
      rsvpNotGoing: "Não vão: {0}.",
      rsvpNoAnswer: "Sem resposta: {0}.",
      rsvpRemove: "Tirar {0} da lista",
      again: "Marcar de novo com o mesmo grupo",
      againTitle: "Marcar de novo",
      againBody: "Você cria o próximo encontro e manda o link. Quem abrir o link do encontro anterior também é levado para o novo.",
      againCreate: "Criar próximo encontro",
      nextTitle: "O próximo encontro deste grupo já foi marcado",
      nextGo: "Ir para o próximo encontro",
      sameStart: "Mesmo ponto de antes: {0}",
      back: "Voltar",
      hostWaitingTitle: "Chame o grupo",
      hostWaitingBody: "Mande o link. Quando todo mundo tiver dito de onde sai, busque os lugares.",
      inviteLabel: "Link do convite",
      copyLink: "Copiar link",
      linkCopied: "Link copiado",
      shareLink: "Compartilhar",
      shareText: "Bora escolher onde a gente se encontra? Entra aqui:",
      findPlaces: "Buscar lugares",
      finding: "Buscando…",
      missingLocations: "Falta a localização de: {0}.",
      hostResultsBody: "Marque o que você topa e envie. Depois é você quem fecha o lugar.",
      hostVotedTitle: "Feche o lugar",
      hostVotedWaiting: "Faltam votar: {0}. Dá para esperar ou fechar agora.",
      hostVotedAll: "Todo mundo votou. Agora é só fechar o lugar.",
      whenLabel: "Quando? (opcional)",
      addToCalendar: "Adicionar à agenda",
      calendarTitle: "Encontro: {0}",
      shareFinalTextWhen: "Fechado: {0}, {1}. Os detalhes estão aqui:",
      farthest: "Quem vem de mais longe anda ~{0} km",
      allNear: "Todo mundo a menos de 1 km",
      farthestAll: "Em qualquer um destes lugares, quem vem de mais longe anda ~{0} km.",
      allNearAll: "Todos estes lugares ficam a menos de 1 km de todo mundo.",
      suggested: "Melhor opção para o grupo",
      sendVotesCount: "Enviar votos ({0})",
      titleNudge: "● Novidade no encontro",
      likesOne: "1 pessoa topa",
      likesMany: "{0} pessoas topam",
      likesNone: "Ninguém marcou ainda",
      pinHere: "Fechar aqui",
      pinning: "Fechando…",
      shareFinal: "Compartilhar o combinado",
      shareFinalText: "Fechado: {0}. Os detalhes estão aqui:",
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
      prefsTitle: "O que vocês querem fazer?",
      prefsBody: "Tudo opcional. Suas respostas entram na escolha dos lugares do grupo.",
      doLabel: "Marque tudo que você topa",
      vibeLabel: "Qual é o clima?",
      budgetLabel: "Até quanto você topa gastar?",
      budgetHint: "Vale o menor teto do grupo.",
      doing: { RESTAURANT: "Comer", BAR: "Beber", CAFE: "Café", DANCE: "Dançar", MUSIC: "Música ao vivo", CINEMA: "Cinema", THEATRE: "Teatro", BOWLING: "Boliche" },
      vibe: { chill: "Tranquilo, pra conversar", party: "Animado", fancy: "Mais arrumado", casual: "Descontraído" },
      budget: { low: "$ · Econômico", mid: "$$ · Médio", high: "$$$ · Mais caro" },
      sendPrefs: "Enviar",
      skip: "Pular",
      waitingTitle: "Aguardando o grupo",
      waitingBody: "Quem criou o encontro busca os lugares quando todo mundo estiver pronto. Esta página atualiza sozinha.",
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
      resultsBody: "Marque o que você topa. Quem criou o encontro fecha a escolha depois dos votos.",
      widened: "Havia poucas opções boas em {0}. A busca foi ampliada para {1}.",
      anchored: "Não havia lugares bons perto do meio do caminho. Estes ficam na região com opções mais próxima, a {0}.",
      reviews: "{0} avaliações",
      openNow: "Aberto agora",
      closedNow: "Fechado agora",
      relaxed: "Não havia lugares do tipo escolhido por perto; estes são de outros tipos.",
      emptyTitle: "Nenhum lugar encontrado",
      emptySearched: "Procuramos em até {0} do ponto de encontro e não achamos nada. Vale conferir se a localização de todo mundo está certa.",
      emptyFarApart: "Os participantes estavam a até {0} km uns dos outros, então o ponto de encontro caiu longe de tudo.",
      like: "Topo",
      dislike: "Não topo",
      sendVotes: "Enviar votos",
      sending: "Enviando…",
      votesSentTitle: "Votos enviados",
      votesSentBody: "Agora é com quem criou o encontro: a escolha final aparece aqui.",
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
      rating: "★ {0}",
      attribution: "Dados dos lugares: Google Maps",
      errorNetwork: "Sem conexão com o servidor. Confira sua internet e tente de novo.",
      errorRate: "Muitas tentativas em pouco tempo. Espere alguns segundos e tente de novo.",
      errorServer: "O servidor está indisponível no momento. Tente de novo em instantes.",
      errorGeneric: "Algo deu errado. Tente de novo.",
      errorNotParticipant: "Este navegador não está mais neste encontro. Entre de novo.",
      cat: { BAR: "Bar", RESTAURANT: "Restaurante", CAFE: "Café", MUSIC: "Música ao vivo", DANCE: "Balada", CINEMA: "Cinema", THEATRE: "Teatro", BOWLING: "Boliche" }
    },
    en: {
      loading: "Loading…",
      notFoundTitle: "We couldn't find that meetup",
      notFoundBody: "The code may be wrong or the meetup has expired. Ask whoever invited you for a new link.",
      closedTitle: "This meetup is no longer open to join",
      closedBody: "The group already searched for places. Ask whoever invited you to create a new meetup.",
      joinTitle: "Join the meetup",
      joinBody: "Tell the group what to call you. Then you'll say where you're leaving from.",
      nameLabel: "Your name",
      namePlaceholder: "e.g. Ana",
      join: "Join",
      joining: "Joining…",
      privacy: "Your name and the starting point you provide go to the Gather Buddy server. Anyone with this meetup's code sees your name and only the rough area you're leaving from. Locations are erased once the place is settled, or after 24 hours.",
      createTitle: "Create a meetup",
      createBody: "You create it, send the link to the group and everyone says where they're leaving from. Nobody has to install anything.",
      radiusLabel: "Look for places within",
      create: "Create meetup",
      creating: "Creating…",
      createInstead: "Create a meetup",
      plannedLabel: "When? (optional)",
      plannedHint: "With a date, the search only brings places open at that time.",
      plannedNow: "Now",
      plannedTonight: "Tonight",
      plannedTomorrow: "Tomorrow night",
      plannedCustom: "Another date",
      plannedFor: "Meetup planned for {0}.",
      suggestionTitle: "Suggestion for the group",
      suggestionBody: "Of the places found, this is the best one for everyone. Are you in?",
      why: "Why: {0}.",
      whyBestRating: "it has the best rating on the list ({0})",
      whyRating: "rated {0}",
      whyFairest: "it has the shortest longest trip (~{0} km)",
      whyNear: "it is under 1 km from everyone",
      whyOpen: "it is open at the meetup time",
      whyBalance: "best balance of rating and distance",
      acceptSuggestion: "I'm in",
      seeOthers: "See other options ({0})",
      details: "Details",
      openAtMeetup: "Open at that time",
      closedAtMeetup: "Closed at that time",
      free: "Free",
      rsvpQuestion: "Are you going?",
      rsvpYes: "I'm going",
      rsvpNo: "Can't make it",
      rsvpGoing: "Who's going ({0})",
      rsvpNobody: "No one has confirmed yet.",
      rsvpNotGoing: "Not going: {0}.",
      rsvpNoAnswer: "No answer yet: {0}.",
      rsvpRemove: "Remove {0} from the list",
      again: "Plan another one with the same group",
      againTitle: "Plan another one",
      againBody: "You create the next meetup and send the link. Anyone opening the previous meetup's link is taken to the new one too.",
      againCreate: "Create next meetup",
      nextTitle: "This group's next meetup is already planned",
      nextGo: "Go to the next meetup",
      sameStart: "Same starting point as before: {0}",
      back: "Back",
      hostWaitingTitle: "Bring the group in",
      hostWaitingBody: "Send the link. Once everyone has said where they're leaving from, search for places.",
      inviteLabel: "Invite link",
      copyLink: "Copy link",
      linkCopied: "Link copied",
      shareLink: "Share",
      shareText: "Let's pick where to meet. Join here:",
      findPlaces: "Search for places",
      finding: "Searching…",
      missingLocations: "Still missing a location: {0}.",
      hostResultsBody: "Mark what works for you and send. Then you make the final pick.",
      hostVotedTitle: "Make the final pick",
      hostVotedWaiting: "Still to vote: {0}. You can wait or decide now.",
      hostVotedAll: "Everyone has voted. Just make the final pick.",
      whenLabel: "When? (optional)",
      addToCalendar: "Add to calendar",
      calendarTitle: "Meetup: {0}",
      shareFinalTextWhen: "It's settled: {0}, {1}. Details here:",
      farthest: "The longest trip is ~{0} km",
      allNear: "Everyone is under 1 km away",
      farthestAll: "At any of these places, the longest trip is ~{0} km.",
      allNearAll: "All of these places are under 1 km from everyone.",
      suggested: "Best pick for the group",
      sendVotesCount: "Send votes ({0})",
      titleNudge: "● Update on your meetup",
      likesOne: "1 person is in",
      likesMany: "{0} people are in",
      likesNone: "No one picked this yet",
      pinHere: "Pick this one",
      pinning: "Saving…",
      shareFinal: "Share the plan",
      shareFinalText: "It's settled: {0}. Details here:",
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
      prefsTitle: "What do you feel like doing?",
      prefsBody: "All optional. Your answers help pick the group's places.",
      doLabel: "Pick everything that works for you",
      vibeLabel: "What's the mood?",
      budgetLabel: "How much are you willing to spend?",
      budgetHint: "The group's lowest cap wins.",
      doing: { RESTAURANT: "Eat", BAR: "Drinks", CAFE: "Coffee", DANCE: "Dance", MUSIC: "Live music", CINEMA: "Movies", THEATRE: "Theatre", BOWLING: "Bowling" },
      vibe: { chill: "Quiet, good for talking", party: "Lively", fancy: "A bit fancier", casual: "Laid-back" },
      budget: { low: "$ · Budget", mid: "$$ · Mid-range", high: "$$$ · Pricier" },
      sendPrefs: "Send",
      skip: "Skip",
      waitingTitle: "Waiting for the group",
      waitingBody: "Whoever created the meetup searches for places once everyone is ready. This page updates by itself.",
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
      resultsBody: "Mark what works for you. Whoever created the meetup makes the final pick after the votes.",
      widened: "There were few good options within {0}. The search was widened to {1}.",
      anchored: "There were no good places near the halfway point. These are in the nearest area with options, {0} away.",
      reviews: "{0} reviews",
      openNow: "Open now",
      closedNow: "Closed now",
      relaxed: "There were no places of the chosen type nearby; these are other types.",
      emptyTitle: "No places found",
      emptySearched: "We searched up to {0} from the meeting point and found nothing. Worth checking that everyone's location is right.",
      emptyFarApart: "Participants were up to {0} km apart, so the meeting point landed far from everything.",
      like: "I'm in",
      dislike: "Not for me",
      sendVotes: "Send votes",
      sending: "Sending…",
      votesSentTitle: "Votes sent",
      votesSentBody: "Now it's up to whoever created the meetup: the final pick will show up here.",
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
      rating: "★ {0}",
      attribution: "Place data: Google Maps",
      errorNetwork: "No connection to the server. Check your internet and try again.",
      errorRate: "Too many attempts in a short time. Wait a few seconds and try again.",
      errorServer: "The server is unavailable right now. Try again in a moment.",
      errorGeneric: "Something went wrong. Try again.",
      errorNotParticipant: "This browser is no longer in this meetup. Join again.",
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

  /**
   * Quanto anda quem vem de mais longe até o lugar, em metros — a medida de
   * "justo pra todo mundo". Usa o ponto aproximado de cada participante (é o
   * que o backend devolve). Com menos de duas pessoas localizadas, null.
   */
  function farthestTripMeters(participants, place) {
    var trips = (participants || [])
      .filter(function (p) { return p.location; })
      .map(function (p) { return distanceMeters(p.location, place.location); });
    if (trips.length < 2) return null;
    return Math.max.apply(null, trips);
  }

  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  /** Instante → "20261231T230000Z", o formato de data do Google Agenda. */
  function calendarStamp(date) {
    return date.getUTCFullYear() + pad2(date.getUTCMonth() + 1) + pad2(date.getUTCDate()) + "T" +
      pad2(date.getUTCHours()) + pad2(date.getUTCMinutes()) + pad2(date.getUTCSeconds()) + "Z";
  }

  /** Link que abre o Google Agenda com o encontro preenchido (duas horas de duração). */
  function calendarUrl(title, place, startIso, detailsUrl) {
    var start = new Date(startIso);
    if (isNaN(start.getTime())) return null;
    var end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
    var where = placeAddress(place) || place.name || "";
    return "https://calendar.google.com/calendar/render?action=TEMPLATE" +
      "&text=" + encodeURIComponent(title) +
      "&dates=" + calendarStamp(start) + "/" + calendarStamp(end) +
      "&location=" + encodeURIComponent(where) +
      "&details=" + encodeURIComponent(detailsUrl);
  }

  /** Data local → valor de um campo `datetime-local` ("2026-12-12T20:00"). */
  function toLocalInput(date) {
    return date.getFullYear() + "-" + pad2(date.getMonth() + 1) + "-" + pad2(date.getDate()) + "T" +
      pad2(date.getHours()) + ":" + pad2(date.getMinutes());
  }

  /** Das 19h em diante, "hoje à noite" já não dá tempo: a opção vira "amanhã à noite". */
  function tonightIsTomorrow(now) { return now.getHours() >= 19; }

  /**
   * Quando o grupo pretende se encontrar, a partir do que foi marcado ao criar:
   * "now", "tonight" (20h de hoje, ou de amanhã depois das 19h) ou "custom"
   * (o valor do campo de data). Sem escolha, ou com data inválida, null.
   */
  function plannedDate(choice, custom, now) {
    if (choice === "now") return new Date(now.getTime());
    if (choice === "tonight") {
      var night = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (tonightIsTomorrow(now) ? 1 : 0), 20, 0, 0, 0);
      return night;
    }
    if (choice === "custom" && custom) {
      var date = new Date(custom);
      return isNaN(date.getTime()) ? null : date;
    }
    return null;
  }

  /** O que vai no pedido: o instante e o fuso de quem marcou, naquela data. */
  function plannedFields(date) {
    if (!date) return {};
    return { plannedFor: date.toISOString(), plannedUtcOffsetMinutes: -date.getTimezoneOffset() };
  }

  /** Faixa de preço do lugar: "$" a "$$$$", "Grátis", ou null quando o provider não informa. */
  function priceLabel(place, freeLabel) {
    var raw = (place.extra || {}).priceLevel;
    if (raw === "PRICE_LEVEL_FREE") return freeLabel;
    var levels = { PRICE_LEVEL_INEXPENSIVE: "$", PRICE_LEVEL_MODERATE: "$$", PRICE_LEVEL_EXPENSIVE: "$$$", PRICE_LEVEL_VERY_EXPENSIVE: "$$$$" };
    return levels[raw] || null;
  }

  /**
   * Por que o primeiro lugar da lista é a sugestão, em até três motivos que a
   * pessoa consegue conferir: nota, o trajeto de quem vem de mais longe e se
   * abre no horário. A ordem da lista vem do servidor; aqui só se explica.
   */
  function suggestionReasons(t, lang, places, participants) {
    var best = places[0];
    var reasons = [];
    var rating = parseFloat((best.extra || {}).rating);
    if (!isNaN(rating)) {
      var top = places.every(function (p) {
        var other = parseFloat((p.extra || {}).rating);
        return isNaN(other) || other <= rating;
      });
      reasons.push(fmt(top && places.length > 1 ? t.whyBestRating : t.whyRating, formatRating(rating, lang)));
    }
    var trip = farthestTripMeters(participants, best);
    if (trip !== null) {
      if (trip < 1000) {
        reasons.push(t.whyNear);
      } else {
        var shortest = places.every(function (p) {
          var other = farthestTripMeters(participants, p);
          return other === null || other >= trip - 250;
        });
        if (shortest) reasons.push(fmt(t.whyFairest, Math.round(trip / 1000)));
      }
    }
    if ((best.extra || {}).openAtMeetup === "true") reasons.push(t.whyOpen);
    return reasons.length ? reasons : [t.whyBalance];
  }

  /** "4.6" → "4,6" em português; valor que não é número volta como veio. */
  function formatRating(raw, lang) {
    var n = parseFloat(raw);
    if (isNaN(n)) return String(raw);
    return n.toLocaleString(lang === "pt" ? "pt-BR" : "en", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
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

  // Credencial de participante deste encontro neste navegador. Fica no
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
    if (!data.savedAt) data.savedAt = Date.now();
    try { storage.setItem(storageKey(code), JSON.stringify(data)); } catch (e) { /* modo privado: segue em memória */ }
  }

  function forget(storage, code) {
    try { storage.removeItem(storageKey(code)); } catch (e) { /* idem */ }
  }

  // Resposta de presença de quem só recebeu o link do combinado (não é
  // participante): o token que deixa trocar a resposta depois.
  function rsvpKey(code) { return "gb.rsvp." + code; }

  function loadRsvp(storage, code) {
    try {
      var saved = JSON.parse(storage.getItem(rsvpKey(code)) || "null");
      return saved && saved.rsvpId && saved.rsvpToken ? saved : null;
    } catch (e) {
      return null;
    }
  }

  function saveRsvp(storage, code, data) {
    if (!data.savedAt) data.savedAt = Date.now();
    try { storage.setItem(rsvpKey(code), JSON.stringify(data)); } catch (e) { /* segue em memória */ }
  }

  // Último ponto de partida digitado como endereço, pra não digitar de novo no
  // próximo encontro. Fica só neste navegador.
  function loadLastStart(storage) {
    try {
      var saved = JSON.parse(storage.getItem("gb.lastStart") || "null");
      return saved && typeof saved.latitude === "number" && typeof saved.longitude === "number" && saved.label ? saved : null;
    } catch (e) {
      return null;
    }
  }

  /**
   * Tira do navegador as credenciais de encontros com mais de 35 dias (nenhum
   * dura mais que 30). Registro de versão anterior, sem data, ganha a data de
   * hoje em vez de ser apagado — pode ser de um encontro em andamento.
   */
  function prune(storage, now) {
    try {
      var stale = [];
      var undated = [];
      for (var i = 0; i < storage.length; i++) {
        var key = storage.key(i);
        if (!key || (key.indexOf("gb.session.") !== 0 && key.indexOf("gb.rsvp.") !== 0)) continue;
        var item = null;
        try { item = JSON.parse(storage.getItem(key) || "null"); } catch (e) { item = null; }
        if (!item || typeof item !== "object") stale.push(key);
        else if (!item.savedAt) undated.push([key, item]);
        else if (now - item.savedAt > KEEP_MS) stale.push(key);
      }
      stale.forEach(function (key) { storage.removeItem(key); });
      undated.forEach(function (pair) {
        pair[1].savedAt = now;
        storage.setItem(pair[0], JSON.stringify(pair[1]));
      });
    } catch (e) { /* sem armazenamento: nada a limpar */ }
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
    if (opts.hostToken) headers["X-Host-Token"] = opts.hostToken;
    if (opts.rsvpToken) headers["X-Rsvp-Token"] = opts.rsvpToken;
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

  // ------------------------------------------------------------------ leituras do encontro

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

  /** Quantas pessoas marcaram "topo" em cada lugar: externalId -> número. */
  function likeCounts(session) {
    var votes = session.placeVotes || {};
    var counts = {};
    Object.keys(votes).forEach(function (pid) {
      (votes[pid] || []).forEach(function (v) {
        if (v && v.direction === "LIKE") counts[v.externalId] = (counts[v.externalId] || 0) + 1;
      });
    });
    return counts;
  }

  /** Em que tela a pessoa está, a partir do que o servidor diz. */
  function currentView(state) {
    if (state.creating) return "create";
    if (state.missing) return "missing";
    if (!state.session) return "loading";
    var mine = me(state);
    if (!mine) {
      if (state.session.status === "OPEN") return "join";
      // Encontro com a busca feita visto por quem não participou: é o "card do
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
    prune(storage, Date.now());
    var fetchFn = win.fetch.bind(win);
    var params = new URLSearchParams(win.location.search || "");
    var code = parseCode(params.get("c") || "");
    var creating = !code && params.has("new");
    var state = {
      code: code,
      creating: creating,
      missing: !code && !creating,
      radius: DEFAULT_RADIUS,
      draftName: null,
      copied: null,   // "invite" | "final": qual link acabou de ser copiado
      session: null,
      search: null,
      saved: code ? loadSaved(storage, code) : null,
      error: null,
      busy: null,
      editingLocation: false,
      picks: {},      // externalId -> "LIKE" | "DISLIKE"
      categories: {}, // categoria -> true (várias)
      vibe: null,     // "chill" | "party" | "fancy" | "casual" (uma, ou nenhuma)
      budget: null,   // "low" | "mid" | "high" (uma, ou nenhuma)
      when: "",       // data e hora do encontro, como o campo datetime-local devolve
      whenTouched: false, // o host mexeu no campo: não preenche mais com a data planejada
      editingWhen: false,
      planned: null,  // ao criar: "now" | "tonight" | "custom" | null (não disse)
      plannedCustom: "",
      showAll: false, // saiu da sugestão pra ver a lista inteira
      open: {},       // externalId -> detalhes do card abertos
      rsvp: code ? loadRsvp(storage, code) : null, // resposta de quem não é participante
      again: null     // marcando o próximo encontro a partir deste: { code, participantId, participantToken, nickname }
    };
    var timer = null;
    var lastView = null;
    var baseTitle = doc.title;

    function api(method, path, options) { return request(fetchFn, method, path, options); }
    function sessionPath(rest) { return "/api/v1/group-sessions/" + encodeURIComponent(state.code) + (rest || ""); }
    function participantPath(rest) { return sessionPath("/participants/" + encodeURIComponent(state.saved.participantId) + rest); }
    function persist() { save(storage, state.code, state.saved); }

    function fail(err) {
      state.busy = null;
      if (err instanceof ApiError && err.status === 404) {
        // O encontro sumiu (expirou): o que este navegador guarda virou lixo.
        forget(storage, state.code);
        state.saved = null;
        state.missing = true;
        state.creating = false;
        state.again = null;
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
        // Entrou por este navegador mas o participante não está mais no encontro.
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
        view === "prefs" || view === "pending" || view === "final";
      if (!live || doc.hidden) return;
      timer = win.setTimeout(function () {
        // Não redesenha por cima de quem está digitando ou escolhendo.
        var now = currentView(state);
        var typing = doc.activeElement && doc.activeElement.tagName === "INPUT";
        var quiet = now === "waiting" || (now === "voted" && !state.editingWhen) || now === "pending" ||
          (now === "final" && !typing && !state.busy);
        api("GET", sessionPath()).then(setSession).then(function () {
          if (quiet || currentView(state) !== view) render(); else schedulePoll();
        }, function (err) {
          if (err instanceof ApiError && err.status === 404) fail(err); else schedulePoll();
        });
      }, view === "final" ? FINAL_POLL_MS : POLL_MS);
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

    // ---- quem criou o encontro

    function isHost() { return !!(state.saved && state.saved.hostToken); }
    function inviteLink() { return win.location.origin + "/j/?c=" + encodeURIComponent(state.code); }
    function sessionLink() { return win.location.origin + "/s/?c=" + encodeURIComponent(state.code); }

    /** Este navegador passa a ser o host do encontro que acabou de nascer. */
    function enterAsHost(res, nickname) {
      state.code = res.session.id;
      state.saved = {
        participantId: res.hostParticipantId,
        participantToken: res.hostParticipantToken,
        hostToken: res.hostToken,
        nickname: nickname
      };
      persist();
      try { storage.setItem("gb.nickname", nickname); } catch (e) { /* segue */ }
      // Nada do encontro anterior vale pro novo.
      state.creating = false;
      state.again = null;
      state.missing = false;
      state.search = null;
      state.picks = {};
      state.when = "";
      state.whenTouched = false;
      state.showAll = false;
      state.open = {};
      state.rsvp = null;
      state.planned = null;
      state.plannedCustom = "";
      state.busy = null;
      // A URL passa a ser a do encontro: recarregar a página não cria outro.
      try { win.history.replaceState(null, "", "/s/?c=" + encodeURIComponent(state.code)); } catch (e) { /* segue */ }
      return setSession(res.session).then(render);
    }

    function createSession(nickname) {
      state.busy = "create";
      state.error = null;
      state.draftName = nickname;
      render();
      var body = { hostNickname: nickname, radiusMeters: state.radius, suggestedCategories: [], placesLimit: PLACES_LIMIT };
      var planned = plannedFields(plannedDate(state.planned, state.plannedCustom, new Date()));
      Object.keys(planned).forEach(function (key) { body[key] = planned[key]; });
      api("POST", "/api/v1/group-sessions", { body: body })
        .then(function (res) { return enterAsHost(res, nickname); })
        .catch(fail);
    }

    /** Abre a tela de marcar o próximo encontro com o mesmo grupo. */
    function startAgain() {
      state.again = {
        code: state.code,
        participantId: state.saved.participantId,
        participantToken: state.saved.participantToken,
        nickname: (me(state) || {}).nickname || state.saved.nickname || ""
      };
      state.creating = true;
      state.error = null;
      render();
    }

    function cancelAgain() {
      state.again = null;
      state.creating = false;
      state.error = null;
      render();
    }

    function createNext() {
      var from = state.again;
      state.busy = "create";
      state.error = null;
      render();
      var path = "/api/v1/group-sessions/" + encodeURIComponent(from.code) +
        "/participants/" + encodeURIComponent(from.participantId) + "/next";
      api("POST", path, {
        token: from.participantToken,
        body: plannedFields(plannedDate(state.planned, state.plannedCustom, new Date()))
      }).then(function (res) { return enterAsHost(res, from.nickname); }, function (err) {
        // Alguém marcou antes: volta pro combinado, que agora mostra o próximo.
        if (err instanceof ApiError && err.status === 409) {
          state.again = null;
          state.creating = false;
          state.busy = null;
          return refresh();
        }
        // O encontro anterior já expirou: cria um novo do zero, com o mesmo nome.
        if (err instanceof ApiError && err.status === 404) {
          state.again = null;
          state.saved = null;
          forget(storage, from.code);
          return createSession(from.nickname);
        }
        throw err;
      }).catch(fail);
    }

    // ---- presença no combinado

    /** A resposta desta pessoa na lista de presença, ou null se ainda não respondeu. */
    function myRsvp() {
      var list = state.session.rsvps || [];
      var mine = me(state);
      var id = mine ? mine.id : state.rsvp ? state.rsvp.rsvpId : null;
      for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
      return null;
    }

    function sendRsvp(going, name) {
      var mine = me(state);
      var call;
      if (mine) {
        call = api("POST", participantPath("/rsvp"), { token: state.saved.participantToken, body: { going: going } });
      } else if (state.rsvp && myRsvp()) {
        call = api("POST", sessionPath("/rsvps/" + encodeURIComponent(state.rsvp.rsvpId)),
          { rsvpToken: state.rsvp.rsvpToken, body: { going: going } });
      } else {
        call = api("POST", sessionPath("/rsvps"), { body: { nickname: name, going: going } }).then(function (res) {
          state.rsvp = { rsvpId: res.rsvpId, rsvpToken: res.rsvpToken, nickname: name };
          saveRsvp(storage, state.code, state.rsvp);
          try { storage.setItem("gb.nickname", name); } catch (e) { /* segue */ }
          return res.session;
        });
      }
      state.busy = "rsvp";
      state.error = null;
      render();
      call.then(function (session) {
        state.busy = null;
        return setSession(session).then(render);
      }).catch(fail);
    }

    function removeRsvp(rsvpId) {
      state.busy = "rsvp";
      state.error = null;
      render();
      api("DELETE", sessionPath("/rsvps/" + encodeURIComponent(rsvpId)), { hostToken: state.saved.hostToken })
        .then(function (session) {
          state.busy = null;
          return setSession(session).then(render);
        })
        .catch(fail);
    }

    function finalize() {
      state.busy = "finalize";
      state.error = null;
      render();
      api("POST", sessionPath("/finalize"), { hostToken: state.saved.hostToken }).then(function (res) {
        state.busy = null;
        state.search = res.searchSession;
        return setSession(res.groupSession).then(render);
      }).catch(fail);
    }

    function pin(externalId) {
      state.busy = "pin:" + externalId;
      state.error = null;
      render();
      var body = { externalId: externalId };
      var when = state.when ? new Date(state.when) : null;
      if (when && !isNaN(when.getTime())) body.scheduledFor = when.toISOString();
      api("POST", sessionPath("/pinned-place"), { hostToken: state.saved.hostToken, body: body })
        .then(function (session) {
          state.busy = null;
          return setSession(session).then(render);
        })
        .catch(fail);
    }

    function copyText(text, which) {
      var clipboard = win.navigator.clipboard;
      if (!clipboard || !clipboard.writeText) return;
      clipboard.writeText(text).then(function () {
        state.copied = which;
        render();
        win.setTimeout(function () {
          if (state.copied === which) { state.copied = null; render(); }
        }, 2000);
      }, function () { /* sem permissão: o link continua visível na tela */ });
    }

    /** Abre o compartilhamento do aparelho; sem ele, copia texto + link. */
    function shareOrCopy(text, url, which) {
      if (win.navigator.share) {
        win.navigator.share({ text: text, url: url }).catch(function () { /* cancelou */ });
      } else {
        copyText(text + " " + url, which);
      }
    }

    function sendLocation(point, label) {
      return api("POST", participantPath("/location"), { token: state.saved.participantToken, body: { location: point } })
        .then(function (session) {
          state.saved.locationLabel = label;
          // O servidor só devolve o ponto arredondado (~1 km) — é o que os
          // outros veem. Pra distância "de você" guardamos o exato aqui.
          state.saved.myPoint = { latitude: point.latitude, longitude: point.longitude };
          persist();
          // Endereço digitado fica guardado neste navegador pro próximo encontro.
          if (label) {
            try {
              storage.setItem("gb.lastStart", JSON.stringify({ latitude: point.latitude, longitude: point.longitude, label: label }));
            } catch (e) { /* segue */ }
          }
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
      var preferences = {};
      if (state.vibe) preferences.vibe = state.vibe;
      if (state.budget) preferences.budget = state.budget;
      var answered = chosen.length > 0 || state.vibe || state.budget;
      // Sem nenhuma resposta é o mesmo que pular: nada é enviado.
      if (skip || !answered) { done(); return; }
      state.busy = "prefs";
      state.error = null;
      render();
      var body = { votes: chosen };
      if (state.vibe || state.budget) body.preferences = preferences;
      api("POST", participantPath("/votes"), { token: state.saved.participantToken, body: body })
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

    function viewCreate() {
      var remembered = "";
      try { remembered = storage.getItem("gb.nickname") || ""; } catch (e) { remembered = ""; }
      var input = h(doc, "input", {
        class: "text", type: "text", id: "nickname", maxlength: "40", autocomplete: "nickname",
        placeholder: t.namePlaceholder, value: state.draftName !== null ? state.draftName : remembered
      });
      var submit = function () {
        var name = input.value.trim();
        if (name) createSession(name); else input.focus();
      };
      input.addEventListener("keydown", function (e) { if (e.key === "Enter") submit(); });
      var chips = RADII.map(function (r) {
        return h(doc, "button", {
          class: "chip", type: "button", text: formatDistance(r, lang), "data-radius": String(r),
          "aria-pressed": state.radius === r ? "true" : "false",
          onclick: function (e) {
            state.radius = r;
            var all = e.currentTarget.parentNode.children;
            for (var i = 0; i < all.length; i++) all[i].setAttribute("aria-pressed", all[i] === e.currentTarget ? "true" : "false");
          }
        });
      });
      if (state.again) {
        // Próximo encontro do mesmo grupo: nome e raio vêm do anterior.
        return [
          title(t.againTitle), para(t.againBody),
          h(doc, "div", { class: "card stack" }, plannedField().concat([
            errorBox(),
            h(doc, "button", {
              class: "btn btn-primary", type: "button", id: "create-next", onclick: createNext,
              disabled: state.busy === "create", text: state.busy === "create" ? t.creating : t.againCreate
            }),
            button(t.back, "btn-ghost", cancelAgain, state.busy === "create")
          ]))
        ];
      }
      return [
        title(t.createTitle), para(t.createBody),
        h(doc, "div", { class: "card stack" }, [
          h(doc, "label", { class: "field-label", for: "nickname", text: t.nameLabel }),
          input,
          h(doc, "div", { class: "field-label", text: t.radiusLabel }),
          h(doc, "div", { class: "chips" }, chips)
        ].concat(plannedField(), [
          errorBox(),
          button(state.busy === "create" ? t.creating : t.create, "btn-primary", submit, state.busy === "create")
        ])),
        h(doc, "p", { class: "note", text: t.privacy })
      ];
    }

    /**
     * "Quando?" — opcional, uma resposta só; tocar de novo desmarca. Com a
     * data, a busca deixa de fora lugar fechado nesse horário.
     */
    function plannedField() {
      var now = new Date();
      var options = [
        ["now", t.plannedNow],
        ["tonight", tonightIsTomorrow(now) ? t.plannedTomorrow : t.plannedTonight],
        ["custom", t.plannedCustom]
      ];
      var custom = h(doc, "input", {
        class: "text", type: "datetime-local", id: "planned", value: state.plannedCustom,
        min: toLocalInput(now), max: toLocalInput(new Date(now.getTime() + 28 * 24 * 60 * 60 * 1000)),
        hidden: state.planned !== "custom",
        oninput: function (e) { state.plannedCustom = e.currentTarget.value; }
      });
      var chips = options.map(function (option) {
        return h(doc, "button", {
          class: "chip", type: "button", text: option[1], "data-planned": option[0],
          "aria-pressed": state.planned === option[0] ? "true" : "false",
          onclick: function (e) {
            state.planned = state.planned === option[0] ? null : option[0];
            var all = e.currentTarget.parentNode.children;
            for (var i = 0; i < all.length; i++) {
              all[i].setAttribute("aria-pressed", all[i] === e.currentTarget && state.planned ? "true" : "false");
            }
            custom.hidden = state.planned !== "custom";
            if (state.planned === "custom") custom.focus();
          }
        });
      });
      return [
        h(doc, "div", { class: "field-label", text: t.plannedLabel }),
        h(doc, "div", { class: "chips" }, chips),
        custom,
        h(doc, "p", { class: "note", text: t.plannedHint })
      ];
    }

    /** "sábado, 12 de dezembro às 20:00" */
    function formatWhen(iso) {
      return new Date(iso).toLocaleString(lang === "pt" ? "pt-BR" : "en",
        { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
    }

    /** A data planejada, enquanto ainda está por vir. "Agora" e datas passadas não viram frase. */
    function plannedNote() {
      var planned = state.session && state.session.plannedFor;
      if (!planned || new Date(planned).getTime() < Date.now() + 30 * 60 * 1000) return null;
      return h(doc, "p", { class: "note", id: "planned-for", text: fmt(t.plannedFor, formatWhen(planned)) });
    }

    /** Card que leva ao próximo encontro do mesmo grupo, quando alguém já marcou. */
    function nextCard() {
      var next = parseCode(String((state.session && state.session.nextSessionId) || ""));
      if (!next) return null;
      return h(doc, "div", { class: "card stack", id: "next-meetup" }, [
        h(doc, "div", { class: "label", text: t.nextTitle }),
        h(doc, "a", { class: "btn btn-primary", href: "/s/?c=" + encodeURIComponent(next), text: t.nextGo, "data-action": "next" })
      ]);
    }

    function createLink() {
      return h(doc, "a", { class: "btn btn-ghost", href: "/s/?new=1", text: t.createInstead, "data-action": "create" });
    }

    function inviteCard() {
      var link = inviteLink();
      return h(doc, "div", { class: "card stack", id: "invite-card" }, [
        h(doc, "div", { class: "label", text: t.inviteLabel }),
        h(doc, "div", { class: "invite-link", id: "invite-link", text: link.replace(/^https?:\/\//, "") }),
        button(state.copied === "invite" ? t.linkCopied : t.copyLink, "btn-ghost", function () { copyText(link, "invite"); }),
        win.navigator.share ? button(t.shareLink, "btn-ghost", function () {
          win.navigator.share({ text: t.shareText, url: link }).catch(function () { /* cancelou */ });
        }) : null
      ]);
    }

    function viewLocation() {
      var busy = !!state.busy;
      var input = h(doc, "input", { class: "text", type: "text", id: "address", maxlength: "256", autocomplete: "street-address", placeholder: t.addressPlaceholder });
      var submit = function () {
        var text = input.value.trim();
        if (text.length >= 3) useAddress(text); else input.focus();
      };
      input.addEventListener("keydown", function (e) { if (e.key === "Enter") submit(); });
      var last = loadLastStart(storage);
      var same = last ? h(doc, "button", {
        class: "btn btn-primary", type: "button", id: "same-start", disabled: busy,
        text: state.busy === "same" ? t.sending : fmt(t.sameStart, last.label),
        onclick: function () {
          state.busy = "same";
          state.error = null;
          render();
          sendLocation({ latitude: last.latitude, longitude: last.longitude }, last.label).catch(fail);
        }
      }) : null;
      return [
        title(t.locationTitle), para(t.locationBody),
        h(doc, "div", { class: "card stack" }, [
          same,
          h(doc, "button", {
            class: "btn " + (last ? "btn-ghost" : "btn-primary"), type: "button", id: "use-gps", disabled: busy,
            text: state.busy === "gps" ? t.locating : t.useGps, onclick: useGps
          }),
          h(doc, "label", { class: "field-label", for: "address", text: t.addressLabel }),
          input,
          errorBox(),
          h(doc, "button", {
            class: "btn btn-ghost", type: "button", id: "use-address", disabled: busy,
            text: state.busy === "address" ? t.searching : t.useAddress, onclick: submit
          })
        ])
      ];
    }

    function viewPrefs() {
      var chips = CATEGORIES.map(function (c) {
        return h(doc, "button", {
          class: "chip", type: "button", text: t.doing[c], "data-category": c,
          "aria-pressed": state.categories[c] ? "true" : "false",
          onclick: function (e) {
            state.categories[c] = !state.categories[c];
            e.currentTarget.setAttribute("aria-pressed", state.categories[c] ? "true" : "false");
          }
        });
      });
      // Uma resposta só; tocar de novo na marcada desmarca ("tanto faz").
      var single = function (key, values, labels) {
        return values.map(function (value) {
          return h(doc, "button", {
            class: "chip", type: "button", text: labels[value], "data-pref": key + ":" + value,
            "aria-pressed": state[key] === value ? "true" : "false",
            onclick: function (e) {
              state[key] = state[key] === value ? null : value;
              var all = e.currentTarget.parentNode.children;
              for (var i = 0; i < all.length; i++) {
                all[i].setAttribute("aria-pressed", all[i] === e.currentTarget && state[key] ? "true" : "false");
              }
            }
          });
        });
      };
      return [
        title(t.prefsTitle), para(t.prefsBody),
        h(doc, "div", { class: "card stack" }, [
          h(doc, "div", { class: "field-label", text: t.doLabel }),
          h(doc, "div", { class: "chips" }, chips),
          h(doc, "div", { class: "field-label", text: t.vibeLabel }),
          h(doc, "div", { class: "chips" }, single("vibe", VIBES, t.vibe)),
          h(doc, "div", { class: "field-label", text: t.budgetLabel }),
          h(doc, "div", { class: "chips" }, single("budget", BUDGETS, t.budget)),
          h(doc, "p", { class: "note", text: t.budgetHint }),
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
      var host = isHost();
      var missing = (state.session.participants || [])
        .filter(function (p) { return !p.location; })
        .map(function (p) { return p.nickname; });
      return [
        title(host ? t.hostWaitingTitle : t.waitingTitle), para(host ? t.hostWaitingBody : t.waitingBody),
        plannedNote(),
        host ? inviteCard() : null,
        warning ? h(doc, "div", { class: "notice", text: warning }) : null,
        peopleList(),
        h(doc, "p", { class: "note", text: label ? fmt(t.usingAddress, label) : t.usingGps }),
        errorBox(),
        host && missing.length ? h(doc, "p", { class: "note", id: "missing-locations", text: fmt(t.missingLocations, missing.join(", ")) }) : null,
        host ? h(doc, "button", {
          class: "btn btn-primary", type: "button", id: "find-places",
          text: state.busy === "finalize" ? t.finding : t.findPlaces,
          onclick: finalize, disabled: !!state.busy || missing.length > 0
        }) : null,
        button(t.changeLocation, "btn-ghost", function () { state.editingLocation = true; state.error = null; render(); })
      ];
    }

    /**
     * Quanto anda quem vem de mais longe, por lugar. Quando o número é o mesmo
     * em todos (comum na cidade, com lugares próximos uns dos outros), repetir
     * a frase em cada card é ruído: vira uma linha só, acima da lista.
     *
     * @return {{common: (string|null), byId: Object<string, string>}}
     */
    function fairness(places) {
      var byId = {};
      var kms = [];
      places.forEach(function (place) {
        var farthest = farthestTripMeters(state.session && state.session.participants, place);
        if (farthest === null) return;
        var km = farthest < 1000 ? 0 : Math.round(farthest / 1000);
        kms.push(km);
        byId[place.externalId] = km === 0 ? t.allNear : fmt(t.farthest, km);
      });
      if (kms.length < 2 || kms.some(function (km) { return km !== kms[0]; })) return { common: null, byId: byId };
      return { common: kms[0] === 0 ? t.allNearAll : fmt(t.farthestAll, kms[0]), byId: {} };
    }

    /**
     * Aberto ou fechado. Quando a busca soube a hora do encontro, vale essa
     * hora; "aberto agora" só faz sentido se o encontro é pra já.
     */
    function openLabel(place) {
      var x = place.extra || {};
      if (x.openAtMeetup === "true") return t.openAtMeetup;
      if (x.openAtMeetup === "false") return t.closedAtMeetup;
      var planned = state.session && state.session.plannedFor;
      var soon = !planned || new Date(planned).getTime() - Date.now() < 2 * 60 * 60 * 1000;
      if (!soon) return null;
      if (x.openNow === "true") return t.openNow;
      if (x.openNow === "false") return t.closedNow;
      return null;
    }

    /**
     * Card de um lugar: nome e duas linhas (o que é, nota e preço; distância e
     * horário). Endereço, trajeto do grupo e o link do mapa ficam em
     * "Detalhes" — menos no combinado, onde o endereço é a informação.
     *
     * @param opts {{votable, isFinal, hostTools: {likes}, fairText, suggested, reason}}
     */
    function placeCard(place, mine, opts) {
      opts = opts || {};
      var x = place.extra || {};
      var locale = lang === "pt" ? "pt-BR" : "en";
      var what = [t.cat[place.category] || place.category];
      if (x.rating) {
        var count = parseInt(x.userRatingCount, 10);
        what.push(fmt(t.rating, formatRating(x.rating, lang)) + (count > 0 ? " (" + count.toLocaleString(locale) + ")" : ""));
      }
      var price = priceLabel(place, t.free);
      if (price) what.push(price);

      var where = [];
      // O ponto exato fica só neste navegador; o do servidor é aproximado e some
      // quando o lugar é combinado.
      var from = (mine && state.saved && state.saved.myPoint) || (mine && mine.location) || null;
      if (from) where.push(fmt(t.fromYou, formatDistance(distanceMeters(from, place.location), lang)));
      var open = openLabel(place);
      if (open) where.push(open);

      var lines = [h(doc, "div", { class: "meta what", text: what.join(" · ") })];
      if (where.length) lines.push(h(doc, "div", { class: "meta where", text: where.join(" · ") }));
      if (opts.reason) lines.push(h(doc, "div", { class: "meta reason", text: opts.reason }));

      var address = placeAddress(place);
      var extra = [];
      if (address) extra.push(h(doc, "div", { class: "meta address", text: address }));
      if (opts.fairText) extra.push(h(doc, "div", { class: "meta fair", text: opts.fairText }));
      // No combinado a contagem já está na primeira linha; nos detalhes ela vem por extenso.
      if (!opts.isFinal && x.rating && parseInt(x.userRatingCount, 10) > 0) {
        extra.push(h(doc, "div", { class: "meta", text: fmt(t.reviews, parseInt(x.userRatingCount, 10).toLocaleString(locale)) }));
      }
      extra.push(h(doc, "div", { class: "meta" }, [
        h(doc, "a", { href: mapsUrl(place), target: "_blank", rel: "noopener noreferrer", text: t.openMaps })
      ]));
      var details = opts.isFinal ? extra : [h(doc, "details", {
        class: "more", open: !!state.open[place.externalId],
        ontoggle: function (e) { state.open[place.externalId] = e.currentTarget.open; }
      }, [h(doc, "summary", { text: t.details })].concat(extra))];

      var actions = null;
      if (opts.votable) {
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
      if (opts.hostTools) {
        var n = opts.hostTools.likes;
        lines.push(h(doc, "div", { class: "meta likes" + (n === 0 ? " none" : ""), text: n === 0 ? t.likesNone : n === 1 ? t.likesOne : fmt(t.likesMany, n) }));
        var pinning = state.busy === "pin:" + place.externalId;
        actions = h(doc, "div", { class: "actions" }, [
          h(doc, "button", {
            class: "chip", type: "button", "data-action": "pin", text: pinning ? t.pinning : t.pinHere,
            onclick: function () { pin(place.externalId); }, disabled: !!state.busy
          })
        ]);
      }
      return h(doc, "div", {
        class: "place" + (opts.isFinal ? " final" : "") + (opts.suggested ? " suggested" : ""),
        "data-place": place.externalId
      }, [
        opts.suggested ? h(doc, "div", { class: "tag", text: t.suggested }) : null,
        h(doc, "h2", { text: place.name || t.cat[place.category] || "" })
      ].concat(lines, details, [actions]));
    }

    function searchNotes() {
      var search = state.search;
      if (!search) return null;
      var notes = [];
      // Veio de um polo distante: é isso que explica, não "ampliamos o raio".
      if (search.anchorDistanceMeters) {
        notes.push(fmt(t.anchored, formatDistance(search.anchorDistanceMeters, lang)));
      } else if (search.requestedRadiusMeters && search.requestedRadiusMeters < search.radiusMeters) {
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
      var host = isHost();
      var head;
      var cards;
      var fair = fairness(places);
      if (!voted && !state.showAll && places.length > 1) {
        // Primeiro a sugestão: uma decisão de um toque, com o motivo. A lista
        // inteira fica a um toque de distância pra quem quiser comparar.
        var best = places[0];
        var reasons = suggestionReasons(t, lang, places, state.session.participants);
        return [
          title(t.suggestionTitle, true), para(t.suggestionBody),
          searchNotes(),
          placeCard(best, mine, { suggested: true, reason: fmt(t.why, reasons.join("; ")), fairText: fair.byId[best.externalId] }),
          attribution([best]),
          errorBox(),
          h(doc, "button", {
            class: "btn btn-primary", type: "button", id: "accept-suggestion", disabled: !!state.busy,
            text: state.busy === "votes" ? t.sending : t.acceptSuggestion,
            onclick: function () {
              state.picks = {};
              state.picks[best.externalId] = "LIKE";
              sendVotes();
            }
          }),
          h(doc, "button", {
            class: "btn btn-ghost", type: "button", id: "see-others", disabled: !!state.busy,
            text: fmt(t.seeOthers, places.length - 1),
            onclick: function () { state.showAll = true; render(); win.scrollTo(0, 0); }
          })
        ];
      }
      if (voted && host) {
        // Quem criou o encontro vê o placar e fecha o lugar, com os mais votados primeiro.
        var counts = likeCounts(state.session);
        var cast = state.session.placeVotes || {};
        var pending = (state.session.participants || [])
          .filter(function (p) { return !p.addedByHost && !Object.prototype.hasOwnProperty.call(cast, p.id); })
          .map(function (p) { return p.nickname; });
        var ranked = places.map(function (p, i) { return { place: p, index: i, likes: counts[p.externalId] || 0 }; })
          .sort(function (a, b) { return b.likes - a.likes || a.index - b.index; });
        // A data dita na criação já vem preenchida; o host pode trocar.
        var planned = state.session.plannedFor ? new Date(state.session.plannedFor) : null;
        if (!state.whenTouched && !state.when && planned && planned.getTime() > Date.now()) {
          state.when = toLocalInput(planned);
        }
        var whenInput = h(doc, "input", {
          class: "text", type: "datetime-local", id: "when", value: state.when,
          oninput: function (e) { state.when = e.currentTarget.value; state.whenTouched = true; },
          onfocus: function () { state.editingWhen = true; },
          onblur: function () { state.editingWhen = false; }
        });
        head = [
          title(t.hostVotedTitle, true),
          h(doc, "p", { id: "pending-votes", text: pending.length ? fmt(t.hostVotedWaiting, pending.join(", ")) : t.hostVotedAll }),
          h(doc, "div", { class: "card stack" }, [
            h(doc, "label", { class: "field-label", for: "when", text: t.whenLabel }),
            whenInput
          ])
        ];
        cards = ranked.map(function (r) {
          return placeCard(r.place, mine, { hostTools: { likes: r.likes }, fairText: fair.byId[r.place.externalId] });
        });
      } else {
        head = voted
          ? [title(t.votesSentTitle, true), para(t.votesSentBody)]
          : [title(t.resultsTitle, true), para(host ? t.hostResultsBody : t.resultsBody)];
        // A lista já vem do melhor pro pior: o primeiro é a recomendação.
        cards = places.map(function (p, i) {
          return placeCard(p, mine, {
            votable: !voted, fairText: fair.byId[p.externalId], suggested: !voted && i === 0 && places.length > 1
          });
        });
      }
      var marked = places.filter(function (p) { return state.picks[p.externalId]; }).length;
      return head.concat([
        searchNotes(),
        fair.common ? h(doc, "p", { class: "note", id: "fair-common", text: fair.common }) : null,
        h(doc, "div", { class: "stack" }, cards),
        attribution(places),
        errorBox(),
        voted ? null : h(doc, "div", { class: "sticky-bar" }, [
          h(doc, "button", {
            class: "btn btn-primary", type: "button", id: "send-votes", onclick: sendVotes, disabled: !!state.busy,
            text: state.busy === "votes" ? t.sending : marked > 0 ? fmt(t.sendVotesCount, marked) : t.sendVotes
          })
        ])
      ]);
    }

    /** "Você vai?" — participante responde com um toque; visitante informa o nome antes. */
    function rsvpCard() {
      var mine = me(state);
      var answer = myRsvp();
      var busy = state.busy === "rsvp";
      var nameInput = null;
      if (!mine && !answer) {
        var remembered = "";
        try { remembered = storage.getItem("gb.nickname") || ""; } catch (e) { remembered = ""; }
        nameInput = h(doc, "input", {
          class: "text", type: "text", id: "rsvp-name", maxlength: "40", autocomplete: "nickname",
          placeholder: t.namePlaceholder, value: remembered, "aria-label": t.nameLabel
        });
      }
      var make = function (going, label) {
        return h(doc, "button", {
          class: "chip", type: "button", text: label, "data-rsvp": going ? "yes" : "no", disabled: busy,
          "aria-pressed": answer && answer.going === going ? "true" : "false",
          onclick: function () {
            var name = nameInput ? nameInput.value.trim() : null;
            if (nameInput && !name) { nameInput.focus(); return; }
            sendRsvp(going, name);
          }
        });
      };
      return h(doc, "div", { class: "card stack", id: "rsvp" }, [
        h(doc, "div", { class: "label", text: t.rsvpQuestion }),
        nameInput,
        h(doc, "div", { class: "chips rsvp-choice" }, [make(true, t.rsvpYes), make(false, t.rsvpNo)])
      ]);
    }

    /** Quem vai, quem não vai e quem ainda não respondeu. */
    function goingCard() {
      var rsvps = state.session.rsvps || [];
      var going = rsvps.filter(function (r) { return r.going; });
      var notGoing = rsvps.filter(function (r) { return !r.going; }).map(function (r) { return r.nickname; });
      var answered = {};
      rsvps.forEach(function (r) { if (r.participantId) answered[r.participantId] = true; });
      var silent = (state.session.participants || [])
        .filter(function (p) { return !answered[p.id]; })
        .map(function (p) { return p.nickname; });
      var host = isHost();
      var rows = going.map(function (r) {
        return h(doc, "li", {}, [
          h(doc, "span", { class: "who", text: r.nickname }),
          // O host tira da lista o nome de um visitante que não devia estar ali.
          host && !r.participantId ? h(doc, "button", {
            class: "remove", type: "button", text: "×", "aria-label": fmt(t.rsvpRemove, r.nickname),
            disabled: state.busy === "rsvp", onclick: function () { removeRsvp(r.id); }
          }) : null
        ]);
      });
      return h(doc, "div", { class: "card", id: "going" }, [
        h(doc, "div", { class: "label", text: fmt(t.rsvpGoing, going.length) }),
        rows.length ? h(doc, "ul", { class: "people" }, rows) : h(doc, "p", { class: "note", text: t.rsvpNobody }),
        notGoing.length ? h(doc, "p", { class: "note", id: "not-going", text: fmt(t.rsvpNotGoing, notGoing.join(", ")) }) : null,
        silent.length ? h(doc, "p", { class: "note", id: "no-answer", text: fmt(t.rsvpNoAnswer, silent.join(", ")) }) : null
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
      var participant = !!me(state);
      var hasNext = !!state.session.nextSessionId;
      return [
        title(t.finalTitle, true),
        when ? para(fmt(t.finalWhen, when)) : null,
        nextCard(),
        placeCard(place, me(state), { isFinal: true }),
        attribution([place]),
        errorBox(),
        rsvpCard(),
        goingCard(),
        link(t.directions, directionsUrl(place), "directions", true),
        link(t.ride, rideUrl(place), "ride", false),
        link(t.call, phoneUrl(place), "call", false),
        link(t.website, websiteUrl(place), "website", false),
        state.session.scheduledFor
          ? link(t.addToCalendar, calendarUrl(fmt(t.calendarTitle, place.name || ""), place, state.session.scheduledFor, sessionLink()), "calendar", false)
          : null,
        h(doc, "button", {
          class: "btn btn-ghost", type: "button", "data-action": "share",
          text: state.copied === "final" ? t.linkCopied : t.shareFinal,
          onclick: function () {
            var text = when ? fmt(t.shareFinalTextWhen, place.name || "", when) : fmt(t.shareFinalText, place.name || "");
            shareOrCopy(text, sessionLink(), "final");
          }
        }),
        // Quem participou marca o próximo com o mesmo grupo; quem só recebeu o
        // link pode criar o seu.
        participant && !hasNext ? h(doc, "button", {
          class: "btn btn-ghost", type: "button", id: "again", text: t.again, onclick: startAgain
        }) : null,
        participant ? null : createLink()
      ];
    }

    function render() {
      var view = currentView(state);
      var parts;
      if (view === "create") parts = viewCreate();
      else if (view === "missing") parts = [title(t.notFoundTitle, true), para(t.notFoundBody), createLink()];
      else if (view === "loading") parts = [title(t.loading, true), errorBox()];
      else if (view === "closed") parts = [title(t.closedTitle, true), para(t.closedBody), nextCard(), createLink()];
      else if (view === "pending") parts = [title(t.pendingTitle, true), para(t.pendingBody), nextCard()];
      else if (view === "join") parts = viewJoin();
      else if (view === "location") parts = viewLocation();
      else if (view === "prefs") parts = viewPrefs();
      else if (view === "waiting") parts = viewWaiting();
      else if (view === "results") parts = viewResults(false);
      else if (view === "voted") parts = viewResults(true);
      else parts = viewFinal();

      if (lastView && view !== lastView && doc.hidden) doc.title = t.titleNudge;
      lastView = view;
      root.setAttribute("data-view", view);
      while (root.firstChild) root.removeChild(root.firstChild);
      parts.forEach(function (node) { if (node) root.appendChild(node); });
      schedulePoll();
    }

    doc.addEventListener("visibilitychange", function () {
      if (doc.hidden) { win.clearTimeout(timer); return; }
      doc.title = baseTitle;
      if (state.code && !state.missing) refresh().catch(function () { schedulePoll(); });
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
    currentView: currentView,
    likeCounts: likeCounts,
    farthestTripMeters: farthestTripMeters,
    calendarUrl: calendarUrl,
    plannedDate: plannedDate,
    plannedFields: plannedFields,
    priceLabel: priceLabel,
    suggestionReasons: suggestionReasons,
    prune: prune
  };

  if (typeof document !== "undefined" && document.getElementById("app")) {
    start(document, global);
  }
})(typeof window !== "undefined" ? window : globalThis);
