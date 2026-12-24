"""Genera app/data/{stats,abilities,arcanes,modstats,rivens}.json: los datos del juego que se cargan solo cuando hacen falta.

Uso:  py -3.11 -I tools/build_game_data.py <carpeta_wfcd> <carpeta_extra> <carpeta_salida> [versión de @wfcd/items]

<carpeta_wfcd>   los JSON de @wfcd/items (los mismos de build_catalog.py más Mods y Arcanes) y up.json, que es
                 https://cdn.jsdelivr.net/npm/warframe-public-export-plus@<versión>/ExportUpgrades.json
<carpeta_extra>  attributes.json  <- https://api.warframe.market/v2/riven/attributes
                 weapons.json     <- https://api.warframe.market/v2/riven/weapons
                 wf_wiki.txt      <- https://wiki.warframe.com/w/Module:Warframes/data?action=raw (solo números de rango 30)

Cada archivo trae en "_" la explicación de sus campos.
"""
import json
import re
import sys
from pathlib import Path

DAMAGE = ["impact", "puncture", "slash", "heat", "cold", "electricity", "toxin", "blast", "radiation", "gas",
          "magnetic", "viral", "corrosive", "void", "tau", "true"]
WEAPON_FILES = ["Primary", "Secondary", "Melee", "SentinelWeapons", "Arch-Gun", "Arch-Melee"]

# ---------- textos ----------
ICONS = {"USE": "[Use]", "SECONDARY_FIRE": "[Alt Fire]", "ACTIVATE_ABILITY_1": "[Ability 2]", "PRE_ATTACK": "[Attack]"}


HOLE = re.compile(r"\|[A-Z_]+\|")  # número que el juego rellena al vuelo y los datos no traen: se deja una X


def clean(text):
    """Quita las etiquetas de color e iconos del juego y deja los saltos de línea de verdad."""
    text = (text or "").replace("\\n", "\n").replace("\r", "")
    text = re.sub(r"<br\s*/?>|<LINE_SEPARATOR>", "\n", text)
    # «50<ENERGY>.»: el icono hace de palabra; «50 <ENERGY> Energy» o «<SHIELD>Shields» ya la llevan escrita.
    text = re.sub(r"(\d)<ENERGY>", r"\1 Energy", text)
    text = re.sub(r"<([A-Z0-9_]+)>", lambda m: ICONS.get(m[1], ""), HOLE.sub("X", text))
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.split("\n")]
    return "\n".join(line for line in lines if line)


def rank_texts(level_stats):
    """Un texto por rango, sin líneas repetidas (los datos traen «+1 Arcane Revive» dos veces)."""
    out = []
    for level in level_stats or []:
        lines = []
        for stat in level.get("stats") or []:
            text = clean(stat)
            if text and text not in lines:
                lines += text.split("\n")
        out.append("\n".join(lines))
    return out


def squash(ranks):
    return ranks[:1] if len(set(ranks)) == 1 else ranks


# ---------- estadísticas de warframes, compañeros y armas ----------
def num(x, digits=4):
    if x is None:
        return None
    x = round(float(x), digits)
    return int(x) if x == int(x) else x


def drop_empty(d):
    return {k: v for k, v in d.items() if v not in (None, "", [], {})}


def wiki_rank30(path):
    """Base y rango 30 por uniqueName. La ficha de la wiki suma +100 salud, +100 escudo y +50 energía, salvo las
    excepciones que el módulo escribe como HealthRank30, ShieldRank30, ArmorRank30 y EnergyRank30."""
    out = {}
    if not path.exists():
        return out
    for block in re.split(r"\n\t\t(?=\S)", path.read_text(encoding="utf8")):
        name = re.search(r'\n\t\t\tInternalName = "([^"]+)"', block)
        if not name:
            continue
        v = {k: float(x) for k, x in re.findall(r"\n\t\t\t(\w+) = ([\d.]+)\s*,", block)}
        if not all(k in v for k in ("Health", "Shield", "Armor", "Energy")):
            continue
        out[name[1]] = {
            "base": [v["Health"], v["Shield"], v["Armor"], v["Energy"]],
            "r30": {"health": num(v.get("HealthRank30", v["Health"] + 100)), "shield": num(v.get("ShieldRank30", v["Shield"] + 100)),
                    "armor": num(v.get("ArmorRank30", v["Armor"])), "energy": num(v.get("EnergyRank30", v["Energy"] + 50))},
        }
    return out


