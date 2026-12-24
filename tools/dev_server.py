"""Servidor de desarrollo: sirve app/ y reenvía /wfm/... a la API pública de warframe.market
(que no acepta peticiones desde el navegador). Solo GET y solo la lista cerrada de wfm_ok().

Uso:  py -3.11 tools/dev_server.py [puerto]
"""
import http.server
import json
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

APP = Path(__file__).resolve().parent.parent / "app"
SLUG = r"[A-Za-z0-9_\-]{1,120}"
STATS = r"(?=[a-z0-9_/]{1,120}(?:,|\Z))[a-z0-9_]+(?:_/_[a-z0-9_]+)*"   # cada atributo, 120 letras como mucho
TOP = {"rank": r"\d{1,2}", "subtype": r"[a-z0-9_]{1,120}", "amberStars": r"\d{1,2}", "cyanStars": r"\d{1,2}"}
RIVEN = {
    "type": "riven", "weapon_url_name": r"[a-z0-9_()\-]{1,120}",
    "positive_stats": rf"{STATS}(?:,{STATS}){{0,2}}", "negative_stats": rf"{STATS}(?:,{STATS}){{0,2}}",
    "sort_by": "price_asc|price_desc|positive_attr_asc|positive_attr_desc", "buyout_policy": "direct|with",
    "polarity": "any|madurai|vazarin|naramon|zenurik", "re_rolls_min": r"\d{1,4}", "re_rolls_max": r"\d{1,4}", "mastery_rank_max": r"\d{1,2}",
}
EELOG = Path(os.environ.get("ALPHAFANG_EELOG") or Path(os.environ.get("LOCALAPPDATA", "")) / "Warframe" / "EE.log")


def wfm_ok(path):
    """Las mismas reglas que wfm_path_ok en src-tauri/src/main.rs; ejemplos en tools/fixtures/wfm-paths.json."""
    route, has_query, query = path.partition("?")
    if not has_query:
        return bool(re.fullmatch(rf"v2(?:/{SLUG})+|v1/items/{SLUG}/statistics", route, re.ASCII))
    if re.fullmatch(rf"v2/orders/item/{SLUG}/top", route, re.ASCII):
        rules, need = TOP, set()
    elif route == "v1/auctions/search":
        rules, need = RIVEN, {"type", "weapon_url_name"}
    else:
        return False
    seen = set()
    for pair in query.split("&"):
        k, eq, v = pair.partition("=")
        if not eq or k in seen or k not in rules or not re.fullmatch(rules[k], v, re.ASCII):
            return False
        seen.add(k)
    return need <= seen


def riven_ocr(case):
    """Como el comando riven_ocr de Rust, con lecturas guardadas (tools/riven_cards.py). case: una de las claves del archivo."""
    cases = json.loads((Path(__file__).resolve().parent / "fixtures" / "riven-ocr.json").read_text(encoding="utf8"))
    return cases.get(case or "es-ciclo", {}).get("ocr", [])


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


STAMP = re.compile(r"\d[\d.]*\.\d* \S+ \[\S*\]: ")
ASK = "Dialog.lua: Dialog::CreateOkCancel(description=Are you sure you want to accept this trade?"
ONE = ("Dialog.lua: Dialog::CreateOk(description=The trade ", "Current time: ", "Using language: ")


def scan(buf):
    """Lo mismo que scan() de eelog.rs: (eventos, bytes leídos)."""
    events, at, held = [], 0, None
    ends = lambda s: any(k in s for k in ("title=", "leftItem=", "rightItem="))
    for raw in buf.split(b"\n")[:-1]:
        line, start = raw.decode("utf-8", "replace").rstrip("\r"), at
        at += len(raw) + 1
        m = STAMP.match(line)
        said = line[m.end():] if m else ""
        if held:
            if not m and len(held[1]) < 120:
                held[1].append("log:" + line)
                if ends(line):
                    events += held[1]
                    held = None
                continue
            held = None
        if said.startswith(ASK) and not ends(said):
            held = (start, ["log:" + line])
        elif said.startswith((ASK, *ONE)):
            events.append("log:" + line)
        elif e := classify(line):
            events.append(e)
    return events, held[0] if held else at


def eelog_poll(offset):
    """Igual que el comando de Rust: solo lectura y solo devuelve eventos."""
    try:
        size = EELOG.stat().st_size
    except OSError:
        return [False, 0, []]
    if offset is None:
        with open(EELOG, "rb") as f:
            top = scan(f.read(64 * 1024))[0]
        return [True, size, [e for e in top if "]: Current time: " in e or "]: Using language: " in e]]
    start = 0 if offset > size else offset
    with open(EELOG, "rb") as f:
        f.seek(start)
        buf = f.read(min(size - start, 8 * 1024 * 1024))
    last = buf.rfind(b"\n")
    if last < 0:
        return [True, start, []]
    events, read = scan(buf[: last + 1])
    return [True, start + read, events]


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
        if self.path.startswith("/riven-ocr"):
            body = json.dumps(riven_ocr(self.path.partition("caso=")[2])).encode()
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
            path = self.path[5:]
            if not wfm_ok(path):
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
            except urllib.error.HTTPError as e:   # el 429 («espera») llega tal cual a la página
                self.send_error(e.code)
            except Exception as e:  # noqa: BLE001
                self.send_error(502, str(e)[:100])
            return
        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5178
    print(f"Alfa Fang en http://localhost:{port}")
    http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
