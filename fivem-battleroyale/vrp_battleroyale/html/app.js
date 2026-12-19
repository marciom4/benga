const RES = (typeof GetParentResourceName === 'function') ? GetParentResourceName() : 'vrp_battleroyale';
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const post = (name, data = {}) => fetch(`https://${RES}/${name}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
}).then(r => r.json()).catch(() => ({}));

const state = { profile: null, lobby: null, crates: {}, skins: {}, rarities: {}, inMatch: false, alive: false, rolling: false };

const WEAPON_NAMES = {
  WEAPON_PISTOL: 'Pistola', WEAPON_COMBATPISTOL: 'Pistola de Combate', WEAPON_HEAVYPISTOL: 'Pistola Pesada',
  WEAPON_MICROSMG: 'Micro SMG', WEAPON_SMG: 'SMG', WEAPON_PUMPSHOTGUN: 'Escopeta', WEAPON_ASSAULTRIFLE: 'AK-47',
  WEAPON_CARBINERIFLE: 'M4', WEAPON_SPECIALCARBINE: 'G36C', WEAPON_BULLPUPRIFLE: 'Bullpup', WEAPON_SNIPERRIFLE: 'Sniper',
};
const weaponIcon = (w = '') => {
  if (w.includes('SNIPER') || w.includes('MARKSMAN')) return '🎯';
  if (w.includes('SHOTGUN')) return '💥';
  if (w.includes('SMG')) return '🔫';
  if (w.includes('RIFLE') || w.includes('CARBINE')) return '🪖';
  return '🔫';
};
const fmt = (s) => { s = Math.max(0, Math.floor(s)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const rar = (r) => state.rarities[r] || { label: r, color: '#fff' };

/* ---------------- Toasts / anúncios ---------------- */
function toast(msg, kind = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  $('#toasts').prepend(el);
  setTimeout(() => el.remove(), 5000);
  while ($('#toasts').children.length > 5) $('#toasts').lastChild.remove();
}
let annTimer;
function announce(text) {
  const el = $('#announce');
  el.textContent = text; el.classList.remove('hidden');
  clearTimeout(annTimer); annTimer = setTimeout(() => el.classList.add('hidden'), 7000);
}
function splash(title, sub) {
  const el = $('#splash');
  $('#splashTitle').textContent = title; $('#splashSub').textContent = sub || '';
  el.classList.remove('hidden'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  setTimeout(() => el.classList.add('hidden'), 3500);
}

/* ---------------- Bússola ---------------- */
(function buildCompass() {
  const labels = { 0: 'N', 45: 'NE', 90: 'L', 135: 'SE', 180: 'S', 225: 'SO', 270: 'O', 315: 'NO' };
  let html = '';
  for (let rep = 0; rep < 3; rep++) for (let d = 0; d < 360; d += 15) {
    html += labels[d] ? `<span>${labels[d]}</span>` : `<span class="minor">${d % 45 === 0 ? '' : '|'}</span>`;
  }
  $('#compassStrip').innerHTML = html;
})();
function setCompass(deg) {
  const px = 30 / 15; // 2px por grau
  const offset = 360 * px + deg * px - 210 + 15;
  $('#compassStrip').style.transform = `translateX(${-offset}px)`;
}

/* ---------------- HUD ---------------- */
function setConsumables(c) {
  ['bandage', 'medkit', 'armor'].forEach(k => {
    $(`#c_${k}`).textContent = c[k] || 0;
    document.querySelector(`.cons[data-kind="${k}"]`).classList.toggle('empty', !(c[k] > 0));
  });
}
function killfeed(k) {
  const el = document.createElement('div');
  el.className = 'kf';
  if (k.killer) el.innerHTML = `<span class="k"></span><span class="i">🔫</span><span class="v"></span>`;
  else el.innerHTML = `<span class="v"></span><span class="i">${k.cause === 'zone' ? '☠ zona' : k.cause === 'quit' ? '🚪 saiu' : '☠'}</span>`;
  if (k.killer) el.querySelector('.k').textContent = k.killer;
  el.querySelector('.v').textContent = k.victim;
  $('#killfeed').prepend(el);
  setTimeout(() => el.remove(), 8000);
  while ($('#killfeed').children.length > 6) $('#killfeed').lastChild.remove();
}
function showEnd(win, d) {
  const el = $('#endScreen');
  el.classList.toggle('lose', !win);
  $('#endPlace').textContent = `#${win ? 1 : d.place}`;
  $('#endTitle').textContent = win ? 'VITÓRIA ROYALE!' : (d.killer ? `ELIMINADO POR ${d.killer.toUpperCase()}` : 'VOCÊ FOI ELIMINADO');
  $('#endStats').innerHTML = `<div><b>${d.kills || 0}</b>KILLS</div>` +
    (d.total ? `<div><b>${d.place}/${d.total}</b>POSIÇÃO</div>` : '') +
    (d.earned != null ? `<div><b>+${d.earned}</b>COINS</div>` : '');
  el.classList.remove('hidden');
  if (!win) setTimeout(() => el.classList.add('hidden'), 6000);
}

