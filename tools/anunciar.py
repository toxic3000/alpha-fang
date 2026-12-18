"""Publica las novedades de Alfa Fang en su canal de Discord (La Jauría) con el bot Jesus GPT, el mismo de
ToxicHost y de Alfa Forever.

Uso:
  py -3.11 -I tools/anunciar.py version 1.2.0 [--desde 1.1.1] [--captura img.png] [--vista]

--desde junta en un solo aviso todas las versiones de esa a esta (una línea por versión), para no llenar el
canal con diez mensajes. Sin --desde, el aviso lleva las líneas de esa versión.
--captura agrega una imagen de la app al aviso.
--vista enseña el aviso sin publicarlo: no lee la clave del bot ni usa la red.
--editar ID corrige un aviso ya publicado.

El repositorio es privado, así que el aviso lleva el instalador adjunto (dist/AlfaFang_<versión>_x64-setup.exe):
un enlace a GitHub no le abriría a nadie del Discord.

Lee tools/anunciar_local.json (no se sube a git):
  {"bot": "C:/.../toxichost/dist_package/data/discord.json", "canal": "<id del canal de Alfa Fang>",
   "ayuda": "<id del canal donde reportar fallas>"}
La clave del bot se queda en el archivo de ToxicHost; aquí solo se lee para publicar. Nunca menciona a nadie.
"""
import json
import pathlib
import re
import sys
import time
import urllib.request
import uuid

RAIZ = pathlib.Path(__file__).resolve().parent.parent
LOCAL = RAIZ / "tools" / "anunciar_local.json"
LOGO = RAIZ / "app" / "img" / "fang-1024.png"
COLOR = 0xD9B26A   # el dorado de la app
API = "https://discord.com/api/v10"
AGENTE = "DiscordBot (https://github.com/toxic3000, 1.0)"


def versiones() -> list:
    """[(versión, título, [líneas])] del README, de la más nueva a la más vieja."""
    texto = (RAIZ / "README.md").read_text(encoding="utf-8")
    out = []
    for m in re.finditer(r"^## Versión (\S+) — (.+)\n\n((?:- .+\n?)+)", texto, re.M):
        out.append((m[1], m[2].strip(), [l[2:].strip() for l in m[3].strip().splitlines()]))
    return out


def clave(v: str) -> tuple:
    return tuple(int(x) for x in v.split("."))


def tarjeta(version: str, desde: str | None, captura: bool, ayuda: str | None) -> dict:
    todas = {v: (t, ls) for v, t, ls in versiones()}
    if version not in todas:
        raise SystemExit(f"La {version} no está en el README")
    titulo, lineas = todas[version]
    if desde:
        serie = sorted((v for v in todas if clave(desde) <= clave(v) <= clave(version)), key=clave)
        cuerpo = "\n".join(f"**{v} · {todas[v][0]}**: {todas[v][1][0]}" for v in serie if todas[v][1])
    else:
        cuerpo = "\n".join(f"• {l}" for l in lineas)
    if len(cuerpo) > 3800:
        cuerpo = cuerpo[:3790].rsplit("\n", 1)[0] + "\n…"
    donde = f"<#{ayuda}>" if ayuda else "el canal de ayuda"
    embed = {
        "title": f"🐺 Alfa Fang {version} · {titulo}",
        "description": "La app compañera de Warframe: tu colección, tus metas, reliquias, mercado y ahora tu cuenta.\n\n" + cuerpo,
        "color": COLOR,
        "thumbnail": {"url": "attachment://alfa-fang.png"},
        "fields": [
            {"name": "📥 Instalar o actualizar", "value": "Baja el instalador que va en este mensaje y ábrelo. Tus datos se quedan.\n"
                                                        "Si Windows avisa: *Más información* → *Ejecutar de todas formas*.", "inline": False},
            {"name": "🐛 ¿Algo falla?", "value": f"Escríbelo en {donde}. ¡Gracias!", "inline": True},
            {"name": "🔒 Tu cuenta", "value": "Nunca pide tu contraseña: entras en la página oficial de Warframe.", "inline": True},
        ],
        "footer": {"text": "Proyecto de fans, sin relación con Digital Extremes"},
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }
    if captura:
        embed["image"] = {"url": "attachment://captura.png"}
    return embed


