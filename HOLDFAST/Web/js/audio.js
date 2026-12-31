/* HOLDFAST — tiny synthesized soundscape. No audio files, no network. */
(function () {
  'use strict';
  const HF = window.HF;
  const A = (HF.Audio = { ctx: null, master: null, enabled: true, engine: null, amb: null });

  A.setEnabled = function (on) {
    A.enabled = !!on;
    if (A.master && A.ctx) A.master.gain.setTargetAtTime(on ? 0.4 : 0, A.ctx.currentTime, 0.03);
    if (!on) { A.stopEngine(); A.stopAmbient(); }
  };

  A.unlock = function () {
    if (!A.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        A.ctx = new AC();
        A.master = A.ctx.createGain();
        A.master.gain.value = A.enabled ? 0.4 : 0;
        A.master.connect(A.ctx.destination);
      } catch (e) { A.ctx = null; return; }
    }
    if (A.ctx.state === 'suspended') A.ctx.resume().catch(() => {});
  };

  function now() { return A.ctx.currentTime; }
  function ready() {
    if (!A.enabled) return false;
    if (!A.ctx) A.unlock();
    if (!A.ctx) return false;
    if (A.ctx.state === 'suspended') A.ctx.resume().catch(() => {});
    return true;
  }

  function tone(type, f0, f1, dur, gain, delay) {
    if (!ready()) return;
    const t = now() + (delay || 0);
    const o = A.ctx.createOscillator();
    const g = A.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(A.master);
    o.start(t); o.stop(t + dur + 0.03);
  }

  let noiseBuf = null;
  function noiseBuffer() {
    if (noiseBuf) return noiseBuf;
    const len = A.ctx.sampleRate * 1.2;
    noiseBuf = A.ctx.createBuffer(1, len, A.ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }
  function noise(dur, gain, freq, q, delay, type) {
    if (!ready()) return;
    const t = now() + (delay || 0);
    const src = A.ctx.createBufferSource();
    src.buffer = noiseBuffer();
    const f = A.ctx.createBiquadFilter();
    f.type = type || 'lowpass';
    f.frequency.value = freq || 800;
    f.Q.value = q || 0.8;
    const g = A.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(A.master);
    src.start(t); src.stop(t + dur + 0.03);
  }

  A.play = function (name) {
    if (!A.enabled) return;
    switch (name) {
      case 'ui': tone('sine', 520, 430, 0.06, 0.09); break;
      case 'select': tone('triangle', 390, 520, 0.08, 0.08); break;
      case 'pickup': tone('sine', 520, 660, 0.09, 0.11); tone('sine', 660, 880, 0.12, 0.1, 0.07); break;
      case 'pickupBig': tone('sine', 440, 660, 0.1, 0.12); tone('sine', 660, 880, 0.12, 0.11, 0.08); tone('sine', 880, 1100, 0.16, 0.09, 0.16); break;
      case 'swing': noise(0.11, 0.16, 1800, 0.7, 0, 'bandpass'); break;
      case 'hit': noise(0.12, 0.34, 700, 0.8); tone('sine', 110, 55, 0.16, 0.3); break;
      case 'kill': noise(0.18, 0.28, 420, 0.9); tone('sawtooth', 150, 52, 0.28, 0.14); break;
      case 'shove': noise(0.16, 0.25, 300, 0.7); break;
      case 'shot': noise(0.24, 0.5, 1500, 0.6); tone('sine', 160, 42, 0.24, 0.4); noise(0.5, 0.12, 500, 0.6, 0.03); break;
      case 'hurt': tone('sawtooth', 150, 72, 0.24, 0.28); noise(0.12, 0.16, 500, 1); break;
      case 'bandage': noise(0.25, 0.1, 2500, 0.6, 0, 'highpass'); tone('sine', 420, 620, 0.2, 0.08, 0.08); break;
      case 'eat': noise(0.09, 0.12, 1100, 1.4, 0, 'bandpass'); noise(0.09, 0.12, 900, 1.4, 0.12, 'bandpass'); break;
      case 'fire': noise(0.35, 0.26, 900, 0.5); tone('sine', 200, 70, 0.3, 0.14); break;
      case 'search': tone('sine', 240, 290, 0.05, 0.05); break;
      case 'searchDone': tone('triangle', 500, 760, 0.1, 0.1); break;
      case 'step': noise(0.045, 0.035, 280, 0.9); break;
      case 'growl': tone('sawtooth', 92, 60, 0.36, 0.07); noise(0.22, 0.07, 240, 1.2); break;
      case 'crash': noise(0.38, 0.46, 500, 0.6); tone('square', 80, 36, 0.32, 0.25); break;
      case 'horn': tone('sawtooth', 392, 392, 0.46, 0.14); tone('square', 494, 494, 0.46, 0.06); break;
      case 'complete': tone('triangle', 392, 440, 0.14, 0.12); tone('triangle', 494, 587, 0.16, 0.12, 0.13); tone('triangle', 587, 784, 0.32, 0.12, 0.27); break;
      case 'death': tone('sawtooth', 220, 100, 0.6, 0.16); tone('sawtooth', 165, 62, 0.9, 0.16, 0.35); noise(1.2, 0.1, 200, 0.7, 0.2); break;
      case 'click': tone('square', 170, 130, 0.04, 0.07); break;
      default: break;
    }
  };

  /* continuous engine */
  A.startEngine = function () {
    if (!ready() || A.engine) return;
    try {
      const o = A.ctx.createOscillator();
      const o2 = A.ctx.createOscillator();
      const f = A.ctx.createBiquadFilter();
      const g = A.ctx.createGain();
      o.type = 'sawtooth'; o2.type = 'triangle';
      o.frequency.value = 58; o2.frequency.value = 116;
      f.type = 'lowpass'; f.frequency.value = 260;
      g.gain.value = 0.0001;
      o.connect(f); o2.connect(f); f.connect(g); g.connect(A.master);
      o.start(); o2.start();
      g.gain.setTargetAtTime(0.12, now(), 0.3);
      A.engine = { o, o2, f, g };
    } catch (e) { A.engine = null; }
  };
  A.updateEngine = function (speedMph, rough) {
    if (!A.engine) return;
    const t = now();
    const base = 48 + speedMph * 1.35;
    A.engine.o.frequency.setTargetAtTime(base, t, 0.08);
    A.engine.o2.frequency.setTargetAtTime(base * 2.01, t, 0.08);
    A.engine.f.frequency.setTargetAtTime(220 + speedMph * 8 + (rough ? 120 : 0), t, 0.1);
  };
  A.stopEngine = function () {
    if (!A.engine || !A.ctx) { A.engine = null; return; }
    const e = A.engine; A.engine = null;
    try {
      e.g.gain.setTargetAtTime(0.0001, now(), 0.08);
      setTimeout(() => { try { e.o.stop(); e.o2.stop(); } catch (err) {} }, 420);
    } catch (err) {}
  };

  /* weather bed */
  A.startAmbient = function (kind) {
    if (!ready() || A.amb) return;
    try {
      const src = A.ctx.createBufferSource();
      src.buffer = noiseBuffer(); src.loop = true;
      const f = A.ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = kind === 'rain' ? 1500 : 520;
      const g = A.ctx.createGain(); g.gain.value = 0.0001;
      src.connect(f); f.connect(g); g.connect(A.master); src.start();
      g.gain.setTargetAtTime(kind === 'none' ? 0.0001 : 0.035, now(), 0.6);
      A.amb = { src, g, kind };
    } catch (e) { A.amb = null; }
  };
  A.stopAmbient = function () {
    if (!A.amb || !A.ctx) { A.amb = null; return; }
    const a = A.amb; A.amb = null;
    try {
      a.g.gain.setTargetAtTime(0.0001, now(), 0.2);
      setTimeout(() => { try { a.src.stop(); } catch (err) {} }, 700);
    } catch (err) {}
  };

  A.sfx = A.play;
})();
