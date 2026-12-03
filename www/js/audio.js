/* TIDEBREAK — procedural audio. Every sound is synthesized live with WebAudio:
 * no asset files, tiny download, and each explosion sounds slightly different. */
'use strict';

const SFX = (function () {
  let ctx = null, master = null, noiseBuf = null, enabled = true, ambient = null;
  const last = {};
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
      master = ctx.createGain(); master.gain.value = enabled ? 0.8 : 0;
      master.connect(comp); comp.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      startAmbient();
    } catch (e) { ctx = null; }
  }
  const thr = (k, ms) => { const n = performance.now(); if (last[k] && n - last[k] < ms) return true; last[k] = n; return false; };
  function env(g, t, a, peak, dur) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); }
  function noise(dur, type, f0, f1, peak, q, delay) {
    if (!ctx) return; const t = ctx.currentTime + (delay || 0);
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain(); env(g, t, 0.005, peak, dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  function tone(type, f0, f1, dur, peak, delay) {
    if (!ctx) return; const t = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain(); env(g, t, 0.004, peak, dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function startAmbient() {
    if (!ctx || ambient) return;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380;
    const g = ctx.createGain(); g.gain.value = 0.05;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.12; const lg = ctx.createGain(); lg.gain.value = 0.03;
    lfo.connect(lg); lg.connect(g.gain); lfo.start();
    s.connect(f); f.connect(g); g.connect(master); s.start(); ambient = { g, f };
  }
  return {
    init,
    get enabled() { return enabled; },
    set enabled(v) { enabled = v; if (master) master.gain.value = v ? 0.8 : 0; },
    storm(v) { if (ambient) { ambient.f.frequency.value = 380 + v * 500; ambient.g.gain.value = 0.05 + v * 0.07; } },
    boom(s) { if (thr('boom', 45)) return; s = Math.min(2.2, s || 1);
      tone('sine', 110 / Math.sqrt(s), 28, 0.5 + s * 0.4, 0.55 * Math.min(1, s), 0);
      noise(0.6 + s * 0.6, 'lowpass', 1800, 90, 0.5 * Math.min(1.2, s), 0.7);
      noise(0.12, 'highpass', 3000, 1200, 0.2, 0.7); },
    gun() { if (thr('gun', 55)) return; noise(0.05, 'highpass', 2600, 900, 0.12, 0.8); tone('square', 180, 60, 0.04, 0.04); },
    mg() { if (thr('mg', 70)) return; noise(0.035, 'bandpass', 2200, 1400, 0.09, 2); },
    cannon() { if (thr('cannon', 120)) return; noise(0.25, 'lowpass', 900, 120, 0.22, 1); },
    launch() { if (thr('launch', 60)) return; noise(0.9, 'bandpass', 300, 2600, 0.25, 1.4); noise(0.3, 'lowpass', 600, 100, 0.25, 1); },
    splash() { if (thr('splash', 80)) return; noise(0.35, 'bandpass', 1400, 400, 0.12, 1); },
    ping() { tone('sine', 1500, 1350, 1.4, 0.25); tone('sine', 1500, 1350, 1.0, 0.08, 0.45); tone('sine', 1500, 1350, 0.8, 0.03, 0.9); },
    zap() { tone('sawtooth', 1600, 90, 0.7, 0.15); noise(0.8, 'highpass', 4000, 800, 0.15, 1); },
    coin() { if (thr('coin', 50)) return; tone('triangle', 1250, 1900, 0.12, 0.12); },
    click() { tone('sine', 900, 1300, 0.06, 0.08); },
    deny() { tone('square', 220, 160, 0.15, 0.06); },
    alarm() { tone('square', 620, 600, 0.18, 0.05); tone('square', 460, 450, 0.18, 0.05, 0.2); },
    drone() { if (thr('drone', 200)) return; tone('sawtooth', 240, 520, 0.4, 0.05); },
    thunder() { noise(2.8, 'lowpass', 700, 60, 0.5, 0.6, 0.15); },
    tide() { tone('sine', 70, 25, 2.5, 0.7); noise(2.6, 'lowpass', 2500, 120, 0.5, 0.7); tone('triangle', 400, 1600, 1.2, 0.08); },
    capture() { [523, 659, 784, 1046].forEach((f, i) => tone('triangle', f, f, 0.35, 0.12, i * 0.09)); },
    win() { [392, 523, 659, 784, 1046].forEach((f, i) => tone('triangle', f, f, 0.5, 0.12, i * 0.12)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone('sawtooth', f, f * 0.97, 0.5, 0.06, i * 0.22)); }
  };
})();
