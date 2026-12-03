/* TIDEBREAK — UI controller: screens, campaign map, armory, HUD binding, input. */
'use strict';

const ICONS = {
  missile: '<svg viewBox="0 0 32 32"><path d="M6 26 L20 12 M20 12 l6-6 -2 8z M9 17 l-4 4 6 1 M15 23 l-4 4 -1-6"/></svg>',
  drones: '<svg viewBox="0 0 32 32"><path d="M10 10 L22 22 M22 10 L10 22"/><circle cx="9" cy="9" r="4"/><circle cx="23" cy="9" r="4"/><circle cx="9" cy="23" r="4"/><circle cx="23" cy="23" r="4"/></svg>',
  boats: '<svg viewBox="0 0 32 32"><path d="M4 18 h20 l4-4 H10 z M12 14 l3-4 h5 l2 4 M3 24 q4-3 8 0 t8 0 t8 0"/></svg>',
  sonar: '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="2"/><path d="M10 10 a8 8 0 0 0 0 12 M22 10 a8 8 0 0 1 0 12 M6 6 a14 14 0 0 0 0 20 M26 6 a14 14 0 0 1 0 20"/></svg>',
  cluster: '<svg viewBox="0 0 32 32"><path d="M5 27 L13 15 M12 27 L20 13 M19 27 L27 11"/><circle cx="13" cy="13" r="1.5"/><circle cx="20" cy="11" r="1.5"/><circle cx="27" cy="9" r="1.5"/></svg>',
  emp: '<svg viewBox="0 0 32 32"><path d="M18 3 L8 18 h7 l-2 11 L24 13 h-7 z"/></svg>'
};

