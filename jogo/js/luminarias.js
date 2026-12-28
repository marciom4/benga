// Luz das luminárias: dezenas de lâmpadas com sombra, somadas uma vez em uma grade 3D e lidas por todos os materiais.
import * as THREE from 'three';
import { G, clamp } from './estado.js';

const CEL = 0.7, NX = 176, NY = 16, NZ = 176, ORG = new THREE.Vector3(-NX * CEL / 2, -0.35, -NZ * CEL / 2), TAM = new THREE.Vector3(NX, NY, NZ).multiplyScalar(CEL), FORCA = 14;
const vazio = () => { const t = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1); t.needsUpdate = true; return t; };
export const uLum = { lv: { value: vazio() }, ld: { value: vazio() }, lOn: { value: 0 }, lOff: { value: new THREE.Vector3() }, lOrg: { value: ORG }, lTam: { value: TAM } };

// lâmpada: { p, cor, forca, R, cone } — cone: só ilumina para baixo
export function assar(lampadas) {
  const n = NX * NY * NZ, A = new Float32Array(n * 3), D = new Float32Array(n * 3), c = new THREE.Color();
  for (const l of lampadas) {
    const { p, R = 9, forca = 6, cone = true } = l; c.set(l.cor); const perto = G.colisores.filter((k) => !k.fantasma && k.x1 > p.x - R && k.x0 < p.x + R && k.z1 > p.z - R && k.z0 < p.z + R && k.y0 < p.y + R);
    const i0 = Math.max(0, Math.floor((p.x - R - ORG.x) / CEL)), i1 = Math.min(NX - 1, Math.ceil((p.x + R - ORG.x) / CEL)), k0 = Math.max(0, Math.floor((p.z - R - ORG.z) / CEL)), k1 = Math.min(NZ - 1, Math.ceil((p.z + R - ORG.z) / CEL));
    for (let k = k0; k <= k1; k++) for (let j = 0; j < NY; j++) for (let i = i0; i <= i1; i++) {
      const x = ORG.x + (i + 0.5) * CEL - p.x, y = ORG.y + (j + 0.5) * CEL - p.y, z = ORG.z + (k + 0.5) * CEL - p.z, d = Math.hypot(x, y, z); if (d > R) continue;
      let f = (forca / (0.8 + d * d)) * (1 - (d / R) ** 4) ** 2; if (cone) f *= clamp(0.62 - (y / (d || 1)) * 0.9, 0.05, 1); if (f < 0.004) continue;
      let livre = 1; for (const q of perto) { // segmento lâmpada–célula contra a caixa
        let a = 0.03, b = 0.93; for (const [o, v, m, M] of [[p.x, x, q.x0, q.x1], [p.y, y, q.y0, q.y1], [p.z, z, q.z0, q.z1]]) { if (Math.abs(v) < 1e-6) { if (o < m || o > M) { b = -1; break; } continue; } let t0 = (m - o) / v, t1 = (M - o) / v; if (t0 > t1) [t0, t1] = [t1, t0]; if (t0 > a) a = t0; if (t1 < b) b = t1; if (a > b) break; } if (a < b) { livre = 0.06; break; } }
      f *= livre; const o = ((k * NY + j) * NX + i) * 3; A[o] += c.r * f; A[o + 1] += c.g * f; A[o + 2] += c.b * f; D[o] -= x / d * f; D[o + 1] -= y / d * f; D[o + 2] -= z / d * f;
    }
  }
  const a8 = new Uint8Array(n * 4), d8 = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const L = Math.hypot(D[i * 3], D[i * 3 + 1], D[i * 3 + 2]) || 1, T = Math.max(A[i * 3], A[i * 3 + 1], A[i * 3 + 2], 1e-6), k = Math.min(1, L / T) / L; for (let e = 0; e < 3; e++) { a8[i * 4 + e] = Math.sqrt(clamp(A[i * 3 + e] / FORCA, 0, 1)) * 255; d8[i * 4 + e] = (D[i * 3 + e] * k * 0.5 + 0.5) * 255; } a8[i * 4 + 3] = d8[i * 4 + 3] = 255; }
  const tex = (v) => { const t = new THREE.Data3DTexture(v, NX, NY, NZ); t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  return { lv: tex(a8), ld: tex(d8) };
}
// liga um material padrão à grade de luz
export function iluminar(mat) {
  if (!mat.isMeshStandardMaterial || mat.userData.lum) return mat; mat.userData.lum = true; const antes = mat.onBeforeCompile, chave = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (s, r) => {
    antes?.call(mat, s, r); Object.assign(s.uniforms, uLum);
    s.vertexShader = 'varying vec3 vLum;uniform vec3 lOff;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vLum=(modelMatrix*vec4(transformed,1.)).xyz+lOff;');
    s.fragmentShader = 'varying vec3 vLum;uniform highp sampler3D lv,ld;uniform float lOn;uniform vec3 lOrg,lTam;\n' + s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      if(lOn>.5){ vec3 nW=inverseTransformDirection(normal,viewMatrix), q=(vLum+inverseTransformDirection(nonPerturbedNormal,viewMatrix)*.42-lOrg)/lTam;
        if(all(greaterThan(q,vec3(0.)))&&all(lessThan(q,vec3(1.)))){ vec3 e=texture(lv,q).rgb; e*=e*lOn*${FORCA.toFixed(1)}; vec3 dl=texture(ld,q).xyz*2.-1.; float L=length(dl); dl/=max(L,.001);
          float nl=mix(.5,max(dot(nW,dl),0.)*.92+.08,clamp(L*1.15,0.,1.)); reflectedLight.directDiffuse+=e*nl*material.diffuseColor;
          vec3 vW=inverseTransformDirection(normalize(vViewPosition),viewMatrix),hv=normalize(dl+vW); float g=mix(90.,6.,material.roughness); reflectedLight.directSpecular+=e*pow(max(dot(nW,hv),0.),g)*L*max(dot(nW,dl),0.)*material.specularColor*(1.+g*.12); } }`);
  }; mat.customProgramCacheKey = () => (chave ? chave() : '') + 'lum'; return mat;
}
export const iluminarTudo = (o) => o.traverse((m) => { if (m.isMesh) (Array.isArray(m.material) ? m.material : [m.material]).forEach(iluminar); });
