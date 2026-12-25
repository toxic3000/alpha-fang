"""Arma el manual de usuario de Alfa Fang en PDF, uno por idioma (docs/manual/).

Uso (desde la raíz del proyecto):
  py -3.11 -I tools/manual.py                    los 10 PDF
  py -3.11 -I tools/manual.py esMX enUS          solo esos idiomas
  py -3.11 -I tools/manual.py esMX --revisar CARPETA   además, cada página a PNG y una hoja de muestra
  py -3.11 -I tools/manual.py --validar          revisa los textos y dice qué capturas usan, sin imprimir ni abrir nada

Cómo está hecho (la misma idea que el manual de Alfa Forever):
  - Los textos de cada idioma están en docs/manual/textos/<idioma>.json, con los mismos bloques en todos; el
    español de México manda. docs/manual/README.md es la página que muestra GitHub, con un enlace por idioma.
  - Las capturas van en docs/manual/imagenes/es/ y en/: la app solo existe en español e inglés, así que los
    manuales en español usan las de español y los demás, las de inglés (lo dicen en una nota al principio).
  - La plantilla es HTML y CSS; Microsoft Edge sin ventana (Playwright) la imprime a PDF. La portada se imprime
    aparte y se une al principio, sin número de página.
  - Dos pasadas: la primera mide en qué página empieza cada capítulo (con una marca invisible) y la segunda
    escribe esos números en el índice.
  - Letra: Segoe UI (la de la app y de Windows); coreano y chino usan Malgun Gothic, Microsoft YaHei y
    Microsoft JhengHei, que Windows permite incrustar en documentos.
"""
import html
import json
import pathlib
import re
import sys
import tempfile

RAIZ = pathlib.Path(__file__).resolve().parent.parent
MANUAL = RAIZ / "docs" / "manual"
TEXTOS = MANUAL / "textos"
IMAGENES = MANUAL / "imagenes"
LOGO = RAIZ / "app" / "img" / "fang-1024.png"

# idioma: (archivo PDF, etiqueta HTML, capturas, letras)
LATINA = "'Segoe UI', 'Segoe UI Variable', Arial, sans-serif"
IDIOMAS = {
    "esMX": ("AlfaFang-Manual-Espanol-Mexico.pdf", "es-MX", "es", LATINA),
    "esES": ("AlfaFang-Manual-Espanol-Espana.pdf", "es-ES", "es", LATINA),
    "enUS": ("AlfaFang-Manual-English.pdf", "en", "en", LATINA),
    "deDE": ("AlfaFang-Manual-Deutsch.pdf", "de", "en", LATINA),
    "frFR": ("AlfaFang-Manual-Francais.pdf", "fr", "en", LATINA),
    "ptBR": ("AlfaFang-Manual-Portugues-Brasil.pdf", "pt-BR", "en", LATINA),
    "ruRU": ("AlfaFang-Manual-Russian.pdf", "ru", "en", LATINA),
    "koKR": ("AlfaFang-Manual-Korean.pdf", "ko", "en", "'Malgun Gothic', " + LATINA),
    "zhCN": ("AlfaFang-Manual-Chinese-Simplified.pdf", "zh-Hans", "en", "'Microsoft YaHei', " + LATINA),
    "zhTW": ("AlfaFang-Manual-Chinese-Traditional.pdf", "zh-Hant", "en", "'Microsoft JhengHei', " + LATINA),
}

