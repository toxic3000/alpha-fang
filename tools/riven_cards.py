"""Dibuja pantallas de prueba con cartas de Riven (texto y dibujo propios, con PIL) para probar el lector sin el juego.

Uso:  py -3.11 tools/riven_cards.py <carpeta>
Deja una imagen por caso y casos.json (lo que dice cada carta). Luego, con la carpeta en ALPHAFANG_OCR_DIR,
`cargo test rivens` lee las imágenes con el OCR de Windows y escribe lecturas.json.
Con `--guardar`, junta casos.json y lecturas.json en tools/fixtures/riven-ocr.json (pruebas y servidor de desarrollo).
"""
import json
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

FONTS = Path("C:/Windows/Fonts")
BOLD, REG = "segoeuib.ttf", "segoeui.ttf"

# Renglón: (estadística, tirada de 0.9 a 1.1, texto). {} es el número, sacado de rivens.json; «|» parte el renglón y «<» pone el icono
# que llevan los daños. Una tirada negativa es la estadística mala. Los nombres del Riven siguen sus prefijos y sufijos.
DATA = json.loads((Path(__file__).resolve().parent.parent / "app/data/rivens.json").read_text(encoding="utf8"))
C = lambda weapon, title, stats, mr, rolls, rank=8: {"weapon": weapon, "title": title, "stats": stats, "mr": mr, "rolls": rolls, "rank": rank}
CC, CD, MS = "critical_chance", "critical_damage", "multishot"
CASES = {
    "en-rifle": dict(size=(1920, 1080), cards=[C("braton", ["Braton", "Crita-acrican"], [(CD, 1.08, "{}% Critical Damage"), (CC, 1.01, "{}% Critical Chance"), (MS, 0.93, "{}% Multishot"), ("zoom", -0.97, "{}% Zoom")], 12, 7)]),
    "es-rifle": dict(size=(1920, 1080), cards=[C("braton", ["Braton", "Crita-acrican"], [(CD, 1.08, "{}% de daño crítico"), (CC, 1.01, "{}% de probabilidad crítica"), (MS, 0.93, "{}% de multidisparo"), ("zoom", -0.97, "{}% de zoom")], 12, 7)]),
    "en-melee-largo": dict(size=(1920, 1080), cards=[C("skiajati", ["Skiajati", "Pleci-critator"], [("critical_chance_on_slide_attack", 0.96, "{}% Critical Chance for|Slide Attack"), (CC, 1.04, "{}% Critical Chance (x2|for Heavy Attacks)"), ("range", 1.07, "{} Range"), ("damage_vs_infested", -1.03, "{} Damage to Infested")], 14, 31)]),
    "es-melee-largo": dict(size=(1920, 1080), cards=[C("skiajati", ["Skiajati", "Pleci-critator"], [("critical_chance_on_slide_attack", 0.96, "{}% de probabilidad|crítica en ataque deslizante"), (CC, 1.04, "{}% de probabilidad crítica|(x2 para ataques pesados)"), ("range", 1.07, "{} de alcance"), ("damage_vs_infested", -1.03, "{} de daño a los infestados")], 14, 31)]),
    "en-faccion": dict(size=(1920, 1080), cards=[C("lex", ["Lex", "Argi-satitox"], [("damage_vs_grineer", 0.98, "{} Damage to Grineer"), (MS, 1.02, "{}% Multishot"), ("toxin_damage", 0.91, "{}% <Toxin"), ("recoil", -1.05, "{}% Weapon Recoil")], 10, 0)]),
    "es-retroceso": dict(size=(2560, 1440), cards=[C("arca_plasmor", ["Plasmor Arca", "Zeti-fevanok"], [("recoil", 0.99, "{}% retroceso"), ("reload_speed", 1.06, "{}% de velocidad de recarga"), ("punch_through", 0.94, "{} de atravesar")], 11, 3)]),
    "en-chat": dict(size=(1920, 1080), scale=0.8, at=0.72, chat=True, cards=[C("rubico", ["Rubico", "Critatis"], [(CC, 1.09, "{}% Critical Chance"), (CD, 0.95, "{}% Critical Damage")], 8, 2)]),
    "es-chat-720": dict(size=(1280, 720), scale=1.25, at=0.7, chat=True, cards=[C("kohm", ["Kohm", "Hexa-satiata"], [("status_chance", 1.0, "{}% de probabilidad|de estado"), (MS, 0.94, "{}% de multidisparo"), ("base_damage_/_melee_damage", 1.03, "{}% de daño")], 9, 12)]),
    "en-rango-0": dict(size=(1920, 1080), cards=[C("boltor", ["Boltor", "Sati-cronido"], [(MS, 1.02, "{}% Multishot"), ("fire_rate_/_attack_speed", 0.96, "{}% Fire Rate (x2 for|Bows)"), ("cold_damage", 1.09, "{}% <Cold")], 13, 26, 0)]),
    "en-ciclo": dict(size=(1920, 1080), head="CYCLE RIVEN MOD", cards=[
        C("rubico", ["Rubico", "Visi-critatis"], [("base_damage_/_melee_damage", 1.02, "{}% Damage"), (CC, 0.98, "{}% Critical Chance"), (CD, 1.05, "{}% Critical Damage"), ("status_duration", -0.94, "{}% Status Duration")], 13, 14),
        C("rubico", ["Rubico", "Croni-hexatox"], [("fire_rate_/_attack_speed", 0.92, "{}% Fire Rate (x2 for|Bows)"), ("status_chance", 1.04, "{}% Status Chance"), ("toxin_damage", 0.97, "{}% <Toxin")], 13, 15)]),
    "es-ciclo": dict(size=(1920, 1080), head="CICLAR MOD AGRIETADO", cards=[
        C("lesion", ["Lesion", "Laci-forticta"], [("chance_to_gain_extra_combo_count", 1.03, "{}% de probabilidad de|contador de combo adicional"), ("channeling_efficiency", 0.95, "{}% de eficiencia de|ataque pesado"), ("finisher_damage", 1.01, "{}% de daño al rematar"), ("combo_duration", -1.06, "{} s de duración de combo")], 12, 18),
        C("lesion", ["Lesion", "Para-tempitor"], [("channeling_damage", 1.04, "{} de combo inicial"), ("combo_duration", 0.97, "{} s de duración de combo"), ("range", 1.08, "{} de alcance")], 12, 19)]),
    "en-1440": dict(size=(2560, 1440), head="CYCLE RIVEN MOD", cards=[
        C("twin_grakatas", ["Twin Grakatas", "Igni-toxidex"], [("heat_damage", 0.99, "{}% <Heat"), ("toxin_damage", 1.03, "{}% <Toxin"), ("status_chance", 1.06, "{}% Status Chance")], 9, 140),
        C("twin_grakatas", ["Twin Grakatas", "Insi-magnasus"], [("puncture_damage", 1.07, "{}% <Puncture"), ("impact_damage", 0.98, "{}% <Impact"), ("slash_damage", 0.93, "{}% <Slash"), ("magazine_capacity", -1.02, "{}% Magazine Capacity")], 9, 141)]),
}


