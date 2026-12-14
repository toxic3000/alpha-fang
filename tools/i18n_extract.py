"""Saca de app/js y app/index.html los textos en español que ve la persona.
Cada ${...} se vuelve {1}, {2}... Escribe tools/i18n_strings.txt (archivo<TAB>texto)."""
import re, sys, pathlib

ES = re.compile(r"[áéíóúñ¿¡ÁÉÍÓÚÑ]|\b(de|la|el|los|las|que|para|con|sin|tu|tus|ya|no|se|lo|en|un|una|por|hay|hoy|Tienes|Busca|Elegir|Borrar|Guardar|Marcar|Copiar|Abrir|Ver|Nada|Listo|Encendido|Apagado|Mundo|Metas|Apariencia|Reliquias|Arsenal|Nombre|Ordenar|Tema|Fondo|Activo|Lista|Cerrar|Cancelar|Duplicar|Seguir|Actualizar|Todos|Todas|Primarias|Secundarias|Cuerpo|Compañeros|Armas|Arma|Postura|Aura|Forma|Ranura|Rango|Piezas|Pieza|Recursos|Créditos|Misión|Misiones|Venta|Compran|Objetos|Objeto|Mods|Vacío|Elige|Agrega|Toca|Sigue|Deja|Usa|Restaurar|Exportar|Importar|Respaldo|Animaciones|Brillo|Acento|Esquinas|Densidad|Tamaño|Idioma|Velocidad|Fecha|Fuente|Noche|Día|Ciclo|Alertas|Invasiones|Fisuras|Sortie|Comerciante|Ninguna|Ninguno|Recompensa|Recompensas|Historial|Deshacer|Hecho|Falta|Faltan|Sobra|Sobran|Rápido|Lento|Claro|Oscuro)\b")
TAG = re.compile(r"<[^<>]*>")

def literals(src):
    out, n = [], len(src)
    def read_str(i):
        q, j, buf = src[i], i + 1, []
        while j < n and src[j] != q:
            if src[j] == '\\': buf.append(src[j+1:j+2]); j += 2; continue
            if src[j] == '\n': break
            buf.append(src[j]); j += 1
        return ''.join(buf), j + 1
    def read_tpl(i):
        buf = []
        while i < n:
            c = src[i]
            if c == '\\': buf.append(src[i+1:i+2]); i += 2; continue
            if c == '`': return ''.join(buf), i + 1
            if c == '$' and src[i+1:i+2] == '{':
                depth, j = 1, i + 2
                while j < n and depth:
                    d = src[j]
                    if d in '\'"': s, j = read_str(j); out.append(s); continue
                    if d == '`': s, j = read_tpl(j + 1); out.append(s); continue
                    if d == '{': depth += 1
                    elif d == '}': depth -= 1
                    j += 1
                buf.append('\x00'); i = j; continue
            buf.append(c); i += 1
        return ''.join(buf), i
    i = 0
    while i < n:
        c = src[i]
        if src.startswith('//', i):
            k = src.find('\n', i); i = n if k < 0 else k; continue
        if src.startswith('/*', i): i = src.find('*/', i) + 2; continue
        if c in '\'"': s, i = read_str(i); out.append(s); continue
        if c == '`': s, i = read_tpl(i + 1); out.append(s); continue
        if c == '/' and re.search(r"[=(,:!&|?;{}\[]\s*$|^\s*$|return\s*$", src[max(0, i-20):i].split('\n')[-1]):
            j = i + 1
            while j < n and src[j] not in '/\n':
                if src[j] == '[':
                    while j < n and src[j] != ']': j += 2 if src[j] == '\\' else 1
                j += 2 if src[j] == '\\' else 1
            i = j + 1; continue
        i += 1
    return out

def pieces(text):
    attrs = re.findall(r'(?:placeholder|title|aria-label|alt|label)="([^"]*)"', text)
    for p in attrs + TAG.sub('\x01', text).split('\x01'):
        k = 0
        def num(_):
            nonlocal k; k += 1; return '{%d}' % k
        p = re.sub(r'\s+', ' ', p).strip()
        p = re.sub('\x00', num, p)
        if p and (ALL or ES.search(p)) and re.search(r"[A-Za-zÁÉÍÓÚáéíóúñÑ]{2}", p) and not re.match(r'(https?:|/Lotus|\.|#|[a-z-]+:)', p):
            yield p

ALL = "--all" in sys.argv
found = {}
root = pathlib.Path("app")
for f in sorted(root.glob('js/*.js')):
    for s in literals(f.read_text(encoding='utf8')):
        for p in pieces(s): found.setdefault(p, f.name)
html = re.sub(r'<script.*?</script>|<style.*?</style>|<!--.*?-->', '', (root / 'index.html').read_text(encoding='utf8'), flags=re.S)
for p in pieces(html): found.setdefault(p, 'index.html')
pathlib.Path('tools/i18n_strings.txt').write_text('\n'.join(f'{v}\t{k}' for k, v in found.items()), encoding='utf8')
print(len(found), 'textos')
