"""Prepara modelos/operador.js: tira as imagens embutidas (viram JPG à parte) e os dados que o jogo não usa.
Uso: python3 separar_modelo.py Soldier.glb ../modelos"""
import base64, io, json, struct, sys
from PIL import Image
ent, sai = sys.argv[1:3]
b = open(ent, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); o = 28 + n
def vista(i): v = j['bufferViews'][i]; k = o + v.get('byteOffset', 0); return b[k:k + v['byteLength']]
for img, nome in zip(j['images'], ('operador_normal', 'operador_cor')):
    Image.open(io.BytesIO(vista(img['bufferView']))).convert('RGB').save(f'{sai}/{nome}.jpg', quality=90)
for k in ('images', 'textures', 'samplers'): j.pop(k, None)
j['materials'] = [{'name': m['name']} for m in j['materials']]
for m in j['meshes']:
    for p in m['primitives']: p['attributes'] = {k: v for k, v in p['attributes'].items() if not k.startswith('TEXCOORD_') or k == 'TEXCOORD_0'}
# refaz o binário só com o que sobrou
usados, dados, novos = {}, b'', []
ac = set()
for m in j['meshes']:
    for p in m['primitives']: ac |= set(p['attributes'].values()) | {p['indices']}
for s in j['skins']: ac.add(s['inverseBindMatrices'])
for a in j['animations']:
    for s in a['samplers']: ac |= {s['input'], s['output']}
mapa, acs = {}, []
for i in sorted(ac):
    a = dict(j['accessors'][i]); v = a['bufferView']
    if v not in usados:
        d = vista(v); dados += b'\0' * (-len(dados) % 4); u = {k: x for k, x in j['bufferViews'][v].items() if k in ('target', 'byteStride')}
        usados[v] = len(novos); novos.append({'buffer': 0, 'byteOffset': len(dados), 'byteLength': len(d), **u}); dados += d
    a['bufferView'] = usados[v]; mapa[i] = len(acs); acs.append(a)
for m in j['meshes']:
    for p in m['primitives']: p['attributes'] = {k: mapa[v] for k, v in p['attributes'].items()}; p['indices'] = mapa[p['indices']]
for s in j['skins']: s['inverseBindMatrices'] = mapa[s['inverseBindMatrices']]
for a in j['animations']:
    for s in a['samplers']: s['input'] = mapa[s['input']]; s['output'] = mapa[s['output']]
dados += b'\0' * (-len(dados) % 4); j['accessors'] = acs; j['bufferViews'] = novos; j['buffers'] = [{'byteLength': len(dados)}]
t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
glb = struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(dados)) + struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(dados), b'BIN\0') + dados
open(f'{sai}/operador.js', 'w').write("// Gerado por ferramentas/separar_modelo.py: o GLB em base64, porque arquivos .glb não abrem em link público.\nexport default '" + base64.b64encode(glb).decode() + "';\n")
