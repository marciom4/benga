// Texturas com transparência desenhadas na hora: folha de palmeira e tufo de arbusto.
import * as THREE from 'three';

export function texturaFolha() { // folha de palmeira com transparência
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const x = c.getContext('2d');
  x.lineCap = 'round';
  for (let i = 0; i < 64; i++) {
    const t = i / 63, px = 8 + t * 480, comp = 60 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86));
    for (const s of [-1, 1]) {
      const g = x.createLinearGradient(px, 64, px + 26, 64 + s * comp);
      const v = 95 + ((i * 37) % 40); g.addColorStop(0, `rgb(${46},${v - 34},36)`); g.addColorStop(1, `rgb(${112},${v + 8},58)`);
      x.strokeStyle = g; x.lineWidth = 5.5; x.beginPath(); x.moveTo(px, 64); x.quadraticCurveTo(px + 14, 64 + s * comp * 0.5, px + 26, 64 + s * comp); x.stroke();
    }
  }
  x.strokeStyle = '#8a9a4a'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, 64); x.lineTo(500, 64); x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function texturaMato() { // ramos com folhas miúdas
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); x.lineCap = 'round';
  for (let g = 0; g < 15; g++) {
    let px = 256 + (r() - 0.5) * 120, py = 512, a = -Math.PI / 2 + (g / 14 - 0.5) * 1.7 + (r() - 0.5) * 0.2; const n = 15 + ((r() * 7) | 0);
    for (let k = 0; k < n; k++) { const qx = px + Math.cos(a) * 24, qy = py + Math.sin(a) * 24; x.strokeStyle = '#4a4030'; x.lineWidth = 5 - k * 0.2; x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke(); px = qx; py = qy; a += (r() - 0.5) * 0.3;
      if (k > 1) for (const l of [-1, 1]) { const b = a + l * (0.7 + r() * 0.5), t = 26 + r() * 18, v = 0.55 + r() * 0.6; x.save(); x.translate(px, py); x.rotate(b); const gr = x.createLinearGradient(0, -8, 0, 8); gr.addColorStop(0, `rgb(${86 * v},${112 * v},${58 * v})`); gr.addColorStop(1, `rgb(${128 * v},${150 * v},${82 * v})`); x.fillStyle = gr; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(t * 0.5, -t * 0.34, t, 0); x.quadraticCurveTo(t * 0.5, t * 0.34, 0, 0); x.fill(); x.restore(); } }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
