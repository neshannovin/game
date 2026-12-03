/* TIDEBREAK — core engine: simulation, combat, effects and rendering. */
'use strict';

const TB = (function () {
  const W = WORLD.W, H = WORLD.H, TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
  const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  function mulberry(seed) { return function () { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /* ---------------- save ---------------- */
  const SAVE_KEY = 'tidebreak_save_v1';
  const Save = {
    data: null,
    load() {
      try { this.data = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { this.data = null; }
      const d = this.data || {};
      this.data = { unlocked: d.unlocked || 0, stars: d.stars || {}, best: d.best || {}, salvage: d.salvage || 0, up: d.up || {},
        settings: Object.assign({ quality: 'med', sound: true, shake: true }, d.settings || {}) };
    },
    save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch (e) { /* storage unavailable */ } }
  };
  Save.load();
  const upLvl = id => Save.data.up[id] || 0;
  const upCost = u => Math.round(u.base * Math.pow(upLvl(u.id) + 1, 1.45));

  /* ---------------- canvases ---------------- */
  const cv = document.getElementById('fx');
  const ctx = cv.getContext('2d');
  const ocean = new Ocean(document.getElementById('ocean'));
  const view = { cw: 1, ch: 1, dpr: 1, s: 1, ox: 0, oy: 0, q: 0.75 };
  let vignette = null;
  const QUALITY = { low: 0.45, med: 0.7, high: 1.0 };

  function resize() {
    view.cw = window.innerWidth || 800; view.ch = window.innerHeight || 450;
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(view.cw * view.dpr); cv.height = Math.round(view.ch * view.dpr);
    view.q = (QUALITY[Save.data.settings.quality] || 0.7) * Math.min(view.dpr, 1.5);
    MAXP = { low: 900, med: 1800, high: 2600 }[Save.data.settings.quality] || 1800;
    ocean.resize(Math.round(view.cw * view.q), Math.round(view.ch * view.q));
    view.s = Math.min(view.cw / W, view.ch / H);
    view.ox = (view.cw - W * view.s) / 2; view.oy = (view.ch - H * view.s) / 2;
    vignette = document.createElement('canvas'); vignette.width = 256; vignette.height = 256;
    const v = vignette.getContext('2d'); const g = v.createRadialGradient(128, 128, 60, 128, 128, 182);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,4,12,0.55)'); v.fillStyle = g; v.fillRect(0, 0, 256, 256);
  }

  /* ---------------- sprites ---------------- */
  function glow(r, g, b, inner) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `rgba(${r},${g},${b},1)`); gr.addColorStop(inner || 0.3, `rgba(${r},${g},${b},0.5)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return c;
  }
  function puff(r, g, b) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const rnd = mulberry(r * 7 + g);
    for (let i = 0; i < 7; i++) {
      const px = 32 + (rnd() - 0.5) * 22, py = 32 + (rnd() - 0.5) * 22, pr = 12 + rnd() * 10;
      const gr = x.createRadialGradient(px, py, 0, px, py, pr);
      gr.addColorStop(0, `rgba(${r},${g},${b},0.45)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
      x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    }
    return c;
  }
  const SPR = {
    fire: glow(255, 140, 40, 0.25), hot: glow(255, 236, 190, 0.35), blue: glow(110, 200, 255, 0.3), red: glow(255, 60, 50, 0.3),
    green: glow(90, 255, 170, 0.3), gold: glow(255, 210, 90, 0.3), foam: glow(240, 250, 255, 0.5),
    smoke: puff(52, 54, 60), smokeL: puff(150, 150, 155), steam: puff(220, 230, 235)
  };

  /* ---------------- state ---------------- */
  const G = { state: 'menu', time: 0, menuT: 0 };
  const P = []; let MAXP = 1800;
  let lights = [], ripples = [], timers = [];

  function part(o) { if (P.length >= MAXP) return; o.max = o.life; P.push(o); }
  function light(x, y, r, i, life) { lights.push({ x, y, r, i, i0: i, life, max: life }); }
  function ripple(x, y, str) { ripples.push({ x, y, t: 0, str }); }
  function later(t, fn) { timers.push({ t, fn }); }
  function shake(a) { if (Save.data.settings.shake) G.shakeA = Math.min(26, (G.shakeA || 0) + a); }
  function text(x, y, s, color, size) { G.texts.push({ x, y, s, color: color || '#fff', size: size || 16, life: 1.3, max: 1.3 }); }
  function buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* no haptics */ } }

  /* ---------------- effects ---------------- */
  function explode(x, y, s, o) {
    o = o || {};
    const water = o.water !== false;
    part({ x, y, z: 4, life: 0.16, s: 170 * s, gs: 0, spr: SPR.hot, add: 1, a: 1 });
    part({ x, y, z: 0, life: 0.35, s: 90 * s, gs: 180 * s, spr: o.blue ? SPR.blue : SPR.fire, add: 1, a: 0.9 });
    light(x, y, 150 * s, (o.blue ? -1 : 1) * Math.min(2, 1 + s * 0.5), 0.55 + s * 0.2);
    const nf = Math.round(10 + 9 * s);
    for (let i = 0; i < nf; i++) {
      const a = rand(0, TAU), sp = rand(15, 130) * s;
      part({ x, y, z: rand(0, 12), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(10, 70) * s, life: rand(0.35, 0.95),
        s: rand(18, 44) * s, gs: 34 * s, spr: o.blue ? SPR.blue : (Math.random() < 0.35 ? SPR.hot : SPR.fire), add: 1, drag: 3.2, a: 1 });
    }
    const ns = Math.round(8 + 8 * s);
    for (let i = 0; i < ns; i++) {
      const a = rand(0, TAU), sp = rand(8, 60) * s;
      part({ x, y, z: rand(5, 25), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(12, 45), life: rand(1.6, 3.4), delay: rand(0.05, 0.3),
        s: rand(22, 48) * s, gs: 26 * s, spr: Math.random() < 0.7 ? SPR.smoke : SPR.smokeL, add: 0, drag: 1.4, a: 0.75, fade: 1 });
    }
    const nk = Math.round(14 + 18 * s);
    for (let i = 0; i < nk; i++) {
      const a = rand(0, TAU), sp = rand(180, 520) * Math.sqrt(s);
      part({ k: 'spark', x, y, z: rand(0, 10), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(0, 120), grav: 380, life: rand(0.25, 0.7), s: rand(1, 2.4), add: 1, drag: 2.4,
        col: o.blue ? '160,220,255' : '255,210,140' });
    }
    if (!o.noDebris) {
      const nd = Math.round(4 + 5 * s);
      for (let i = 0; i < nd; i++) {
        const a = rand(0, TAU), sp = rand(40, 170) * Math.sqrt(s);
        part({ k: 'chunk', x, y, z: 4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(90, 240) * Math.sqrt(s), grav: 330, life: 3, s: rand(2, 5) * Math.sqrt(s),
          rot: rand(0, TAU), vr: rand(-12, 12), burn: Math.random() < 0.6, splash: water });
      }
    }
    if (water) {
      const nw = Math.round(10 + 12 * s);
      for (let i = 0; i < nw; i++) {
        const a = rand(0, TAU), sp = rand(5, 55) * s;
        part({ x: x + Math.cos(a) * 6 * s, y: y + Math.sin(a) * 6 * s, z: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(80, 230) * Math.sqrt(s), grav: 300,
          life: rand(0.9, 1.5), s: rand(9, 20) * s, gs: 10, spr: SPR.steam, add: 0, a: 0.85, drag: 0.6 });
      }
      part({ k: 'ring', x, y, life: 1.4, s: 8 * s, gs: 90 * s, col: '235,250,255', w: 3 * s, a: 0.55 });
      ripple(x, y, Math.min(1.4, 0.35 + s * 0.45));
    }
    part({ k: 'ring', x, y, life: 0.45, s: 10, gs: 520 * s, col: o.blue ? '140,220,255' : '255,225,170', w: 2.5, a: 0.7, add: 1 });
    shake(4 + 6 * s);
    SFX.boom(s);
    if (s > 1.3) buzz(40);
  }
  function splash(x, y, s) {
    for (let i = 0; i < 9; i++) {
      const a = rand(0, TAU);
      part({ x, y, z: 0, vx: Math.cos(a) * 25 * s, vy: Math.sin(a) * 25 * s, vz: rand(60, 150) * s, grav: 300, life: rand(0.6, 1), s: rand(5, 11) * s, gs: 8, spr: SPR.steam, a: 0.8 });
    }
    part({ k: 'ring', x, y, life: 0.9, s: 4, gs: 50 * s, col: '235,250,255', w: 1.5, a: 0.5 });
    ripple(x, y, 0.25 * s);
    SFX.splash();
  }
  function sparkle(x, y, col, n) {
    for (let i = 0; i < (n || 12); i++) {
      const a = rand(0, TAU), sp = rand(40, 160);
      part({ k: 'spark', x, y, z: 8, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(20, 90), grav: 120, life: rand(0.3, 0.7), s: 1.6, add: 1, drag: 2, col: col || '255,220,120' });
    }
  }
  function muzzle(x, y, a, s, col) {
    part({ x: x + Math.cos(a) * 4, y: y + Math.sin(a) * 4, z: 2, life: 0.07, s: 18 * s, gs: 0, spr: col === 'blue' ? SPR.blue : SPR.hot, add: 1, a: 1 });
    for (let i = 0; i < 2; i++) part({ x, y, z: 3, vx: Math.cos(a) * 30 + rand(-10, 10), vy: Math.sin(a) * 30 + rand(-10, 10), vz: 10, life: 0.6, s: 6 * s, gs: 14, spr: SPR.smokeL, a: 0.35, fade: 1 });
  }

  /* ---------------- islands ---------------- */
  const shoreR = (isl, ang) => isl.r * (0.92 + 0.08 * Math.sin(ang * 5 + isl.x));
  function islandSprite(isl) {
    const k = 2, pad = 16, R = isl.r, size = Math.ceil((R + pad) * 2 * k);
    const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
    const rnd = mulberry(Math.round(isl.x * 13 + isl.y * 7));
    x.scale(k, k); x.translate(R + pad, R + pad);
    const shape = (f, wob, seed) => { x.beginPath(); for (let i = 0; i <= 72; i++) { const a = i / 72 * TAU;
      const rr = shoreR({ r: R, x: isl.x }, a) * f + (wob ? Math.sin(a * 11 + seed) * wob + Math.sin(a * 23 + seed * 2) * wob * 0.5 : 0);
      i ? x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : x.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } x.closePath(); };
    shape(1.0, 0, 0); x.fillStyle = '#b79f74'; x.fill();
    shape(0.94, 1, 1); let g = x.createRadialGradient(-R * 0.3, -R * 0.3, R * 0.1, 0, 0, R); g.addColorStop(0, '#f2e2b8'); g.addColorStop(1, '#d4bc8a'); x.fillStyle = g; x.fill();
    const enemy = isl.owner === 'enemy';
    shape(0.8, 3.5, 3); g = x.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R * 0.85);
    g.addColorStop(0, enemy ? '#5c6a4a' : '#3f8a4c'); g.addColorStop(1, enemy ? '#2c3426' : '#1c4a2a'); x.fillStyle = g; x.fill();
    x.save(); shape(0.8, 3.5, 3); x.clip();
    for (let i = 0; i < R * 3; i++) {
      const a = rnd() * TAU, d = Math.sqrt(rnd()) * R * 0.85, px = Math.cos(a) * d, py = Math.sin(a) * d, pr = 2 + rnd() * 5;
      const light = (-(px + py) / (R * 1.6)) * 0.5 + 0.5;
      const gg = enemy ? [70 + light * 40, 85 + light * 40, 60 + light * 20] : [30 + light * 50, 90 + light * 70, 45 + light * 30];
      x.fillStyle = `rgba(0,0,0,0.25)`; x.beginPath(); x.arc(px + 1.2, py + 1.6, pr, 0, TAU); x.fill();
      x.fillStyle = `rgb(${gg[0] | 0},${gg[1] | 0},${gg[2] | 0})`; x.beginPath(); x.arc(px, py, pr, 0, TAU); x.fill();
    }
    x.restore();
    for (let i = 0; i < 6; i++) { const a = rnd() * TAU, d = R * (0.82 + rnd() * 0.1), pr = 2 + rnd() * 4;
      x.fillStyle = '#6d6f73'; x.beginPath(); x.arc(Math.cos(a) * d, Math.sin(a) * d, pr, 0, TAU); x.fill();
      x.fillStyle = '#9a9ca0'; x.beginPath(); x.arc(Math.cos(a) * d - 0.8, Math.sin(a) * d - 0.8, pr * 0.6, 0, TAU); x.fill(); }
    // concrete base
    const br = R * (isl.hq ? 0.5 : 0.42);
    x.fillStyle = 'rgba(0,0,0,0.35)'; x.beginPath(); x.arc(2, 3, br, 0, TAU); x.fill();
    g = x.createLinearGradient(-br, -br, br, br); g.addColorStop(0, enemy ? '#7a6f6c' : '#a9b1b6'); g.addColorStop(1, enemy ? '#3e3836' : '#5b6469');
    x.fillStyle = g; x.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + Math.PI / 6; x.lineTo(Math.cos(a) * br, Math.sin(a) * br); } x.closePath(); x.fill();
    x.strokeStyle = enemy ? 'rgba(255,70,60,0.8)' : 'rgba(80,240,255,0.8)'; x.lineWidth = 1.2; x.stroke();
    x.strokeStyle = 'rgba(255,255,255,0.12)'; x.lineWidth = 0.6;
    for (let i = -3; i <= 3; i++) { x.beginPath(); x.moveTo(i * br / 3.5, -br * 0.85); x.lineTo(i * br / 3.5, br * 0.85); x.stroke(); }
    if (isl.hq) { // helipad + bunkers
      x.fillStyle = '#4a5156'; x.beginPath(); x.arc(-br * 1.15, br * 0.55, br * 0.32, 0, TAU); x.fill();
      x.strokeStyle = '#f5d76e'; x.lineWidth = 1; x.beginPath(); x.arc(-br * 1.15, br * 0.55, br * 0.25, 0, TAU); x.stroke();
      x.fillStyle = '#f5f5f5'; x.font = `bold ${Math.round(br * 0.3)}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('H', -br * 1.15, br * 0.56);
      [[br * 0.95, -br * 0.6], [br * 1.05, br * 0.35], [-br * 0.5, -br * 1.05]].forEach(([bx, by]) => {
        x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(bx - 6 + 2, by - 4 + 2, 12, 8);
        x.fillStyle = '#7d878c'; x.fillRect(bx - 6, by - 4, 12, 8); x.fillStyle = '#c3ccd0'; x.fillRect(bx - 6, by - 4, 12, 2.5); });
    }
    return { c, size: size / k };
  }

  function makeIsland(d, i) {
    const isl = { x: d.x, y: d.y, r: d.r, hq: !!d.hq, owner: d.enemy ? 'enemy' : 'player', start: d.enemy ? 'enemy' : 'player',
      maxHp: d.hq ? 1000 : d.enemy ? (d.hp || 700) : 500, ta: rand(0, TAU), cd: rand(0, 1), recoil: 0, radar: 0, barrel: 0, flash: 0, idx: i };
    isl.hp = isl.maxHp; isl.spr = islandSprite(isl); return isl;
  }
  function islandEdge(isl, fx, fy, spread) {
    const a = Math.atan2(fy - isl.y, fx - isl.x) + rand(-spread, spread); const r = shoreR(isl, a) * rand(0.55, 0.95);
    return { x: isl.x + Math.cos(a) * r, y: isl.y + Math.sin(a) * r };
  }

  /* ---------------- level setup ---------------- */
  let M = {};
  function computeMods() {
    M = { tDmg: 1 + 0.2 * upLvl('turretDmg'), tRate: 1 + 0.12 * upLvl('turretRate'), mDmg: 1 + 0.2 * upLvl('missileDmg'), mR: 1 + 0.08 * upLvl('missileDmg'),
      drones: 5 + upLvl('droneCount'), regen: 1 + 0.15 * upLvl('powerRegen'), armor: 0.08 * upLvl('armor'), boats: 2 + upLvl('boats'),
      magnet: 1 + 0.35 * upLvl('magnet'), salv: 1 + 0.1 * upLvl('magnet') };
  }
  function startLevel(idx) {
    computeMods();
    const L = LEVELS[idx];
    Object.assign(G, { state: 'play', li: idx, L, env: Object.assign({}, L.env), time: 0, islands: L.islands.map(makeIsland), enemies: [], shots: [], drones: [], boats: [],
      salvage: [], wrecks: [], texts: [], tide: null, power: 60, ult: 0, score: 0, combo: 0, comboT: 0, salvageEarned: 0, kills: 0,
      wave: -1, queue: [], waveClock: 0, waveBreak: 2.5, cd: {}, selected: 'missile', sonarT: 0, endT: 0, result: null, shakeA: 0,
      lightningT: rand(4, 9), flash: 0, flashCol: '255,255,255', hpMul: 1 + 0.12 * idx, current: { x: 9, y: 4 }, reticles: [], rain: [], alarmT: 0, hint: idx === 0 ? 0 : -1 });
    G.hq = G.islands.find(i => i.hq);
    P.length = 0; lights = []; ripples = []; timers = [];
    G.weapons = WEAPON_ORDER.filter(w => WEAPONS[w].unlock <= idx);
    WEAPON_ORDER.forEach(w => (G.cd[w] = 0));
    for (let i = 0; i < 160; i++) G.rain.push({ x: Math.random(), y: Math.random(), v: rand(0.8, 1.4) });
    SFX.storm(G.env.storm);
    if (window.UI) UI.onLevelStart(G);
  }
  function startWave() {
    G.wave++; G.waveClock = 0; G.queue = [];
    G.L.waves[G.wave].forEach(([type, count, iv, edge, delay]) => { for (let i = 0; i < count; i++) G.queue.push({ t: (delay || 0) + i * iv, type, edge }); });
    G.queue.sort((a, b) => a.t - b.t);
    const last = G.wave === G.L.waves.length - 1;
    banner(last ? 'FINAL WAVE' : 'WAVE ' + (G.wave + 1), G.L.waves[G.wave].map(e => e[1] + '× ' + ENEMIES[e[0]].name).join('  ·  '));
    SFX.alarm();
  }
  function banner(t, s, cls) { if (window.UI) UI.banner(t, s, cls); }

  function spawnEnemy(type, edge) {
    const def = ENEMIES[type];
    if (edge === 'any') edge = 'NESW'[Math.floor(Math.random() * 4)];
    let x, y; const m = 60 + def.len / 2;
    if (edge === 'E') { x = W + m; y = rand(100, H - 100); } else if (edge === 'W') { x = -m; y = rand(100, H - 100); }
    else if (edge === 'N') { x = rand(120, W - 120); y = -m; } else { x = rand(120, W - 120); y = H + m; }
    if (def.boss) { x = W + m; y = H / 2; }
    const tgt = G.hq;
    const e = { type, def, x, y, a: Math.atan2(tgt.y - y, tgt.x - x), v: def.speed, hp: def.hp * (def.boss ? 1 : G.hpMul), maxHp: def.hp * (def.boss ? 1 : G.hpMul), cd: rand(1, 2.5), shotN: 0,
      orbit: Math.random() < 0.5 ? 1 : -1, trail: [], trailT: 0, stun: 0, hit: 0, revealT: 0, tgt: null, retT: 0, ta: 0, smokeT: 0, kx: 0, ky: 0 };
    G.enemies.push(e);
    if (def.boss) { banner('LEVIATHAN SIGHTED', 'Dreadnought class — concentrate all fire', 'red'); shake(10); SFX.alarm(); }
  }
  const visible = e => !e.def.stealth || G.sonarT > 0 || e.revealT > 0;
  const alivePlayerIslands = () => G.islands.filter(i => i.owner === 'player' && i.hp > 0);

  /* ---------------- damage & scoring ---------------- */
  function damageEnemy(e, dmg) {
    if (e.dead) return false;
    e.hp -= dmg; e.hit = 0.08;
    if (e.def.stealth) e.revealT = Math.max(e.revealT, 1.2);
    if (e.hp <= 0) { killEnemy(e, true); return true; }
    return false;
  }
  function killEnemy(e, award) {
    e.dead = true;
    const s = clamp(e.def.len / 38, 0.6, 3);
    explode(e.x, e.y, s);
    if (e.def.len > 50) { const n = Math.round(e.def.len / 30);
      for (let i = 0; i < n; i++) later(0.15 + i * rand(0.12, 0.3), () => explode(e.x + Math.cos(e.a) * rand(-0.5, 0.5) * e.def.len, e.y + Math.sin(e.a) * rand(-0.5, 0.5) * e.def.len, s * rand(0.35, 0.6))); }
    G.wrecks.push({ x: e.x, y: e.y, a: e.a, def: e.def, type: e.type, t: 0, dur: 3 + s * 1.5, tilt: rand(-1, 1) });
    if (!award) return;
    G.kills++;
    G.combo = G.comboT > 0 ? G.combo + 1 : 1; G.comboT = 2.6;
    const mult = Math.min(5, 1 + Math.floor((G.combo - 1) / 3) * 0.5);
    const pts = Math.round(e.def.score * mult);
    G.score += pts; G.ult = Math.min(100, G.ult + e.def.score / 15 + (G.combo > 3 ? 1 : 0));
    text(e.x, e.y - 20, '+' + pts, mult > 1 ? '#ffd76a' : '#ffffff', mult > 1 ? 18 : 15);
    if (G.combo > 0 && G.combo % 3 === 0) banner('', 'CHAIN ×' + mult.toFixed(1), 'combo');
    const n = Math.max(1, Math.round(e.def.salvage / 4));
    for (let i = 0; i < n; i++) { const a = rand(0, TAU);
      G.salvage.push({ x: e.x, y: e.y, vx: Math.cos(a) * rand(20, 60), vy: Math.sin(a) * rand(20, 60), v: Math.max(1, Math.round(e.def.salvage / n * M.salv)), life: 15, max: 15, ph: rand(0, TAU) }); }
    if (e.def.boss) { later(1.2, () => explode(e.x, e.y, 3.5)); banner('LEVIATHAN DESTROYED', '+' + pts, 'gold'); }
  }
  function damageIsland(isl, dmg, x, y) {
    if (isl.hp <= 0) return;
    if (isl.owner === 'player') dmg *= 1 - M.armor;
    isl.hp -= dmg; isl.flash = 0.15;
    if (isl.owner === 'player') { shake(2 + dmg * 0.12); if (isl.hq && G.alarmT <= 0 && isl.hp < isl.maxHp * 0.35) { G.alarmT = 6; SFX.alarm(); banner('', 'HQ CRITICAL', 'red'); } }
    if (isl.hp <= 0) {
      isl.hp = 0;
      if (isl.owner === 'enemy') return captureIsland(isl);
      explode(isl.x, isl.y, 2.6, { water: false });
      for (let i = 0; i < 5; i++) later(i * 0.2, () => explode(isl.x + rand(-30, 30), isl.y + rand(-30, 30), 1, { water: false }));
      if (isl.hq) { G.endT = 2.5; G.result = 'defeat'; banner('HQ DESTROYED', 'The archipelago has fallen', 'red'); SFX.lose(); }
      else banner('', 'OUTPOST LOST', 'red');
    }
  }
  function captureIsland(isl) {
    isl.owner = 'player'; isl.maxHp = 500; isl.hp = 300; isl.spr = islandSprite(isl); isl.cd = 1;
    G.score += 1500; G.salvageEarned += 25; G.ult = Math.min(100, G.ult + 25);
    explode(isl.x, isl.y, 2.2, { water: false, blue: true });
    for (let i = 0; i < 4; i++) later(0.25 * i, () => sparkle(isl.x + rand(-30, 30), isl.y + rand(-30, 30), '120,240,255', 25));
    banner('ISLAND CAPTURED', '+1500 · its guns now fight for you', 'gold'); SFX.capture(); text(isl.x, isl.y - isl.r - 10, '+25 SALVAGE', '#7ff3ff', 18);
  }
  function blastDamage(x, y, R, dmg, o) {
    o = o || {}; let kills = 0;
    for (const e of G.enemies) { if (e.dead) continue;
      const d = Math.max(0, dist(x, y, e.x, e.y) - e.def.len * 0.3);
      if (d < R) { if (o.stun) e.stun = Math.max(e.stun, o.stun); if (damageEnemy(e, dmg * (1 - 0.6 * d / R))) kills++; } }
    for (const s of G.shots) if (s.enemy && s.air && !s.dead && dist(x, y, s.x, s.y) < R * (o.stun ? 1.2 : 0.8)) { s.dead = true; sparkle(s.x, s.y, '255,200,120', 6); }
    for (const isl of G.islands) if (isl.owner === 'enemy' && isl.hp > 0 && dist(x, y, isl.x, isl.y) - isl.r < R * 0.6) damageIsland(isl, dmg * 0.55, x, y);
    if (kills >= 3) { const b = 250 * kills; G.score += b; banner('', (kills >= 5 ? 'OBLITERATION ×' : 'MULTI-STRIKE ×') + kills + '  +' + b, 'gold'); }
    return kills;
  }

  /* ---------------- player weapons ---------------- */
  function canUse(w) { return G.cd[w] <= 0 && G.power >= WEAPONS[w].cost; }
  function nearestLauncher(x, y) { let best = G.hq, bd = 1e9; for (const i of alivePlayerIslands()) { const d = dist(x, y, i.x, i.y); if (d < bd) { bd = d; best = i; } } return best; }
  function launchMissile(from, tx, ty, dmg, R) {
    const d = dist(from.x, from.y, tx, ty);
    G.shots.push({ k: 'pmissile', x0: from.x, y0: from.y, x1: tx, y1: ty, x: from.x, y: from.y, z: 0, p: 0, T: 0.35 + d / 680, h: 50 + d * 0.28, dmg, R, px: from.x, py: from.y - 0 });
    part({ x: from.x, y: from.y, z: 4, life: 0.15, s: 60, spr: SPR.hot, add: 1, a: 1 });
    for (let i = 0; i < 10; i++) { const a = rand(0, TAU); part({ x: from.x, y: from.y, z: 2, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, vz: rand(5, 30), life: rand(1, 2), s: rand(14, 24), gs: 22, spr: SPR.smokeL, a: 0.5, drag: 2, fade: 1 }); }
    SFX.launch();
  }
  function useWeapon(w, tx, ty) {
    if (G.state !== 'play' || G.endT > 0) return false;
    const W_ = WEAPONS[w]; if (!W_ || G.weapons.indexOf(w) < 0) return false;
    if (!canUse(w)) { SFX.deny(); if (G.power < W_.cost) text(tx || G.hq.x, (ty || G.hq.y) - 10, 'LOW POWER', '#ff8a7a', 14); return false; }
    G.power -= W_.cost; G.cd[w] = W_.cd;
    const hq = G.hq;
    if (w === 'missile') { launchMissile(nearestLauncher(tx, ty), tx, ty, 130 * M.mDmg, 95 * M.mR); G.reticles.push({ x: tx, y: ty, t: 0, col: '255,200,120' }); }
    else if (w === 'cluster') {
      G.reticles.push({ x: tx, y: ty, t: 0, col: '255,140,90', big: 1 });
      const ls = alivePlayerIslands();
      for (let i = 0; i < 7; i++) later(i * 0.09, () => { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * 150; launchMissile(ls[i % ls.length] || hq, tx + Math.cos(a) * r, ty + Math.sin(a) * r, 80 * M.mDmg, 75 * M.mR); });
    } else if (w === 'emp') {
      const d = dist(hq.x, hq.y, tx, ty);
      G.shots.push({ k: 'pemp', x0: hq.x, y0: hq.y, x1: tx, y1: ty, x: hq.x, y: hq.y, z: 0, p: 0, T: 0.4 + d / 800, h: 60 + d * 0.3 });
      G.reticles.push({ x: tx, y: ty, t: 0, col: '120,210,255', big: 1 }); SFX.launch();
    } else if (w === 'drones') {
      for (let i = 0; i < M.drones; i++) later(i * 0.12, () => { const a = rand(0, TAU);
        G.drones.push({ x: hq.x + Math.cos(a) * 20, y: hq.y + Math.sin(a) * 20, z: 0, a, v: 120, tgt: null, life: 22, blink: rand(0, 1), retT: 0, trail: [] }); SFX.drone(); });
      banner('', 'HORNET SWARM AIRBORNE', 'info');
    } else if (w === 'boats') {
      for (let i = 0; i < M.boats; i++) later(i * 0.3, () => { const a = rand(0, TAU);
        G.boats.push({ x: hq.x + Math.cos(a) * (hq.r + 12), y: hq.y + Math.sin(a) * (hq.r + 12), a, v: 60, cd: 0, life: 26, tgt: null, retT: 0, trail: [], trailT: 0, orbit: i % 2 ? 1 : -1, alpha: 1 }); });
      banner('', 'MARLIN INTERCEPTORS DEPLOYED', 'info');
    } else if (w === 'sonar') {
      G.sonarT = 9; SFX.ping();
      part({ k: 'ring', x: hq.x, y: hq.y, life: 2.2, s: 20, gs: 900, col: '90,255,170', w: 4, a: 0.8, add: 1 });
      part({ k: 'ring', x: hq.x, y: hq.y, life: 2.6, s: 10, gs: 650, col: '90,255,170', w: 2, a: 0.5, add: 1 });
      ripple(hq.x, hq.y, 0.6);
      const subs = G.enemies.filter(e => e.def.stealth && !e.dead).length;
      banner('', subs ? subs + ' SUBMARINE CONTACT' + (subs > 1 ? 'S' : '') : 'SONAR: NO CONTACTS', 'green');
    }
    return true;
  }
  function useUltimate() {
    if (G.state !== 'play' || G.ult < 100 || G.endT > 0) return false;
    G.ult = 0;
    G.tide = { x: G.hq.x, y: G.hq.y, r: 0, hit: new Set() };
    G.flash = 0.7; G.flashCol = '150,240,255'; shake(18); buzz(120); SFX.tide();
    banner('TIDEBREAK', 'The ocean answers', 'cyan');
    for (let i = 0; i < 5; i++) later(i * 0.25, () => ripple(G.hq.x, G.hq.y, 1.6));
    return true;
  }
  function tap(sx, sy) {
    if (G.state !== 'play') return;
    const x = (sx - view.ox) / view.s, y = (sy - view.oy) / view.s;
    const rr = 48 * Math.max(1, 0.6 / view.s);
    let got = 0;
    for (const s of G.salvage) if (!s.dead && dist(x, y, s.x, s.y) < rr) { collect(s, true); got++; }
    if (got) return;
    const w = WEAPONS[G.selected];
    if (w && w.targeted) useWeapon(G.selected, x, y);
  }
  function collect(s, tapped) {
    s.dead = true; const v = Math.round(s.v * (tapped ? 1.25 : 1));
    G.salvageEarned += v; G.score += v * 10;
    text(s.x, s.y - 10, '+' + v + (tapped ? ' ★' : ''), '#7ff3ff', 15); sparkle(s.x, s.y, '120,240,255', 10); SFX.coin();
  }

  /* ---------------- update ---------------- */
  function update(dt) {
    G.time += dt;
    // waves
    const enemiesLeft = G.enemies.length > 0 || G.queue.length > 0;
    if (G.endT > 0) {
      G.endT -= dt; if (G.endT <= 0) finish();
    } else if (!enemiesLeft) {
      if (G.wave < G.L.waves.length - 1) { G.waveBreak -= dt; if (G.waveBreak <= 0) { startWave(); G.waveBreak = 4; } }
      else if (G.islands.some(i => i.owner === 'enemy')) { if (!G.capHint) { G.capHint = 1; banner('SEA CLEARED', 'Destroy the enemy fortress to capture it', 'gold'); } }
      else { G.endT = 2.5; G.result = 'victory'; banner('SECTOR SECURED', G.L.name, 'gold'); SFX.win(); }
    }
    if (G.hint >= 0) { G.hint += dt; if (G.hint > 1 && G.hint < 1 + dt * 1.5) banner('TAP THE SEA', 'to fire a Trident missile', 'info'); }
    G.waveClock += dt;
    while (G.queue.length && G.queue[0].t <= G.waveClock) { const q = G.queue.shift(); spawnEnemy(q.type, q.edge); }
    G.power = Math.min(100, G.power + 7.5 * M.regen * dt);
    for (const w in G.cd) G.cd[w] = Math.max(0, G.cd[w] - dt);
    G.sonarT = Math.max(0, G.sonarT - dt); G.alarmT -= dt;
    if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) G.combo = 0; }
    for (let i = timers.length - 1; i >= 0; i--) { timers[i].t -= dt; if (timers[i].t <= 0) { const f = timers[i].fn; timers.splice(i, 1); f(); } }

    updateEnemies(dt); updateIslands(dt); updateShots(dt); updateDrones(dt); updateBoats(dt); updateTide(dt);
    // salvage drift
    const mag = 34 * M.magnet;
    for (const s of G.salvage) {
      if (s.dead) continue; s.life -= dt; s.ph += dt * 3;
      s.vx += (G.current.x * (1 + G.env.storm) - s.vx) * dt * 0.8; s.vy += (G.current.y * (1 + G.env.storm) - s.vy) * dt * 0.8;
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.life <= 0) { s.dead = true; part({ k: 'ring', x: s.x, y: s.y, life: 0.8, s: 3, gs: 30, col: '200,240,255', w: 1, a: 0.5 }); continue; }
      for (const i of G.islands) if (i.owner === 'player' && i.hp > 0 && dist(s.x, s.y, i.x, i.y) < i.r + mag) { collect(s); break; }
    }
    G.salvage = G.salvage.filter(s => !s.dead);
    // wrecks
    for (const w of G.wrecks) { w.t += dt; if (Math.random() < dt * 14) part({ x: w.x + rand(-1, 1) * w.def.len * 0.3, y: w.y + rand(-6, 6), z: 0, vz: 8, life: 1, s: rand(2, 5), gs: 4, spr: SPR.foam, a: 0.6 });
      if (Math.random() < dt * 6 && w.t < w.dur * 0.7) part({ x: w.x, y: w.y, z: 6, vx: rand(-5, 5), vy: rand(-5, 5), vz: rand(15, 30), life: 2.5, s: 14, gs: 22, spr: SPR.smoke, a: 0.6, fade: 1 }); }
    G.wrecks = G.wrecks.filter(w => w.t < w.dur);
    updateParticles(dt);
    for (const l of lights) { l.life -= dt; l.i = l.i0 * Math.max(0, l.life / l.max); }
    lights = lights.filter(l => l.life > 0);
    for (const r of ripples) r.t += dt;
    ripples = ripples.filter(r => r.t < 1.8);
    for (const t of G.texts) { t.life -= dt; t.y -= 28 * dt; }
    G.texts = G.texts.filter(t => t.life > 0);
    for (const r of G.reticles) r.t += dt;
    G.reticles = G.reticles.filter(r => r.t < 0.9);
    G.shakeA = (G.shakeA || 0) * Math.pow(0.0025, dt);
    G.flash = Math.max(0, G.flash - dt * 1.6);
    // storm
    if (G.env.storm > 0.4) { G.lightningT -= dt; if (G.lightningT <= 0) { G.lightningT = rand(5, 12) / G.env.storm;
      G.flash = 0.55; G.flashCol = '220,230,255'; const lx = rand(0, W), ly = rand(0, H); light(lx, ly, 700, -1.5, 0.4); later(rand(0.3, 1.2), () => SFX.thunder()); } }
    G.enemies = G.enemies.filter(e => !e.dead);
    G.shots = G.shots.filter(s => !s.dead);
    G.drones = G.drones.filter(d => !d.dead);
    G.boats = G.boats.filter(b => !b.dead);
    if (window.UI) UI.hud(G);
  }

  function pushTrail(o, dt) {
    o.trailT = (o.trailT || 0) - dt;
    if (o.trailT <= 0) { o.trailT = 0.045; o.trail.push({ x: o.x, y: o.y, a: o.a, t: G.time }); }
    while (o.trail.length && G.time - o.trail[0].t > 1.8) o.trail.shift();
  }
  function avoidIslands(o, rad, except) {
    for (const i of G.islands) { if (i === except) continue; const d = dist(o.x, o.y, i.x, i.y), m = i.r + rad;
      if (d < m && d > 0.01) { o.x = i.x + (o.x - i.x) / d * m; o.y = i.y + (o.y - i.y) / d * m; } }
  }

  function updateEnemies(dt) {
    const storm = G.env.storm;
    for (const e of G.enemies) {
      if (e.dead) continue;
      const def = e.def;
      e.hit -= dt; e.revealT -= dt; e.retT -= dt;
      if (e.stun > 0) e.stun -= dt;
      if (!e.tgt || e.tgt.hp <= 0 || e.tgt.owner !== 'player' || e.retT <= 0) {
        e.retT = 1; let bd = 1e9; e.tgt = null;
        for (const i of alivePlayerIslands()) { const d = dist(e.x, e.y, i.x, i.y) - i.r; if (d < bd) { bd = d; e.tgt = i; } }
      }
      const t = e.tgt;
      let goal = e.a, de = 1e9;
      if (t) {
        const at = Math.atan2(t.y - e.y, t.x - e.x); de = dist(e.x, e.y, t.x, t.y) - t.r; goal = at;
        if (def.range && de < def.range * 0.82) goal = at + (Math.PI / 2 + (de < def.range * 0.55 ? 0.5 : 0)) * e.orbit;
        e.ta += angDiff(e.ta, at - e.a) * Math.min(1, dt * 4);
      }
      const stunned = e.stun > 0;
      if (!stunned) e.a += clamp(angDiff(e.a, goal), -def.turn * dt, def.turn * dt);
      const tv = stunned ? 0 : def.speed * (1 - storm * 0.15) * (def.range && de < def.range * 0.82 ? 0.55 : 1);
      e.v += (tv - e.v) * Math.min(1, dt * 1.5);
      e.x += Math.cos(e.a) * e.v * dt + e.kx * dt; e.y += Math.sin(e.a) * e.v * dt + e.ky * dt;
      e.kx *= Math.pow(0.05, dt); e.ky *= Math.pow(0.05, dt);
      if (def.boss) { e.y = clamp(e.y, 120, H - 120); }
      avoidIslands(e, def.len * 0.35 + 4, def.ram ? t : null);
      if (e.v > 5) pushTrail(e, dt);
      // damage smoke / fire
      if (e.hp < e.maxHp * 0.55) { e.smokeT -= dt; if (e.smokeT <= 0) { e.smokeT = 0.09;
        part({ x: e.x + rand(-0.2, 0.2) * def.len, y: e.y, z: 6, vx: rand(-6, 6) + G.current.x, vy: rand(-6, 6), vz: rand(15, 35), life: 2.2, s: def.len * 0.25, gs: 30, spr: SPR.smoke, a: 0.6, fade: 1 });
        if (e.hp < e.maxHp * 0.3) part({ x: e.x, y: e.y, z: 4, vz: 20, life: 0.4, s: def.len * 0.3, gs: 10, spr: SPR.fire, add: 1, a: 0.8 }); } }
      if (stunned && Math.random() < dt * 10) sparkle(e.x + rand(-1, 1) * def.len * 0.4, e.y + rand(-6, 6), '140,220,255', 3);
      if (!t) continue;
      if (def.ram) { if (de < 8) { damageIsland(t, def.ram, e.x, e.y); e.dead = true; explode(e.x, e.y, 0.9, { water: false }); G.wrecks.push({ x: e.x, y: e.y, a: e.a, def, type: e.type, t: 0, dur: 1.5, tilt: 0 }); } continue; }
      e.cd -= dt;
      if (!stunned && de <= def.range && e.cd <= 0) { fireEnemy(e, t); e.cd = def.rate * rand(0.85, 1.15); }
    }
  }
  function fireEnemy(e, t) {
    const def = e.def, w = def.weapon; e.shotN++;
    const gx = e.x + Math.cos(e.a) * def.len * 0.25, gy = e.y + Math.sin(e.a) * def.len * 0.25, ga = e.a + e.ta;
    const shell = (sx, sy, dmg) => { const p = islandEdge(t, sx, sy, 0.6); const d = dist(sx, sy, p.x, p.y);
      G.shots.push({ k: 'shell', enemy: true, x0: sx, y0: sy, x1: p.x + rand(-22, 22), y1: p.y + rand(-22, 22), x: sx, y: sy, z: 0, p: 0, T: 0.4 + d / 420, h: 20 + d * 0.18, dmg, tgt: t });
      muzzle(sx, sy, Math.atan2(p.y - sy, p.x - sx), 1); SFX.cannon(); };
    const missile = (sx, sy) => { G.shots.push({ k: 'emissile', enemy: true, air: true, x: sx, y: sy, z: 6, a: e.a + rand(-0.6, 0.6), v: 150, tgt: t, aim: islandEdge(t, sx, sy, 0.5), dmg: def.dmg * 1.0, trail: [] }); SFX.launch(); };
    const drone = (sx, sy) => { G.shots.push({ k: 'edrone', enemy: true, air: true, x: sx, y: sy, z: 2, a: rand(0, TAU), v: 135, tgt: t, aim: islandEdge(t, sx, sy, 0.8), dmg: def.dmg, blink: rand(0, 1) }); };
    if (w === 'shell') shell(gx, gy, def.dmg);
    else if (w === 'missile') { missile(e.x, e.y); if (e.shotN % 2 === 0) later(0.25, () => !e.dead && missile(e.x, e.y)); }
    else if (w === 'torpedo') { const p = islandEdge(t, e.x, e.y, 0.3);
      G.shots.push({ k: 'torp', enemy: true, x: e.x, y: e.y, a: Math.atan2(p.y - e.y, p.x - e.x), v: 125, tgt: t, dmg: def.dmg }); e.revealT = 1.8; splash(e.x, e.y, 0.5); }
    else if (w === 'launch') { for (let i = 0; i < 3; i++) later(i * 0.25, () => !e.dead && drone(e.x, e.y)); SFX.drone(); }
    else if (w === 'frigate') { shell(gx, gy, def.dmg); later(0.2, () => !e.dead && shell(e.x - Math.cos(e.a) * def.len * 0.25, e.y - Math.sin(e.a) * def.len * 0.25, def.dmg)); if (e.shotN % 3 === 0) missile(e.x, e.y); }
    else if (w === 'boss') {
      for (let i = 0; i < 4; i++) later(i * 0.12, () => { if (e.dead) return; const o = (i - 1.5) / 1.5 * def.len * 0.4; shell(e.x + Math.cos(e.a) * o, e.y + Math.sin(e.a) * o, def.dmg); });
      if (e.shotN % 2 === 0) { missile(e.x, e.y); later(0.3, () => !e.dead && missile(e.x, e.y)); }
      if (e.shotN % 4 === 0) for (let i = 0; i < 4; i++) later(i * 0.2, () => !e.dead && drone(e.x, e.y));
    }
  }

  function updateIslands(dt) {
    const storm = G.env.storm;
    for (const isl of G.islands) {
      isl.flash -= dt; isl.radar += dt * 1.6; isl.recoil = Math.max(0, isl.recoil - dt * 6); isl.cd -= dt;
      if (isl.hp <= 0) { if (Math.random() < dt * 6) part({ x: isl.x + rand(-20, 20), y: isl.y + rand(-20, 20), z: 10, vx: G.current.x, vz: 30, life: 3, s: 30, gs: 30, spr: SPR.smoke, a: 0.7, fade: 1 }); continue; }
      if (isl.hp < isl.maxHp * 0.5 && Math.random() < dt * 5) {
        const a = rand(0, TAU), r = rand(0, isl.r * 0.6);
        part({ x: isl.x + Math.cos(a) * r, y: isl.y + Math.sin(a) * r, z: 4, vx: G.current.x, vz: 25, life: 2.4, s: 20, gs: 26, spr: SPR.smoke, a: 0.6, fade: 1 });
        part({ x: isl.x + Math.cos(a) * r, y: isl.y + Math.sin(a) * r, z: 2, vz: 15, life: 0.5, s: 14, gs: 6, spr: SPR.fire, add: 1, a: 0.8 });
      }
      let tgt = null, tx = 0, ty = 0;
      if (isl.owner === 'player') {
        const range = (isl.hq ? 380 : 330) * (1 - storm * 0.18), pd = 290;
        let bd = 1e9;
        for (const s of G.shots) if (s.enemy && s.air && !s.dead) { const d = dist(isl.x, isl.y, s.x, s.y); if (d < pd && d < bd) { bd = d; tgt = s; } }
        if (!tgt) for (const e of G.enemies) if (!e.dead && visible(e)) { const d = dist(isl.x, isl.y, e.x, e.y); if (d < range && d < bd) { bd = d; tgt = e; } }
        if (!tgt) for (const i of G.islands) if (i.owner === 'enemy' && i.hp > 0) { const d = dist(isl.x, isl.y, i.x, i.y) - i.r; if (d < range && d < bd) { bd = d; tgt = i; } }
        if (tgt) { tx = tgt.x; ty = tgt.y; }
      } else {
        let bd = 1e9; for (const i of alivePlayerIslands()) { const d = dist(isl.x, isl.y, i.x, i.y) - i.r; if (d < 560 && d < bd) { bd = d; tgt = i; } }
        if (tgt) { tx = tgt.x; ty = tgt.y; }
      }
      if (!tgt) { isl.ta += dt * 0.3; continue; }
      const ga = Math.atan2(ty - isl.y, tx - isl.x);
      isl.ta += clamp(angDiff(isl.ta, ga), -9 * dt, 9 * dt);
      if (isl.cd > 0 || Math.abs(angDiff(isl.ta, ga)) > 0.25) continue;
      const bx = isl.x + Math.cos(isl.ta) * 16, by = isl.y + Math.sin(isl.ta) * 16;
      if (isl.owner === 'player') {
        isl.cd = (isl.hq ? 0.11 : 0.15) / M.tRate; isl.recoil = 1; isl.barrel ^= 1;
        const off = isl.barrel ? 3 : -3, px = bx - Math.sin(isl.ta) * off, py = by + Math.cos(isl.ta) * off;
        G.shots.push({ k: 'bullet', x: px, y: py, tgt, v: 1500, dmg: (isl.hq ? 11 : 9) * M.tDmg, miss: Math.random() < 0.12 ? { x: rand(-20, 20), y: rand(-20, 20) } : null, col: '255,236,160', w: 1.8 });
        muzzle(px, py, isl.ta, 0.7); SFX.gun();
      } else {
        isl.cd = 2.6; isl.recoil = 1; const p = islandEdge(tgt, isl.x, isl.y, 0.6); const d = dist(bx, by, p.x, p.y);
        G.shots.push({ k: 'shell', enemy: true, x0: bx, y0: by, x1: p.x, y1: p.y, x: bx, y: by, z: 0, p: 0, T: 0.5 + d / 420, h: 30 + d * 0.2, dmg: 12, tgt });
        muzzle(bx, by, isl.ta, 1.4); SFX.cannon();
      }
    }
  }

  function updateShots(dt) {
    for (const s of G.shots) {
      if (s.dead) continue;
      if (s.k === 'bullet') {
        const t = s.tgt; if (!t || t.dead || (t.hp !== undefined && t.hp <= 0 && !t.air)) { s.dead = true; continue; }
        const tx = t.x + (s.miss ? s.miss.x : 0), ty = t.y + (s.miss ? s.miss.y : 0);
        const d = dist(s.x, s.y, tx, ty), step = s.v * dt; s.lx = s.x; s.ly = s.y;
        if (d <= step) {
          s.dead = true;
          if (s.miss) { splash(tx, ty, 0.25); continue; }
          if (t.air) { t.dead = true; explode(t.x, t.y, 0.45, { noDebris: true, water: false }); G.score += 25; text(t.x, t.y - 10, 'INTERCEPT', '#9fe8ff', 12); }
          else if (t.owner) { if (t.owner === 'enemy') damageIsland(t, s.dmg * 0.6, tx, ty); }
          else { damageEnemy(t, s.dmg); part({ x: tx + rand(-4, 4), y: ty + rand(-4, 4), z: 4, life: 0.08, s: 14, spr: SPR.hot, add: 1, a: 1 }); sparkle(tx, ty, '255,220,150', 3); }
        } else { s.x += (tx - s.x) / d * step; s.y += (ty - s.y) / d * step; }
      } else if (s.k === 'shell' || s.k === 'pmissile' || s.k === 'pemp') {
        s.p += dt / s.T; const p = Math.min(1, s.p);
        s.lx = s.x; s.ly = s.y - s.z;
        s.x = s.x0 + (s.x1 - s.x0) * p; s.y = s.y0 + (s.y1 - s.y0) * p; s.z = Math.sin(Math.PI * p) * s.h;
        if (s.k === 'pmissile') {
          part({ x: s.x, y: s.y, z: s.z, vx: rand(-8, 8), vy: rand(-8, 8), vz: rand(-4, 4), life: rand(0.9, 1.6), s: 7, gs: 26, spr: SPR.smokeL, a: 0.45, drag: 1, fade: 1 });
          part({ x: s.x, y: s.y, z: s.z, life: 0.08, s: 16, spr: SPR.fire, add: 1, a: 1 });
        } else if (s.k === 'pemp') {
          part({ x: s.x, y: s.y, z: s.z, life: 0.35, s: 18, gs: -20, spr: SPR.blue, add: 1, a: 0.9 });
        } else if (Math.random() < 0.5) part({ x: s.x, y: s.y, z: s.z, life: 0.5, s: 4, gs: 8, spr: SPR.smokeL, a: 0.3, fade: 1 });
        if (p >= 1) {
          s.dead = true;
          if (s.k === 'pmissile') { explode(s.x, s.y, 1.25 * M.mR, { water: !onLand(s.x, s.y) }); blastDamage(s.x, s.y, s.R, s.dmg); }
          else if (s.k === 'pemp') {
            explode(s.x, s.y, 1.1, { blue: true, noDebris: true });
            part({ k: 'ring', x: s.x, y: s.y, life: 0.9, s: 20, gs: 280, col: '140,220,255', w: 6, a: 0.9, add: 1 });
            for (let i = 0; i < 14; i++) part({ k: 'bolt', x: s.x, y: s.y, a: rand(0, TAU), r: rand(80, 230), life: rand(0.2, 0.5), add: 1, col: '170,230,255' });
            blastDamage(s.x, s.y, 230, 35, { stun: 4 }); SFX.zap(); G.flash = 0.25; G.flashCol = '140,220,255';
          } else {
            const hitIsl = s.tgt && s.tgt.hp > 0 && dist(s.x, s.y, s.tgt.x, s.tgt.y) < s.tgt.r * 0.98;
            if (hitIsl) { damageIsland(s.tgt, s.dmg, s.x, s.y); explode(s.x, s.y, 0.55, { water: false }); } else splash(s.x, s.y, 0.7);
          }
        }
      } else if (s.k === 'emissile' || s.k === 'edrone') {
        const t = s.tgt;
        if (!t || t.hp <= 0) { s.aim = null; s.tgt = null; }
        const ax = s.aim ? s.aim.x : s.x + Math.cos(s.a) * 100, ay = s.aim ? s.aim.y : s.y + Math.sin(s.a) * 100;
        const ga = Math.atan2(ay - s.y, ax - s.x);
        s.a += clamp(angDiff(s.a, ga), -2.6 * dt, 2.6 * dt);
        s.v = Math.min(s.k === 'emissile' ? 300 : 150, s.v + dt * 120);
        s.z = Math.min(s.k === 'emissile' ? 26 : 34, s.z + dt * 40);
        s.x += Math.cos(s.a) * s.v * dt; s.y += Math.sin(s.a) * s.v * dt; s.blink = (s.blink || 0) + dt;
        if (s.k === 'emissile') { part({ x: s.x, y: s.y, z: s.z, vx: rand(-5, 5), vy: rand(-5, 5), life: 1.1, s: 5, gs: 18, spr: SPR.smokeL, a: 0.35, fade: 1 }); part({ x: s.x, y: s.y, z: s.z, life: 0.06, s: 12, spr: SPR.red, add: 1, a: 1 }); }
        if (s.aim && dist(s.x, s.y, s.aim.x, s.aim.y) < 10) { s.dead = true; if (t && t.hp > 0) damageIsland(t, s.dmg, s.x, s.y); explode(s.x, s.y, 0.75, { water: false }); }
        if (s.x < -200 || s.x > W + 200 || s.y < -200 || s.y > H + 200) s.dead = true;
      } else if (s.k === 'torp') {
        s.x += Math.cos(s.a) * s.v * dt; s.y += Math.sin(s.a) * s.v * dt;
        if (Math.random() < dt * 30) part({ x: s.x - Math.cos(s.a) * 6, y: s.y - Math.sin(s.a) * 6, z: 0, vx: rand(-4, 4), vy: rand(-4, 4), life: 1.4, s: rand(2, 4), gs: 3, spr: SPR.foam, a: 0.55 });
        for (const i of G.islands) if (i.owner === 'player' && i.hp > 0 && dist(s.x, s.y, i.x, i.y) < shoreR(i, Math.atan2(s.y - i.y, s.x - i.x)) + 2) {
          s.dead = true; damageIsland(i, s.dmg, s.x, s.y); explode(s.x, s.y, 1.1); break; }
        if (s.x < -100 || s.x > W + 100 || s.y < -100 || s.y > H + 100) s.dead = true;
      }
    }
  }
  function onLand(x, y) { for (const i of G.islands) if (dist(x, y, i.x, i.y) < shoreR(i, Math.atan2(y - i.y, x - i.x))) return true; return false; }

  function pickTarget(o, list, maxD) {
    let best = null, bd = maxD || 1e9;
    for (const e of list) { if (e.dead || !visible(e)) continue; const d = dist(o.x, o.y, e.x, e.y); if (d < bd) { bd = d; best = e; } }
    return best;
  }
  function updateDrones(dt) {
    const speed = 270 * (1 - G.env.storm * 0.2);
    const claimed = new Map();
    for (const d of G.drones) {
      d.life -= dt; d.blink += dt; d.retT -= dt; d.z = Math.min(40, d.z + dt * 50);
      if (d.life <= 0) { d.dead = true; explode(d.x, d.y, 0.35, { noDebris: true }); continue; }
      if (!d.tgt || d.tgt.dead || !visible(d.tgt) || d.retT <= 0) {
        d.retT = 0.6; let best = null, bs = 1e9;
        for (const e of G.enemies) { if (e.dead || !visible(e)) continue; const sc = dist(d.x, d.y, e.x, e.y) * (1 + (claimed.get(e) || 0) * 0.6) / (e.def.ram ? 1.4 : 1); if (sc < bs) { bs = sc; best = e; } }
        d.tgt = best;
      }
      if (d.tgt) claimed.set(d.tgt, (claimed.get(d.tgt) || 0) + 1);
      let gx, gy; if (d.tgt) { gx = d.tgt.x; gy = d.tgt.y; } else { const a = G.time * 1.2 + d.blink; gx = G.hq.x + Math.cos(a) * 120; gy = G.hq.y + Math.sin(a) * 120; }
      const ga = Math.atan2(gy - d.y, gx - d.x);
      d.a += clamp(angDiff(d.a, ga), -5 * dt, 5 * dt);
      d.v += (speed - d.v) * dt * 2;
      d.x += Math.cos(d.a) * d.v * dt; d.y += Math.sin(d.a) * d.v * dt;
      d.trail.push({ x: d.x, y: d.y - d.z }); if (d.trail.length > 10) d.trail.shift();
      if (d.tgt && dist(d.x, d.y, d.tgt.x, d.tgt.y) < d.tgt.def.len * 0.45 + 6) { d.dead = true; explode(d.x, d.y, 0.6); blastDamage(d.x, d.y, 45, 48 * M.mDmg); }
    }
  }
  function updateBoats(dt) {
    for (const b of G.boats) {
      b.life -= dt; b.cd -= dt; b.retT -= dt;
      if (b.life <= 0) { b.alpha -= dt; if (b.alpha <= 0) { b.dead = true; continue; } }
      if (!b.tgt || b.tgt.dead || !visible(b.tgt) || b.retT <= 0) { b.retT = 0.8; b.tgt = pickTarget(b, G.enemies); }
      let goal = b.a, d = 1e9;
      if (b.tgt) { const at = Math.atan2(b.tgt.y - b.y, b.tgt.x - b.x); d = dist(b.x, b.y, b.tgt.x, b.tgt.y); goal = d > 150 ? at : at + Math.PI / 2 * b.orbit * 0.9; }
      else { const at = Math.atan2(G.hq.y - b.y, G.hq.x - b.x); goal = dist(b.x, b.y, G.hq.x, G.hq.y) > 200 ? at : at + Math.PI / 2; }
      b.a += clamp(angDiff(b.a, goal), -3.4 * dt, 3.4 * dt);
      b.v += (200 - b.v) * dt * 1.5;
      b.x += Math.cos(b.a) * b.v * dt; b.y += Math.sin(b.a) * b.v * dt;
      b.x = clamp(b.x, -40, W + 40); b.y = clamp(b.y, -40, H + 40);
      avoidIslands(b, 12);
      pushTrail(b, dt);
      if (b.tgt && d < 200 && b.cd <= 0 && b.life > 0) {
        b.cd = 0.12; const sx = b.x + Math.cos(b.a) * 6, sy = b.y + Math.sin(b.a) * 6;
        G.shots.push({ k: 'bullet', x: sx, y: sy, tgt: b.tgt, v: 1300, dmg: 5 * M.tDmg, miss: Math.random() < 0.2 ? { x: rand(-16, 16), y: rand(-16, 16) } : null, col: '140,255,230', w: 1.4 });
        muzzle(sx, sy, Math.atan2(b.tgt.y - sy, b.tgt.x - sx), 0.5); SFX.mg();
      }
      for (const s of G.salvage) if (!s.dead && dist(b.x, b.y, s.x, s.y) < 40 * M.magnet) collect(s);
    }
  }
  function updateTide(dt) {
    const t = G.tide; if (!t) return;
    t.r += dt * 820;
    for (let i = 0; i < 40; i++) { const a = rand(0, TAU); const px = t.x + Math.cos(a) * t.r, py = t.y + Math.sin(a) * t.r;
      if (px > -50 && px < W + 50 && py > -50 && py < H + 50 && !onLand(px, py)) part({ x: px, y: py, z: 0, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, vz: rand(40, 120), grav: 260, life: rand(0.6, 1.1), s: rand(10, 22), gs: 16, spr: SPR.steam, a: 0.8, drag: 1.5 }); }
    for (const e of G.enemies) { if (e.dead || t.hit.has(e)) continue; const d = dist(t.x, t.y, e.x, e.y);
      if (d < t.r) { t.hit.add(e); const a = Math.atan2(e.y - t.y, e.x - t.x); e.kx += Math.cos(a) * 220; e.ky += Math.sin(a) * 220; e.stun = Math.max(e.stun, 1.8); e.revealT = 3;
        damageEnemy(e, 280 * G.hpMul); splash(e.x, e.y, 1.2); } }
    for (const s of G.shots) if (s.enemy && !s.dead && dist(t.x, t.y, s.x, s.y) < t.r) { s.dead = true; sparkle(s.x, s.y, '170,240,255', 6); }
    if (Math.random() < 0.3) ripple(t.x, t.y, 1.2);
    if (t.r > 2100) G.tide = null;
  }

  function updateParticles(dt) {
    let j = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      if (p.delay > 0) { p.delay -= dt; P[j++] = p; continue; }
      p.life -= dt; if (p.life <= 0) continue;
      if (p.drag) { const f = Math.max(0, 1 - p.drag * dt); p.vx *= f; p.vy *= f; if (p.vz && !p.grav) p.vz *= f; }
      p.x += (p.vx || 0) * dt; p.y += (p.vy || 0) * dt;
      if (p.vz !== undefined) { if (p.grav) p.vz -= p.grav * dt; p.z += p.vz * dt; }
      if (p.gs) p.s = Math.max(0.1, p.s + p.gs * dt);
      if (p.rot !== undefined) p.rot += p.vr * dt;
      if (p.k === 'chunk' && p.burn && Math.random() < 0.7) part({ x: p.x, y: p.y, z: p.z, life: 0.5, s: 5, gs: 10, spr: Math.random() < 0.5 ? SPR.fire : SPR.smoke, add: Math.random() < 0.5 ? 1 : 0, a: 0.6, fade: 1 });
      if (p.grav && p.z < 0) { if (p.splash && p.k === 'chunk') { splashSmall(p.x, p.y); } if (p.k === 'chunk' || p.spr === SPR.steam) { continue; } p.z = 0; p.vz = 0; }
      P[j++] = p;
    }
    P.length = j;
  }
  function splashSmall(x, y) { for (let i = 0; i < 3; i++) part({ x, y, z: 0, vx: rand(-15, 15), vy: rand(-15, 15), vz: rand(30, 70), grav: 250, life: 0.5, s: 4, gs: 6, spr: SPR.steam, a: 0.7 });
    part({ k: 'ring', x, y, life: 0.6, s: 2, gs: 20, col: '230,245,255', w: 1, a: 0.5 }); }

  function finish() {
    const win = G.result === 'victory';
    const hq = G.hq.hp / G.hq.maxHp;
    const outposts = G.islands.filter(i => i.start === 'player' && !i.hq).every(i => i.hp > 0);
    const stars = win ? 1 + (hq >= 0.5 ? 1 : 0) + (hq >= 0.8 && outposts ? 1 : 0) : 0;
    const integrity = win ? Math.round(hq * 2000) : 0;
    const final = G.score + integrity;
    const conquered = Object.keys(Save.data.stars).length;
    const salv = Math.round(G.salvageEarned * (1 + 0.1 * conquered) * (win ? 1 : 0.5));
    const d = Save.data, key = String(G.li);
    d.salvage += salv;
    if (win) { d.stars[key] = Math.max(d.stars[key] || 0, stars); d.unlocked = Math.max(d.unlocked, Math.min(LEVELS.length - 1, G.li + 1)); }
    const newBest = final > (d.best[key] || 0); if (newBest) d.best[key] = final;
    Save.save();
    G.state = 'result';
    if (window.UI) UI.onResult({ win, stars, score: G.score, integrity, final, salvage: salv, kills: G.kills, newBest, li: G.li, last: G.li === LEVELS.length - 1 });
  }

  /* ---------------- rendering ---------------- */
  function hullPath(c, L, Wd) {
    c.beginPath(); c.moveTo(L / 2, 0);
    c.quadraticCurveTo(L * 0.28, -Wd / 2, -L * 0.1, -Wd / 2); c.lineTo(-L / 2, -Wd * 0.42); c.lineTo(-L / 2, Wd * 0.42); c.lineTo(-L * 0.1, Wd / 2);
    c.quadraticCurveTo(L * 0.28, Wd / 2, L / 2, 0); c.closePath();
  }
  function turretGfx(c, x, y, r, a, col, barrel) {
    c.save(); c.translate(x, y); c.rotate(a);
    c.fillStyle = '#1a1d22'; c.fillRect(0, -1.2, barrel, 2.4);
    c.fillStyle = col; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.arc(-r * 0.3, -r * 0.3, r * 0.45, 0, TAU); c.fill();
    c.restore();
  }
  function drawShip(c, e, def, type, opt) {
    opt = opt || {}; const L = def.len, Wd = def.wid;
    c.save(); c.translate(e.x, e.y); c.rotate(e.a);
    const bob = 1 + Math.sin(G.time * 2 + e.x * 0.05) * 0.015; c.scale(bob, bob);
    if (opt.alpha !== undefined) c.globalAlpha = opt.alpha;
    if (type === 'sub') {
      c.fillStyle = 'rgba(0,10,20,0.35)'; c.beginPath(); c.ellipse(2, 3, L / 2, Wd / 2, 0, 0, TAU); c.fill();
      const g = c.createLinearGradient(0, -Wd / 2, 0, Wd / 2); g.addColorStop(0, '#4a525c'); g.addColorStop(1, '#171b20');
      c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, L / 2, Wd / 2, 0, 0, TAU); c.fill();
      c.fillStyle = '#2b3036'; c.beginPath(); c.ellipse(L * 0.08, 0, L * 0.1, Wd * 0.28, 0, 0, TAU); c.fill();
      c.fillStyle = '#ff3b30'; c.fillRect(L * 0.06, -0.8, 2, 1.6);
      c.restore(); return;
    }
    if (type === 'carrier') {
      c.fillStyle = 'rgba(0,10,20,0.35)'; roundRect(c, -L / 2 + 3, -Wd / 2 + 4, L, Wd, Wd * 0.4); c.fill();
      c.fillStyle = '#111316'; roundRect(c, -L / 2 - 2, -Wd / 2 - 2, L + 4, Wd + 4, Wd * 0.45); c.fill();
      const g = c.createLinearGradient(0, -Wd / 2, 0, Wd / 2); g.addColorStop(0, '#5d646c'); g.addColorStop(1, '#2a2f35');
      c.fillStyle = g; roundRect(c, -L / 2, -Wd / 2, L, Wd, Wd * 0.4); c.fill();
      c.fillStyle = '#3a3f45'; c.fillRect(-L * 0.15, -Wd * 0.32, L * 0.5, Wd * 0.64);
      c.strokeStyle = '#ffb02e'; c.lineWidth = 1; c.strokeRect(-L * 0.1, -Wd * 0.25, L * 0.4, Wd * 0.5);
      for (const s of [-1, 1]) { c.save(); c.translate(-L * 0.38, s * Wd * 0.22); c.rotate(G.time * 25);
        c.strokeStyle = 'rgba(200,200,200,0.5)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-6, 0); c.lineTo(6, 0); c.moveTo(0, -6); c.lineTo(0, 6); c.stroke(); c.restore();
        c.strokeStyle = '#1b1e22'; c.lineWidth = 1.5; c.beginPath(); c.arc(-L * 0.38, s * Wd * 0.22, 7, 0, TAU); c.stroke(); }
      if (Math.sin(G.time * 6) > 0) { c.fillStyle = '#ff3b30'; c.fillRect(L * 0.42, -1, 2, 2); }
      hitFlash(c, e, () => roundRect(c, -L / 2, -Wd / 2, L, Wd, Wd * 0.4)); c.restore(); return;
    }
    c.fillStyle = 'rgba(0,10,20,0.38)'; c.save(); c.translate(2.5, 3.5); hullPath(c, L * 1.02, Wd * 1.08); c.fill(); c.restore();
    const player = opt.player;
    const g = c.createLinearGradient(0, -Wd / 2, 0, Wd / 2);
    if (player) { g.addColorStop(0, '#f4f8fa'); g.addColorStop(1, '#8c9aa3'); } else if (def.boss) { g.addColorStop(0, '#4d4446'); g.addColorStop(1, '#181416'); }
    else { g.addColorStop(0, '#5a6068'); g.addColorStop(1, '#22262b'); }
    c.fillStyle = g; hullPath(c, L, Wd); c.fill();
    c.strokeStyle = player ? 'rgba(40,230,255,0.9)' : 'rgba(255,60,50,0.55)'; c.lineWidth = player ? 1.2 : 0.8; c.stroke();
    c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.moveTo(L / 2 - 2, 0); c.lineTo(-L / 2 + 2, 0); c.lineTo(-L / 2 + 2, Wd * 0.38); c.lineTo(-L * 0.1, Wd * 0.46); c.closePath(); c.fill();
    if (player) {
      c.fillStyle = '#0f2a35'; c.beginPath(); c.ellipse(-L * 0.02, 0, L * 0.14, Wd * 0.3, 0, 0, TAU); c.fill();
      c.fillStyle = 'rgba(120,230,255,0.6)'; c.beginPath(); c.ellipse(L * 0.04, -Wd * 0.08, L * 0.05, Wd * 0.1, 0, 0, TAU); c.fill();
      c.fillStyle = '#16d3f5'; c.fillRect(-L * 0.45, -Wd * 0.38, L * 0.25, 1.4); c.fillRect(-L * 0.45, Wd * 0.38 - 1.4, L * 0.25, 1.4);
    } else if (type === 'skiff') {
      c.fillStyle = '#1a1d21'; c.fillRect(-L * 0.15, -Wd * 0.28, L * 0.25, Wd * 0.56); c.fillStyle = '#ff3b30'; c.fillRect(L * 0.15, -0.7, L * 0.25, 1.4);
      c.fillStyle = '#ffae2b'; c.beginPath(); c.arc(L * 0.25, 0, 2, 0, TAU); c.fill();
    } else if (type === 'gunboat') {
      c.fillStyle = '#353a41'; c.fillRect(-L * 0.25, -Wd * 0.3, L * 0.3, Wd * 0.6); c.fillStyle = '#1b1f24'; c.fillRect(-L * 0.05, -Wd * 0.3, L * 0.06, Wd * 0.6);
      turretGfx(c, L * 0.22, 0, 3.6, e.ta || 0, '#6b727a', 9);
    } else if (type === 'corvette') {
      c.fillStyle = '#3a4047'; c.fillRect(-L * 0.2, -Wd * 0.32, L * 0.32, Wd * 0.64);
      c.fillStyle = '#2a2e34'; for (let i = 0; i < 4; i++) c.fillRect(-L * 0.42 + i * 5, -Wd * 0.3, 3.5, Wd * 0.6);
      c.fillStyle = '#c9ced3'; c.beginPath(); c.arc(-L * 0.04, 0, 2.6, 0, TAU); c.fill();
      c.save(); c.translate(-L * 0.04, 0); c.rotate(G.time * 3); c.fillStyle = '#9aa1a8'; c.fillRect(-5, -0.8, 10, 1.6); c.restore();
      turretGfx(c, L * 0.27, 0, 3.4, e.ta || 0, '#6b727a', 8);
    } else if (type === 'frigate' || type === 'boss') {
      const big = type === 'boss';
      c.fillStyle = big ? '#2d2729' : '#3a4047'; c.fillRect(-L * 0.18, -Wd * 0.3, L * 0.3, Wd * 0.6);
      c.fillStyle = big ? '#3c3335' : '#4a5158'; c.fillRect(-L * 0.12, -Wd * 0.2, L * 0.16, Wd * 0.4);
      c.save(); c.translate(-L * 0.03, 0); c.rotate(G.time * 2.4); c.fillStyle = '#b8bfc5'; c.fillRect(-Wd * 0.35, -1, Wd * 0.7, 2); c.restore();
      c.strokeStyle = 'rgba(255,200,60,0.6)'; c.lineWidth = 1; c.beginPath(); c.arc(-L * 0.38, 0, Wd * 0.28, 0, TAU); c.stroke();
      const tur = big ? [0.36, 0.26, 0.16, -0.26, 0.42] : [0.3, 0.2, -0.28];
      tur.forEach((p, i) => turretGfx(c, L * p, big && i === 4 ? 0 : 0, big ? 5.5 : 4, (e.ta || 0) + (i % 2 ? 0.05 : -0.05), big ? '#5c5153' : '#6b727a', big ? 16 : 11));
      if (big) { for (let i = 0; i < 6; i++) { const on = Math.sin(G.time * 4 + i) > 0.3; c.fillStyle = on ? '#ff2d2d' : '#5a1010';
        c.fillRect(-L * 0.45 + i * L * 0.17, -Wd * 0.47, 2.5, 2); c.fillRect(-L * 0.45 + i * L * 0.17, Wd * 0.47 - 2, 2.5, 2); } }
    }
    hitFlash(c, e, () => hullPath(c, L, Wd));
    c.restore();
  }
  function hitFlash(c, e, path) { if (e.hit > 0 || e.stun > 0) { c.globalCompositeOperation = 'lighter'; c.fillStyle = e.stun > 0 && !(e.hit > 0) ? `rgba(90,180,255,${0.25 + 0.2 * Math.sin(G.time * 30)})` : 'rgba(255,255,255,0.55)'; path(); c.fill(); c.globalCompositeOperation = 'source-over'; } }
  function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

  function drawWake(c, o, width, strength) {
    const tr = o.trail; if (tr.length < 2) return;
    c.lineCap = 'round';
    for (let i = 1; i < tr.length; i++) {
      const p = tr[i], q = tr[i - 1], age = G.time - p.t, k = 1 - age / 1.8; if (k <= 0) continue;
      const sp = width * 0.5 + age * 26, nx = -Math.sin(p.a), ny = Math.cos(p.a), qx = -Math.sin(q.a), qy = Math.cos(q.a), sq = width * 0.5 + (G.time - q.t) * 26;
      c.strokeStyle = `rgba(235,248,255,${0.5 * k * strength})`; c.lineWidth = 1 + age * 2.2;
      c.beginPath(); c.moveTo(q.x + qx * sq, q.y + qy * sq); c.lineTo(p.x + nx * sp, p.y + ny * sp); c.moveTo(q.x - qx * sq, q.y - qy * sq); c.lineTo(p.x - nx * sp, p.y - ny * sp); c.stroke();
      if (i % 2 === 0) { c.globalAlpha = 0.35 * k * strength; const s = width * (1.2 + age * 2); c.drawImage(SPR.foam, p.x - s / 2, p.y - s / 2, s, s); c.globalAlpha = 1; }
    }
  }

  function drawParticles(c, add) {
    c.globalCompositeOperation = add ? 'lighter' : 'source-over';
    for (const p of P) {
      if ((p.add ? 1 : 0) !== (add ? 1 : 0) || p.delay > 0) continue;
      const f = p.life / p.max; const z = p.z || 0;
      if (p.k === 'spark') {
        c.strokeStyle = `rgba(${p.col},${f})`; c.lineWidth = p.s; c.beginPath(); c.moveTo(p.x, p.y - z); c.lineTo(p.x - (p.vx || 0) * 0.03, p.y - z - (p.vy || 0) * 0.03 + (p.vz || 0) * 0.03); c.stroke();
      } else if (p.k === 'ring') {
        c.strokeStyle = `rgba(${p.col},${p.a * f})`; c.lineWidth = p.w * (0.4 + f); c.beginPath(); c.arc(p.x, p.y, p.s, 0, TAU); c.stroke();
      } else if (p.k === 'chunk') {
        c.save(); c.translate(p.x, p.y - z); c.rotate(p.rot); c.fillStyle = '#1d1f22'; c.fillRect(-p.s, -p.s * 0.6, p.s * 2, p.s * 1.2); c.restore();
        c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(p.x - p.s * 0.6, p.y - p.s * 0.4, p.s * 1.2, p.s * 0.8);
      } else if (p.k === 'bolt') {
        c.strokeStyle = `rgba(${p.col},${f})`; c.lineWidth = 1.5; c.beginPath(); let x = p.x, y = p.y; c.moveTo(x, y);
        for (let i = 1; i <= 6; i++) { const r = p.r * i / 6; x = p.x + Math.cos(p.a) * r + rand(-10, 10); y = p.y + Math.sin(p.a) * r + rand(-10, 10); c.lineTo(x, y); } c.stroke();
      } else if (p.spr) {
        let a = p.a === undefined ? 1 : p.a;
        a *= p.fade ? Math.min(1, (1 - f) * 6) * f : f;
        if (a <= 0.004) continue;
        c.globalAlpha = a; const s = p.s; c.drawImage(p.spr, p.x - s / 2, p.y - z - s / 2, s, s);
      }
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }

  function render(dt) {
    const sh = G.shakeA || 0, shx = rand(-sh, sh), shy = rand(-sh, sh);
    const playing = G.state === 'play' || G.state === 'paused' || G.state === 'result';
    // ocean
    G.menuT += dt;
    if (ocean.ok) {
      const q = view.q;
      if (playing) {
        const ls = lights.slice(-8).map(l => ({ x: l.x, y: l.y, r: l.r, i: l.i }));
        ocean.render({ time: G.time + 10, offX: (view.ox + shx) * q, offY: (view.oy + shy) * q, scale: view.s * q, islands: G.islands, lights: ls, ripples: ripples.slice(-8),
          storm: G.env.storm, night: G.env.night, dusk: G.env.dusk });
      } else {
        ocean.render({ time: G.menuT + 10, offX: (-G.menuT * 12) * q, offY: (-G.menuT * 5) * q, scale: Math.max(view.cw / W, view.ch / H) * 1.4 * q, islands: [], lights: [], ripples: [], storm: 0.15, night: 0.35, dusk: 0.6 });
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    if (!playing) return;
    const k = view.dpr * view.s;
    ctx.setTransform(k, 0, 0, k, (view.ox + shx) * view.dpr, (view.oy + shy) * view.dpr);
    const c = ctx;
    // wrecks (sinking)
    for (const w of G.wrecks) {
      const f = w.t / w.dur;
      c.globalAlpha = 0.35 * (1 - f); const os = w.def.len * (1.2 + f * 1.5); c.drawImage(SPR.smoke, w.x - os / 2, w.y - os / 2, os, os); c.globalAlpha = 1;
      drawShip(c, { x: w.x, y: w.y, a: w.a + w.tilt * f * 0.4, ta: 0 }, w.def, w.type, { alpha: Math.max(0, 0.85 - f) });
      c.fillStyle = `rgba(0,25,45,${f * 0.7})`; c.beginPath(); c.ellipse(w.x, w.y, w.def.len * 0.55, w.def.wid * 0.7, w.a, 0, TAU); c.fill();
    }
    // wakes
    for (const e of G.enemies) { if (e.def.stealth && !visible(e)) { if (e.trail.length) drawWake(c, e, 2, 0.25); } else drawWake(c, e, e.def.wid * 0.8, e.type === 'sub' ? 0.5 : 1); }
    for (const b of G.boats) drawWake(c, b, 6, 1.3 * b.alpha);
    // torpedoes (under water)
    for (const s of G.shots) if (s.k === 'torp') { c.save(); c.translate(s.x, s.y); c.rotate(s.a); c.fillStyle = 'rgba(10,20,30,0.6)'; c.fillRect(-7, -1.5, 14, 3);
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.5 + 0.5 * Math.sin(G.time * 20); c.drawImage(SPR.red, 3, -4, 8, 8); c.restore(); c.globalAlpha = 1; }
    // islands
    for (const isl of G.islands) drawIsland(c, isl);
    // salvage
    for (const s of G.salvage) {
      const bob = Math.sin(s.ph) * 1.5, fade = s.life < 4 ? s.life / 4 : 1;
      c.globalAlpha = fade; c.globalCompositeOperation = 'lighter'; const gs = 26 + Math.sin(s.ph * 2) * 4; c.drawImage(SPR.blue, s.x - gs / 2, s.y - gs / 2, gs, gs); c.globalCompositeOperation = 'source-over';
      c.save(); c.translate(s.x, s.y + bob); c.rotate(s.ph * 0.2); c.fillStyle = '#c98f2a'; c.fillRect(-5, -4, 10, 8); c.fillStyle = '#7ff3ff'; c.fillRect(-5, -1, 10, 2); c.strokeStyle = '#3a2a10'; c.lineWidth = 0.8; c.strokeRect(-5, -4, 10, 8); c.restore();
      c.globalAlpha = 1;
    }
    // ships
    for (const e of G.enemies) {
      if (e.def.stealth && !visible(e)) { c.globalAlpha = 0.3; c.fillStyle = '#cfe8ff'; c.fillRect(e.x - 1, e.y - 1, 2, 2); c.globalAlpha = 1; continue; }
      drawShip(c, e, e.def, e.type, { alpha: e.def.stealth ? 0.8 : 1 });
      if (e.hp < e.maxHp) { const bw = Math.max(20, e.def.len * 0.7), y = e.y - e.def.wid - 8; c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(e.x - bw / 2, y, bw, 3);
        c.fillStyle = e.def.boss ? '#ff4d3d' : '#ff7a59'; c.fillRect(e.x - bw / 2, y, bw * Math.max(0, e.hp / e.maxHp), 3); }
    }
    for (const b of G.boats) drawShip(c, b, { len: 24, wid: 8 }, 'player', { player: true, alpha: Math.max(0, b.alpha) });
    // normal particles (smoke, foam, debris)
    drawParticles(c, false);
    // night tint before additive effects
    if (G.env.night > 0) { c.fillStyle = `rgba(2,6,22,${G.env.night * 0.32})`; c.fillRect(-200, -200, W + 400, H + 400); }
    // air: shells, missiles, drones
    for (const s of G.shots) {
      if (s.k === 'shell') { c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.arc(s.x, s.y, 2, 0, TAU); c.fill();
        c.globalCompositeOperation = 'lighter'; c.drawImage(SPR.fire, s.x - 7, s.y - s.z - 7, 14, 14); c.globalCompositeOperation = 'source-over'; c.fillStyle = '#ffe2a8'; c.beginPath(); c.arc(s.x, s.y - s.z, 1.8, 0, TAU); c.fill(); }
      else if (s.k === 'pmissile' || s.k === 'pemp') {
        c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(s.x, s.y, 5, 2, 0, 0, TAU); c.fill();
        const a = Math.atan2(s.y - s.z - s.ly, s.x - s.lx); c.save(); c.translate(s.x, s.y - s.z); c.rotate(a);
        c.globalCompositeOperation = 'lighter'; c.drawImage(s.k === 'pemp' ? SPR.blue : SPR.fire, -22, -8, 16, 16); c.globalCompositeOperation = 'source-over';
        c.fillStyle = '#eef3f5'; c.fillRect(-7, -1.6, 12, 3.2); c.fillStyle = s.k === 'pemp' ? '#5cc8ff' : '#ff5a3c'; c.fillRect(4, -1.6, 3, 3.2); c.fillStyle = '#9aa3a8'; c.fillRect(-7, -3, 3, 6); c.restore();
      } else if (s.k === 'emissile') {
        c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.arc(s.x, s.y, 2, 0, TAU); c.fill();
        c.save(); c.translate(s.x, s.y - s.z); c.rotate(s.a); c.fillStyle = '#3a3f45'; c.fillRect(-6, -1.5, 11, 3); c.fillStyle = '#ff3b30'; c.fillRect(4, -1.5, 2, 3); c.restore();
      } else if (s.k === 'edrone') {
        c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.arc(s.x + 4, s.y + 6, 4, 0, TAU); c.fill();
        c.save(); c.translate(s.x, s.y - s.z); c.rotate(s.a); c.fillStyle = '#2a2e33'; c.beginPath(); c.moveTo(7, 0); c.lineTo(-5, -6); c.lineTo(-3, 0); c.lineTo(-5, 6); c.closePath(); c.fill();
        c.strokeStyle = '#ff5544'; c.lineWidth = 0.8; c.stroke(); c.restore();
        if (Math.sin(s.blink * 12) > 0) { c.globalCompositeOperation = 'lighter'; c.drawImage(SPR.red, s.x - 6, s.y - s.z - 6, 12, 12); c.globalCompositeOperation = 'source-over'; }
      }
    }
    for (const d of G.drones) {
      c.fillStyle = 'rgba(0,0,0,0.28)'; c.beginPath(); c.arc(d.x + d.z * 0.2, d.y + d.z * 0.25, 5, 0, TAU); c.fill();
      c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(120,230,255,0.25)'; c.lineWidth = 2; c.beginPath();
      d.trail.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.stroke(); c.globalCompositeOperation = 'source-over';
      c.save(); c.translate(d.x, d.y - d.z); c.rotate(d.a);
      c.strokeStyle = '#d9e2e6'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-5, -5); c.lineTo(5, 5); c.moveTo(-5, 5); c.lineTo(5, -5); c.stroke();
      c.fillStyle = 'rgba(220,240,255,0.28)'; for (const [rx, ry] of [[-5, -5], [5, 5], [-5, 5], [5, -5]]) { c.beginPath(); c.arc(rx, ry, 3.4, 0, TAU); c.fill(); }
      c.fillStyle = '#20343c'; c.fillRect(-3, -2, 6, 4); c.restore();
      if (Math.sin(d.blink * 10) > 0.4) { c.globalCompositeOperation = 'lighter'; c.drawImage(SPR.green, d.x - 6, d.y - d.z - 6, 12, 12); c.globalCompositeOperation = 'source-over'; }
    }
    // bullets / tracers
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    for (const s of G.shots) if (s.k === 'bullet' && s.lx !== undefined) { c.strokeStyle = `rgba(${s.col},0.95)`; c.lineWidth = s.w; c.beginPath(); c.moveTo(s.lx - (s.x - s.lx) * 1.5, s.ly - (s.y - s.ly) * 1.5); c.lineTo(s.x, s.y); c.stroke(); }
    c.globalCompositeOperation = 'source-over';
    drawParticles(c, true);
    // tidebreak wave
    if (G.tide) { const t = G.tide, f = Math.max(0, 1 - t.r / 2100);
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = `rgba(140,240,255,${0.9 * f})`; c.lineWidth = 16 * f + 4; c.beginPath(); c.arc(t.x, t.y, t.r, 0, TAU); c.stroke();
      c.strokeStyle = `rgba(255,255,255,${0.6 * f})`; c.lineWidth = 4; c.beginPath(); c.arc(t.x, t.y, t.r - 10, 0, TAU); c.stroke();
      c.strokeStyle = `rgba(80,200,255,${0.35 * f})`; c.lineWidth = 40 * f; c.beginPath(); c.arc(t.x, t.y, Math.max(1, t.r - 40), 0, TAU); c.stroke();
      c.globalCompositeOperation = 'source-over'; }
    // sonar sweep
    if (G.sonarT > 0) { const a = G.time * 3; c.globalCompositeOperation = 'lighter'; c.fillStyle = `rgba(90,255,170,${0.05 * Math.min(1, G.sonarT)})`;
      c.beginPath(); c.moveTo(G.hq.x, G.hq.y); c.arc(G.hq.x, G.hq.y, 1200, a, a + 0.5); c.closePath(); c.fill();
      for (const e of G.enemies) if (e.def.stealth && !e.dead) { c.strokeStyle = `rgba(90,255,170,${0.5 + 0.4 * Math.sin(G.time * 8)})`; c.lineWidth = 1.5; c.beginPath(); c.arc(e.x, e.y, e.def.len * 0.7, 0, TAU); c.stroke(); }
      c.globalCompositeOperation = 'source-over'; }
    // reticles
    for (const r of G.reticles) { const f = r.t / 0.9, rad = (r.big ? 150 : 95) * (1.4 - f * 0.4);
      c.strokeStyle = `rgba(${r.col},${1 - f})`; c.lineWidth = 2; c.beginPath(); c.arc(r.x, r.y, rad, 0, TAU); c.stroke();
      c.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + f; c.moveTo(r.x + Math.cos(a) * rad * 0.6, r.y + Math.sin(a) * rad * 0.6); c.lineTo(r.x + Math.cos(a) * rad * 1.1, r.y + Math.sin(a) * rad * 1.1); } c.stroke(); }
    // floating texts
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const t of G.texts) { const f = t.life / t.max; c.globalAlpha = Math.min(1, f * 2); c.font = `800 ${t.size * (1 + (1 - f) * 0.15)}px system-ui, sans-serif`;
      c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillText(t.s, t.x + 1.5, t.y + 1.5); c.fillStyle = t.color; c.fillText(t.s, t.x, t.y); }
    c.globalAlpha = 1;
    // screen-space overlays
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    if (G.env.storm > 0) { const n = Math.round(G.rain.length * G.env.storm); ctx.strokeStyle = 'rgba(200,215,235,0.28)'; ctx.lineWidth = 1; ctx.beginPath();
      for (let i = 0; i < n; i++) { const r = G.rain[i]; r.y += r.v * dt * 1.6; r.x += r.v * dt * 0.35; if (r.y > 1) { r.y -= 1; r.x = Math.random(); } if (r.x > 1) r.x -= 1;
        const x = r.x * view.cw, y = r.y * view.ch; ctx.moveTo(x, y); ctx.lineTo(x - 5, y - 18); } ctx.stroke();
      ctx.fillStyle = `rgba(60,70,85,${G.env.storm * 0.12})`; ctx.fillRect(0, 0, view.cw, view.ch); }
    if (vignette) ctx.drawImage(vignette, 0, 0, view.cw, view.ch);
    if (G.flash > 0) { ctx.fillStyle = `rgba(${G.flashCol},${Math.min(0.6, G.flash)})`; ctx.fillRect(0, 0, view.cw, view.ch); }
    if (G.hq && G.hq.hp > 0 && G.hq.hp < G.hq.maxHp * 0.3) { ctx.strokeStyle = `rgba(255,40,40,${0.25 + 0.2 * Math.sin(G.time * 6)})`; ctx.lineWidth = 14; ctx.strokeRect(0, 0, view.cw, view.ch); }
  }

  function drawIsland(c, isl) {
    const s = isl.spr.size; c.drawImage(isl.spr.c, isl.x - s / 2, isl.y - s / 2, s, s);
    if (isl.hp <= 0) { c.fillStyle = 'rgba(20,14,10,0.55)'; c.beginPath(); c.arc(isl.x, isl.y, isl.r * 0.6, 0, TAU); c.fill(); return; }
    const enemy = isl.owner === 'enemy';
    if (isl.hq) { // radar dish
      c.save(); c.translate(isl.x - isl.r * 0.25, isl.y - isl.r * 0.52); c.rotate(isl.radar); c.fillStyle = '#d7dde0'; c.fillRect(-7, -1.5, 14, 3); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 2, 0, TAU); c.fill(); c.restore();
    }
    // flag / beacon
    const bx = isl.x + isl.r * 0.3, by = isl.y + isl.r * 0.28;
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.6 + 0.4 * Math.sin(G.time * 3 + isl.idx); c.drawImage(enemy ? SPR.red : SPR.blue, bx - 8, by - 8, 16, 16); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    // turret
    const tr = isl.hq ? 10 : 8, rec = isl.recoil * 3;
    c.save(); c.translate(isl.x, isl.y); c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.arc(2, 3, tr + 2, 0, TAU); c.fill();
    c.rotate(isl.ta);
    c.fillStyle = '#1b1e22'; c.fillRect(2 - rec, -4.2, tr * 1.9, 2.6); c.fillRect(2 - rec, 1.6, tr * 1.9, 2.6);
    const g = c.createRadialGradient(-3, -3, 1, 0, 0, tr); g.addColorStop(0, enemy ? '#9a7f7a' : '#e9eef0'); g.addColorStop(1, enemy ? '#3e2c2a' : '#5e6a70');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, tr, 0, TAU); c.fill();
    c.fillStyle = enemy ? '#ff4433' : '#28e0ff'; c.fillRect(-tr * 0.5, -1, tr * 0.5, 2);
    c.restore();
    if (isl.flash > 0) { c.globalCompositeOperation = 'lighter'; c.fillStyle = `rgba(255,120,80,${isl.flash * 2})`; c.beginPath(); c.arc(isl.x, isl.y, isl.r * 0.9, 0, TAU); c.fill(); c.globalCompositeOperation = 'source-over'; }
    // hp ring
    const f = isl.hp / isl.maxHp, rr = isl.r + 9;
    c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.arc(isl.x, isl.y, rr, -Math.PI / 2, Math.PI * 1.5); c.stroke();
    c.strokeStyle = enemy ? '#ff5544' : f > 0.5 ? '#38e8ff' : f > 0.25 ? '#ffc23d' : '#ff4d3d';
    c.beginPath(); c.arc(isl.x, isl.y, rr, -Math.PI / 2, -Math.PI / 2 + TAU * f); c.stroke();
  }

  /* ---------------- loop ---------------- */
  let lastT = 0;
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - (lastT || now)) / 1000)); lastT = now;
    try { if (G.state === 'play') update(dt); render(G.state === 'play' ? dt : 0.016); }
    catch (err) { console.error(err); }
    requestAnimationFrame(frame);
  }
  function boot() { resize(); window.addEventListener('resize', resize); requestAnimationFrame(frame); }

  function pause(v) { if (v && G.state === 'play') G.state = 'paused'; else if (!v && G.state === 'paused') { G.state = 'play'; lastT = 0; } }
  function toMenu() { G.state = 'menu'; }

  return { G, Save, view, boot, resize, startLevel, update, render, tap, useWeapon, useUltimate, pause, toMenu, upLvl, upCost, canUse, ocean, _P: P };
})();