# Colores (tema Vacío Orokin de la app; en papel claro el oro de texto se oscurece para leerse)
CSS = """
@page { size: A4; margin: 16mm 16mm 18mm 16mm; }
* { box-sizing: border-box; }
html { font-family: var(--letra); color: #1b1e2e; font-size: 10.4pt; line-height: 1.5; }
body { margin: 0; }
:root { --oro: #d9b26a; --oro-t: #7a5714; --azul: #3d5fc4; --tinta: #1b1e2e; --gris: #4b5170; --linea: #e3e5ee;
        --fondo: #f6f5f1; --noche: #0b0e1d; }
.mk { color: #fff; font-size: 5px; line-height: 5px; position: absolute; left: 0; top: 0; }
h1 { font-size: 24pt; line-height: 1.15; margin: 0 0 6mm; font-weight: 700; letter-spacing: -.01em; }
h2 { font-size: 13pt; margin: 6mm 0 2.5mm; padding-left: 3mm; border-left: 3px solid var(--oro); break-after: avoid; }
p { margin: 0 0 2.6mm; }
.intro { font-size: 11.6pt; line-height: 1.55; color: var(--tinta); margin-bottom: 4mm; }
.cap { break-before: page; position: relative; }
.hueco { height: 10mm; break-after: page; }
.cap-top { display: flex; align-items: center; gap: 4mm; margin-bottom: 1.5mm; }
.cap-num { width: 11mm; height: 11mm; border-radius: 3mm; background: var(--noche); color: var(--oro);
           display: grid; place-items: center; font-weight: 700; font-size: 13pt; flex: none; }
.parte { font-size: 8pt; letter-spacing: .18em; text-transform: uppercase; color: var(--oro-t); font-weight: 700; }
.cap h1 { margin: 0; }
.cap-head { margin-bottom: 6mm; padding-bottom: 3mm; border-bottom: 1px solid var(--linea); }
b, strong { font-weight: 700; }
code { font-family: Consolas, monospace; background: #eef0f7; padding: 0 1.2mm; border-radius: 1mm; font-size: .92em; }
kbd { font-family: var(--letra); font-size: .85em; font-weight: 700; border: 1px solid #c9cddd; border-bottom-width: 2px;
      border-radius: 1.2mm; padding: 0 1.4mm; background: #fff; white-space: nowrap; }
ul.lista { margin: 0 0 3mm; padding-left: 5mm; } ul.lista li { margin-bottom: 1.2mm; }
ul.lista li::marker { color: var(--oro); }
ol.pasos { list-style: none; counter-reset: p; padding: 0; margin: 0 0 3.5mm; }
ol.pasos li { counter-increment: p; position: relative; padding: .4mm 0 .4mm 9mm; margin-bottom: 2mm; min-height: 6.5mm; }
ol.pasos li::before { content: counter(p); position: absolute; left: 0; top: 0; width: 6.5mm; height: 6.5mm; border-radius: 50%;
      background: var(--oro); color: #120d02; font-weight: 700; display: grid; place-items: center; font-size: 9.5pt; }
.tarjetas { display: grid; gap: 3mm; margin: 0 0 4mm; }
.tarjetas.c2 { grid-template-columns: 1fr 1fr; } .tarjetas.c3 { grid-template-columns: 1fr 1fr 1fr; }
.tarjeta { background: var(--fondo); border: 1px solid var(--linea); border-radius: 2.5mm; padding: 3mm 3.5mm; break-inside: avoid; }
.tarjeta > b { display: block; margin-bottom: .8mm; font-size: 10.4pt; }
.tarjeta > span { color: var(--gris); font-size: 9.4pt; line-height: 1.45; display: block; }
.caja { border-radius: 2.5mm; padding: 3mm 4mm 3mm 4mm; margin: 0 0 4mm; break-inside: avoid; border: 1px solid; }
.caja .tit { font-size: 7.8pt; letter-spacing: .16em; text-transform: uppercase; font-weight: 700; margin-bottom: 1mm; }
.caja p:last-child { margin: 0; }
.consejo { background: #fbf5e7; border-color: #ecd9ac; } .consejo .tit { color: var(--oro-t); }
.nota { background: #eef2fc; border-color: #ccd8f5; } .nota .tit { color: #2f4ea8; }
.importante { background: #fcefee; border-color: #f0c9c5; } .importante .tit { color: #a3261c; }
figure { margin: 0 0 4.5mm; break-inside: avoid; text-align: center; }
figure img { max-width: 100%; max-height: 74mm; margin: 0 auto; border-radius: 2mm; border: 1px solid #1d2240; box-shadow: 0 1.5mm 4mm rgba(10,14,40,.18); display: block; }
figure.media img { max-width: 72%; } figure.chica img { max-width: 52%; }
.dos figure img { max-height: none; width: 100%; }
figcaption { font-size: 8.6pt; color: var(--gris); margin-top: 2mm; }
.dos { display: grid; grid-template-columns: 52% 1fr; gap: 5mm; align-items: start; margin: 0 0 4mm; break-inside: avoid; }
.dos.der { grid-template-columns: 1fr 52%; } .dos.der figure { order: 2; }
.dos figure { margin: 0; }
table.teclas { break-inside: avoid; border-collapse: collapse; width: 100%; margin: 0 0 4mm; }
table.teclas td { padding: 1.1mm 2mm; border-bottom: 1px solid var(--linea); vertical-align: top; }
table.teclas td:first-child { width: 36mm; white-space: nowrap; }
.faq { line-height: 1.44; margin: 0 0 2.4mm; break-inside: avoid; } .faq > b { display: block; margin-bottom: .6mm; }
.faq > span { color: var(--gris); }
.enlace { display: flex; gap: 5mm; align-items: center; background: var(--noche); color: #eceefa; border-radius: 3mm;
          padding: 3.5mm 6mm; margin: 2mm 0 3mm; break-inside: avoid; }
.enlace div > b { color: var(--oro); font-size: 12.5pt; display: block; } .enlace div > span { font-size: 9.6pt; color: #c9cde3; }
.enlace img { width: 16mm; height: 16mm; }
.enlace a { color: #9fc0ff; }
a { color: #2f4ea8; }
:lang(ko) { word-break: keep-all; }
/* Carta e índice */
.carta h1 { display: flex; align-items: center; gap: 4mm; }
.carta h1 img { width: 12mm; height: 12mm; border-radius: 3mm; background: var(--noche); padding: 1.2mm; }
.firma { text-align: right; color: var(--oro-t); font-weight: 700; margin: 2mm 0 6mm; }
.tres { background: var(--noche); color: #eceefa; border-radius: 3mm; padding: 5mm 6mm; margin: 0 0 6mm; break-inside: avoid; }
.tres h3 { margin: 0 0 4mm; font-size: 12pt; }
.tres .fila { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5mm; }
.tres .n { font-size: 22pt; font-weight: 700; color: var(--oro); line-height: 1; }
.tres .fila > div > b { display: block; margin: 1.5mm 0 .8mm; } .tres .fila > div > span { color: #c3c8e0; font-size: 9.2pt; line-height: 1.45; display: block; }
.indice { break-before: page; }
.indice .grupo { display: grid; grid-template-columns: 9mm 1fr; margin-bottom: 3.5mm; break-inside: avoid; }
.indice .rom { color: var(--oro-t); font-weight: 700; padding-top: .4mm; }
.indice .gtit { font-weight: 700; font-size: 11.2pt; border-bottom: 1px solid var(--tinta); padding-bottom: .8mm; margin-bottom: 1.2mm;
                display: flex; justify-content: space-between; }
.indice .item { display: flex; align-items: baseline; gap: 2mm; padding: .9mm 0 .9mm 4mm; color: #2a2f45; }
.indice .item .pts { flex: 1; border-bottom: 1px dotted #b8bdd0; transform: translateY(-1mm); }
.indice .pag { color: var(--oro-t); font-weight: 700; min-width: 7mm; text-align: right; }
"""

