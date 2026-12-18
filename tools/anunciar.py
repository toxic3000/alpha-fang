"""Publica las novedades de Alfa Fang en su canal de Discord (La Jauría) con el bot Jesus GPT, el mismo de
ToxicHost y de Alfa Forever, y con la misma cara que los avisos de Alfa Forever: una línea, los pósters de la
versión (tools/cartel.py) y botones de enlace.

Uso:
  py -3.11 -I tools/anunciar.py version 1.2.0 [--vista] [--editar ID] [--borrar ID]

--vista enseña el aviso sin publicarlo (dibuja los pósters en dist/anuncio-<versión>-N.png); no lee la clave
del bot ni usa la red.
--editar ID corrige un aviso ya publicado; --borrar ID publica el nuevo y borra el anterior.

Los botones: Descargar (el instalador de la versión en GitHub), Novedades (su página en GitHub), Manual (los PDF
en 10 idiomas, docs/manual en GitHub), Donar (PayPal)
y ¿Algo falla? (el canal de ayuda del Discord). Los dos de GitHub solo le abren a todos si el repositorio es
público.

Lee tools/anunciar_local.json (no se sube a git):
  {"bot": "C:/.../toxichost/dist_package/data/discord.json", "canal": "<id del canal de Alfa Fang>",
   "ayuda": "<id del canal donde reportar fallas>"}
La clave del bot se queda en el archivo de ToxicHost; aquí solo se lee para publicar. Nunca menciona a nadie.
"""
import json
import pathlib
import sys
import urllib.request
import uuid

RAIZ = pathlib.Path(__file__).resolve().parent.parent
LOCAL = RAIZ / "tools" / "anunciar_local.json"
REPO = "https://github.com/toxic3000/alpha-fang"
MANUAL = f"{REPO}/tree/main/docs/manual#readme"   # LEEME.md: los PDF en 10 idiomas
DONAR = "https://www.paypal.com/donate/?hosted_button_id=7J5BYWH9DVT9C"
SERVIDOR = "456685085081600004"   # La Jauría
API = "https://discord.com/api/v10"
AGENTE = "DiscordBot (https://github.com/toxic3000, 1.0)"


def instalador(version: str) -> str:
    return f"{REPO}/releases/download/v{version}/AlfaFang_{version}_x64-setup.exe"


def botones(version: str, ayuda: str | None) -> list:
    """Botones de enlace (no necesitan que el bot escuche clics)."""
    def enlace(texto, url, emoji):
        return {"type": 2, "style": 5, "label": texto, "url": url, "emoji": {"name": emoji}}
    fila = [enlace("Descargar Alfa Fang", instalador(version), "📥"),
            enlace("Novedades", f"{REPO}/releases/tag/v{version}", "📜"),
            enlace("Manual", MANUAL, "📖"),
            enlace("Donar", DONAR, "💛")]
    if ayuda:
        fila.append(enlace("¿Algo falla?", f"https://discord.com/channels/{SERVIDOR}/{ayuda}", "🐛"))
    return [{"type": 1, "components": fila}]


def aviso(version: str, ayuda: str | None):
    """El aviso: una línea, los pósters y los botones. Devuelve (mensaje, imágenes)."""
    sys.path.insert(0, str(RAIZ / "tools"))   # con -I la carpeta no viene sola
    import cartel
    imagenes, alts = cartel.imagenes(version), cartel.textos_alt(version)
    if len(imagenes) != len(alts) or not 1 <= len(imagenes) <= 10:
        raise SystemExit(f"El anuncio de la {version} tiene {len(imagenes)} imágenes y {len(alts)} textos alternativos")
    # embeds va vacío a propósito: así --editar también quita la tarjeta de texto de un aviso viejo
    return {"content": f"🐺 **Alfa Fang {version} ya está aquí.**\n📖 Con manual en PDF en 10 idiomas.", "embeds": [],
            "attachments": [{"id": n, "filename": im.name, "description": alt[:1024]}
                            for n, (im, alt) in enumerate(zip(imagenes, alts))],
            "allowed_mentions": {"parse": []}, "components": botones(version, ayuda)}, imagenes


def multiparte(datos: dict, imagenes: list):
    raya = "alfafang" + uuid.uuid4().hex
    partes = (f'--{raya}\r\nContent-Disposition: form-data; name="payload_json"\r\n'
              f'Content-Type: application/json\r\n\r\n').encode() + json.dumps(datos).encode("utf-8")
    for n, im in enumerate(imagenes):
        partes += (f'\r\n--{raya}\r\nContent-Disposition: form-data; name="files[{n}]"; filename="{im.name}"\r\n'
                   f'Content-Type: image/png\r\n\r\n').encode() + im.read_bytes()
    return partes + f"\r\n--{raya}--\r\n".encode(), f"multipart/form-data; boundary={raya}"


def api(token: str, metodo: str, ruta: str, datos: dict | None = None, imagenes: list | None = None):
    cuerpo, clase = (multiparte(datos, imagenes) if imagenes else
                     (json.dumps(datos).encode("utf-8") if datos is not None else None, "application/json"))
    req = urllib.request.Request(API + ruta, method=metodo, data=cuerpo,
                                 headers={"Authorization": "Bot " + token, "Content-Type": clase, "User-Agent": AGENTE})
    with urllib.request.urlopen(req, timeout=120) as r:
        texto = r.read()
        return json.loads(texto) if texto else {}


def opcion(argv: list, nombre: str):
    return argv[argv.index(nombre) + 1] if nombre in argv else None


def main(argv: list) -> int:
    if len(argv) < 2 or argv[0] != "version":
        print(__doc__)
        return 1
    version = argv[1]
    vista = "--vista" in argv
    local = json.loads(LOCAL.read_text(encoding="utf-8")) if LOCAL.is_file() else {}
    datos, imagenes = aviso(version, local.get("ayuda"))
    if vista:
        sys.stdout.reconfigure(encoding="utf-8")
        print(json.dumps(datos, ensure_ascii=False, indent=2))
        for im in imagenes:
            print(f"Imagen: {im} ({im.stat().st_size // 1024} KB)")
        return 0
    if not local.get("canal"):
        raise SystemExit("Falta el canal en tools/anunciar_local.json")
    token = json.loads(pathlib.Path(local["bot"]).read_text(encoding="utf-8"))["token"]
    canal = str(local["canal"])
    mid = opcion(argv, "--editar")
    msg = api(token, "PATCH" if mid else "POST", f"/channels/{canal}/messages" + (f"/{mid}" if mid else ""), datos, imagenes)
    print(f"{'Editado' if mid else 'Publicado'} en el canal {canal}: mensaje {msg['id']}")
    viejo = opcion(argv, "--borrar")
    if viejo and not mid:
        api(token, "DELETE", f"/channels/{canal}/messages/{viejo}")
        print(f"Borrado el aviso anterior {viejo}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
