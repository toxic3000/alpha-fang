"""Servidor de desarrollo: sirve app/ y reenvía /wfm/v2/... a la API pública de warframe.market
(que no acepta peticiones desde el navegador). Solo GET y solo rutas v2/.

Uso:  py -3.11 tools/dev_server.py [puerto]
"""
import http.server
import re
import sys
import urllib.request
from pathlib import Path

APP = Path(__file__).resolve().parent.parent / "app"
SAFE = re.compile(r"^v2/[A-Za-z0-9_/\-]+$")


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(APP), **kw)

    def do_GET(self):
        if self.path.startswith("/wfm/"):
            path = self.path[5:].split("?")[0]
            if not SAFE.match(path):
                self.send_error(400, "ruta no permitida")
                return
            req = urllib.request.Request(
                "https://api.warframe.market/" + path,
                headers={"Accept": "application/json", "Platform": "pc", "User-Agent": "AlphaFang-dev"},
            )
            try:
                with urllib.request.urlopen(req, timeout=12) as r:
                    body = r.read()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            except Exception as e:  # noqa: BLE001
                self.send_error(502, str(e)[:100])
            return
        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5178
    print(f"Alpha Fang en http://localhost:{port}")
    http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