PORTADA_CSS = """
@page { size: A4; margin: 0; }
html, body { margin: 0; height: 100%; }
body { font-family: var(--letra); background: radial-gradient(ellipse 80% 55% at 72% 18%, #3a2d6e 0%, rgba(58,45,110,0) 70%),
       radial-gradient(ellipse 70% 45% at 15% 95%, rgba(217,178,106,.22) 0%, rgba(217,178,106,0) 70%), #07080f;
       color: #eceefa; width: 100%; height: 297mm; position: relative; overflow: hidden; }
.est { position: absolute; border-radius: 50%; background: #c9cde8; }
.idioma { position: absolute; top: 14mm; right: 16mm; border: 1px solid #3a4066; border-radius: 20mm; padding: 1.5mm 4.5mm;
          font-size: 9pt; color: #c9cde3; }
.luz { position: absolute; left: 50%; top: 100mm; width: 140mm; height: 140mm; transform: translate(-50%, -50%); border-radius: 50%;
       background: radial-gradient(circle, rgba(150,110,230,.55) 0%, rgba(120,90,210,.18) 40%, rgba(0,0,0,0) 70%); }
.colmillo { position: absolute; left: 50%; top: 100mm; width: 62mm; transform: translate(-50%, -50%); }
.nombre { position: absolute; top: 172mm; width: 100%; text-align: center; font-size: 30pt; letter-spacing: .5em; font-weight: 300;
          padding-left: .5em; }
.titulo { position: absolute; top: 196mm; width: 100%; text-align: center; font-size: 30pt; font-weight: 700; }
.lema { position: absolute; top: 214mm; width: 100%; text-align: center; color: #d9b26a; font-size: 14pt; font-weight: 600; }
.sub { position: absolute; top: 226mm; width: 100%; text-align: center; color: #b9bed8; font-size: 11pt; padding: 0 30mm; }
.pie { position: absolute; left: 16mm; right: 16mm; bottom: 16mm; border-top: 1px solid #262c4d; padding-top: 6mm;
       display: flex; gap: 5mm; align-items: center; }
.pie img { width: 14mm; height: 14mm; border-radius: 3mm; border: 1.5px solid #d9b26a; background: #11152a; padding: 1mm; }
.pie b { display: block; font-size: 11pt; } .pie span { color: #b9bed8; font-size: 9pt; }
"""