const UI = (function () {
  const $ = id => document.getElementById(id);
  const screens = ['menu', 'campaign', 'brief', 'armory', 'settings', 'pause', 'result'];
  let briefIdx = 0, hudT = 0;
  const S = TB.Save;

  function show(name) {
    screens.forEach(s => $(s).classList.toggle('hidden', s !== name));
    $('hud').classList.toggle('hidden', !(name === null || name === 'pause' || name === 'result'));
    if (name === 'campaign') buildMap();
    if (name === 'armory') buildArmory();
    if (name === 'settings') syncSettings();
    document.querySelectorAll('.salvTotal').forEach(e => (e.textContent = S.data.salvage));
  }
  function go(name) { SFX.init(); SFX.click(); if (name === 'menu' || name === 'campaign' || name === 'armory') TB.toMenu(); show(name); }

  /* ----- campaign map ----- */
  function buildMap() {
    const map = $('map'); map.querySelectorAll('.node').forEach(n => n.remove());
    const svg = $('mapLines'); let lines = '';
    LEVELS.forEach((L, i) => {
      if (i > 0) { const a = LEVELS[i - 1].map, b = L.map; const done = i <= S.data.unlocked;
        lines += `<line x1="${a.x}%" y1="${a.y}%" x2="${b.x}%" y2="${b.y}%" stroke="${done ? '#38e8ff' : 'rgba(255,85,68,.5)'}" stroke-width="2" stroke-dasharray="${done ? '0' : '6 6'}" opacity=".7"/>`; }
      const st = S.data.stars[i] || 0, locked = i > S.data.unlocked, won = st > 0;
      const n = document.createElement('button');
      n.className = 'node' + (locked ? ' locked' : '') + (won ? ' won' : '') + (!locked && !won ? ' next' : '');
      n.style.left = L.map.x + '%'; n.style.top = L.map.y + '%';
      n.innerHTML = `<div class="dot">${locked ? '✕' : i + 1}</div><div class="nm">${L.name.toUpperCase()}</div><div class="st">${won ? '★'.repeat(st) + '☆'.repeat(3 - st) : ''}</div>`;
      n.onclick = () => { SFX.click(); openBrief(i); };
      map.appendChild(n);
    });
    svg.innerHTML = lines;
  }
  function openBrief(i) {
    briefIdx = i; const L = LEVELS[i];
    $('briefSub').textContent = 'SECTOR ' + (i + 1) + ' · ' + L.sub.toUpperCase();
    $('briefName').textContent = L.name.toUpperCase();
    const env = []; if (L.env.night > 0.5) env.push('NIGHT'); else if (L.env.dusk > 0.5) env.push('DUSK'); else env.push('DAY');
    if (L.env.storm > 0.5) env.push('STORM'); else if (L.env.storm > 0.1) env.push('ROUGH SEAS');
    const foes = L.islands.filter(x => x.enemy).length; if (foes) env.push(foes + ' ENEMY FORTRESS' + (foes > 1 ? 'ES' : ''));
    env.push(L.waves.length + ' WAVES');
    $('briefEnv').innerHTML = env.map(e => `<span>${e}</span>`).join('');
    $('briefText').textContent = L.brief;
    const types = [...new Set(L.waves.flat().map(w => w[0]))];
    $('briefIntel').innerHTML = types.map(t => `<span class="foe">${ENEMIES[t].name}</span>`).join('');
    $('briefArsenal').innerHTML = WEAPON_ORDER.filter(w => WEAPONS[w].unlock <= i).map(w => `<span class="${WEAPONS[w].unlock === i && i > 0 ? 'new' : ''}">${WEAPONS[w].full}${WEAPONS[w].unlock === i && i > 0 ? ' · NEW' : ''}</span>`).join('') + '<span>Tidebreak Surge</span>';
    show('brief');
  }

  /* ----- armory ----- */
  function buildArmory() {
    const box = $('upgrades'); box.innerHTML = '';
    UPGRADES.forEach(u => {
      const l = TB.upLvl(u.id), cost = TB.upCost(u), max = l >= u.max;
      const d = document.createElement('div'); d.className = 'up glass';
      d.innerHTML = `<h3>${u.name}</h3><p>${u.desc}</p><div class="pips">${Array.from({ length: u.max }, (_, k) => `<i class="${k < l ? 'on' : ''}"></i>`).join('')}</div>
        <button class="btn ${max ? '' : 'primary'}" ${max || S.data.salvage < cost ? 'disabled' : ''}>${max ? 'MAXED' : 'UPGRADE · ' + cost}</button>`;
      d.querySelector('button').onclick = () => { if (max || S.data.salvage < cost) return SFX.deny();
        S.data.salvage -= cost; S.data.up[u.id] = l + 1; S.save(); SFX.capture(); show('armory'); };
      box.appendChild(d);
    });
  }

  /* ----- settings ----- */
  function syncSettings() {
    const st = S.data.settings;
    const seg = (id, val) => $(id).querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === String(val)));
    seg('setQuality', st.quality); seg('setSound', st.sound ? 1 : 0); seg('setShake', st.shake ? 1 : 0);
  }
  function bindSeg(id, fn) { $(id).querySelectorAll('button').forEach(b => (b.onclick = () => { fn(b.dataset.v); S.save(); syncSettings(); SFX.click(); })); }

  /* ----- HUD ----- */
  function buildAbilities(G) {
    const box = $('abilities'); box.innerHTML = '';
    G.weapons.forEach(w => {
      const W_ = WEAPONS[w]; const b = document.createElement('button'); b.className = 'ab'; b.dataset.w = w;
      b.innerHTML = `${ICONS[w]}<span class="nm">${W_.name.toUpperCase()}</span><span class="cost">${W_.cost}</span><span class="cdv"></span>`;
      b.addEventListener('pointerdown', ev => { ev.stopPropagation(); SFX.init();
        if (W_.targeted) { G.selected = w; SFX.click(); } else TB.useWeapon(w); });
      box.appendChild(b);
    });
  }
  function onLevelStart(G) {
    show(null); buildAbilities(G);
    $('hudSector').textContent = (G.li + 1) + ' · ' + G.L.name.toUpperCase();
  }
  function hud(G) {
    hudT -= 1; if (hudT > 0) return; hudT = 3;
    $('hudScore').textContent = G.score.toLocaleString('en-US');
    $('hudCombo').textContent = G.combo >= 2 ? 'CHAIN ' + G.combo : '';
    $('powerFill').style.width = G.power + '%'; $('powerTxt').textContent = Math.floor(G.power);
    $('hudSalv').textContent = G.salvageEarned;
    $('hudWave').textContent = G.wave < 0 ? 'STANDBY' : 'WAVE ' + (G.wave + 1) + '/' + G.L.waves.length + ' · ' + (G.enemies.length + G.queue.length) + ' HOSTILE';
    document.querySelectorAll('.ab').forEach(b => { const w = b.dataset.w, W_ = WEAPONS[w];
      b.style.setProperty('--cd', (G.cd[w] / W_.cd).toFixed(3)); b.classList.toggle('sel', G.selected === w); b.classList.toggle('na', G.power < W_.cost); });
    $('ultRing').style.strokeDashoffset = (276.5 * (1 - G.ult / 100)).toFixed(1);
    $('ultBtn').classList.toggle('ready', G.ult >= 100);
  }
  let banTimer = null;
  function banner(t, s, cls) {
    const b = $('banner'); b.className = ''; void b.offsetWidth;
    $('bannerT').textContent = t || ''; $('bannerS').textContent = s || '';
    b.className = 'show ' + (cls || ''); clearTimeout(banTimer); banTimer = setTimeout(() => (b.className = ''), 2300);
  }
  function onResult(r) {
    show('result');
    $('resKicker').textContent = 'SECTOR ' + (r.li + 1) + ' · ' + LEVELS[r.li].name.toUpperCase();
    $('resTitle').textContent = r.win ? (r.last ? 'OCEAN SECURED' : 'VICTORY') : 'DEFEAT';
    $('resStars').innerHTML = [0, 1, 2].map(k => `<span class="${k < r.stars ? 'on' : ''}">★</span>`).join('');
    $('resScore').textContent = r.score.toLocaleString('en-US'); $('resInt').textContent = r.integrity.toLocaleString('en-US');
    $('resKills').textContent = r.kills; $('resSalv').textContent = '+' + r.salvage; $('resFinal').textContent = r.final.toLocaleString('en-US');
    $('resBest').classList.toggle('hidden', !r.newBest);
    const nb = $('resNext'); nb.textContent = r.win ? (r.last ? 'REPLAY' : 'NEXT SECTOR') : 'RETRY';
    nb.onclick = () => { SFX.click(); openBrief(r.win && !r.last ? r.li + 1 : r.li); };
  }

  /* ----- input ----- */
  function bind() {
    document.querySelectorAll('[data-go]').forEach(b => (b.onclick = () => go(b.dataset.go)));
    $('deployBtn').onclick = () => { SFX.init(); SFX.click(); tryFullscreen(); TB.startLevel(briefIdx); };
    $('pauseBtn').addEventListener('pointerdown', e => { e.stopPropagation(); TB.pause(true); show('pause'); });
    $('resumeBtn').onclick = () => { SFX.click(); show(null); TB.pause(false); };
    $('restartBtn').onclick = () => { SFX.click(); TB.startLevel(TB.G.li); };
    $('quitBtn').onclick = () => { go('campaign'); };
    $('resMap').onclick = () => go('campaign');
    $('resArmory').onclick = () => go('armory');
    $('ultBtn').addEventListener('pointerdown', e => { e.stopPropagation(); TB.useUltimate(); });
    bindSeg('setQuality', v => { S.data.settings.quality = v; TB.resize(); });
    bindSeg('setSound', v => { S.data.settings.sound = v === '1'; SFX.enabled = S.data.settings.sound; });
    bindSeg('setShake', v => { S.data.settings.shake = v === '1'; });
    $('resetBtn').onclick = () => { if (confirm('Reset all progress, salvage and upgrades?')) { localStorage.removeItem('tidebreak_save_v1'); S.load(); syncSettings(); SFX.click(); } };
    $('fx').addEventListener('pointerdown', e => { SFX.init(); TB.tap(e.clientX, e.clientY); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && TB.G.state === 'play') { TB.pause(true); show('pause'); } });
    window.addEventListener('keydown', e => { if (e.key === 'Escape' || e.key === 'p') { if (TB.G.state === 'play') { TB.pause(true); show('pause'); } else if (TB.G.state === 'paused') { show(null); TB.pause(false); } }
      const n = parseInt(e.key, 10); if (TB.G.state === 'play' && n >= 1 && n <= TB.G.weapons.length) { const w = TB.G.weapons[n - 1]; if (WEAPONS[w].targeted) TB.G.selected = w; else TB.useWeapon(w); }
      if (e.key === ' ' ) TB.useUltimate(); });
  }
  function tryFullscreen() { const d = document.documentElement; try { if (!document.fullscreenElement && d.requestFullscreen) d.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); } catch (e) { /* ignore */ }
    try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* ignore */ } }

  return { show, bind, banner, hud, onLevelStart, onResult, buildMap };
})();
window.UI = UI;

SFX.enabled = TB.Save.data.settings.sound;
UI.bind();
UI.show('menu');
TB.boot();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
