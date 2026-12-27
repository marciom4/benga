"""python3 empacota.py: junta o app em um único arquivo, passo-firme.html."""
import base64, pathlib, re
d = pathlib.Path(__file__).parent
h = (d / 'index.html').read_text()
h = h.replace('<link rel="stylesheet" href="app.css">', '<style>\n' + (d / 'app.css').read_text() + '</style>')
h = re.sub(r'<script src="([\w-]+\.js)"></script>', lambda m: '<script>\n' + (d / m[1]).read_text() + '</script>', h)
h = re.sub(r"<script>\nif \(window === top && !window\.claude\).*?</script>\n", '', h, flags=re.S)
h = h.replace('icone-192.png', 'data:image/png;base64,' + base64.b64encode((d / 'icone-192.png').read_bytes()).decode())
(d / 'passo-firme.html').write_text(h)