ROMANOS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"]


def marcas(texto: str) -> str:
    """**negrita**, *cursiva*, `código` y [[Tecla]]; los enlaces https:// se vuelven clic."""
    t = html.escape(texto, quote=False)
    t = re.sub(r"\[\[(.+?)\]\]", r"<kbd>\1</kbd>", t)
    t = re.sub(r"`(.+?)`", r"<code>\1</code>", t)
    t = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", t)
    t = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<i>\1</i>", t)
    t = re.sub(r"(https://[^\s<]+[^\s<.,;:)»])", r'<a href="\1">\1</a>', t)
    return t


def img_url(carpeta: str, nombre: str) -> str:
    return (IMAGENES / carpeta / f"{nombre}.jpg").as_uri()


def bloque(b: dict, capt: str) -> str:
    t = b["t"]
    if t == "intro":
        return f'<p class="intro">{marcas(b["texto"])}</p>'
    if t == "p":
        return f"<p>{marcas(b['texto'])}</p>"
    if t == "h":
        return f"<h2>{marcas(b['texto'])}</h2>"
    if t == "lista":
        return '<ul class="lista">' + "".join(f"<li>{marcas(x)}</li>" for x in b["items"]) + "</ul>"
    if t == "pasos":
        return '<ol class="pasos">' + "".join(f"<li>{marcas(x)}</li>" for x in b["items"]) + "</ol>"
    if t == "tarjetas":
        return (f'<div class="tarjetas c{b.get("cols", 2)}">' +
                "".join(f'<div class="tarjeta"><b>{marcas(x[0])}</b><span>{marcas(x[1])}</span></div>' for x in b["items"]) + "</div>")
    if t in ("consejo", "nota", "importante"):
        return f'<div class="caja {t}"><div class="tit">{{ui:{t}}}</div><p>{marcas(b["texto"])}</p></div>'
    if t == "img":
        pie = f"<figcaption>{marcas(b['pie'])}</figcaption>" if b.get("pie") else ""
        return f'<figure class="{b.get("ancho", "")}"><img src="{img_url(capt, b["img"])}" alt="">{pie}</figure>'
    if t == "dos":
        pie = f"<figcaption>{marcas(b['pie'])}</figcaption>" if b.get("pie") else ""
        texto = "".join(bloque(x, capt) for x in b["bloques"])
        return (f'<div class="dos {b.get("lado", "")}"><figure><img src="{img_url(capt, b["img"])}" alt="">{pie}</figure>'
                f"<div>{texto}</div></div>")
    if t == "teclas":
        return '<table class="teclas">' + "".join(
            f"<tr><td>{' '.join(f'<kbd>{html.escape(k)}</kbd>' for k in x[0].split(' '))}</td><td>{marcas(x[1])}</td></tr>"
            for x in b["items"]) + "</table>"
    if t == "faq":
        return "".join(f'<div class="faq"><b>{marcas(x[0])}</b><span>{marcas(x[1])}</span></div>' for x in b["items"])
    if t == "enlace":
        return (f'<div class="enlace"><img src="{LOGO.as_uri()}" alt=""><div><b>{marcas(b["titulo"])}</b>'
                f'<span>{marcas(b["texto"])}</span></div></div>')
    raise ValueError(f"bloque desconocido: {t}")