def resolve(c):
    """Cada renglón con su número: base × 10 × (rango + 1) × disposición × multiplicador × tirada."""
    w = next(w for w in DATA["weapons"] if w["slug"] == c["weapon"])
    attrs = {a["slug"]: a for a in DATA["types"][w["type"]]["attributes"]}
    bad = sum(t < 0 for _, t, _ in c["stats"])
    mults = DATA["mults"][f"{len(c['stats']) - bad}+{bad}"]
    out = []
    for slug, roll, text in c["stats"]:
        a = attrs[slug]
        v = a["base"] * 10 * (c["rank"] + 1) * w["disposition"] * mults[roll < 0] * abs(roll)
        if a["unit"] == "multiply":
            shown = round(1 + v, 2)
            num = f"x{shown:.2f}"
        else:
            shown = round(v * (100 if a["unit"] == "percent" else 1), 1)
            num = f"{shown:+.1f}"
        out.append({"slug": slug, "shown": shown, "neg": roll < 0, "text": text.format(num)})
    return {**c, "stats": out}


def font(name, px):
    return ImageFont.truetype(str(FONTS / name), max(8, round(px)))


def card(d, cx, cy, u, c):
    """Una carta centrada en (cx, cy). u: cuánto mide 1 unidad (1 a 1080p)."""
    w, h = 300 * u, 440 * u
    d.rounded_rectangle([cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], 14 * u, fill=(38, 28, 58), outline=(150, 120, 205), width=max(1, round(2 * u)))
    for i in range(9):   # dibujo de relleno, donde el juego pone el suyo
        d.arc([cx - (20 + i * 12) * u, cy - (190 - i * 4) * u, cx + (20 + i * 12) * u, cy - (60 - i * 4) * u], 20 * i, 200 + 15 * i, fill=(98, 74, 150), width=max(1, round(2 * u)))
    d.text((cx + w / 2 - 34 * u, cy - h / 2 + 18 * u), "18", font=font(BOLD, 17 * u), fill=(235, 230, 250), anchor="mm")
    y = cy - 18 * u
    for part in ([" ".join(c["title"])] if len(" ".join(c["title"])) < 22 else c["title"]):
        d.text((cx, y), part, font=font(BOLD, 21 * u), fill=(222, 205, 255), anchor="mm")
        y += 27 * u
    y += 6 * u
    for s in [t for st in c["stats"] for t in st["text"].split("|")]:
        f = font(REG, 17 * u)
        icon = "<" in s   # los daños traen un icono delante del nombre
        a, b = s.split("<") if icon else (s, "")
        wd = d.textlength(a, f) + (20 * u if icon else 0) + d.textlength(b, f)
        x = cx - wd / 2
        d.text((x, y), a, font=f, fill=(208, 194, 240), anchor="lm")
        if icon:
            x += d.textlength(a, f)
            d.ellipse([x + 2 * u, y - 6 * u, x + 14 * u, y + 6 * u], outline=(208, 194, 240), width=max(1, round(1.5 * u)))
            d.text((x + 20 * u, y), b, font=f, fill=(208, 194, 240), anchor="lm")
        y += 23 * u
    y = cy + h / 2 - 22 * u
    d.text((cx - w / 2 + 18 * u, y), f"MR {c['mr']}", font=font(BOLD, 15 * u), fill=(222, 205, 255), anchor="lm")
    if c["rolls"]:
        d.text((cx + w / 2 - 18 * u, y), str(c["rolls"]), font=font(BOLD, 15 * u), fill=(222, 205, 255), anchor="rm")
        rx = cx + w / 2 - 34 * u - d.textlength(str(c["rolls"]), font(BOLD, 15 * u))
        d.arc([rx - 6 * u, y - 6 * u, rx + 6 * u, y + 6 * u], 30, 330, fill=(222, 205, 255), width=max(1, round(2 * u)))


