"""Gera as texturas do mapa em texturas/ (cor, relevo e rugosidade). Uso: python3 texturas.py [nome ...]"""
import os, sys
import numpy as np
from PIL import Image
N = 1024; D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'texturas')
Y, X = np.mgrid[0:N, 0:N] / N
def liga(a, b, x): x = np.clip((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x)
def ruido(px, py, s, U=X, V=Y):
    g = np.random.default_rng(s).random((py, px)); u, v = (U % 1) * px, (V % 1) * py
    i, j = np.floor(u).astype(int), np.floor(v).astype(int); f, h = u - i, v - j; f = f * f * (3 - 2 * f); h = h * h * (3 - 2 * h)
    a, c = i % px, j % py; b, d = (i + 1) % px, (j + 1) % py
    return (g[c, a] * (1 - f) + g[c, b] * f) * (1 - h) + (g[d, a] * (1 - f) + g[d, b] * f) * h
def fbm(p, s, o=5, e=1, U=X, V=Y):
    r = 0; a = .5; t = 0
    for k in range(o):
        q = min(p * 2 ** k, 512); r = r + a * ruido(max(1, int(q * e)), int(q), s + k * 7, U, V); t += a; a *= .5
    return r / t
def contraste(x, k): return np.clip((x - .5) * k + .5, 0, 1)
def crista(p, s, o=4): # veios finos: rachaduras
    U, V = X + (fbm(4, s + 90, 4) - .5) * .12, Y + (fbm(4, s + 91, 4) - .5) * .12
    return np.abs(fbm(p, s, o, 1, U, V) - .5)
def mistura(a, b, k): return a * (1 - k[..., None]) + b * k[..., None]
def cor(r, g, b): return np.ones((N, N, 3)) * np.array([r, g, b]) / 255.
def salvar(nome, c, h, r, forca):
    dx = (np.roll(h, 1, 1) - np.roll(h, -1, 1)) * forca * N / 512; dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * forca * N / 512; l = 1 / np.sqrt(dx * dx + dy * dy + 1)
    n = np.dstack([dx * l, -dy * l, l]) * .5 + .5
    im = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8'))
    im(c).save(f'{D}/{nome}_cor.jpg', quality=86); im(n).save(f'{D}/{nome}_normal.jpg', quality=88); im(r).resize((512, 512)).save(f'{D}/{nome}_rug.jpg', quality=82)
def tijolos(cx, cy, junta, s, tort=.0, meio=.5):
    U = X + (fbm(16, s + 50, 3) - .5) * tort; V = Y + (fbm(16, s + 51, 3) - .5) * tort
    v = V * cy; j = np.floor(v); u = U * cx + (j % 2) * meio; i = np.floor(u); a, b = u - i, v - j
    d = np.minimum(np.minimum(a, 1 - a) * (cy / cx), np.minimum(b, 1 - b)); g = np.random.default_rng(s).random((cy, cx))
    return liga(junta * .4, junta, d + (fbm(64, s + 3, 3) - .5) * junta * .8), g[j.astype(int) % cy, i.astype(int) % cx], a, b
def alvenaria(s=5): # tijolo aparente, usado puro e embaixo do reboco caído
    m, id_, a, b = tijolos(12, 32, .15, s, .004); f = fbm(96, s, 3); g = fbm(12, s + 1, 5)
    c = mistura(cor(138, 88, 68), cor(166, 118, 92), id_); c = mistura(c, cor(102, 66, 56), liga(.72, .95, id_)) * (.72 + .5 * g)[..., None] * (.86 + .28 * f)[..., None]
    return mistura(cor(168, 156, 138) * (.75 + .4 * f)[..., None], c, m), m * .8 + f * .22 + g * .12, .92 - m * .08
def reboco(): # pintura limpa, com pinceladas largas e pouco desgaste
    g = fbm(3, 3, 5); f = fbm(96, 9, 3); p = fbm(5, 22, 4, .35); q = fbm(4, 61, 4, 5); r = crista(3, 31)
    c = cor(244, 241, 235) * (.9 + .1 * contraste(g, 1.5))[..., None] * (.955 + .06 * liga(.4, .6, p) + .03 * liga(.45, .55, q))[..., None]
    lasca = liga(.7, .706, fbm(7, 118, 5)); borda = liga(.68, .70, fbm(7, 118, 5)) * (1 - lasca); c = mistura(c, cor(206, 196, 182), lasca); c *= (1 + .05 * borda)[..., None]
    trinca = (1 - liga(0, .004, r)) * liga(.56, .64, fbm(3, 71, 3)); c *= (1 - .3 * trinca)[..., None]
    salvar('reboco', c, g * .1 + f * .035 + p * .05 - lasca * .12 - trinca * .15, .84 + f * .08, 2)
def tijolo(): # tijolo baiano: blocos grandes e alaranjados, com frisos e massa sobrando
    m, id_, a, b = tijolos(12, 18, .1, 15, .004); f = fbm(96, 15, 3); g = fbm(6, 16, 5); fr = .5 + .5 * np.cos(b * np.pi * 10); e = liga(.66, .72, fbm(9, 44, 5))
    c = mistura(cor(196, 106, 70), cor(224, 142, 100), id_) * (.88 + .16 * g)[..., None] * (.94 + .08 * f)[..., None] * (.94 + .07 * fr)[..., None]
    k = np.maximum(1 - m, e * .8); c = mistura(c, cor(186, 178, 166) * (.88 + .16 * f)[..., None], k); salvar('tijolo', c, m * .5 + fr * m * .1 + e * .15 + f * .08, .9 + f * .06, 3)
def pedra(): # lajes grandes e claras, de borda macia
    m, id_, a, b = tijolos(4, 6, .035, 8, .003); f = fbm(128, 2, 3); g = fbm(7, 4, 5); p = fbm(5, 5, 4, 3); G = fbm(2, 6, 4); bo = liga(0, .1, np.minimum(np.minimum(a, 1 - a) * 1.5, np.minimum(b, 1 - b)))
    c = mistura(cor(196, 186, 170), cor(222, 212, 196), id_); c = mistura(c, cor(182, 180, 178), liga(.8, .9, id_)) * (.9 + .14 * liga(.4, .6, g))[..., None] * (.96 + .06 * liga(.45, .55, p))[..., None] * (.97 + .05 * f)[..., None]
    c *= (1.05 - .08 * bo)[..., None]; c = mistura(cor(136, 124, 110), c, m); c *= (.9 + .18 * G)[..., None]
    salvar('pedra', c, m * .4 + bo * .12 + g * .1 + f * .04, .86 - m * .16 + f * .06, 2.2)
def calcada(): # calçada portuguesa gasta
    m, id_, a, b = tijolos(26, 26, .2, 28, .02, .37); f = fbm(128, 12, 3); g = fbm(6, 14, 5); o = Y * 2 + .17 * np.sin(X * np.pi * 4) + (fbm(24, 81, 2) - .5) * .03; p = (o % 1) < .5
    c = np.where(p[..., None], cor(62, 60, 60), cor(204, 196, 182)) * (.72 + .36 * id_)[..., None] * (.7 + .55 * g)[..., None]; c = mistura(cor(138, 122, 100) * (.6 + .5 * f)[..., None], c, m * .9 + .1)
    salvar('calcada', c, m * .5 + f * .12 + id_ * .12, .85 - m * .2, 2.6)
def telha():
    c = X * 8; i = np.floor(c); a = (c - i) * 2 - 1; r = Y * 6 + np.random.default_rng(3).random(8)[i.astype(int) % 8] * .16; j = np.floor(r); b = r - j; id_ = np.random.default_rng(4).random((7, 8))[j.astype(int) % 7, i.astype(int) % 8]
    f = fbm(96, 5, 3); g = fbm(8, 6, 5); h = np.sqrt(np.clip(1 - a * a, 0, 1)) * .8 + (1 - b) * .25
    k = mistura(cor(196, 100, 70), cor(224, 134, 96), id_); k = mistura(k, cor(96, 84, 70), liga(.6, .85, g) * .3) * (.42 + .62 * h)[..., None] * (.92 + .14 * f)[..., None]; k *= np.where(b < .05, .5, 1)[..., None]
    salvar('telha', k, h + f * .06, .9 + f * .08, 3.4)
def madeira():
    p = X * 5; i = np.floor(p).astype(int); q = p - i; id_ = np.random.default_rng(8).random(5)[i % 5]; bo = liga(0, .035, np.minimum(q, 1 - q))
    V = Y + id_ * .37; U = X + (fbm(3, 41, 3, 1, X, V) - .5) * .05; v = fbm(6, 42, 5, 14, U, V); v2 = fbm(4, 47, 6, 40, U, V); g = fbm(5, 52, 5)
    c = mistura(cor(158, 118, 84), cor(196, 156, 116), contraste(v * .6 + v2 * .4, 1.1)); c *= (.78 + .4 * id_)[..., None]; c = mistura(c, cor(128, 120, 108) * (.7 + .5 * v)[..., None], liga(.5, .75, g) * .15)
    risco = liga(.66, .72, v2); c *= (1 - .15 * risco)[..., None] * (.3 + .7 * bo)[..., None]
    salvar('madeira', c, bo * .6 + v * .2 + v2 * .2 - risco * .12, .86 - v * .16, 2.4)
def cantaria():
    m, id_, a, b = tijolos(3, 5, .035, 10, .004); f = fbm(128, 21, 3); g = fbm(10, 22, 6); G = fbm(2, 23, 4); pit = liga(.66, .8, fbm(64, 24, 3))
    c = mistura(cor(206, 194, 174), cor(226, 214, 194), id_) * (.88 + .2 * g)[..., None] * (.9 + .2 * f)[..., None]; c = mistura(c, cor(140, 126, 106), liga(.5, .8, G) * .2); c *= (1 - .1 * pit)[..., None]
    salvar('cantaria', mistura(cor(132, 118, 98), c, m), m * .5 + g * .3 + f * .12 - pit * .16, .9 - g * .1, 3)
def concreto():
    f = fbm(128, 71, 3); g = fbm(6, 72, 6); G = fbm(2, 73, 5); r = 1 - liga(0, .004, crista(4, 74)); pit = liga(.72, .8, fbm(90, 75, 2)); esc = fbm(3, 76, 4, 9)
    c = cor(204, 202, 196) * (.9 + .18 * g)[..., None] * (.92 + .16 * f)[..., None]; c *= (1 - .1 * liga(.5, .75, esc) - .5 * r * liga(.5, .6, G) - .06 * pit)[..., None]; c = mistura(c, cor(140, 122, 98), liga(.55, .8, G) * .12)
    salvar('concreto', c, g * .3 + f * .14 - pit * .25 - r * .2, .82 + f * .12, 2.6)
def chapa(): # metal pintado, riscado e com ferrugem
    f = fbm(128, 91, 3); g = fbm(5, 92, 6); u = (X * 10) % 1; onda = liga(0, .22, u) * (1 - liga(.5, .72, u)); des = liga(.74, .75, fbm(10, 93, 6)); bo = liga(.71, .74, fbm(10, 93, 6)) * (1 - des); esc = liga(.55, .8, fbm(3, 95, 4, 9))
    tinta = cor(214, 212, 206) * (.8 + .26 * g)[..., None] * (.95 + .1 * f)[..., None]; fer = mistura(cor(92, 48, 28), cor(142, 80, 44), contraste(fbm(40, 94, 4), 2)); c = mistura(tinta, cor(156, 118, 88), esc * .12 + bo * .5); c = mistura(c, fer, des) * (.8 + .2 * onda)[..., None]
    salvar('chapa', c, onda * 1.6 + des * -.1 + f * .06, .52 + des * .4 + g * .1, 2)
def arma(): # microtextura neutra para armas e equipamento
    f = fbm(200, 101, 2); g = fbm(8, 102, 6); ris = liga(.7, .76, fbm(10, 103, 5, 9)) * .5 + liga(.72, .78, fbm(10, 104, 5, .12)) * .4
    salvar('arma', cor(236, 236, 236) * (.84 + .16 * g)[..., None] * (.92 + .12 * f)[..., None], f * .4 + g * .1, np.clip(.62 + (g - .5) * .55 + f * .2 - ris * .3, .2, 1), 1)
def tecido():
    u, v = X * 128, Y * 128; t = np.where((np.floor(u) + np.floor(v)) % 2 == 0, np.sin((u % 1) * np.pi), np.sin((v % 1) * np.pi)); g = fbm(5, 111, 6); dob = fbm(3, 112, 4, 2)
    salvar('tecido', cor(230, 228, 222) * (.62 + .26 * t + .2 * g)[..., None], t * .25 + dob * 2.2, .9 + g * .08, 1.3)
T = {k: v for k, v in globals().items() if k in 'reboco tijolo pedra calcada telha madeira cantaria concreto chapa arma tecido'.split()}
for k in sys.argv[1:] or T: T[k]()
