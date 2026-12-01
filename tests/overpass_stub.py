"""Faz o papel do Overpass API: devolve sempre os mesmos lugares em São Paulo."""
import json
from http.server import BaseHTTPRequestHandler, HTTPServer

ELEMENTS = {"elements": [
    {"type": "node", "id": 101, "lat": -23.5560, "lon": -46.6620,
     "tags": {"name": "Bar do Teste", "amenity": "bar", "addr:street": "Rua Augusta", "addr:housenumber": "100", "addr:city": "São Paulo"}},
    {"type": "node", "id": 102, "lat": -23.5590, "lon": -46.6650,
     "tags": {"name": "Restaurante <b>Negrito</b>", "amenity": "restaurant", "addr:street": "Alameda Santos", "addr:city": "São Paulo"}},
    {"type": "way", "id": 103, "center": {"lat": -23.5610, "lon": -46.6680},
     "tags": {"name": "Café da Esquina", "amenity": "cafe"}},
]}

class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        self.rfile.read(int(self.headers.get("Content-Length", 0)))
        body = json.dumps(ELEMENTS).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass

HTTPServer(("127.0.0.1", 8902), Handler).serve_forever()