def frame_stats(x, wiki):
    s = {"health": num(x["health"]), "shield": num(x["shield"]), "armor": num(x["armor"]), "energy": num(x["power"]),
         "sprint": num(x.get("sprintSpeed"))}
    w = wiki.get(x["uniqueName"])
    if w and w["base"] == [s["health"], s["shield"], s["armor"], s["energy"]]:  # solo si la wiki parte de la misma base
        s["r30"] = w["r30"]
    return {k: v for k, v in s.items() if v is not None}


def damage_of(d):
    # Las piezas modulares (moas, sabuesos, puntas de Zaw) traen basura de memoria (4.4e16) en vez de daño.
    return {k: num(d[k], 2) for k in DAMAGE if 0 < (d.get(k) or 0) < 1e7}


def attack_of(a):
    f = a.get("falloff")
    return drop_empty({
        "n": a.get("name"), "d": {k: num(v, 2) for k, v in (a.get("damage") or {}).items() if v},
        "fr": num(a.get("speed"), 3), "cc": num(a["crit_chance"] / 100) if a.get("crit_chance") is not None else None,
        "cm": num(a.get("crit_mult"), 2), "sc": num(a["status_chance"] / 100) if a.get("status_chance") is not None else None,
        "t": a.get("shot_type"), "ct": num(a.get("charge_time"), 2), "ps": a.get("shot_speed"),
        "fo": [f.get("start"), f.get("end"), f.get("reduction")] if f else None,
    })


def weapon_stats(x):
    real = 0 < (x.get("totalDamage") or 0) < 1e7
    s = {"attacks": [attack_of(a) for a in x.get("attacks") or []]}
    if real:
        s.update({
            "damage": damage_of(x["damage"]), "total": num(x["totalDamage"], 2), "critChance": num(x["criticalChance"]),
            "critMult": num(x["criticalMultiplier"], 2), "status": num(x["procChance"]), "fireRate": num(x["fireRate"], 3),
            "multishot": num(x.get("multishot"), 2), "magazine": x.get("magazineSize"), "reload": num(x.get("reloadTime"), 2),
            "trigger": x.get("trigger"), "noise": x.get("noise"), "accuracy": num(x.get("accuracy"), 1),
            "range": num(x.get("range"), 2), "comboDuration": num(x.get("comboDuration"), 2), "followThrough": num(x.get("followThrough"), 2),
            "blockAngle": x.get("blockingAngle"), "windUp": num(x.get("windUp"), 2), "heavy": num(x.get("heavyAttackDamage"), 1),
            "slide": num(x.get("slideAttack"), 1), "slam": num(x.get("slamAttack"), 1), "slamRadial": num(x.get("slamRadialDamage"), 1),
            "slamRadius": num(x.get("slamRadius"), 1), "heavySlam": num(x.get("heavySlamAttack"), 1),
            "heavySlamRadial": num(x.get("heavySlamRadialDamage"), 1), "heavySlamRadius": num(x.get("heavySlamRadius"), 1),
        })
    s["omegaAttenuation"] = num(x.get("omegaAttenuation"), 3)
    return drop_empty(s) if real or s["attacks"] else None


# ---------- Rivens ----------
RIVEN_TYPES = {"LotusRifleRandomModRare": "rifle", "LotusShotgunRandomModRare": "shotgun", "LotusPistolRandomModRare": "pistol",
               "PlayerMeleeWeaponRandomModRare": "melee", "LotusArchgunRandomModRare": "archgun",
               "LotusModularPistolRandomModRare": "kitgun", "LotusModularMeleeRandomModRare": "zaw"}
