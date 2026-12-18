"""Los pósters de cada versión para Discord: una tarjeta cuadrada de 1080×1080 por novedad.

Uso:
  py -3.11 -I tools/cartel.py 1.2.0      deja dist/anuncio-1.2.0-1.png ... -N.png
  py -3.11 -I tools/cartel.py --revisar  comprueba contraste y que los textos quepan en todas las versiones

docs/anuncios/<versión>.json:
  {"tarjetas": [
     {"etiqueta": "Mi cuenta",                 (la placa chica, arriba del título)
      "titulo": "Tu cuenta, a la vista",       (uno o dos renglones)
      "subtitulo": "Tu rango en grande ...",   (hasta tres renglones)
      "captura": "1.2.0-cuenta.png",           (docs/anuncios/capturas/: un recorte de la app a 2×)
      "recorte": [0, 0.4, 1, 1],               (opcional: qué parte de la captura, de 0 a 1)
      "llamada": {"x": .5, "y": .6, "texto": "Un clic"},  (opcional: anillo dorado y globo, x/y de 0 a 1 en el recorte)
      "abanico": [{"captura": ..., "recorte": ...}, ...], (opcional, en vez de captura: varias, en abanico)
      "alt": "..."}]}                          (el texto alternativo de la imagen)

Una captura puede ser un archivo de docs/anuncios/capturas/, «manual/es/home» (docs/manual/imagenes/es/home.jpg)
o «pdf/esMX/1» (la página 1 del manual en ese idioma, ya armado con tools/manual.py).

Cara de Alfa Fang (sin verdes): el oro y el azul del tema Vacío Orokin, el colmillo de la app como medallón,
la captura entre escuadras doradas y abajo una placa de esquinas cortadas con el título.
Letra: Segoe UI (la de Windows, la misma que usa la app).
"""
import json
import pathlib
import random
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

RAIZ = pathlib.Path(__file__).resolve().parent.parent
ANUNCIOS = RAIZ / "docs" / "anuncios"
CAPTURAS = ANUNCIOS / "capturas"
LOGO = RAIZ / "app" / "img" / "fang-1024.png"
FUENTES = pathlib.Path("C:/Windows/Fonts")

# Tema Vacío Orokin (app/js/themes.js)
FONDO, FONDO2 = (6, 7, 12), (14, 17, 34)
PANEL, BORDE = (17, 21, 42), (39, 45, 79)
TEXTO, GRIS = (236, 238, 250), (196, 200, 222)
ORO, AZUL, SOBRE_ORO = (217, 178, 106), (122, 167, 255), (18, 13, 2)
L = 1080


def letra(peso: str, tam: int):
    nombre = {"negra": "seguibl.ttf", "negrita": "segoeuib.ttf", "semi": "seguisb.ttf", "normal": "segoeui.ttf"}[peso]
    f = FUENTES / nombre
    return ImageFont.truetype(str(f if f.exists() else FUENTES / "segoeuib.ttf"), tam)


def renglones(texto: str, f, tope: float) -> list:
    sal, linea = [], ""
    for p in texto.split():
        prueba = (linea + " " + p).strip()
        if f.getlength(prueba) <= tope or not linea:
            linea = prueba
        else:
            sal.append(linea)
            linea = p
    return sal + ([linea] if linea else [])


def _lum(c) -> float:
    v = [x / 255 for x in c[:3]]
    v = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v]
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]