/* ---------------- LOBBY ---------------- */
function renderProfile() {
  const p = state.profile; if (!p) return;
  $('#coinVal').textContent = p.coins;
  $('#pName').textContent = p.name;
  $('#sWins').textContent = p.wins; $('#sKills').textContent = p.kills;
  $('#sMatches').textContent = p.matches;
  $('#sKD').textContent = (p.kills / Math.max(1, p.deaths)).toFixed(2);
  renderSkins();
}
function renderLobby() {
  const s = state.lobby; if (!s) return;
  $('#queueNum').textContent = s.queue; $('#queueMax').textContent = s.max; $('#queueMin').textContent = s.min;
  const labels = { idle: 'AGUARDANDO JOGADORES', countdown: 'PARTIDA COMEÇANDO', plane: 'PARTIDA EM ANDAMENTO', running: `PARTIDA EM ANDAMENTO · ${s.alive} VIVOS`, ending: 'FINALIZANDO PARTIDA' };
  $('#queueState').textContent = labels[s.state] || s.state;
  $('#queueTimer').classList.toggle('hidden', s.state !== 'countdown');
  $('#queueTimer').textContent = fmt(s.countdown);
  const queued = !!s.queued;
  $('#btnJoin').classList.toggle('hidden', state.inMatch || queued);
  $('#btnLeave').classList.toggle('hidden', state.inMatch || !queued);
  $('#btnLeaveMatch').classList.toggle('hidden', !state.inMatch);
}
function renderCrates() {
  const grid = $('#crateGrid'); grid.innerHTML = '';
  Object.entries(state.crates).forEach(([id, c]) => {
    const el = document.createElement('div');
    el.className = 'crate'; el.style.setProperty('--c', c.color);
    const chips = c.items.map(sid => {
      const s = state.skins[sid]; if (!s) return '';
      return `<span class="chip" style="--c:${rar(s.rarity).color}">${s.label}</span>`;
    }).join('');
    el.innerHTML = `<div class="box">🎁</div><h3>${c.label}</h3><div class="chips">${chips}</div>
      <button class="btn primary">ABRIR · 🪙 ${c.price}</button>`;
    el.querySelector('button').onclick = () => {
      if (state.rolling) return;
      if (state.profile && state.profile.coins < c.price) return toast('BR Coins insuficientes.', 'error');
      state.rolling = true;
      post('openCrate', { id });
      setTimeout(() => { state.rolling = false; }, 8000);
    };
    grid.appendChild(el);
  });
}
function renderSkins() {
  const grid = $('#skinGrid'); if (!grid) return;
  const owned = (state.profile && state.profile.skins) || {};
  const equipped = (state.profile && state.profile.equipped) || {};
  const order = ['mitica', 'lendaria', 'epica', 'rara', 'comum'];
  const list = Object.entries(state.skins).sort((a, b) =>
    (!!owned[b[0]] - !!owned[a[0]]) || (order.indexOf(a[1].rarity) - order.indexOf(b[1].rarity)));
  grid.innerHTML = '';
  list.forEach(([id, s]) => {
    const has = !!owned[id];
    const eq = equipped[s.weapon] === id;
    const el = document.createElement('div');
    el.className = `skin ${has ? '' : 'locked'} ${eq ? 'equipped' : ''}`;
    el.style.setProperty('--c', rar(s.rarity).color);
    el.innerHTML = `${eq ? '<span class="eq">EQUIPADA</span>' : ''}<div class="ico">${weaponIcon(s.weapon)}</div>
      <b>${s.label}</b><small>${rar(s.rarity).label}</small><span class="wpn">${WEAPON_NAMES[s.weapon] || s.weapon}</span>`;
    if (has) el.onclick = () => post('equipSkin', { id });
    grid.appendChild(el);
  });
}
function renderRanking(rows) {
  $('#rankTable tbody').innerHTML = rows.map(r =>
    `<tr><td>${r.pos}</td><td>${r.name.replace(/</g, '&lt;')}</td><td>${r.wins}</td><td>${r.kills}</td><td>${r.matches}</td></tr>`).join('')
    || '<tr><td colspan="5">Sem dados ainda.</td></tr>';
}

