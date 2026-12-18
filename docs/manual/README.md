# Manual de Alfa Fang · User manual

<img src="imagenes/colmillo.png" width="96" align="right" alt="">

El manual de usuario de Alfa Fang en PDF, con capturas y pasos: instalarla, conectar tu cuenta, Inicio, Rutina,
Mundo en vivo, Arsenal, metas y Fundición, Qué sigue, Reliquias y el lector de EE.log, Market, Builds, atajos,
Apariencia y preguntas frecuentes. Toca tu idioma para bajarlo.

The Alfa Fang user manual as a PDF, with screenshots and steps. Pick your language to download it.

| Idioma · Language | PDF |
|---|---|
| Español (México) | [AlfaFang-Manual-Espanol-Mexico.pdf](https://github.com/toxic3000/alpha-fang/raw/main/docs/manual/AlfaFang-Manual-Espanol-Mexico.pdf) |
| Español (España) | [AlfaFang-Manual-Espanol-Espana.pdf](https://github.com/toxic3000/alpha-fang/raw/main/docs/manual/AlfaFang-Manual-Espanol-Espana.pdf) |
| English | [AlfaFang-Manual-English.pdf](https://github.com/toxic3000/alpha-fang/raw/main/docs/manual/AlfaFang-Manual-English.pdf) |
| Deutsch | [AlfaFang-Manual-Deutsch.pdf](https://github.com/toxic3000/alpha-fang/raw/main/docs/manual/AlfaFang-Manual-Deutsch.pdf) |
| Français | [AlfaFang-Manual-Francais.pdf](https://github.com/toxic3000/alpha-fang/raw/main/docs/manual/AlfaFang-Manual-Francais.pdf) |
| Português (Brasil) | [AlfaFang-Manual-Portugues-Brasil.pdf](https://github.com/toxic3000/alpha-fang/raw/main/docs/manual/AlfaFang-Manual-Portugues-Brasil.pdf) |
| Русский | [AlfaFang-Manual-Russian.pdf](https://github.com/toxic3000/alpha-fang/raw/main/docs/manual/AlfaFang-Manual-Russian.pdf) |
| 한국어 | [AlfaFang-Manual-Korean.pdf](https://github.com/toxic3000/alpha-fang/raw/main/docs/manual/AlfaFang-Manual-Korean.pdf) |
| 简体中文 | [AlfaFang-Manual-Chinese-Simplified.pdf](https://github.com/toxic3000/alpha-fang/raw/main/docs/manual/AlfaFang-Manual-Chinese-Simplified.pdf) |
| 繁體中文 | [AlfaFang-Manual-Chinese-Traditional.pdf](https://github.com/toxic3000/alpha-fang/raw/main/docs/manual/AlfaFang-Manual-Chinese-Traditional.pdf) |

La app está en español e inglés: los manuales en otros idiomas usan las capturas en inglés.
The app is in Spanish and English: manuals in other languages use the English screenshots.

## Para quien lo mantiene

- Los textos están en `textos/<idioma>.json`, todos con los mismos bloques; `esMX.json` manda.
- Las capturas están en `imagenes/es/` e `imagenes/en/` (1944 px de ancho, JPG).
- Para rehacer los PDF (Microsoft Edge y Playwright para Python): `py -3.11 -I tools/manual.py` desde la raíz,
  o solo unos idiomas: `py -3.11 -I tools/manual.py esMX enUS`. Con `--revisar CARPETA` además deja cada página
  en PNG y una hoja con todas, para mirarlas.