def contraste(a, b) -> float:
    la, lb = sorted((_lum(a), _lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def fondo(semilla: int) -> Image.Image:
    im = Image.new("RGB", (L, L), FONDO)
    d = ImageDraw.Draw(im)
    for y in range(L):  # degradado vertical del fondo al fondo 2
        t = y / L
        d.line([(0, y), (L, y)], fill=tuple(round(FONDO[i] + (FONDO2[i] - FONDO[i]) * t) for i in range(3)))
    im = Image.alpha_composite(im.convert("RGBA"), _resplandor()).convert("RGB")
    d = ImageDraw.Draw(im)
    rnd = random.Random(semilla)
    for _ in range(90):  # estrellas, como el fondo de la app
        x, y, r = rnd.randrange(L), rnd.randrange(L), rnd.choice((1, 1, 1, 2))
        a = rnd.randrange(60, 170)
        d.ellipse((x - r, y - r, x + r, y + r), fill=(a, a, min(255, a + 30)))
    return im


def _resplandor() -> Image.Image:
    capa = Image.new("RGBA", (L, L), (0, 0, 0, 0))
    d = ImageDraw.Draw(capa)
    d.ellipse((520, -300, 1380, 520), fill=(110, 84, 190, 70))
    d.ellipse((-340, 600, 480, 1400), fill=(217, 178, 106, 34))
    return capa.filter(ImageFilter.GaussianBlur(120))


def colmillo(tam: int) -> Image.Image:
    """El colmillo del logo sin su cuadro oscuro: la transparencia sale de cuánto brilla cada pixel."""
    im = Image.open(LOGO).convert("RGBA")
    gris = im.convert("L").point(lambda v: max(0, min(255, (v - 40) * 3)))
    a = Image.composite(gris, Image.new("L", im.size, 0), im.getchannel("A"))
    im.putalpha(a)
    im = im.crop(im.getbbox())
    k = tam / max(im.size)
    return im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)


def medallon(tam: int) -> Image.Image:
    """El colmillo en un cuadro redondeado con borde dorado."""
    m = Image.new("RGBA", (tam, tam), (0, 0, 0, 0))
    d = ImageDraw.Draw(m)
    d.rounded_rectangle((0, 0, tam - 1, tam - 1), radius=tam // 5, fill=PANEL + (255,), outline=ORO + (255,), width=4)
    logo = colmillo(int(tam * 0.66))
    m.alpha_composite(logo, ((tam - logo.width) // 2, (tam - logo.height) // 2))
    return m


def escuadras(d: ImageDraw.ImageDraw, caja, largo=46, grueso=5, color=ORO):
    x0, y0, x1, y1 = caja
    for (x, y, sx, sy) in ((x0, y0, 1, 1), (x1, y0, -1, 1), (x0, y1, 1, -1), (x1, y1, -1, -1)):
        d.line([(x, y), (x + sx * largo, y)], fill=color, width=grueso)
        d.line([(x, y), (x, y + sy * largo)], fill=color, width=grueso)


def placa(caja, corte=34) -> list:
    x0, y0, x1, y1 = caja
    return [(x0, y0), (x1 - corte, y0), (x1, y0 + corte), (x1, y1), (x0 + corte, y1), (x0, y1 - corte)]


def abrir(nombre: str, recorte=None) -> Image.Image:
    if nombre.startswith("manual/"):
        im = Image.open(RAIZ / "docs" / "manual" / "imagenes" / (nombre[7:] + ".jpg"))
    elif nombre.startswith("pdf/"):
        import fitz
        _, idioma, pag = nombre.split("/")
        sys.path.insert(0, str(RAIZ / "tools"))
        import manual
        doc = fitz.open(RAIZ / "docs" / "manual" / manual.IDIOMAS[idioma][0])
        pix = doc[int(pag) - 1].get_pixmap(dpi=110)
        im = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
        doc.close()
    else:
        im = Image.open(CAPTURAS / nombre)
    im = im.convert("RGB")
    if recorte:
        a, b, c, e = recorte
        im = im.crop((round(a * im.width), round(b * im.height), round(c * im.width), round(e * im.height)))
    return im


def abanico(piezas: list, alto: int) -> Image.Image:
    """Varias capturas en abanico, cada una con borde y sombra; la del centro queda encima."""
    n = len(piezas)
    angulos = [(i - (n - 1) / 2) * (16 / max(1, n - 1)) * (1 if n > 1 else 0) for i in range(n)]
    hojas = []
    for p, ang in zip(piezas, angulos):
        im = abrir(p["captura"], p.get("recorte"))
        k = alto / im.height
        im = im.resize((round(im.width * k), alto), Image.LANCZOS)
        marco = Image.new("RGBA", (im.width + 8, im.height + 8), BORDE + (255,))
        marco.paste(im, (4, 4))
        hojas.append((marco.rotate(-ang, resample=Image.BICUBIC, expand=True), ang))
    paso = round(hojas[0][0].width * (0.3 if n > 3 else 0.5))
    ancho = paso * (n - 1) + max(h.width for h, _ in hojas) + 80
    lienzo = Image.new("RGBA", (ancho, max(h.height for h, _ in hojas) + 120), (0, 0, 0, 0))
    orden = sorted(range(n), key=lambda i: -abs(i - (n - 1) / 2))   # las de las orillas primero
    for i in orden:
        h, ang = hojas[i]
        x = 40 + i * paso
        y = 40 + round(abs(i - (n - 1) / 2) * 34)
        sombra = Image.new("RGBA", lienzo.size, (0, 0, 0, 0))
        sombra.paste((0, 0, 0, 190), (x + 10, y + 22), h.getchannel("A"))
        lienzo = Image.alpha_composite(lienzo, sombra.filter(ImageFilter.GaussianBlur(16)))
        lienzo.alpha_composite(h, (x, y))
    return lienzo.crop(lienzo.getbbox())


def llamada(im: Image.Image, punto, texto: str, zona, r: int = 52, caja=None, lado=None) -> Image.Image:
    """Un anillo dorado sobre lo que importa y un globo con el texto, del lado donde hay más espacio."""
    px, py = punto
    capa = Image.new("RGBA", im.size, (0, 0, 0, 0))
    if caja:   # un marco con la forma de lo señalado (un botón ancho), en vez del anillo
        cw, ch = caja
        r = ch // 2
        ImageDraw.Draw(capa).rounded_rectangle((px - cw // 2 - 18, py - r - 18, px + cw // 2 + 18, py + r + 18), r + 18,
                                               outline=ORO + (200,), width=18)
    else:
        ImageDraw.Draw(capa).ellipse((px - r - 18, py - r - 18, px + r + 18, py + r + 18), outline=ORO + (200,), width=18)
    im = Image.alpha_composite(im.convert("RGBA"), capa.filter(ImageFilter.GaussianBlur(14)))
    d = ImageDraw.Draw(im)
    if caja:
        d.rounded_rectangle((px - cw // 2, py - r, px + cw // 2, py + r), r, outline=ORO, width=6)
    else:
        d.ellipse((px - r, py - r, px + r, py + r), outline=ORO, width=6)
    f = letra("negra", 34)
    w, h = round(f.getlength(texto)) + 52, 66
    abajo = py < (zona[1] + zona[3]) / 2 if lado is None else lado == "abajo"
    by = py + r + 40 if abajo else py - r - 40 - h
    bx = max(zona[0], min(zona[2] - w, px - w // 2))
    d.line([(px, py + (r if abajo else -r)), (px, by if abajo else by + h)], fill=ORO, width=5)
    d.rounded_rectangle((bx + 4, by + 8, bx + w + 4, by + h + 8), 33, fill=(0, 0, 0))
    d.rounded_rectangle((bx, by, bx + w, by + h), 33, fill=ORO)
    d.text((bx + 26, by + 6), texto, font=f, fill=SOBRE_ORO)
    return im.convert("RGB")


def tarjeta(version: str, n: int, total: int, t: dict) -> Image.Image:
    im = fondo(n * 7919 + sum(map(ord, version)))
    d = ImageDraw.Draw(im)
    # Encabezado: medallón, nombre y versión; a la derecha, un colmillo por tarjeta (la actual encendida)
    im.paste(med := medallon(104), (56, 44), med)
    d.text((184, 52), "A L F A   F A N G", font=letra("negrita", 44), fill=TEXTO)
    d.text((186, 108), f"{version}  ·  para Warframe", font=letra("semi", 26), fill=ORO)
    chico = colmillo(40)
    apagado = chico.copy()
    apagado.putalpha(chico.getchannel("A").point(lambda v: v * 30 // 100))
    for i in range(total):
        x = L - 70 - (total - 1 - i) * 40
        pieza = chico if i == n - 1 else apagado
        im.paste(pieza, (x, 72), pieza)
    # El texto de la placa decide su alto; la captura ocupa lo que queda arriba
    ancho_txt = 680
    for tam in (66, 60, 54, 48):
        ft = letra("negra", tam)
        tit = renglones(t["titulo"], ft, ancho_txt)
        if len(tit) <= 2:
            break
    fs = letra("semi", 30)
    sub = renglones(t["subtitulo"], fs, ancho_txt)[:3]
    alto_placa = 32 + 48 + 14 + len(tit) * round(tam * 1.12) + 10 + len(sub) * 40 + 34
    caja = (48, L - 44 - alto_placa, L - 48, L - 44)
    # La captura entre escuadras
    zona = (70, 176, L - 70, caja[1] - 30)
    if t.get("abanico"):
        fan = abanico(t["abanico"], 560)
        k = min((zona[2] - zona[0] + 60) / fan.width, (zona[3] - zona[1] + 10) / fan.height)
        fan = fan.resize((round(fan.width * k), round(fan.height * k)), Image.LANCZOS)
        luz = Image.new("RGBA", (L, L), (0, 0, 0, 0))
        mx, my = L // 2, (zona[1] + zona[3]) // 2
        ImageDraw.Draw(luz).ellipse((mx - 380, my - 230, mx + 380, my + 230), fill=(150, 110, 230, 120))
        im = Image.alpha_composite(im.convert("RGBA"), luz.filter(ImageFilter.GaussianBlur(70)))
        im.alpha_composite(fan, ((L - fan.width) // 2, zona[1] + (zona[3] - zona[1] - fan.height) // 2))
        im = im.convert("RGB")
        return _placa(im, version, t, caja, tit, ft, tam, sub, fs, alto_placa)
    cap = abrir(t["captura"], t.get("recorte"))
    ancho_max, alto_max = zona[2] - zona[0] - 44, zona[3] - zona[1] - 44
    k = min(ancho_max / cap.width, alto_max / cap.height)
    cap = cap.resize((round(cap.width * k), round(cap.height * k)), Image.LANCZOS)
    cx = zona[0] + (zona[2] - zona[0] - cap.width) // 2
    cy = zona[1] + (zona[3] - zona[1] - cap.height) // 2
    sombra = Image.new("RGBA", (L, L), (0, 0, 0, 0))
    ImageDraw.Draw(sombra).rounded_rectangle((cx - 6, cy + 4, cx + cap.width + 6, cy + cap.height + 16), 18, fill=(0, 0, 0, 170))
    im = Image.alpha_composite(im.convert("RGBA"), sombra.filter(ImageFilter.GaussianBlur(14))).convert("RGB")
    im.paste(cap, (cx, cy))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((cx - 1, cy - 1, cx + cap.width, cy + cap.height), 8, outline=BORDE, width=2)
    escuadras(d, (cx - 20, cy - 20, cx + cap.width + 20, cy + cap.height + 20))
    if t.get("llamada"):
        ll = t["llamada"]
        im = llamada(im, (cx + round(ll["x"] * cap.width), cy + round(ll["y"] * cap.height)), ll["texto"],
                     (60, zona[1], L - 60, zona[3]), ll.get("r", 52),
                     (round(ll["ancho"] * cap.width), round(ll["alto"] * cap.height)) if ll.get("ancho") else None, ll.get("lado"))
    return _placa(im, version, t, caja, tit, ft, tam, sub, fs, alto_placa)


def _placa(im, version, t, caja, tit, ft, tam, sub, fs, alto_placa) -> Image.Image:
    d = ImageDraw.Draw(im)
    # La placa: etiqueta, título y subtítulo; a la derecha, el colmillo grande con su luz
    d.polygon(placa(caja), fill=(12, 14, 28))
    d.line(placa(caja) + [placa(caja)[0]], fill=ORO, width=3)
    medio = (caja[1] + caja[3]) // 2
    luz = Image.new("RGBA", (L, L), (0, 0, 0, 0))
    ImageDraw.Draw(luz).ellipse((800, medio - 110, 1000, medio + 110), fill=(150, 110, 230, 110))
    im = Image.alpha_composite(im.convert("RGBA"), luz.filter(ImageFilter.GaussianBlur(36)))
    grande = colmillo(min(220, alto_placa - 60))
    im.alpha_composite(grande, (900 - grande.width // 2, medio - grande.height // 2))
    d = ImageDraw.Draw(im)
    fe = letra("negrita", 26)
    etiqueta = t["etiqueta"].upper()
    w = fe.getlength(etiqueta) + 40
    y = caja[1] + 32
    d.polygon(placa((90, y, 90 + w, y + 46), 12), fill=ORO)
    d.text((110, y + 3), etiqueta, font=fe, fill=SOBRE_ORO)
    y += 48 + 14
    for linea in tit:
        d.text((88, y - round(tam * 0.18)), linea, font=ft, fill=ORO)
        y += round(tam * 1.12)
    y += 10
    for linea in sub:
        d.text((90, y - 6), linea, font=fs, fill=TEXTO)
        y += 40
    return im.convert("RGB")


def leer(version: str) -> dict:
    return json.loads((ANUNCIOS / f"{version}.json").read_text(encoding="utf-8"))


def imagenes(version: str) -> list:
    """Dibuja las tarjetas de la versión y devuelve sus rutas."""
    d = leer(version)
    sal = []
    destino = RAIZ / "dist"
    destino.mkdir(exist_ok=True)
    for n, t in enumerate(d["tarjetas"], 1):
        f = destino / f"anuncio-{version}-{n}.png"
        tarjeta(version, n, len(d["tarjetas"]), t).save(f, optimize=True)
        sal.append(f)
    return sal


def textos_alt(version: str) -> list:
    return [t.get("alt") or f"{t['titulo']}. {t['subtitulo']}" for t in leer(version)["tarjetas"]]


def revisar() -> int:
    malos = 0
    for c, fondo_, uso in ((ORO, (12, 14, 28), "título"), (TEXTO, (12, 14, 28), "subtítulo"),
                           (SOBRE_ORO, ORO, "etiqueta"), (ORO, FONDO2, "versión"), (TEXTO, FONDO, "nombre")):
        r = contraste(c, fondo_)
        print(f"{uso:10} {r:5.2f}:1 {'ok' if r >= 4.5 else 'FALLA'}")
        malos += r < 4.5
    for f in sorted(ANUNCIOS.glob("*.json")):
        for t in json.loads(f.read_text(encoding="utf-8"))["tarjetas"]:
            if len(renglones(t["titulo"], letra("negra", 48), 680)) > 2 or len(renglones(t["subtitulo"], letra("semi", 30), 680)) > 3:
                print(f"{f.name}: «{t['titulo']}» no cabe")
                malos += 1
            for c in ([t] if "captura" in t else []) + t.get("abanico", []):
                try:
                    abrir(c["captura"])
                except (OSError, KeyError, IndexError, ValueError) as e:
                    print(f"{f.name}: no se abre {c.get('captura')}: {e}")
                    malos += 1
    return 1 if malos else 0


if __name__ == "__main__":
    if sys.argv[1:2] == ["--revisar"]:
        sys.exit(revisar())
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    for f in imagenes(sys.argv[1]):
        print(f)