RIVEN_NAMES = {"rifle": "Rifle", "shotgun": "Shotgun", "pistol": "Pistol", "melee": "Melee", "archgun": "Archgun", "kitgun": "Kitgun", "zaw": "Zaw"}
DISPOSITION = 1.2  # desde la 44.1.3 el juego retiró las disposiciones: todas las armas usan 1.2
# etiquetas de cuerpo a cuerpo que warframe.market junta con las de armas de fuego
MARKET_TAG = {"WeaponMeleeDamageMod": "WeaponDamageAmountMod", "WeaponMeleeFactionDamageCorpus": "WeaponFactionDamageCorpus",
              "WeaponMeleeFactionDamageGrineer": "WeaponFactionDamageGrineer", "WeaponMeleeFactionDamageInfested": "WeaponFactionDamageInfested"}
MELEE_NAMES = {"WeaponFireRateMod": "Attack Speed", "WeaponMeleeDamageMod": "Melee Damage"}
GUN_NAMES = {"WeaponFireRateMod": "Fire Rate"}
UNITS = {"WeaponPunctureDepthMod": "m", "WeaponMeleeRangeIncMod": "m", "ComboDurationMod": "s", "WeaponMeleeComboInitialBonusMod": "flat"}
# La exportación (0.6.15) todavía no trae el x1.5 que la actualización 45 dio al daño físico de los Rivens. Base única 0.02
# (180 % a rango 8): tabla de wiki.warframe.com/w/Riven_Mods, comprobada con subastas publicadas después del cambio.
PHYSICAL = {"WeaponImpactDamageMod", "WeaponArmorPiercingDamageMod", "WeaponSlashDamageMod"}
PHYSICAL_BASE = 0.02
# Prefijos de los rasgos injertados en cuerpo a cuerpo; los Zaw siguen con Laci / Nus (misma tabla de la wiki).
MELEE_AFFIX = {"WeaponMeleeHeavyAttackChargeMod": ("Uti", "Tia"), "WeaponMeleeHeavyAttackDamageMod": ("Tori", "Bo"),
               "WeaponMeleeParryAngleMod": ("Defi", "So"), "WeaponMeleeSlamDamageMod": ("Proci", "Lam")}
VARIANT_PREFIX = r"^(Prisma|Kuva|Tenet|Coda|Rakta|Sancti|Secura|Synoid|Telos|Vaykor|Mara|Carmine|Ceti|Dex|Prime) |^Mk1-"
VARIANT_SUFFIX = r" (Prime|Vandal|Wraith)$"
RIVEN_ALIAS = {"Dual Decurions": "Dual Decurion", "Pangolin": "Pangolin Sword"}


def strip_variant(name):
    short = re.sub(VARIANT_SUFFIX, "", re.sub(VARIANT_PREFIX, "", name))
    return RIVEN_ALIAS.get(short, short)