def ui(texto: str, d: dict) -> str:
    return re.sub(r"\{ui:(\w+)\}", lambda m: html.escape(d["ui"][m[1]]), texto)


def cuerpo(d: dict, idioma: str, paginas: dict) -> str:
    _, etiqueta, capt, letra = IDIOMAS[idioma]
    u = d["ui"]
    c = d["carta"]
    partes = ['<section class="hueco"></section>', f'<section class="carta"><h1><img src="{LOGO.as_uri()}" alt="">{marcas(c["titulo"])}</h1>']
    clase = ' class="intro"'
    partes += [f"<p{clase if i == 0 else ''}>{marcas(p)}</p>" for i, p in enumerate(c["parrafos"])]
    partes.append(f'<div class="firma">{marcas(c["firma"])}</div>')
    tres = d["tres"]
    partes.append(f'<div class="tres"><h3>{marcas(tres["titulo"])}</h3><div class="fila">' + "".join(
        f'<div><div class="n">{i + 1}</div><b>{marcas(x[0])}</b><span>{marcas(x[1])}</span></div>'
        for i, x in enumerate(tres["pasos"])) + "</div></div>")
    if u.get("nota_capturas"):
        partes.append(f'<div class="caja nota"><div class="tit">{html.escape(u["nota"])}</div><p>{marcas(u["nota_capturas"])}</p></div>')
    partes.append("</section>")
    # Índice
    idx = [f'<section class="indice"><h1>{html.escape(u["indice"])}</h1>']
    caps = d["capitulos"]
    for n, parte in enumerate(d["partes"]):
        suyos = [(k, x) for k, x in enumerate(caps) if x["parte"] == parte["id"]]
        primera = paginas.get(suyos[0][1]["id"], 0) if suyos else 0
        idx.append(f'<div class="grupo"><div class="rom">{ROMANOS[n]}</div><div><div class="gtit"><span>{marcas(parte["titulo"])}</span>'
                   f'<span class="pag">{primera or ""}</span></div>')
        for k, x in suyos:
            idx.append(f'<div class="item"><span>{k + 1}. {marcas(x["titulo"])}</span><span class="pts"></span>'
                       f'<span class="pag">{paginas.get(x["id"], "") or "00"}</span></div>')
        idx.append("</div></div>")
    idx.append("</section>")
    partes += idx
    titulos_parte = {p["id"]: (ROMANOS[n], p["titulo"]) for n, p in enumerate(d["partes"])}
    for k, x in enumerate(caps):
        rom, ptit = titulos_parte[x["parte"]]
        partes.append(f'<section class="cap"><span class="mk">AFMK-{x["id"]}-</span><div class="cap-head">'
                      f'<div class="parte">{html.escape(u["parte"])} {rom} · {marcas(ptit)}</div>'
                      f'<div class="cap-top"><div class="cap-num">{k + 1}</div><h1>{marcas(x["titulo"])}</h1></div></div>')
        partes += [ui(bloque(b, capt), d) for b in x["bloques"]]
        partes.append("</section>")
    return (f'<!doctype html><html lang="{etiqueta}"><head><meta charset="utf-8"><style>:root{{--letra:{letra};}}{CSS}</style>'
            f"</head><body>{''.join(partes)}</body></html>")


