"""Genera app/data/catalog.json a partir de los JSON de @wfcd/items.

Uso:  py -3.11 -I tools/build_catalog.py <carpeta_con_los_json> <salida.json> <versión de @wfcd/items>
Después, siempre:  node tools/apply_drops.mjs <carpeta_con_las_tablas>   (qué reliquias salen hoy; sin eso va una rotación atrás)

Los JSON se bajan de https://cdn.jsdelivr.net/npm/@wfcd/items@<versión>/data/json/<Categoria>.json
(Warframes, Primary, Secondary, Melee, Sentinels, SentinelWeapons, Pets, Archwing,
Arch-Gun, Arch-Melee, Components, Resources, Misc, Relics).
"""
import json
import re
import sys
from pathlib import Path

# categoría de @wfcd/items -> (id interno, nombre en la app)
CATEGORIES = {
    "Warframes": ("warframes", "Warframes"),
    "Primary": ("primary", "Primarias"),
    "Secondary": ("secondary", "Secundarias"),
    "Melee": ("melee", "Cuerpo a cuerpo"),
    "Sentinels": ("companions", "Compañeros"),
    "Pets": ("companions", "Compañeros"),
    "SentinelWeapons": ("companion_weapons", "Armas de compañero"),
    "Archwing": ("archwing", "Archwing"),
    "Arch-Gun": ("archwing", "Archwing"),
    "Arch-Melee": ("archwing", "Archwing"),
}
LOOKUP_FILES = ["Components", "Resources", "Misc"]


def load(folder: Path, name: str):
    path = folder / f"{name}.json"
    if not path.exists():
        return []
    return json.loads(path.read_text(encoding="utf8"))


def name_from_path(unique: str) -> str:
    tail = unique.rstrip("/").split("/")[-1]
    tail = re.sub(r"(Blueprint|Component)$", "", tail)
    return re.sub(r"(?<!^)(?=[A-Z])", " ", tail).strip() or tail


def slim_drops(drops, limit=4):
    """Junta drops por lugar (quita el refinamiento de reliquias) y deja los mejores."""
    best = {}
    for d in drops or []:
        loc = re.sub(r"\s*\((Intact|Exceptional|Flawless|Radiant)\)", "", d.get("location", ""))
        chance = d.get("chance") or 0
        if loc not in best or chance > best[loc]["c"]:
            best[loc] = {"l": loc, "c": round(chance, 2), "r": d.get("rarity", "")}
    return sorted(best.values(), key=lambda x: -x["c"])[:limit]


REFINES = ["Intact", "Exceptional", "Flawless", "Radiant"]
RARITY = {"Common": "C", "Uncommon": "U", "Rare": "R"}


def build_relics(raw):
    """Una entrada por reliquia (no por refinamiento) con la probabilidad de cada recompensa en los 4 niveles."""
    relics = {}
    for r in raw:
        parts = r["name"].split()
        if len(parts) != 3 or parts[2] not in REFINES:
            continue
        name, refine = " ".join(parts[:2]), REFINES.index(parts[2])
        rel = relics.setdefault(name, {"n": name, "e": parts[0], "v": bool(r.get("vaulted")), "img": r.get("imageName"), "p": "",
                                       "r": {}, "loc": []})
        if refine == 0:
            rel["loc"] = slim_drops(r.get("locations"), 4)
            rel["p"] = r["uniqueName"].split("/")[-1]   # con esto se reconoce en lo que vende Varzia
        for w in r.get("rewards") or []:
            it = w.get("item") or {}
            u = it.get("uniqueName") or it.get("name")
            e = rel["r"].setdefault(u, {"u": u, "n": it.get("name", ""), "ra": RARITY.get(w.get("rarity"), "C"), "c": [0, 0, 0, 0]})
            e["c"][refine] = w.get("chance") or 0
    order = {"Lith": 0, "Meso": 1, "Neo": 2, "Axi": 3, "Requiem": 4}
    out = []
    for rel in relics.values():
        for x in rel["r"].values():  # la rareza se deduce de la probabilidad Intact (25.33 / 11 / 2)
            c0 = x["c"][0]
            x["ra"] = "C" if c0 >= 20 else "U" if c0 >= 8 else "R"
        rel["r"] = sorted(rel["r"].values(), key=lambda x: ("RUC".index(x["ra"]), x["n"]))
        out.append(rel)
    natural = lambda n: [int(t) if t.isdigit() else t for t in re.split(r"(\d+)", n)]
    out.sort(key=lambda x: (order.get(x["e"], 9), natural(x["n"])))
    return out


