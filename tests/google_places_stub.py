"""Faz o papel da Places API (New) do Google no teste de aceitação.

Não é um mock que devolve sempre a mesma coisa: valida o pedido como o Google
valida (cabeçalhos, field mask, nomes de tipo, limites) e responde com um
cadastro fictício filtrado por raio, tipo principal e ordenação. Pedido fora do
formato leva 400, e o backend cai no fallback — o teste de aceitação confere
que isso NÃO aconteceu.

O cadastro tem três regiões, pensadas para os cenários de aceitação:

  CIDADE   lugares bons e ruins num raio de 2 km (a banca "Bar do Zezinho", o
           restaurante que fechou, o caro demais…), com horário de
           funcionamento: o bistrô que só abre no almoço, o café que fecha
           às 19h, o bar que vira a meia-noite
  POLO     um centrinho comercial sozinho, a ~12 km de um ponto sem nada
  ERMO     um único lugar ruim, sem mais nada em 50 km

    python3 tests/google_places_stub.py        # escuta em 127.0.0.1:8903

GET /_calls devolve os pedidos recebidos; POST /_reset limpa a lista.
"""
import json
import math
from http.server import BaseHTTPRequestHandler, HTTPServer

# Tipos da "Table A" que este cadastro e o backend usam. Nome fora daqui = 400.
TABLE_A = {
    "restaurant", "italian_restaurant", "japanese_restaurant", "pizza_restaurant", "fine_dining_restaurant",
    "fast_food_restaurant", "steak_house", "bistro", "bar", "pub", "wine_bar", "cafe", "coffee_shop",
    "night_club", "dance_hall", "concert_hall", "performing_arts_theater", "movie_theater", "bowling_alley",
    "convenience_store", "store",
}
# Tipo específico -> tipo geral: pedir o geral traz também o específico.
GENERAL = {
    "italian_restaurant": "restaurant", "japanese_restaurant": "restaurant", "pizza_restaurant": "restaurant",
    "fine_dining_restaurant": "restaurant", "fast_food_restaurant": "restaurant", "steak_house": "restaurant",
    "bistro": "restaurant", "wine_bar": "bar",
}
VALID_FIELDS = {
    "places.id", "places.displayName", "places.location", "places.types", "places.primaryType",
    "places.businessStatus", "places.rating", "places.userRatingCount", "places.priceLevel",
    "places.currentOpeningHours", "places.formattedAddress", "places.nationalPhoneNumber",
    "places.websiteUri", "places.photos",
}
BODY_KEYS = {
    "includedTypes", "excludedTypes", "includedPrimaryTypes", "excludedPrimaryTypes", "maxResultCount",
    "locationRestriction", "rankPreference", "languageCode", "regionCode",
}

CIDADE = (-23.5690, -46.6455)
POLO = (-23.5200, -46.8700)
ERMO = (-22.0000, -47.9000)


def offset(base, north_m, east_m):
    lat = base[0] + north_m / 111_320.0
    lng = base[1] + east_m / (111_320.0 * math.cos(math.radians(base[0])))
    return lat, lng


EVERY_DAY = range(7)
MON_TO_SAT = range(1, 7)
TUE_TO_SAT = range(2, 7)
THU_TO_SUN = (4, 5, 6, 0)


def weekly(days, opens, closes):
    """Períodos como a Places API devolve em currentOpeningHours.periods: dia 0 =
    domingo; quem fecha depois da meia-noite fecha no dia seguinte."""
    open_h, open_m = (int(x) for x in opens.split(":"))
    close_h, close_m = (int(x) for x in closes.split(":"))
    periods = []
    for day in days:
        close_day = day if (close_h, close_m) > (open_h, open_m) else (day + 1) % 7
        periods.append({
            "open": {"day": day, "hour": open_h, "minute": open_m},
            "close": {"day": close_day, "hour": close_h, "minute": close_m},
        })
    return periods


def place(pid, name, primary, types, base, north, east, rating=None, reviews=None, price=None,
          status="OPERATIONAL", open_now=True, hours=None):
    lat, lng = offset(base, north, east)
    return {
        "id": pid, "name": name, "primaryType": primary, "types": types, "lat": lat, "lng": lng,
        "rating": rating, "reviews": reviews, "price": price, "status": status, "openNow": open_now,
        "hours": hours,
    }