def portada(d: dict, idioma: str, version: str) -> str:
    _, etiqueta, _, letra = IDIOMAS[idioma]
    u = d["ui"]
    import random
    rnd = random.Random(7)
    estrellas = "".join(
        f'<div class="est" style="left:{rnd.uniform(0, 210):.1f}mm;top:{rnd.uniform(0, 297):.1f}mm;'
        f'width:{(s := rnd.choice((.5, .5, .7, 1.0))):.1f}mm;height:{s:.1f}mm;opacity:{rnd.uniform(.25, .8):.2f}"></div>'
        for _ in range(110))
    return (f'<!doctype html><html lang="{etiqueta}"><head><meta charset="utf-8"><style>:root{{--letra:{letra};}}{PORTADA_CSS}</style></head>'
            f'<body>{estrellas}<div class="idioma">{html.escape(d["nombre"])}</div><div class="luz"></div>'
            f'<img class="colmillo" src="{(MANUAL / "imagenes" / "colmillo.png").as_uri()}" alt="">'
            f'<div class="nombre">ALFA FANG</div><div class="titulo">{html.escape(u["titulo_manual"])}</div>'
            f'<div class="lema">{html.escape(u["lema"])}</div><div class="sub">{html.escape(u["portada_sub"])}</div>'
            f'<div class="pie"><img src="{LOGO.as_uri()}" alt=""><div><b>{html.escape(u["hecho_por"])}</b>'
            f'<span>{html.escape(u["portada_version"].format(v=version))}</span></div></div></body></html>')


def colmillo():
    """El colmillo sin su cuadro, para la portada (lo mismo que tools/cartel.py)."""
    sys.path.insert(0, str(RAIZ / "tools"))
    import cartel
    f = MANUAL / "imagenes" / "colmillo.png"
    cartel.colmillo(900).save(f)
    return f


def version_app() -> str:
    return json.loads((RAIZ / "package.json").read_text(encoding="utf-8"))["version"]


def forma(x):
    """La estructura sin los textos: tipos de bloque, capturas, cuántos elementos y cómo se acomodan (también los de adentro)."""
    if isinstance(x, dict):
        return {k: v if k in ("id", "parte", "t", "img", "lado", "ancho", "cols") else forma(v) for k, v in x.items()}
    return [forma(y) for y in x] if isinstance(x, list) else ""


def capturas(d: dict) -> list:
    """Las capturas que usa un manual, en el orden en que salen."""
    return list(dict.fromkeys(b["img"] for c in d["capitulos"] for b in c["bloques"] if b.get("img")))


def revisar_estructura(d: dict, base: dict) -> list:
    avisos = []
    if [c["id"] for c in d["capitulos"]] != [c["id"] for c in base["capitulos"]]:
        avisos.append("capítulos distintos o en otro orden")
    else:
        avisos += [f"estructura distinta en el capítulo {b['id']}" for a, b in zip(d["capitulos"], base["capitulos"])
                   if forma(a) != forma(b)]
    if set(d["ui"]) != set(base["ui"]):
        avisos.append(f"claves de ui distintas: {set(d['ui']) ^ set(base['ui'])}")
    if forma({**d, "capitulos": [], "ui": {}}) != forma({**base, "capitulos": [], "ui": {}}):
        avisos.append("carta, partes o primeros pasos distintos")
    return avisos