FORMAT = 4  # igual que en app/js/catalog-core.js: sube cuando cambia cómo se arma el catálogo
MOD_TYPES = {"Warframe Mod", "Primary Mod", "Shotgun Mod", "Secondary Mod", "Melee Mod", "Stance Mod", "Necramech Mod"}
# Copias internas del juego: el mismo nombre con otro rango y otro costo, y nadie puede tenerlas. Se reconocen por su carpeta
# o están en esta lista. Se usan solo si no hay otra con ese nombre: varios Primed viven en la carpeta «Expert».
COPY = re.compile(r"/(Expert|Beginner|Intermediate)/")
COPIES = {"/Lotus/Upgrades/Mods/Melee/WeaponMeleeDamageOnHeavyKillMod", "/Lotus/Upgrades/Mods/Nemesis/AvatarSentientArmourMod",
          "/Lotus/Upgrades/Tau/HealthPickupGivesArmourMax"}
# Excepción: de estos dos la fuente solo trae la copia de principiante, con menos rango y efecto que el mod de verdad. Se corrigen
# a mano con la wiki (wiki.warframe.com/w/Maglev y /w/Quick_Thinking, leídas el 24-dic-2026) y se deja su nombre interno, que es
# el que usan las builds guardadas. Igual en app/js/catalog-core.js; el efecto por rango está en tools/build_game_data.py.
WIKI_FIX = {
    "/Lotus/Upgrades/Mods/Warframe/Beginner/AvatarSlideBoostModBeginner":
        {"d": 6, "r": 5, "st": "+30% Slide · -30% Friction"},
    "/Lotus/Upgrades/Mods/Warframe/Beginner/AvatarPowerToHealthOnDeathModBeginner":
        {"d": 10, "r": 5, "st": "Drains Energy to stop Lethal Damage with +240% Efficiency."},
}


def is_copy(u):
    return bool(COPY.search(u)) or u in COPIES


def build_mods(raw):
    """Mods que se pueden poner en warframes y armas, con lo necesario para el constructor de builds."""
    mods = []
    for m in raw:
        if m.get("type") not in MOD_TYPES or m.get("baseDrain") is None or "Riven" in m.get("name", ""):
            continue
        stats = (m.get("levelStats") or [{}])[-1].get("stats") or []
        mods.append({
            "u": m["uniqueName"], "n": m["name"], "ty": m["type"], "cn": m.get("compatName"),
            "pol": m.get("polarity") or "universal", "d": m["baseDrain"], "r": m.get("fusionLimit") or 0,
            "ra": m.get("rarity"), "img": m.get("imageName"), "ex": bool(m.get("isUtility")),
            "aug": bool(m.get("isAugment")), "st": re.sub(r"<[^>]+>", "", " · ".join(stats)),
            **WIKI_FIX.get(m["uniqueName"], {}),
        })
    seen, out = set(), []
    # Un nombre, una entrada: la de verdad antes que sus copias.
    for m in sorted(mods, key=lambda m: (m["n"], is_copy(m["u"]), -m["r"], "Beginner" in m["u"])):
        key = (m["n"], m["ty"])
        if key not in seen:
            seen.add(key); out.append(m)
    return out


def main(src: Path, out: Path, version: str = "0"):
    lookup = {}
    for name in LOOKUP_FILES:
        for x in load(src, name):
            lookup[x["uniqueName"]] = x

    items, seen = [], set()
    for src_cat, (cat_id, _) in CATEGORIES.items():
        for x in load(src, src_cat):
            if not x.get("masterable"):
                continue
            if x["uniqueName"] in seen:
                continue
            seen.add(x["uniqueName"])
            parts = []
            for c in x.get("components") or []:
                info = lookup.get(c["uniqueName"], {})
                parts.append({
                    "u": c["uniqueName"],
                    "n": info.get("name") or name_from_path(c["uniqueName"]),
                    "q": c.get("itemCount", 1),
                    "img": info.get("imageName"),
                    "res": info.get("category") in ("Resources", "Misc") or "/Recipes/" not in c["uniqueName"],
                    "d": slim_drops(info.get("drops"), 12),
                })
            items.append({
                "u": x["uniqueName"],
                "n": x["name"],
                "c": cat_id,
                "t": x.get("type"),
                "img": x.get("imageName"),
                "desc": re.sub(r"<[^>]+>", "", x.get("description") or "")[:400],
                "mr": x.get("masteryReq") or 0,
                "bt": x.get("buildTime") or 0,
                "bp": x.get("buildPrice") or 0,
                "prime": bool(x.get("isPrime")),
                "vault": bool(x.get("vaulted")),
                "rel": x.get("releaseDate"),
                "parts": parts,
                "d": slim_drops(x.get("drops"), 3),
                "pol": x.get("polarities") or [],
                "aura": x.get("aura") or x.get("auraPolarity"),
                "stp": x.get("stancePolarity"),
                "exp": x.get("exilusPolarity"),
            })

    items.sort(key=lambda i: (i["c"], i["n"]))
    labels = {}
    for cat_id, label in CATEGORIES.values():
        labels[cat_id] = label
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({"version": version, "format": FORMAT, "categories": labels, "items": items, "relics": build_relics(load(src, "Relics")), "mods": build_mods(load(src, "Mods"))}, ensure_ascii=False, separators=(",", ":")),
                   encoding="utf8")
    print(f"{len(items)} objetos y reliquias -> {out}")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3] if len(sys.argv) > 3 else "0")
