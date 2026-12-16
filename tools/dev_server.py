"""Servidor de desarrollo: sirve app/ y reenvía /wfm/v2/... a la API pública de warframe.market
(que no acepta peticiones desde el navegador). Solo GET y solo rutas v2/.

Uso:  py -3.11 tools/dev_server.py [puerto]
"""
import http.server
import json
import os
import re
import sys
import urllib.request
from pathlib import Path

APP = Path(__file__).resolve().parent.parent / "app"
SAFE = re.compile(r"^v2/[A-Za-z0-9_/\-]+$")
EELOG = Path(os.environ.get("ALPHAFANG_EELOG") or Path(os.environ.get("LOCALAPPDATA", "")) / "Warframe" / "EE.log")


def classify(line):
    """Lo mismo que src-tauri/src/eelog.rs (ahí está qué significa cada evento)."""
    line = line.rstrip()
    if "VoidProjections: " in line:
        rest = line.split("VoidProjections: ", 1)[1]
        if rest.startswith("OpenVoidProjectionRewardScreen"):
            return "open"
        m = re.match(r"[0-9a-f]{18}([0-9a-f]{6}) gets reward (/Lotus/\S+)$", rest)
        if m:
            return f"own:{m[1]}:{m[2]}"
        m = re.search(r" got reward info from [0-9a-f]{18}([0-9a-f]{6})$", rest)
        return f"info:{m[1]}" if m else None
    if line.endswith(("Got rewards", "Relic rewards initialized")):
        return "screen"
    if line.endswith("Relic reward screen shut down"):
        return "closed"
    if line.endswith("GiveMissionRewards. success=true"):
        return "mission"
    if line.endswith("EndOfMatch.lua: Mission Failed") or ("TopMenu.lua: Abort" in line and "in hub" not in line):
        return "failed"
    return None


def eelog_poll(offset):
    """Igual que el comando de Rust: solo lectura y solo devuelve eventos."""
    try:
        size = EELOG.stat().st_size
    except OSError:
        return [False, 0, []]
    if offset is None:
        return [True, size, []]
    start = 0 if offset > size else offset
    with open(EELOG, "rb") as f:
        f.seek(start)
        buf = f.read(min(size - start, 8 * 1024 * 1024))
    last = buf.rfind(b"\n")
    if last < 0:
        return [True, start, []]
    events = []
    for line in buf[: last + 1].decode("utf-8", "replace").splitlines():
        e = classify(line)
        if e:
            events.append(e)
    return [True, start + last + 1, events]


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(APP), **kw)

    def do_GET(self):
        if self.path.startswith("/eelog"):
            q = self.path.partition("offset=")[2]
            body = json.dumps(eelog_poll(int(q) if q.isdigit() else None)).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if self.path == "/world":
            req = urllib.request.Request("https://api.warframestat.us/pc/?language=en", headers={"User-Agent": "AlphaFang-dev"})
            try:
                with urllib.request.urlopen(req, timeout=15) as r:
                    body = r.read()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            except Exception as e:  # noqa: BLE001
                self.send_error(502, str(e)[:100])
            return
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