$$('.tab').forEach(t => t.onclick = () => {
  $$('.tab').forEach(x => x.classList.remove('active'));
  $$('.tabpage').forEach(x => x.classList.remove('active'));
  t.classList.add('active');
  $(`#tab-${t.dataset.tab}`).classList.add('active');
  if (t.dataset.tab === 'ranking') post('ranking');
});
$('#btnJoin').onclick = () => post('joinQueue');
$('#btnLeave').onclick = () => post('leaveQueue');
$('#btnLeaveMatch').onclick = () => post('leaveMatch');

/* ---------------- ROLETA ---------------- */
function playRoulette(r) {
  const crate = state.crates[r.crate];
  $('#rouletteTitle').textContent = `Abrindo ${crate ? crate.label : 'caixa'}...`;
  $('#rouletteResult').classList.add('hidden');
  $('#rouletteClose').classList.add('hidden');
  const reel = $('#reel');
  reel.style.transition = 'none'; reel.style.transform = 'translateX(0)';
  reel.innerHTML = r.reel.map(sid => {
    const s = state.skins[sid] || { label: sid, rarity: 'comum' };
    return `<div class="reel-item" style="--c:${rar(s.rarity).color}"><div class="ico">${weaponIcon(s.weapon)}</div>${s.label}</div>`;
  }).join('');
  $('#lobby').classList.add('hidden');
  $('#roulette').classList.remove('hidden');
  const itemW = 150; // 140 + gap 10
  const winIndex = 44; // reel[45] no Lua (base 1)
  const windowW = $('.reel-window').clientWidth;
  const jitter = Math.random() * 100 - 50;
  const target = 10 + winIndex * itemW + 70 - windowW / 2 + jitter;
  requestAnimationFrame(() => {
    reel.style.transition = 'transform 6s cubic-bezier(.08,.6,.12,1)';
    reel.style.transform = `translateX(${-target}px)`;
  });
  setTimeout(() => {
    const s = state.skins[r.won];
    const res = $('#rouletteResult');
    res.style.color = rar(s.rarity).color;
    res.innerHTML = `${s.label}<small>${rar(s.rarity).label} · ${WEAPON_NAMES[s.weapon] || s.weapon}${r.isNew ? ' · NOVA!' : ` · repetida (+${r.refund} coins)`}</small>`;
    res.classList.remove('hidden');
    $('#rouletteClose').classList.remove('hidden');
    state.rolling = false;
  }, 6300);
}
$('#rouletteClose').onclick = () => { $('#roulette').classList.add('hidden'); $('#lobby').classList.remove('hidden'); };