def revisar_contenido(d: dict, idioma: str) -> list:
    """Que el manual hable de la app de hoy: cada sección del menú con su nombre y sin nombres viejos."""
    todo = json.dumps(d, ensure_ascii=False)
    avisos = []
    if IDIOMAS[idioma][2] == "es":
        menu = re.findall(r'class="nav-btn[^>]*data-view="\w+"[^>]*>(.*?)</button>',
                          (RAIZ / "app" / "index.html").read_text(encoding="utf-8"), re.S)
        nombres = [re.sub(r"<span.*?</span>", "", x).strip() for x in menu]
        if not nombres:
            avisos.append("no encontré el menú en app/index.html")
        avisos += [f"no menciona la sección «{n}»" for n in nombres if n not in todo]
        # «ventanita» solo queda como id interno del capítulo
        if "ventanita" in todo.replace('"id": "ventanita"', "").lower():
            avisos.append("dice «ventanita»: ahora es «versión mini»")
    elif "Mini window" not in todo or "Rivens" not in todo or "Inventory" not in todo or "Planner" not in todo:
        avisos.append("faltan nombres de la app de hoy (Mini window, Rivens, Inventory, Planner)")
    return avisos


def validar(idiomas: list, base: dict) -> int:
    malos = 0
    for i in idiomas:
        d = json.loads((TEXTOS / f"{i}.json").read_text(encoding="utf-8"))
        avisos = revisar_estructura(d, base) + revisar_contenido(d, i)
        largo = len(cuerpo(d, i, {})) + len(portada(d, i, version_app()))   # arma el HTML: truena si falta algo
        malos += bool(avisos)
        print(f"{i}: {len(d['capitulos'])} capítulos, {largo // 1024} KB de HTML" + (" · AVISOS: " + "; ".join(avisos) if avisos else " · bien"))
    for carpeta in sorted({IDIOMAS[i][2] for i in idiomas}):
        faltan = faltantes(base, carpeta)
        print(f"Capturas {carpeta}: {', '.join(capturas(base))}" + (f" · POR TOMAR: {', '.join(faltan)}" if faltan else ""))
    print("RESULTADO: " + ("hay avisos" if malos else "textos bien"))
    return 1 if malos else 0


def faltantes(d: dict, carpeta: str) -> list:
    return [n for n in capturas(d) if not (IMAGENES / carpeta / f"{n}.jpg").is_file()]


def imprimir(navegador, contenido: str, pdf: pathlib.Path, pie: str | None):
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False, encoding="utf-8", dir=tempfile.gettempdir()) as f:
        f.write(contenido)
        ruta = pathlib.Path(f.name)
    pagina = navegador.new_page()
    pagina.goto(ruta.as_uri(), wait_until="networkidle")
    opciones = {"path": str(pdf), "format": "A4", "print_background": True, "prefer_css_page_size": True}
    if pie:
        opciones.update(display_header_footer=True, header_template="<span></span>", footer_template=(
            '<div style="font-family:Segoe UI,Malgun Gothic,Microsoft YaHei,sans-serif;font-size:7.5pt;color:#6b7190;width:100%;'
            f'padding:0 16mm;display:flex;justify-content:space-between"><span>{html.escape(pie)}</span>'
            '<span class="pageNumber" style="color:#7a5714;font-weight:700"></span></div>'))
    pagina.pdf(**opciones)
    pagina.close()
    ruta.unlink()


