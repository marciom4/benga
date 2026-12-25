// O que se mexe no mapa: pássaros planando, pipas no céu, bandeirinhas e fumaça de churrasco.
import * as THREE from 'three';
import { V, rnd } from './estado.js';
import * as fx from './efeitos.js';
export function bandeirinhas(L, fio, a, b, folga) {
  fio(a, b, folga); const n = Math.floor(a.distanceTo(b) / 0.42), d = b.clone().sub(a).normalize().multiplyScalar(0.13);
  for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * folga; L.pano.poli([V(p.x + d.x, p.y, p.z + d.z), V(p.x - d.x, p.y, p.z - d.z), V(p.x, p.y - 0.34, p.z)], [0x5c6e5c, 0x8f8460, 0x4c5c70, 0x9c978a][k % 4]); }
}
export function darVida(cena, { ave = 0x20242a, aves = 12, pipas = [], fumaca = null }) {
  // cada ave é um par de asas que bate no shader; planam em círculos
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.35, 0, 0, 0.3, 1.1, 0, 0.12, 0, 0, -0.35, -1.1, 0, 0.12, 0, 0, 0.3, 0, 0, 0.25, -0.12, 0, 0.6, 0.12, 0, 0.6], 3));
  const mat = new THREE.MeshBasicMaterial({ color: ave, side: THREE.DoubleSide }), tA = { value: 0 }; mat.onBeforeCompile = (s) => { s.uniforms.tA = tA; s.vertexShader = 'uniform float tA;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float fa=float(gl_InstanceID)*2.1; transformed.y+=abs(position.x)*(.22+.42*sin(tA*7.+fa)*smoothstep(-.1,.5,sin(tA*.45+fa)));'); };
  const m = new THREE.InstancedMesh(g, mat, aves), o = new THREE.Object3D(), R = Array.from({ length: aves }, () => ({ x: rnd(-80, 80), z: rnd(-50, 100), y: rnd(26, 46), r: rnd(8, 26), v: rnd(0.12, 0.24) * (Math.random() < 0.5 ? -1 : 1), f: rnd(6.28), e: rnd(0.7, 1.15) })); m.frustumCulled = false; cena.add(m);
  // pipas com rabiola
  const P = pipas.map(([x, y, z, c1, c2], i) => {
    const k = new THREE.Group(), f = new THREE.BufferGeometry(), a = new THREE.Color(c1), b = new THREE.Color(c2); f.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.8, 0, -0.62, 0.1, 0, 0, 0.1, 0.06, 0, 0.8, 0, 0, 0.1, 0.06, 0.62, 0.1, 0, -0.62, 0.1, 0, 0, -0.8, 0, 0, 0.1, 0.06, 0, 0.1, 0.06, 0, -0.8, 0, 0.62, 0.1, 0], 3)); f.setAttribute('color', new THREE.Float32BufferAttribute([a, a, a, b, b, b, b, b, b, a, a, a].flatMap((q) => [q.r, q.g, q.b]), 3));
    k.add(new THREE.Mesh(f, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))); const N = 16, rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((N + 1) * 6), 3)); const id = []; for (let q = 0; q < N; q++) id.push(q * 2, q * 2 + 1, q * 2 + 2, q * 2 + 1, q * 2 + 3, q * 2 + 2); rg.setIndex(id); const r = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: c2, side: THREE.DoubleSide })); r.frustumCulled = false; k.add(r); k.scale.setScalar(1.7); cena.add(k); return { k, rg, N, x, y, z, i };
  });
  return (t, dt) => {
    tA.value = t; R.forEach((q, i) => { const a = q.f + t * q.v; o.position.set(q.x + Math.cos(a) * q.r, q.y + Math.sin(t * 0.3 + q.f) * 1.4, q.z + Math.sin(a) * q.r); o.rotation.set(0, Math.atan2(Math.sin(a) * q.v, -Math.cos(a) * q.v), 0); o.rotation.set(0, -a + (q.v > 0 ? Math.PI : 0), q.v > 0 ? 0.3 : -0.3, 'YXZ'); o.scale.setScalar(q.e); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true;
    for (const q of P) { const s = t * 0.55 + q.i * 2.3; q.k.position.set(q.x + Math.sin(s) * 2.6 + Math.sin(s * 2.7) * 0.6, q.y + Math.sin(s * 1.3) * 1.5, q.z + Math.cos(s * 0.8) * 1.2); q.k.rotation.set(0.35, Math.sin(s * 0.7) * 0.4, -Math.cos(s) * 0.5 - Math.cos(s * 2.7) * 0.2, 'YXZ'); const p = q.rg.attributes.position; for (let n = 0; n <= q.N; n++) { const u = n / q.N, w = Math.sin(t * 3.2 - u * 7 + q.i) * u * 0.55; p.setXYZ(n * 2, w - 0.05, -0.8 - u * 2.9, 0.02); p.setXYZ(n * 2 + 1, w + 0.05, -0.8 - u * 2.9, 0.02); } p.needsUpdate = true; }
    if (fumaca && Math.random() < dt * 9) fx.nevoa(fumaca.x + rnd(-0.2, 0.2), fumaca.y, fumaca.z + rnd(-0.15, 0.15), rnd(-0.1, 0.35), rnd(0.6, 1.1), rnd(-0.1, 0.1), rnd(1.6, 2.6), 0.18, 1.1, 0xcfc9c0, 0.16); if (fumaca && Math.random() < dt * 5) fx.brasa(fumaca.x + rnd(-0.25, 0.25), fumaca.y, fumaca.z + rnd(-0.1, 0.1), 0.1, rnd(0.6, 1.3), 0, 0.7, 0.035, 0, 0xff8a3a, 3);
  };
}
