/* Aplica o tema escolhido em Configurações > Aparência (guardado neste navegador). Carrega antes da página aparecer. */
(function () {
  var BG = {
    padrao: null,
    preto: ['#000000', '#040404', '#08090a', '#0d0f10', '#131617', '#181c1e'],
    'meia-noite': ['#05070f', '#080b16', '#0b1020', '#10172b', '#162036', '#1c2842'],
    grafite: ['#0e0f11', '#131417', '#181a1e', '#1e2126', '#25282e', '#2b2f36'],
    vinho: ['#0c0608', '#12090c', '#180c11', '#201117', '#29161e', '#311b24'],
  };
  function hexToRgb(h) {
    h = String(h || '').replace('#', '');
    if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
    var n = parseInt(h, 16);
    if (h.length !== 6 || isNaN(n)) return null;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mix(rgb, to, t) { return rgb.map(function (c, i) { return Math.round(c + (to[i] - c) * t); }); }
  function hex(rgb) { return '#' + rgb.map(function (c) { return c.toString(16).padStart(2, '0'); }).join(''); }
  function lum(rgb) { return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255; }

  function apply(t) {
    var r = document.documentElement;
    var s = r.style;
    var props = ['--primary', '--primary-2', '--primary-3', '--on-primary', '--primary-soft', '--primary-ring', '--p-rgb', '--p-tint', '--border', '--border-strong',
      '--bg', '--bg-2', '--surface', '--surface-2', '--surface-3', '--surface-hover', '--neon', '--neon-2', '--ink', '--card', '--card-2', '--radius', '--radius-sm', '--radius-xs', '--display'];
    props.forEach(function (p) { s.removeProperty(p); });
    r.removeAttribute('data-fx'); r.removeAttribute('data-corners'); r.removeAttribute('data-font'); s.removeProperty('zoom');
    if (!t) return;
    var rgb = hexToRgb(t.accent);
    if (rgb) {
      var light = mix(rgb, [255, 255, 255], 0.3);
      var tint = mix(rgb, [255, 255, 255], 0.55);
      s.setProperty('--primary', hex(rgb));
      s.setProperty('--primary-2', hex(light));
      s.setProperty('--primary-3', hex(mix(rgb, [255, 255, 255], 0.6)));
      s.setProperty('--on-primary', lum(rgb) > 0.55 ? hex(mix(rgb, [0, 0, 0], 0.88)) : '#ffffff');
      s.setProperty('--p-rgb', light.join(', '));
      s.setProperty('--p-tint', tint.join(', '));
      s.setProperty('--primary-soft', 'rgba(' + light.join(', ') + ', .1)');
      s.setProperty('--primary-ring', 'rgba(' + light.join(', ') + ', .35)');
      s.setProperty('--border', 'rgba(' + light.join(', ') + ', .09)');
      s.setProperty('--border-strong', 'rgba(' + light.join(', ') + ', .2)');
      s.setProperty('--neon', hex(light));
      s.setProperty('--neon-2', hex(rgb));
      s.setProperty('--ink', lum(light) > 0.55 ? hex(mix(rgb, [0, 0, 0], 0.88)) : '#ffffff');
    }
    var bg = BG[t.background];
    if (bg) {
      ['--bg', '--bg-2', '--surface', '--surface-2', '--surface-3', '--surface-hover'].forEach(function (p, i) { s.setProperty(p, bg[i]); });
      s.setProperty('--card', bg[2]); s.setProperty('--card-2', bg[3]);
    }
    if (t.effects === 'off') r.setAttribute('data-fx', 'off');
    if (t.corners === 'round') { r.setAttribute('data-corners', 'round'); s.setProperty('--radius', '14px'); s.setProperty('--radius-sm', '10px'); s.setProperty('--radius-xs', '7px'); }
    if (t.font === 'simple') { r.setAttribute('data-font', 'simple'); s.setProperty('--display', "'Inter', system-ui, sans-serif"); }
    var z = { small: 0.92, normal: 1, large: 1.1 }[t.size];
    if (z && z !== 1) s.setProperty('zoom', String(z));
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta && bg) meta.setAttribute('content', bg[0]);
  }

  window.drnTheme = {
    get: function () { try { return JSON.parse(localStorage.getItem('drn:theme') || 'null'); } catch (e) { return null; } },
    set: function (t) { try { if (t) localStorage.setItem('drn:theme', JSON.stringify(t)); else localStorage.removeItem('drn:theme'); } catch (e) { /* sem armazenamento */ } apply(t); },
    apply: apply,
  };
  apply(window.drnTheme.get());
})();
