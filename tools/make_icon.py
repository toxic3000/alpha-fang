"""Dibuja el ícono de Alpha Fang (1024 px) con los mismos trazos que app/img/fang.svg."""
import sys
from PIL import Image, ImageDraw, ImageFilter

S = 4096  # se dibuja grande y se reduce para bordes suaves
OUT = 1024


def grad(size, c1, c2):
    """Degradado diagonal de c1 a c2."""
    g = Image.new("RGBA", (size, size))
    px = g.load()
    for y in range(size):
        for x in range(0, size, 4):
            t = (x + y) / (2 * size)
            col = tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3)) + (255,)
            for k in range(4):
                if x + k < size:
                    px[x + k, y] = col
    return g


def main(out):
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    # placa de fondo espacial
    bg = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(bg)
    d.rounded_rectangle([128, 128, S - 128, S - 128], radius=880, fill=(10, 12, 26, 255))
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([S * .2, S * .15, S * .8, S * .75], fill=(60, 70, 160, 150))
    glow = glow.filter(ImageFilter.GaussianBlur(S * .08))
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle([128, 128, S - 128, S - 128], radius=880, fill=255)
    bg.alpha_composite(glow)
    bg.putalpha(mask)
    img.alpha_composite(bg)

    # colmillo (coordenadas del SVG de 64x64, escaladas al área central)
    k, ox, oy = S * 0.78 / 64, S * 0.11, S * 0.1
    P = lambda pts: [(ox + x * k, oy + y * k) for x, y in pts]
    fang = P([(32, 3), (44, 14), (38, 40), (32, 61), (26, 40), (20, 14)])
    wings = [P([(14, 10), (20, 14), (24, 32), (17, 24)]), P([(50, 10), (44, 14), (40, 32), (47, 24)])]
    shade = P([(32, 3), (32, 61), (26, 40), (20, 14)])

    g = grad(S, (244, 213, 141), (138, 92, 255))
    m = Image.new("L", (S, S), 0)
    md = ImageDraw.Draw(m)
    md.polygon(fang, fill=255)
    for w in wings:
        md.polygon(w, fill=190)
    layer = g.copy()
    layer.putalpha(m)
    halo = layer.filter(ImageFilter.GaussianBlur(S * .02))
    img.alpha_composite(halo)
    img.alpha_composite(layer)
    sh = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(sh).polygon(shade, fill=(0, 0, 0, 56))
    img.alpha_composite(sh)

    img.resize((OUT, OUT), Image.LANCZOS).save(out)
    print("ícono ->", out)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "app/img/fang-1024.png")
