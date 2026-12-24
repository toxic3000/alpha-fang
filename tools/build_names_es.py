"""Genera app/data/names-es.json: los nombres oficiales en español de lo que hay en el catálogo.

Uso:  py -3.11 -I tools/build_names_es.py <es.json> app/data/catalog.json app/data/names-es.json

es.json se baja de https://cdn.jsdelivr.net/npm/@wfcd/items@<versión>/data/json/i18n/es.json
(son los textos del juego en español, por uniqueName).

Salida:
  n  — uniqueName -> nombre completo en español (objetos, piezas, recursos, mods, recompensas de reliquias)
  p  — nombre corto de pieza en inglés -> en español («Chassis» -> «Chasis»)
  d  — uniqueName -> descripción del objeto en español
  st — uniqueName -> efecto del mod a rango máximo en español
"""
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

PLANO = '{} (plano)'
NUM = re.compile(r'\d+(?:[.,]\d+)*')


def clean(s: str) -> str:
    return re.sub(r'<[^>]+>', '', s or '').strip()


def same_numbers(st: str, en: str) -> str:
    """El texto en español con los números del catálogo. es.json trae Maglev y Quick Thinking con los de su copia de principiante;
    el catálogo ya los trae corregidos (WIKI_FIX en build_catalog.py). Solo si hay los mismos números y en el mismo orden."""
    a, b = ([n.replace(',', '.') for n in NUM.findall(x)] for x in (st, en or ''))
    if sorted(a) == sorted(b) or len(a) != len(b):
        return st
    left = iter(NUM.findall(en))
    return NUM.sub(lambda _: next(left), st)


def main(es_path: Path, catalog_path: Path, out: Path):
    es = json.loads(es_path.read_text(encoding='utf8'))
    cat = json.loads(catalog_path.read_text(encoding='utf8'))
    name = lambda u: clean((es.get(u) or {}).get('name', ''))
    names, descs, stats = {}, {}, {}
    votes = defaultdict(Counter)
    main_bp = {}   # plano principal -> nombre del objeto en español

    for i in cat['items']:
        ni = name(i['u'])
        if ni:
            names[i['u']] = ni
            d = clean((es.get(i['u']) or {}).get('description', ''))
            if d:
                descs[i['u']] = d[:400]
        item_es = ni or i['n']
        for p in i['parts']:
            np = name(p['u'])
            if p['res']:
                if np:
                    names[p['u']] = np
                continue
            if not np and p['u'].endswith('Blueprint'):
                np = PLANO.format(item_es)
                main_bp[p['u']] = item_es
                votes[p['n']]['Plano'] += 1
            if not np:
                continue
            names[p['u']] = np
            suffix = ' de ' + item_es
            if np.endswith(suffix):
                votes[p['n']][np[: -len(suffix)]] += 1

    # Recompensas de reliquias: a veces son el plano de una pieza (…HelmetBlueprint).
    for r in cat['relics']:
        for w in r['r']:
            u = w['u']
            if u in names:
                continue
            n = name(u)
            if not n and u.endswith('Blueprint'):
                comp = name(u[: -len('Blueprint')] + 'Component')
                n = PLANO.format(comp) if comp else (PLANO.format(main_bp[u]) if u in main_bp else '')
            if not n and w['n'] == 'Forma Blueprint':
                n = PLANO.format(name('/Lotus/Types/Items/MiscItems/Forma') or 'Forma')
            if n:
                names[u] = n

    for m in cat['mods']:
        e = es.get(m['u']) or {}
        if e.get('name'):
            names[m['u']] = clean(e['name'])
        ls = e.get('levelStats') or []
        if ls:
            st = ' · '.join(clean(s) for s in ls[-1].get('stats', []))
            if st:
                stats[m['u']] = same_numbers(st, m['st'])

    short = {en: c.most_common(1)[0][0] for en, c in votes.items()}
    out.write_text(json.dumps({'n': names, 'p': short, 'd': descs, 'st': stats}, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
    print(f'{len(names)} nombres, {len(short)} piezas, {len(descs)} descripciones, {len(stats)} mods -> {out} ({out.stat().st_size // 1024} KB)')


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]))