PLACES = [
    # ---- CIDADE: os que devem aparecer
    place("r1", "Cantina da Nona", "italian_restaurant", ["italian_restaurant", "restaurant", "food"], CIDADE, 300, 0, 4.6, 1840, "PRICE_LEVEL_MODERATE",
          hours=weekly(EVERY_DAY, "11:30", "23:00")),
    place("r2", "Sushi Liberdade", "japanese_restaurant", ["japanese_restaurant", "restaurant", "food"], CIDADE, 0, 600, 4.5, 920, "PRICE_LEVEL_EXPENSIVE",
          hours=weekly(EVERY_DAY, "18:00", "23:30")),
    # Só almoço: bom, mas fechado num encontro à noite.
    place("r3", "Bistrô Jardim", "bistro", ["bistro", "restaurant", "food"], CIDADE, -500, 0, 4.4, 310, "PRICE_LEVEL_MODERATE", open_now=False,
          hours=weekly(MON_TO_SAT, "11:30", "15:00")),
    # Pior que o bistrô em nota e avaliações, mas abre à noite.
    place("r4", "Parrilla Sul", "steak_house", ["steak_house", "restaurant", "food"], CIDADE, -600, 300, 4.3, 280, "PRICE_LEVEL_MODERATE",
          hours=weekly(EVERY_DAY, "18:00", "00:00")),
    place("b3", "Empório dos Vinhos", "wine_bar", ["wine_bar", "bar"], CIDADE, 200, -300, 4.7, 640, "PRICE_LEVEL_EXPENSIVE",
          hours=weekly(TUE_TO_SAT, "17:00", "00:00")),
    place("b4", "Pub do Centro", "pub", ["pub", "bar"], CIDADE, -200, 400, 4.3, 1500, "PRICE_LEVEL_INEXPENSIVE",
          hours=weekly(EVERY_DAY, "17:00", "02:00")),
    place("c1", "Café Coado", "coffee_shop", ["coffee_shop", "cafe"], CIDADE, 100, 100, 4.6, 410, "PRICE_LEVEL_INEXPENSIVE",
          hours=weekly(EVERY_DAY, "08:00", "19:00")),
    # Sem horário cadastrado: a busca não sabe, então não descarta.
    place("m1", "Sala São Jorge", "concert_hall", ["concert_hall"], CIDADE, 700, -200, 4.6, 500),
    # ---- CIDADE: os que NÃO devem aparecer
    # A banca: o dono cadastrou como bar, mas é loja de conveniência, com duas avaliações.
    place("x1", "Bar do Zezinho", "bar", ["bar", "convenience_store", "store"], CIDADE, 50, 50, 5.0, 2, "PRICE_LEVEL_INEXPENSIVE"),
    place("x2", "Boteco Novo", "bar", ["bar"], CIDADE, -100, -100, 5.0, 3),
    place("x3", "Restaurante Que Fechou", "restaurant", ["restaurant", "food"], CIDADE, 150, 250, 4.5, 800, status="CLOSED_PERMANENTLY"),
    place("x4", "Burger Rápido", "fast_food_restaurant", ["fast_food_restaurant", "restaurant", "food"], CIDADE, -300, 200, 4.3, 5000, "PRICE_LEVEL_INEXPENSIVE"),
    place("x5", "Le Très Cher", "fine_dining_restaurant", ["fine_dining_restaurant", "restaurant", "food"], CIDADE, 0, -400, 4.8, 2100, "PRICE_LEVEL_VERY_EXPENSIVE"),
    place("x6", "Balada Trovão", "night_club", ["night_club"], CIDADE, 400, 300, 4.7, 3000),
    place("x7", "Restaurante Nota Baixa", "restaurant", ["restaurant", "food"], CIDADE, -400, -300, 2.9, 600),
    # ---- POLO: um centrinho a ~12 km de um ponto sem nada em volta
    place("h1", "Churrascaria do Trevo", "steak_house", ["steak_house", "restaurant", "food"], POLO, 0, 0, 4.5, 700, "PRICE_LEVEL_MODERATE"),
    place("h2", "Pizzaria Estação", "pizza_restaurant", ["pizza_restaurant", "restaurant", "food"], POLO, 400, 0, 4.4, 350, "PRICE_LEVEL_MODERATE"),
    place("h3", "Bar da Praça", "bar", ["bar"], POLO, 0, 700, 4.2, 260, "PRICE_LEVEL_INEXPENSIVE"),
    place("h4", "Lanchonete Ruim", "restaurant", ["restaurant", "food"], POLO, 200, 100, 2.8, 40),
    # ---- ERMO: só existe isto em 50 km
    place("e1", "Bar do Fim do Mundo", "bar", ["bar"], ERMO, 3000, 0, 3.0, 4, hours=weekly(THU_TO_SUN, "18:00", "23:00")),
]