def draw(name, k):
    W, H = k["size"]
    rnd = random.Random(name)
    im = Image.new("RGB", (W, H))
    px = im.load()
    for y in range(H):   # fondo oscuro con algo de ruido, como un escenario
        base = 18 + 22 * y // H
        for x in range(0, W, 2):
            v = base + rnd.randint(-5, 5)
            px[x, y] = (v, v + 2, v + 9)
            if x + 1 < W:
                px[x + 1, y] = (v, v + 2, v + 9)
    d = ImageDraw.Draw(im)
    u = H / 1080 * k.get("scale", 1)
    if k.get("head"):
        d.text((W / 2, H * 0.09), k["head"], font=font(BOLD, 34 * u), fill=(240, 236, 250), anchor="mm")
        d.text((W / 2, H * 0.93), "3,500", font=font(BOLD, 20 * u), fill=(240, 236, 250), anchor="mm")
    if k.get("chat"):
        for i, line in enumerate(["Rail_Uno: WTS [Riven] 300p", "Loto22: LFG relic share", "Kuv4: WTB Braton riven +cc 120 pl", "Vento: hola a todos"]):
            d.text((W * 0.03, H * (0.5 + i * 0.035)), line, font=font(REG, 16 * u), fill=(170, 190, 215))
    n = len(k["cards"])
    for i, c in enumerate(k["cards"]):
        cx = W * (k.get("at", 0.5) if n == 1 else (0.36, 0.64)[i])
        card(d, cx, H * 0.5, u * (1.15 if n > 1 else 1.0), c)
    return im


def main():
    out = Path(sys.argv[1])
    if "--guardar" in sys.argv:
        got = json.loads((out / "lecturas.json").read_text(encoding="utf8"))
        cases = json.loads((out / "casos.json").read_text(encoding="utf8"))
        r4 = lambda ls: [[t, *(round(v, 4) for v in box)] for t, *box in ls]
        body = ",\n".join(f' {json.dumps(n)}: {{"cards": {json.dumps(cases[n], ensure_ascii=False)},\n  "ocr": {json.dumps([r4(p) for p in got[n]], ensure_ascii=False)}}}' for n in cases)
        dest = Path(__file__).parent / "fixtures" / "riven-ocr.json"
        dest.write_text("{\n" + body + "\n}\n", encoding="utf8", newline="\n")
        print(dest)
        return
    out.mkdir(parents=True, exist_ok=True)
    for k in CASES.values():
        k["cards"] = [resolve(c) for c in k["cards"]]
    for name, k in CASES.items():
        draw(name, k).save(out / f"{name}.png")
    (out / "casos.json").write_text(json.dumps({n: k["cards"] for n, k in CASES.items()}, ensure_ascii=False), encoding="utf8")
    print(len(CASES), "imágenes en", out)


if __name__ == "__main__":
    main()
