/* Headless smoke test: loads the real game scripts with a stubbed DOM/Canvas,
 * then lets a simple bot play every sector and reports outcomes + any runtime errors.
 * Run: node tools/smoke-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');

function stub(name) {
  const store = {};
  const fn = function () { return stub(name + '()'); };
  return new Proxy(fn, {
    get(t, k) {
      if (k in store) return store[k];
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === 'then') return undefined;
      if (k === 'length') return 0;
      if (k === 'classList') return { toggle() {}, add() {}, remove() {}, contains() { return false; } };
      if (k === 'style') return store.style || (store.style = { setProperty() {} });
      if (k === 'dataset') return store.dataset || (store.dataset = {});
      if (k === 'querySelectorAll') return () => [];
      if (k === 'getContext') return () => stub('ctx');
      if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (k === 'width' || k === 'height') return store[k] || 64;
      return stub(name + '.' + String(k));
    },
    set(t, k, v) { store[k] = v; return true; },
    apply() { return stub(name + '()'); },
    construct() { return stub('new ' + name); }
  });
}
const elements = {};
const document = {
  getElementById: id => elements[id] || (elements[id] = stub('#' + id)),
  createElement: () => stub('el'),
  querySelectorAll: () => [],
  addEventListener() {}, documentElement: stub('docEl'), hidden: false
};
const errors = [];
const ctx = vm.createContext({
  window: null, document, console: { log() {}, warn() {}, error: e => errors.push(String(e && e.stack || e)) },
  localStorage: { _d: {}, getItem(k) { return this._d[k] || null; }, setItem(k, v) { this._d[k] = v; }, removeItem(k) { delete this._d[k]; } },
  navigator: {}, performance: { now: () => Date.now() }, requestAnimationFrame() {}, setTimeout: () => 0, clearTimeout() {},
  Math, JSON, Object, Array, Set, Map, String, Number, Float32Array, parseInt, isNaN, Symbol, Date, Proxy, confirm: () => true,
  location: { protocol: 'file:' }, screen: {}, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 2
});
ctx.window = ctx;
ctx.addEventListener = () => {};
const dir = path.join(__dirname, '..', 'www', 'js');
for (const f of ['data.js', 'ocean.js', 'audio.js', 'game.js', 'main.js'])
  vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8') + (f === 'game.js' ? '\nthis.TB=TB;' : '') + (f === 'data.js' ? '\nthis.LEVELS=LEVELS;this.WEAPONS=WEAPONS;this.UPGRADES=UPGRADES;' : ''), ctx, { filename: f });

const { TB, LEVELS, WEAPONS } = ctx;
const dt = 1 / 30;
let report = [];
function play(li, skill) {
  TB.startLevel(li); const G = TB.G; let t = 0; let maxP = 0, maxE = 0, ults = 0;
  while (G.state === 'play' && t < 900) {
    // bot: aim missiles at densest visible enemy, deploy instant weapons when ready
    const vis = G.enemies.filter(e => !e.def.stealth || G.sonarT > 0 || e.revealT > 0);
    const target = vis.sort((a, b) => Math.hypot(a.x - G.hq.x, a.y - G.hq.y) - Math.hypot(b.x - G.hq.x, b.y - G.hq.y))[0]
      || G.islands.find(i => i.owner === 'enemy');
    if (Math.random() < skill) {
      for (const w of G.weapons) {
        if (!TB.canUse(w)) continue;
        if (WEAPONS[w].targeted) { if (target) TB.useWeapon(w, target.x + (target.v ? Math.cos(target.a) * target.v * 0.8 : 0), target.y + (target.v ? Math.sin(target.a) * target.v * 0.8 : 0)); }
        else if (w === 'sonar') { if (G.enemies.some(e => e.def.stealth)) TB.useWeapon(w); }
        else if (G.enemies.length) TB.useWeapon(w);
      }
      if (G.ult >= 100 && G.enemies.length > 3) { TB.useUltimate(); ults++; }
      for (const s of G.salvage) if (Math.random() < 0.02) TB.tap(s.x * TB.view.s + TB.view.ox, s.y * TB.view.s + TB.view.oy);
    }
    TB.update(dt);
    if (Math.floor(t * 30) % 5 === 0) TB.render(dt);
    maxP = Math.max(maxP, TB._P.length); maxE = Math.max(maxE, G.enemies.length);
    t += dt;
  }
  const hq = G.hq.hp / G.hq.maxHp;
  return { li, name: LEVELS[li].name, skill, result: G.result || 'timeout', t: Math.round(t), wave: G.wave + 1, score: G.score, kills: G.kills, hq: hq.toFixed(2), maxParticles: maxP, maxEnemies: maxE, ults, salvage: G.salvageEarned };
}
if (process.argv[2] === 'upgraded') { TB.Save.data.up = { turretDmg: 3, turretRate: 3, missileDmg: 3, droneCount: 2, powerRegen: 3, armor: 3, boats: 1, magnet: 2 }; for (const li of [7]) for (let k = 0; k < 4; k++) report.push(play(li, 0.9)); }
else for (let li = 0; li < LEVELS.length; li++) { report.push(play(li, 0.9)); }
// simulate a weaker player on a few levels (lower action rate)
if (process.argv[2] !== 'upgraded') for (const li of [0, 3, 7]) report.push(play(li, 0.04));
console.table(report);
console.log('save:', ctx.localStorage._d.tidebreak_save_v1);
console.log('errors:', errors.length); errors.slice(0, 5).forEach(e => console.log(e));