def build_rivens(upgrades, attributes, market, by_unique):
    tags = {a["gameRef"]: a for a in attributes}
    types, game_type = {}, {}
    for path, mod in upgrades.items():
        kind = RIVEN_TYPES.get(path.split("/")[-1])
        if not kind:
            continue
        game_type.update({u: kind for u in mod["compatibleItems"]})
        rows = []
        for e in mod["upgradeEntries"]:
            tag = e["tag"]
            a = tags[MARKET_TAG.get(tag, tag)]
            first = e["upgradeValues"][0]
            base = -first["value"] if first.get("reverseValueSymbol") else first["value"]
            if tag in PHYSICAL:
                base = PHYSICAL_BASE
            melee = kind in ("melee", "zaw")
            prefix, suffix = MELEE_AFFIX.get(tag, (None, None)) if kind == "melee" else (None, None)
            unit = UNITS.get(tag) or {"multiply": "multiply"}.get(a.get("unit"), "percent")
            advanced = bool(e["isAdvancedTrait"])
            row = {"tag": tag, "slug": a["slug"], "name": (MELEE_NAMES if melee else GUN_NAMES).get(tag) or a["i18n"]["en"]["name"],
                   "prefix": prefix or a.get("prefix"), "suffix": suffix or a.get("suffix"), "base": base, "unit": unit,
                   # Un rasgo injertado siempre sale positivo, aunque la exportación diga canBeCurse.
                   "canBeBuff": e["canBeBuff"], "canBeCurse": e["canBeCurse"] and not advanced, "isAdvancedTrait": advanced}
            limits = sorted(set((e.get("buffRestrictions") or []) + (e.get("curseRestrictions") or [])))
            if limits:
                row["restrictions"] = limits
            if a.get("positiveIsNegative"):
                row["lowerIsBetter"] = True
            rows.append(row)
        types[kind] = {"name": RIVEN_NAMES[kind], "attributes": sorted(rows, key=lambda r: (r["isAdvancedTrait"], r["name"]))}

    weapons = []
    for w in market:
        name, u = w["i18n"]["en"]["name"], w["gameRef"]
        kind = game_type.get(u) or {"archgun": "archgun", "secondary": "pistol"}.get(w["group"]) or w["rivenType"]
        weapons.append(drop_empty({"u": u, "slug": w["slug"], "n": name, "type": kind,
                                   "disposition": num((by_unique.get(u) or {}).get("omegaAttenuation") or DISPOSITION, 3),
                                   "companion": w["group"] == "sentinel" or None}))
    return {
        "_": {
            "formula": "valor = base * 10 * (rango + 1) * disposition * mult * tirada; tirada entre 0.9 y 1.1; a rango 8 es base * 90",
            "mults": "mults['positivos+negativos'] = [multiplicador de los positivos, multiplicador del negativo]",
            "unit": "percent: x100 y %; multiply: se muestra x(1 + valor); m: metros; s: segundos; flat: número tal cual",
            "lowerIsBetter": "su base es negativa: un positivo se muestra con signo menos (retroceso)",
            "isAdvancedTrait": "solo se consigue con Riven Splicing y siempre es positivo",
            "restrictions": "NotSentinel: no sale en armas de compañero; NotGrimoire: no sale en el Grimoire; DamageTypes: solo si el arma tiene suficiente de ese daño físico",
            "companion": "arma de compañero: usa los atributos de su type sin los NotSentinel",
        },
        "maxRank": 8, "roll": [0.9, 1.1],
        "mults": {"2+0": [0.99, 0], "2+1": [1.2375, -0.495], "3+0": [0.75, 0], "3+1": [0.9375, -0.75]},
        "types": types, "weapons": sorted(weapons, key=lambda w: w["n"]),
    }


def link_rivens(weapons, names, rivens):
    """Le pone a cada arma su tipo de Riven y el nombre base que comparten sus variantes."""
    by_u = {w["u"]: w for w in rivens["weapons"]}
    by_n = {w["n"]: w for w in rivens["weapons"]}
    every = set(names.values())
    for u, s in weapons.items():
        name = names[u]
        short = strip_variant(name)
        w = by_u.get(u) or by_n.get(name) or by_n.get(short)
        s["base"] = w["n"] if w else short if short in every else name
        if w:
            s["riven"], s["rivenSlug"] = w["type"], w["slug"]


# ---------- habilidades, arcanos y mods ----------
def build_abilities(frames):
    out = {}
    for x in frames:
        holes = bool(HOLE.search(x.get("passiveDescription") or ""))
        out[x["uniqueName"]] = drop_empty({
            "n": x["name"], "img": x.get("imageName"), "passive": clean(x.get("passiveDescription")), "passiveX": holes or None,
            "abilities": [drop_empty({"n": a["name"], "d": clean(a.get("description")), "img": a.get("imageName")})
                          for a in x.get("abilities") or []],
        })
    return out


def build_arcanes(raw):
    out = []
    for a in raw:
        ranks = rank_texts(a.get("levelStats"))
        if ranks:
            out.append(drop_empty({"u": a["uniqueName"], "n": a["name"], "type": a["type"], "rarity": a.get("rarity"), "img": a.get("imageName"),
                                   "tradable": bool(a.get("tradable")), "max": len(ranks) - 1, "r": squash(ranks)}))
    return sorted(out, key=lambda a: a["n"])


