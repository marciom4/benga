#!/usr/bin/env python3
"""Coleta o texto e as telas públicas de um app no Google Play ou na App Store.

Uso: python3 -I coletar.py <link> <pasta de saída>
"""
import html
import pathlib
import re
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import parse_qs, urlparse

UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36"


def baixar(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def texto(pagina):
    pagina = re.sub(r"(?s)<(script|style)\b.*?</\1>", "", pagina)
    pagina = html.unescape(re.sub(r"<[^>]+>", "\n", pagina))
    return "\n".join(l.strip() for l in pagina.splitlines() if l.strip())


def telas_play(pagina):
    urls = re.findall(
        r'data-screenshot-index="\d+"[^>]*>\s*<img src="'
        r'(https://play-lh\.googleusercontent\.com/[\w-]+)', pagina)
    return list(dict.fromkeys(urls))


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    link, saida = sys.argv[1], pathlib.Path(sys.argv[2])
    u = urlparse(link)
    if u.scheme != "https":
        sys.exit("Use um link https.")

    if u.hostname == "play.google.com":
        pacote = parse_qs(u.query).get("id", [""])[0]
        if not re.fullmatch(r"[A-Za-z]\w*(\.\w+)+", pacote):
            sys.exit("O link do Google Play não tem um id de pacote válido.")
        base = "https://play.google.com/store/apps/"
        paginas = {
            "play": f"{base}details?id={pacote}&hl=pt_BR&gl=BR",
            "play-dados": f"{base}datasafety?id={pacote}&hl=pt_BR&gl=BR",
        }
    elif u.hostname == "apps.apple.com":
        paginas = {"appstore": f"https://apps.apple.com{u.path}"}
    else:
        sys.exit("Só Google Play e App Store. Leia sites com a ferramenta de web.")

    saida.mkdir(parents=True, exist_ok=True)
    falhas = 0
    telas = []
    for nome, url in paginas.items():
        try:
            pagina = baixar(url).decode("utf-8", "replace")
        except (urllib.error.URLError, OSError) as e:
            print(f"FALHOU {url}: {e}", file=sys.stderr)
            falhas += 1
            continue
        destino = saida / f"{nome}.txt"
        destino.write_text(texto(pagina), encoding="utf-8")
        print(destino)
        if nome == "play":
            telas = telas_play(pagina)
            if not telas:
                print("AVISO: nenhuma tela encontrada na página.", file=sys.stderr)

    def salvar(item):
        i, url = item
        destino = saida / "telas" / f"{i:02d}.jpg"
        try:
            destino.write_bytes(baixar(f"{url}=w900-h1600-rj"))
            return destino
        except (urllib.error.URLError, OSError) as e:
            print(f"FALHOU tela {i}: {e}", file=sys.stderr)
            return None

    if telas:
        (saida / "telas").mkdir(exist_ok=True)
        with ThreadPoolExecutor(4) as ex:
            feitas = list(ex.map(salvar, enumerate(telas, 1)))
        for f in filter(None, feitas):
            print(f)
        falhas += feitas.count(None)
    sys.exit(1 if falhas else 0)


if __name__ == "__main__":
    main()