/* ---------------- ADMIN ---------------- */
let admSelected = null;
function renderAdmin(d) {
  $('#admState').textContent = `estado: ${d.state} · vivos: ${d.alive} · fila: ${d.queue}`;
  $('#admCount').textContent = `(${d.players.length})`;
  $('#admInfo').innerHTML = d.zone
    ? `Zona fase ${d.zone.phase}/${d.zone.total} · ${d.zone.stage}<br>raio ${Math.floor(d.zone.radius)}m · ${fmt(d.zone.remaining)} restantes · dano ${d.zone.damage}/s`
    : 'Nenhuma zona ativa.';
  $('#admPlayers').innerHTML = '';
  d.players.forEach(p => {
    const el = document.createElement('div');
    el.className = 'pl';
    const tag = p.inMatch ? (p.alive ? '<span class="tag alive">VIVO</span>' : '<span class="tag dead">MORTO</span>') : (p.queued ? '<span class="tag">FILA</span>' : '<span class="tag">LOBBY</span>');
    el.innerHTML = `<div class="nm"></div><div class="acts">
      <button class="btn small" data-a="tpTo">Ir</button><button class="btn small" data-a="bring">Trazer</button>
      <button class="btn small" data-a="heal">Curar</button><button class="btn small" data-a="giveCoins">+Coins</button>
      <button class="btn small danger" data-a="kill">Eliminar</button><button class="btn small danger" data-a="kick">Tirar</button></div>`;
    el.querySelector('.nm').innerHTML = `<span></span><small>ID ${p.user_id ?? '-'} · src ${p.src}${p.inMatch ? ` · ${p.kills} kills` : ''}</small>${tag}`;
    el.querySelector('.nm span').textContent = p.name;
    el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
      const data = { target: p.src };
      if (b.dataset.a === 'giveCoins') {
        const v = prompt(`Quantas coins para ${p.name}? (negativo remove)`, '100');
        if (!v) return; data.amount = parseInt(v, 10);
      }
      post('adminAction', { action: b.dataset.a, data });
    });
    $('#admPlayers').appendChild(el);
  });
}
$$('[data-act]').forEach(b => b.onclick = async () => {
  const action = b.dataset.act;
  const data = {};
  if (action === 'announce') { data.text = $('#admAnnounce').value; $('#admAnnounce').value = ''; }
  if (action === 'saveVehicle' || action === 'spawnVehicle') { data.model = $('#admVehModel').value.trim(); data.spawnAt = $('#admVehAt').value; }
  if (action === 'stop' && !confirm('Encerrar a partida atual?')) return;
  const r = await post('adminAction', { action, data });
  if (action === 'copyCoords' && r && r.coords) {
    $('#admCoords').textContent = r.coords;
    const ta = document.createElement('textarea'); ta.value = r.coords; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('Coordenadas copiadas!', 'success'); } catch (e) {}
    ta.remove();
  }
});
$('[data-admin="refresh"]').onclick = () => post('adminRefresh');

/* ---------------- Fechar ---------------- */
function closeAll() {
  if (state.rolling) return;
  ['#lobby', '#admin', '#roulette'].forEach(s => $(s).classList.add('hidden'));
  post('close');
}
$$('[data-close]').forEach(b => b.onclick = closeAll);
document.addEventListener('keyup', e => { if (e.key === 'Escape') closeAll(); });