# etiqueta exacta del juego -> clave. Lo que no esté aquí se queda como texto.
STAT_KEYS = {
    "Damage": "damage", "Melee Damage": "meleeDamage", "Multishot": "multishot", "Critical Chance": "critChance",
    "Critical Damage": "critDamage", "Status Chance": "statusChance", "Status Duration": "statusDuration", "Status Damage": "statusDamage",
    "Fire Rate": "fireRate", "Attack Speed": "attackSpeed", "Reload Speed": "reloadSpeed", "Magazine Capacity": "magazine",
    "Ammo Maximum": "ammoMax", "Projectile Speed": "projectileSpeed", "Weapon Recoil": "recoil", "Accuracy": "accuracy", "Zoom": "zoom",
    "Weak Point Damage": "weakPointDamage", "Weak Point Critical Chance": "weakPointCritChance", "Blast Range": "blastRange",
    "Finisher Damage": "finisherDamage", "Heavy Attack Efficiency": "heavyEfficiency", "Heavy Attack Wind Up Speed": "heavyWindUp",
    "Slam Attack Damage": "slamDamage", "Combo Duration": "comboDuration", "Initial Combo": "initialCombo", "Range": "range", "Melee Range": "range",
    "Punch Through": "punchThrough", "Health": "health", "Shield Capacity": "shield", "Armor": "armor", "Energy Max": "energy",
    "Shield Recharge": "shieldRecharge", "Shield Recharge Delay": "shieldRechargeDelay", "Sprint Speed": "sprintSpeed",
    "Ability Strength": "strength", "Ability Duration": "duration", "Ability Range": "abilityRange", "Ability Efficiency": "efficiency",
    "Casting Speed": "castingSpeed", "Mobility": "mobility", "Enemy Radar": "enemyRadar", "Loot Radar": "lootRadar",
    "to Parkour Velocity": "parkour", "Parkour Velocity": "parkour", "Aim Glide/Wall Latch Duration": "aimGlide", "Slide": "slide", "Friction": "friction",
    "Magazine Reloaded/s when Holstered": "holsterReload", "Chance to Resist Knockdown": "knockdownResist", "Faster Knockdown Recovery": "knockdownRecovery",
    "Impact": "impact", "Puncture": "puncture", "Slash": "slash", "Heat": "heat", "Cold": "cold", "Electricity": "electricity", "Toxin": "toxin",
    "Blast": "blast", "Radiation": "radiation", "Gas": "gas", "Magnetic": "magnetic", "Viral": "viral", "Corrosive": "corrosive", "Tau Damage": "tau",
}
# clave -> unidad en que el juego la escribe sin duda; en otra unidad («+3 Electricity») no se interpreta
FLAT = {"punchThrough": ("", "m"), "range": ("", "m"), "comboDuration": ("s",), "initialCombo": ("",), "enemyRadar": ("m",), "lootRadar": ("m",)}
LINE = re.compile(r"^([+-])([\d.]+)(%|m|s)? (.+)$")
TAIL = re.compile(r"(?P<aim> when Aiming)?(?: for (?P<sec>[\d.]+)s)?\.?(?: Stacks up to (?P<stacks>\d+)x\.?)?$")
EXTRA = re.compile(r" \(x([\d.]+) for (Bows|Heavy Attacks)\)$")


def parse_line(line, cond):
    """Una línea -> efecto, o None si no se entiende sin duda."""
    m = re.match(r"^x([\d.]+) Damage to (Corpus|Grineer|Infested|Orokin|Murmur|Sentients|Techrot|Scaldra)$", line)
    if m:
        return drop_empty({"k": "vs" + m[2], "v": float(m[1]), "u": "x", "cond": cond or None})
    m = LINE.match(line)
    if not m:
        return None
    sign, value, unit, label = m.groups()
    unit, extra = unit or "", {}
    e = EXTRA.search(label)
    if e:
        extra["bow" if e[2] == "Bows" else "heavy"] = float(e[1])
        label = label[:e.start()]
    if label not in STAT_KEYS:
        t = TAIL.search(label)
        if not t or label[:t.start()] not in STAT_KEYS:
            return None
        label, cond = label[:t.start()], True
        extra.update({k: float(t[g]) for k, g in (("sec", "sec"), ("stacks", "stacks")) if t[g]})
        if t["aim"]:
            extra["aim"] = True
    key = STAT_KEYS[label]
    # «+45 Weak Point…» o «+100 Shield Capacity» son sumas fijas de otra naturaleza: se quedan como texto.
    if unit not in FLAT.get(key, ("%",)):
        if not (key == "comboDuration" and unit == "%"):
            return None
    v = float(value) * (-1 if sign == "-" else 1)
    return drop_empty({"k": key, "v": round(v / 100, 6) if unit == "%" else v, "u": unit or "n", "cond": cond or None, **extra})