def armar(navegador, idioma: str, base: dict, revisar: pathlib.Path | None) -> list:
    import fitz
    d = json.loads((TEXTOS / f"{idioma}.json").read_text(encoding="utf-8"))
    avisos = revisar_estructura(d, base) if idioma != "esMX" else []
    version = version_app()
    tmp = pathlib.Path(tempfile.mkdtemp())
    imprimir(navegador, portada(d, idioma, version), tmp / "portada.pdf", None)
    paginas = {}
    for _ in range(2):   # la primera mide, la segunda escribe los números
        imprimir(navegador, cuerpo(d, idioma, paginas), tmp / "cuerpo.pdf", d["ui"]["pie"])
        doc = fitz.open(tmp / "cuerpo.pdf")
        nuevas = {}
        for i, pg in enumerate(doc):
            for m in re.findall(r"AFMK-([\w-]+?)-", pg.get_text()):
                nuevas.setdefault(m, i + 1)   # la página 1 es el hueco donde va la portada
        doc.close()
        if nuevas == paginas:
            break
        paginas = nuevas
    faltan = [c["id"] for c in d["capitulos"] if c["id"] not in paginas]
    if faltan:
        avisos.append(f"capítulos sin página: {faltan}")
    salida = fitz.open(tmp / "portada.pdf")
    cuerpo_pdf = fitz.open(tmp / "cuerpo.pdf")
    salida.insert_pdf(cuerpo_pdf, from_page=1)   # sin el hueco: la portada ocupa su lugar
    # Marcadores del PDF: un capítulo por entrada
    salida.set_toc([[1, c["titulo"].replace("*", ""), paginas.get(c["id"], 1)] for c in d["capitulos"]])
    salida.set_metadata({"title": f"Alfa Fang — {d['ui']['titulo_manual']}", "author": "toxic3000 / La Jauría",
                         "subject": d["ui"]["portada_sub"]})
    destino = MANUAL / IDIOMAS[idioma][0]
    salida.save(destino, garbage=4, deflate=True)
    # Páginas casi vacías y letras que no están en ninguna fuente
    for i, pg in enumerate(salida):
        texto = pg.get_text().strip()
        if i > 0 and len(texto) < 60 and not pg.get_images():
            avisos.append(f"página {i + 1} casi vacía")
        if "\ufffd" in texto:
            avisos.append(f"página {i + 1}: letras que faltan")
    n = salida.page_count
    if revisar:
        revisar.mkdir(parents=True, exist_ok=True)
        from PIL import Image
        import io
        fotos = []
        for i, pg in enumerate(salida):
            pix = pg.get_pixmap(dpi=60)
            im = Image.open(io.BytesIO(pix.tobytes("png")))
            fotos.append(im)
        w, h = fotos[0].size
        cols = 6
        hoja = Image.new("RGB", (cols * (w + 8), ((len(fotos) + cols - 1) // cols) * (h + 8)), "white")
        for k, im in enumerate(fotos):
            hoja.paste(im, ((k % cols) * (w + 8), (k // cols) * (h + 8)))
        hoja.save(revisar / f"hoja-{idioma}.png")
        for i in range(n):
            salida[i].get_pixmap(dpi=110).save(revisar / f"{idioma}-{i + 1:02}.png")
    salida.close()
    cuerpo_pdf.close()
    print(f"{idioma}: {destino.name} · {n} páginas · {destino.stat().st_size // 1024} KB")
    return avisos


def main(argv: list) -> int:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")   # la consola de Windows no siempre escribe «⌂» o coreano
    revisar = None
    if "--revisar" in argv:
        revisar = pathlib.Path(argv[argv.index("--revisar") + 1])
        argv = [a for a in argv if a not in ("--revisar", str(revisar))]
    idiomas = [a for a in argv if a in IDIOMAS] or list(IDIOMAS)
    base = json.loads((TEXTOS / "esMX.json").read_text(encoding="utf-8"))
    if "--validar" in argv:
        return validar(idiomas, base)
    faltan = [f"{c}/{n}.jpg" for c in sorted({IDIOMAS[i][2] for i in idiomas}) for n in faltantes(base, c)]
    if faltan:   # sin esto, el PDF saldría con huecos
        print("Faltan capturas en docs/manual/imagenes: " + ", ".join(faltan))
        return 1
    colmillo()
    from playwright.sync_api import sync_playwright
    todos = {}
    with sync_playwright() as p:
        navegador = p.chromium.launch(channel="msedge")
        for i in idiomas:
            todos[i] = armar(navegador, i, base, revisar)
        navegador.close()
    malos = {i: a for i, a in todos.items() if a}
    if malos:
        for i, a in malos.items():
            print(f"AVISOS {i}: " + "; ".join(a))
        return 1
    print("RESULTADO: todo bien")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