/* ---------------- Mensagens do Lua ---------------- */
let planeShown = false;
window.addEventListener('message', ({ data: { action, data } }) => {
  switch (action) {
    case 'notify': toast(data.msg, data.kind); break;
    case 'announce': announce(data.text); break;

    case 'profile': state.profile = data; renderProfile(); break;
    case 'lobbyState':
      state.lobby = { ...data, queued: state.lobby ? state.lobby.queued : false };
      renderLobby(); break;
    case 'queued':
      if (!state.lobby) state.lobby = { state: 'idle', queue: 0, min: 2, max: 100, countdown: 0, alive: 0 };
      state.lobby.queued = !!data; renderLobby(); break;
    case 'openLobby':
      state.crates = data.crates; state.skins = data.skins; state.rarities = data.rarities; state.inMatch = data.inMatch;
      renderCrates(); renderSkins(); renderProfile(); renderLobby();
      $('#lobby').classList.remove('hidden'); break;
    case 'crateResult': playRoulette(data); break;
    case 'ranking': renderRanking(data); break;

    case 'matchStart':
      state.inMatch = true; state.alive = true;
      if (state.lobby) state.lobby.queued = false;
      ['#lobby', '#roulette', '#endScreen'].forEach(s => $(s).classList.add('hidden'));
      $('#hud').classList.remove('hidden'); $('#hint').classList.add('hidden');
      $('#aliveCount').textContent = data.alive; $('#killCount').textContent = 0; $('#killfeed').innerHTML = '';
      splash('BATTLE ROYALE', `${data.alive} JOGADORES · BOA SORTE`); break;
    case 'matchEnd':
      state.inMatch = false; state.alive = false;
      $('#hud').classList.add('hidden'); $('#endScreen').classList.add('hidden'); $('#spectate').classList.add('hidden'); break;
    case 'matchEnding': if (data.winner) toast(`Partida encerrada. Vencedor: ${data.winner}`, 'success'); break;

    case 'alive': $('#aliveCount').textContent = data; break;
    case 'kills': $('#killCount').textContent = data; break;
    case 'killfeed': killfeed(data); break;
    case 'consumables': setConsumables(data); break;

    case 'plane':
      planeShown = !!data;
      $('#planeHud').classList.toggle('hidden', !data);
      $('#consumables').classList.toggle('hidden', !!data);
      $('#status').classList.toggle('hidden', !!data); break;
    case 'planeProgress': $('#planeFill').style.width = `${data * 100}%`; break;
    case 'dropping': $('#dropHud').classList.toggle('hidden', !data); break;

    case 'zone': {
      if (!data) { $('#zoneTimer').textContent = '--:--'; break; }
      const shrinking = data.stage === 'shrink';
      $('.tb-zone').classList.toggle('shrinking', shrinking);
      $('#zoneTitle').textContent = data.stage === 'final' ? 'ZONA FINAL' : shrinking ? 'ZONA FECHANDO' : 'ZONA FECHA EM';
      $('#zoneTimer').textContent = data.stage === 'final' ? '00:00' : fmt(data.remaining);
      $('#zonePhase').textContent = `FASE ${data.phase}/${data.total}`;
      $('#outsideWarn').classList.toggle('hidden', !data.outside || !state.alive);
      $('#outsideDist').textContent = data.outside ? `· ${data.distance}m` : '';
      break;
    }
    case 'status':
      $('#hpFill').style.width = `${data.health}%`; $('#hpVal').textContent = data.health;
      $('#hpFill').style.background = data.health < 30 ? 'var(--red)' : '';
      $('#arFill').style.width = `${data.armor}%`; $('#arVal').textContent = data.armor;
      $('#ammoBox').classList.toggle('hidden', !data.armed);
      $('#ammoClip').textContent = data.clip; $('#ammoTotal').textContent = data.ammo;
      setCompass(data.heading); break;
    case 'progress': {
      if (!data) { $('#progress').classList.add('hidden'); break; }
      $('#progressLabel').textContent = `Usando ${data.label}...`;
      const f = $('#progressFill'); f.style.transition = 'none'; f.style.width = '0%';
      $('#progress').classList.remove('hidden');
      requestAnimationFrame(() => { f.style.transition = `width ${data.time}ms linear`; f.style.width = '100%'; });
      break;
    }

    case 'eliminated':
      state.alive = false;
      $('#hint').classList.remove('hidden'); $('#outsideWarn').classList.add('hidden');
      showEnd(false, data); break;
    case 'victory': state.alive = false; showEnd(true, data); break;
    case 'spectate':
      $('#spectate').classList.toggle('hidden', !data);
      if (data) $('#specName').textContent = data.name; break;

    case 'openAdmin': $('#admin').classList.remove('hidden'); break;
    case 'adminData': renderAdmin(data); break;
  }
});