def parse_text(text):
    """Efectos por número de línea. Tras un «On Kill:» todo lo que sigue es condicional."""
    out, cond, lines = {}, False, text.split("\n")
    for i, line in enumerate(lines):
        if "Augment:" in line:  # lo que sigue puede depender de la habilidad
            break
        if line.endswith(":"):
            cond = True
            continue
        if i + 1 < len(lines) and lines[i + 1].startswith("and "):  # «-20% Weapon Recoil / and +20% Accuracy when Sliding»
            continue
        fx = parse_line(line, cond)
        if fx:
            out[i] = fx
    return out


def mod_effects(ranks):
    """Efectos con un valor por rango; se descarta el que no aparezca igual en todos los rangos."""
    parsed = [parse_text(t) for t in ranks]
    out = []
    for i, last in parsed[-1].items():
        rows = [p.get(i) for p in parsed]
        same = lambda r: r and r["k"] == last["k"] and r["u"] == last["u"] and bool(r.get("cond")) == bool(last.get("cond"))
        if not all(same(r) for r in rows):
            continue
        fx = dict(last)
        fx["v"] = [num(r["v"], 4) for r in rows]
        for k in ("sec", "stacks", "bow", "heavy"):
            if k in fx:
                vals = [num(r.get(k), 2) for r in rows]
                fx[k] = vals[-1] if len(set(vals)) == 1 else vals
        out.append(fx)
    return out


AMBIGUOUS = {"Lie In Wait"}  # no se sabe si su retroceso también es solo agachado


# Excepción: de estos dos la fuente solo trae la copia de principiante (rango 3). Efecto por rango según la wiki
# (wiki.warframe.com/w/Maglev y /w/Quick_Thinking, leídas el 24-dic-2026). El rango y el costo se corrigen en build_catalog.py.
WIKI_FIX = {
    "/Lotus/Upgrades/Mods/Warframe/Beginner/AvatarSlideBoostModBeginner":
        [f"+{n}% Slide\n-{n}% Friction" for n in range(5, 31, 5)],
    "/Lotus/Upgrades/Mods/Warframe/Beginner/AvatarPowerToHealthOnDeathModBeginner":
        [f"Drains Energy to stop Lethal Damage with +{n}% Efficiency." for n in range(40, 241, 40)],
}


def build_mods(raw):
    sets, mods = {}, {}
    for m in raw:
        if m["type"] == "Mod Set Mod":
            stats = [clean(s) for s in m.get("stats") or []]
            sets[m["uniqueName"]] = {"n": re.sub(r"SetMod$", "", m["uniqueName"].split("/")[-1]), "size": m.get("numUpgradesInSet"),
                                     "img": m.get("imageName"), "r": stats, "mods": []}
    for m in raw:
        if m["type"] in ("Mod Set Mod", "Focus Way") or "Riven Mod" in m["type"]:
            continue
        fixed = WIKI_FIX.get(m["uniqueName"])
        if fixed:
            m = {**m, "fusionLimit": len(fixed) - 1, "levelStats": [{"stats": [t]} for t in fixed]}
        ranks = rank_texts(m.get("levelStats"))
        entry = {}
        if any(ranks):
            entry["r"] = squash(ranks)
            if HOLE.search(json.dumps(m["levelStats"])):
                entry["x"] = True
            if len(entry["r"]) > 1 and len(ranks) != (m.get("fusionLimit") or 0) + 1:
                entry["max"] = m.get("fusionLimit")
            fx = [] if m["name"] in AMBIGUOUS else mod_effects(ranks)
            if fx:
                entry["fx"] = fx
        if m.get("modSet") in sets:
            entry["set"] = m["modSet"]
            sets[m["modSet"]]["mods"].append(m["uniqueName"])
            if m.get("modSetValues"):
                entry["setBonus"] = [num(v, 3) for v in m["modSetValues"]]
        if entry:
            mods[m["uniqueName"]] = entry
    return {"sets": sets, "mods": mods}