def archivos(version: str, captura: str | None, vista: bool = False) -> list:
    """[(nombre en Discord, ruta, tipo, texto alternativo)]"""
    setup = RAIZ / "dist" / f"AlfaFang_{version}_x64-setup.exe"
    out = [("alfa-fang.png", LOGO, "image/png", "Logo de Alfa Fang")]
    if setup.is_file():
        out.append((setup.name, setup, "application/octet-stream", f"Instalador de Alfa Fang {version}"))
    elif not vista:
        raise SystemExit(f"Falta {setup.name}: compila la versión primero")
    else:
        print(f"(Aviso: falta {setup.name}; al publicar hará falta)")
    if captura:
        out.append(("captura.png", pathlib.Path(captura), "image/png", f"Así se ve Alfa Fang {version}"))
    return out


def multiparte(datos: dict, adjuntos: list):
    raya = "alfafang" + uuid.uuid4().hex
    partes = (f'--{raya}\r\nContent-Disposition: form-data; name="payload_json"\r\n'
              f'Content-Type: application/json\r\n\r\n').encode() + json.dumps(datos).encode("utf-8")
    for n, (nombre, ruta, tipo, _) in enumerate(adjuntos):
        partes += (f'\r\n--{raya}\r\nContent-Disposition: form-data; name="files[{n}]"; filename="{nombre}"\r\n'
                   f'Content-Type: {tipo}\r\n\r\n').encode() + pathlib.Path(ruta).read_bytes()
    return partes + f"\r\n--{raya}--\r\n".encode(), f"multipart/form-data; boundary={raya}"


def api(token: str, metodo: str, ruta: str, datos: dict, adjuntos: list) -> dict:
    cuerpo, clase = multiparte(datos, adjuntos)
    req = urllib.request.Request(API + ruta, method=metodo, data=cuerpo,
                                 headers={"Authorization": "Bot " + token, "Content-Type": clase, "User-Agent": AGENTE})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.load(r)


def opcion(argv: list, nombre: str):
    return argv[argv.index(nombre) + 1] if nombre in argv else None


def main(argv: list) -> int:
    if len(argv) < 2 or argv[0] != "version":
        print(__doc__)
        return 1
    version, desde, captura = argv[1], opcion(argv, "--desde"), opcion(argv, "--captura")
    local = json.loads(LOCAL.read_text(encoding="utf-8")) if LOCAL.is_file() and "--vista" not in argv else {}
    adjuntos = archivos(version, captura, "--vista" in argv)
    datos = {"content": f"🐺 **Alfa Fang {version} ya está aquí.**",
             "embeds": [tarjeta(version, desde, bool(captura), local.get("ayuda"))],
             "attachments": [{"id": n, "filename": a[0], "description": a[3]} for n, a in enumerate(adjuntos)],
             "allowed_mentions": {"parse": []}}
    if "--vista" in argv:
        sys.stdout.reconfigure(encoding="utf-8")
        print(json.dumps(datos, ensure_ascii=False, indent=2))
        for a in adjuntos:
            print(f"Adjunto: {a[0]} ({pathlib.Path(a[1]).stat().st_size // 1024} KB)")
        return 0
    if not local.get("canal"):
        raise SystemExit("Falta el canal en tools/anunciar_local.json")
    token = json.loads(pathlib.Path(local["bot"]).read_text(encoding="utf-8"))["token"]
    canal = str(local["canal"])
    mid = opcion(argv, "--editar")
    msg = api(token, "PATCH" if mid else "POST", f"/channels/{canal}/messages" + (f"/{mid}" if mid else ""), datos, adjuntos)
    print(f"{'Editado' if mid else 'Publicado'} en el canal {canal}: mensaje {msg['id']}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