CALLS = []


def meters(lat1, lng1, lat2, lng2):
    r = 6_371_000.0
    d_lat = math.radians(lat2 - lat1)
    d_lng = math.radians(lng2 - lng1)
    h = math.sin(d_lat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lng / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


class Invalid(Exception):
    pass


def search(body, headers):
    if not headers.get("X-Goog-Api-Key"):
        raise Invalid("API key not valid")
    mask = headers.get("X-Goog-FieldMask")
    if not mask:
        raise Invalid("FieldMask is a required parameter")
    for field in mask.split(","):
        if field.strip() not in VALID_FIELDS:
            raise Invalid("Request contains an invalid argument: field " + field)
    for key in body:
        if key not in BODY_KEYS:
            raise Invalid("Unknown name \"" + key + "\": Cannot find field.")
    for key in ("includedTypes", "excludedTypes", "includedPrimaryTypes", "excludedPrimaryTypes"):
        values = body.get(key, [])
        if not isinstance(values, list) or len(values) > 50:
            raise Invalid(key + " must be a list of up to 50 types")
        for value in values:
            if value not in TABLE_A:
                raise Invalid("Unsupported types: " + str(value))
    count = body.get("maxResultCount", 20)
    if not isinstance(count, int) or not 1 <= count <= 20:
        raise Invalid("maxResultCount must be between 1 and 20")
    rank = body.get("rankPreference", "POPULARITY")
    if rank not in ("POPULARITY", "DISTANCE"):
        raise Invalid("Invalid rankPreference")
    try:
        circle = body["locationRestriction"]["circle"]
        lat, lng = float(circle["center"]["latitude"]), float(circle["center"]["longitude"])
        radius = float(circle["radius"])
    except (KeyError, TypeError, ValueError):
        raise Invalid("locationRestriction.circle is required")
    if not 0 < radius <= 50_000:
        raise Invalid("radius must be between 0.0 and 50000.0")

    primary = body.get("includedPrimaryTypes")
    secondary = body.get("includedTypes")
    found = []
    for p in PLACES:
        distance = meters(lat, lng, p["lat"], p["lng"])
        if distance > radius:
            continue
        if primary is not None and p["primaryType"] not in primary and GENERAL.get(p["primaryType"]) not in primary:
            continue
        if secondary is not None and not set(secondary) & set(p["types"]):
            continue
        found.append((distance, p))
    if rank == "DISTANCE":
        found.sort(key=lambda item: item[0])
    else:
        found.sort(key=lambda item: -(item[1]["reviews"] or 0))
    found = found[:count]

    CALLS.append({
        "rank": rank, "radius": radius, "center": [lat, lng], "includedPrimaryTypes": primary,
        "includedTypes": secondary, "languageCode": body.get("languageCode"), "returned": len(found),
    })
    return {"places": [to_json(p) for _, p in found]}


def to_json(p):
    out = {
        "id": p["id"],
        "displayName": {"text": p["name"], "languageCode": "pt-BR"},
        "location": {"latitude": p["lat"], "longitude": p["lng"]},
        "types": p["types"],
        "primaryType": p["primaryType"],
        "businessStatus": p["status"],
        "formattedAddress": "Rua do Teste, 100 - Centro, São Paulo - SP",
        "currentOpeningHours": {"openNow": p["openNow"]},
    }
    if p["hours"]:
        out["currentOpeningHours"]["periods"] = p["hours"]
    if p["rating"] is not None:
        out["rating"] = p["rating"]
    if p["reviews"] is not None:
        out["userRatingCount"] = p["reviews"]
    if p["price"] is not None:
        out["priceLevel"] = p["price"]
    return out


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, payload):
        body = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/_calls":
            self.reply(200, CALLS)
        else:
            self.reply(404, {"error": {"code": 404, "status": "NOT_FOUND"}})

    def do_POST(self):
        raw = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        if self.path == "/_reset":
            CALLS.clear()
            self.reply(200, {})
            return
        if self.path != "/v1/places:searchNearby":
            self.reply(404, {"error": {"code": 404, "status": "NOT_FOUND"}})
            return
        try:
            self.reply(200, search(json.loads(raw or b"{}"), self.headers))
        except Invalid as problem:
            CALLS.append({"rejected": str(problem)})
            self.reply(400, {"error": {"code": 400, "message": str(problem), "status": "INVALID_ARGUMENT"}})

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    HTTPServer(("127.0.0.1", 8903), Handler).serve_forever()