def main(src, extra, out, version="0"):
    load = lambda folder, name: json.loads((folder / name).read_text(encoding="utf8"))
    data = {n: load(src, f"{n}.json") for n in ["Warframes", "Archwing", "Sentinels", "Pets", "Mods", "Arcanes", *WEAPON_FILES]}
    wiki = wiki_rank30(extra / "wf_wiki.txt")
    names, weapons, by_unique = {}, {}, {}
    for f in WEAPON_FILES:
        for x in data[f]:
            by_unique[x["uniqueName"]] = x
            s = weapon_stats(x)
            if s:
                weapons[x["uniqueName"]], names[x["uniqueName"]] = s, x["name"]
    rivens = build_rivens(load(src, "up.json"), load(extra, "attributes.json")["data"], load(extra, "weapons.json")["data"], by_unique)
    link_rivens(weapons, names, rivens)
    stats = {
        "_": {
            "frames": "warframes, necramechs y archwings a rango 0, que es lo que trae el juego; r30 = a rango 30 sin mods",
            "companions": "igual a rango 0 y a rango 30: el juego les quitó el bono por rango",
            "weapons": "critChance, status y cc/sc van de 0 a 1 (o más); damage por tipo y por disparo; attacks: n nombre, d daño, fr cadencia, "
                       "cc crítico, cm multiplicador, sc estado, t tipo de disparo, ct carga en s, ps velocidad del proyectil, fo [inicio, fin, reducción]",
            "base": "nombre del arma base: agrupa variantes; riven = tipo de Riven y rivenSlug = arma en warframe.market (sin riven: no usa)",
        },
        "frames": {x["uniqueName"]: frame_stats(x, wiki) for x in data["Warframes"] + data["Archwing"] if x.get("health")},
        "companions": {x["uniqueName"]: {k: num(x[g]) for k, g in (("health", "health"), ("shield", "shield"), ("armor", "armor"), ("energy", "power"))}
                       for x in data["Sentinels"] + data["Pets"] if x.get("health")},
        "weapons": weapons,
    }
    mods = build_mods(data["Mods"])
    files = {
        "stats": stats,
        "abilities": {"_": {"passiveX": "la pasiva lleva X donde el juego pone un número que los datos no traen (también puede haber X en una habilidad)"},
                      "frames": build_abilities(data["Warframes"] + data["Archwing"])},
        "arcanes": {"_": {"r": "texto por rango (índice = rango); si trae uno solo, vale para todos", "max": "rango máximo"},
                    "arcanes": build_arcanes(data["Arcanes"])},
        "modstats": {
            "_": {
                "r": "texto por rango (índice = rango); si trae uno solo, vale para todos",
                "x": "true: el texto lleva X donde los datos no traen el número",
                "max": "rango máximo, solo si r trae más textos que rangos tiene el mod (Plexus)",
                "fx": "solo lo que se interpreta sin duda: k estadística, v valor por rango, u unidad (% como fracción, x multiplicador, m, s, n número)",
                "cond": "true: no está siempre activo (sec duración, stacks acumulaciones, aim solo apuntando); bow/heavy: el valor se multiplica por eso en arcos o ataques pesados",
                "sets": "r[i] = efecto con i + 1 mods del conjunto puestos; setBonus: aumento de ese mod con 2 y 3 puestos",
            }, **mods},
        "rivens": rivens,
    }
    out.mkdir(parents=True, exist_ok=True)
    size = 0
    for name, body in files.items():
        text = json.dumps({"version": version, **body}, ensure_ascii=False, separators=(",", ":"))
        (out / f"{name}.json").write_text(text, encoding="utf8", newline="\n")
        size += len(text.encode())
        print(f"{name}.json  {len(text.encode()) / 1024:.0f} KB")
    print(f"total {size / 1048576:.2f} MB")
    print(f"{len(stats['frames'])} warframes ({sum('r30' in f for f in stats['frames'].values())} con rango 30), {len(stats['companions'])} compañeros, "
          f"{len(weapons)} armas ({sum('riven' in w for w in weapons.values())} con Riven), {len(files['arcanes']['arcanes'])} arcanos, "
          f"{len(mods['mods'])} mods ({sum('fx' in m for m in mods['mods'].values())} con efectos), {len(mods['sets'])} conjuntos, {len(rivens['weapons'])} armas de Riven")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]), sys.argv[4] if len(sys.argv) > 4 else "0")
