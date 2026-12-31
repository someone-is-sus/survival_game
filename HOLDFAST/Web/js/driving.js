/* HOLDFAST — the road. A pseudo-3D driving scene with hazards, fuel and truck damage. */
(function () {
  'use strict';
  const HF = window.HF;
  const D = (HF.Driving = {
    active: false, raf: 0, d: null, canvas: null, ctx: null, dpr: 1, engineSilenced: false,
    keys: {}, input: { left: false, right: false, gas: false, brake: false },
    bound: false, lastHud: 0, lastEngine: 0, arrived: false
  });
  const LANES = [-0.62, 0, 0.62];

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function rr(c, x, y, w, h, r) {
    const q = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(x + q, y); c.lineTo(x + w - q, y); c.quadraticCurveTo(x + w, y, x + w, y + q);
    c.lineTo(x + w, y + h - q); c.quadraticCurveTo(x + w, y + h, x + w - q, y + h);
    c.lineTo(x + q, y + h); c.quadraticCurveTo(x, y + h, x, y + h - q);
    c.lineTo(x, y + q); c.quadraticCurveTo(x, y, x + q, y); c.closePath();
  }
  function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function curveAt(z) { return Math.sin(z * 1.9) * 0.62 + Math.sin(z * 4.3 + 1.2) * 0.38; }

  D.init = function () {
    D.canvas = document.getElementById('driveCanvas');
    D.ctx = D.canvas.getContext('2d');
    if (D.bound) return;
    D.bound = true;
    const hold = (id, key, onDown) => {
      const el = document.getElementById(id);
      if (!el) return;
      const down = (ev) => { ev.preventDefault(); if (!D.active) return; try { el.setPointerCapture(ev.pointerId); } catch (e) {} D.input[key] = true; el.classList.add('held'); if (onDown) onDown(); };
      const up = (ev) => { if (ev) ev.preventDefault(); D.input[key] = false; el.classList.remove('held'); };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', up);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    };
    hold('driveLeft', 'left'); hold('driveRight', 'right'); hold('driveGas', 'gas'); hold('driveBrake', 'brake');
    const horn = document.getElementById('driveHorn');
    horn.addEventListener('pointerdown', (ev) => { ev.preventDefault(); D.horn(); });
    const lights = document.getElementById('driveLights');
    lights.addEventListener('pointerdown', (ev) => { ev.preventDefault(); D.toggleLights(); });
    horn.addEventListener('contextmenu', (e) => e.preventDefault());
    lights.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', (e) => {
      if (!D.active || HF.game.paused) return;
      const k = e.key.toLowerCase();
      if (['arrowleft', 'a'].includes(k)) { D.keys.left = true; e.preventDefault(); }
      else if (['arrowright', 'd'].includes(k)) { D.keys.right = true; e.preventDefault(); }
      else if (['arrowup', 'w'].includes(k)) { D.keys.gas = true; e.preventDefault(); }
      else if (['arrowdown', 's'].includes(k)) { D.keys.brake = true; e.preventDefault(); }
      else if (k === 'h') { if (!e.repeat) D.horn(); }
      else if (k === 'l') { if (!e.repeat) D.toggleLights(); }
    });
    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowleft', 'a'].includes(k)) D.keys.left = false;
      else if (['arrowright', 'd'].includes(k)) D.keys.right = false;
      else if (['arrowup', 'w'].includes(k)) D.keys.gas = false;
      else if (['arrowdown', 's'].includes(k)) D.keys.brake = false;
    });
    window.addEventListener('blur', () => D.clearInput());
    document.addEventListener('visibilitychange', () => { if (document.hidden) D.clearInput(); });
  };

  D.clearInput = function () {
    D.input.left = D.input.right = D.input.gas = D.input.brake = false;
    D.keys = {};
    document.querySelectorAll('#screen-drive .held').forEach((el) => el.classList.remove('held'));
  };

  D.toggleLights = function () {
    if (!D.active || !D.d || HF.game.paused) return;
    D.d.lights = !D.d.lights;
    HF.game.run.lights = D.d.lights;
    document.getElementById('driveLights').classList.toggle('active', D.d.lights);
    HF.Audio.play('ui');
    HF.UI.toast(D.d.lights ? 'Headlights on.' : 'Headlights off.', 'info');
  };
  D.horn = function () {
    if (!D.active || !D.d || HF.game.paused || D.d.honkCooldown > 0) return;
    D.d.honkCooldown = 0.8;
    HF.game.run.hornCount = (HF.game.run.hornCount || 0) + 1;
    HF.Audio.play('horn');
    HF.UI.toast('The horn carries through the valley.', 'warn');
  };

  D.makeObstacles = function (km) {
    const list = [];
    const count = 2 + Math.floor(km * 0.8);
    const start = 0.24, end = 0.88;
    for (let i = 0; i < count; i++) {
      const at = count === 1 ? 0.5 : start + (end - start) * (i / (count - 1)) + rand(-0.018, 0.018);
      const roll = Math.random();
      if (roll < 0.48) {
        const lane = LANES[Math.floor(Math.random() * 3)];
        list.push({ at, lane, type: 'stalled', label: 'STALLED CAR', damage: 8, threshold: 0.27, resolved: false, color: ['#6d3d37', '#3e5868', '#686552', '#59454f'][i % 4] });
      } else if (roll < 0.82) {
        const gap = LANES[Math.floor(Math.random() * 3)];
        for (const lane of LANES) {
          if (lane === gap) continue;
          list.push({ at, lane, type: 'roadblock', label: 'ROADBLOCK', damage: 10, threshold: 0.3, resolved: false, gap: true });
        }
      } else {
        const lane = LANES[Math.floor(Math.random() * 2) * 2];
        list.push({ at, lane, type: 'herd', label: 'HERD ON THE ROAD', damage: 11, threshold: 0.3, resolved: false });
      }
    }
    return list;
  };

  D.start = function (direction, onArrive, onFail) {
    D.init();
    D.stop();
    D.arrived = false;
    D.clearInput();
    const run = HF.game.run;
    const site = HF.SITES[run.siteId];
    const surv = HF.State.active();
    const st = HF.State.state;
    // Garage + driver savings on fuel.
    const garage = st.bases[st.baseId].facilities.garage;
    let save = 0;
    if (surv.role === 'driver') save += 0.2;
    if (garage && garage.level > 0 && !garage.building && HF.State.hasWorker(garage)) save += 0.05 * garage.level;
    save = Math.min(0.45, save);
    const tripFuel = site.km * 3.8 * (1 - save);
    D.d = {
      dir: direction, site, km: site.km, progress: 0, prevProgress: 0, speed: 24, lane: 0, gasVis: 0, brakeVis: 0,
      obstacles: D.makeObstacles(site.km), lights: run.lights !== false, hornCount: run.hornCount || 0,
      tripFuel, fuelUsed: 0, save, t: 0, last: 0, shake: 0, flash: 0, honkCooldown: 0, failTimer: 0, failReason: '',
      onArrive, onFail, roadTravel: 0, brakeHeld: false, offroadGlow: 0, warnedFuel: false
    };
    D.active = true;
    D.arrived = false;
    D.prepareHud();
    document.getElementById('driveLights').classList.toggle('active', D.d.lights);
    D.resize();
    if (HF.Audio.enabled) {
      HF.Audio.startEngine();
      const w = HF.State.weather();
      HF.Audio.startAmbient(w === 'Rain' || w === 'Drizzle' ? 'rain' : 'wind');
    }
    D.last = performance.now();
    D.raf = requestAnimationFrame(D.loop);
  };

  D.stop = function () {
    D.active = false;
    if (D.raf) cancelAnimationFrame(D.raf);
    D.raf = 0;
    D.clearInput();
    HF.Audio.stopEngine();
    HF.Audio.stopAmbient();
  };

  D.resize = function () {
    const c = D.canvas; if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    D.dpr = dpr; D.w = w; D.h = h;
  };

  D.prepareHud = function () {
    const d = D.d, run = HF.game.run, site = d.site, st = HF.State.state;
    const out = d.dir === 'out';
    document.getElementById('driveCardKicker').textContent = out ? `Active run · ${site.km.toFixed(1)} km from home` : `Returning home · ${site.km.toFixed(1)} km to go`;
    document.getElementById('driveCardTitle').textContent = site.name;
    document.getElementById('driveCardSub').textContent = out ? site.sub : 'Cargo aboard. Get home before dark.';
    document.getElementById('driveStopA').textContent = out ? 'HOME' : site.short;
    document.getElementById('driveStopB').textContent = out ? site.short : 'HOME';
    document.getElementById('driveStopB').classList.add('end');
    document.getElementById('driveObjTitle').textContent = out ? (HF.State.bagsAt(site.id).length ? 'Recover the lost pack, then get home' : 'Search the site, then get home') : 'Bring the cargo home in one piece';
    document.getElementById('driveObjMeta').textContent = out ? `HAUL CAPACITY ${HF.State.backpackCap(HF.State.active())} SLOTS · DRIVE SAFE` : `CARGO ${HF.State.usedSlots(run.pack)} / ${HF.State.backpackCap(HF.State.active())} SLOTS`;
    document.getElementById('vehicleName').textContent = 'The Mule';
    document.getElementById('vehicleSub').textContent = 'Kodiak pickup · 1994 · Green';
    document.getElementById('driveLights').classList.toggle('active', !!d.lights);
    D.updateHud(true);
  };

  D.updateHud = function (force) {
    const d = D.d; if (!d) return;
    const st = HF.State.state, run = HF.game.run, site = d.site;
    const p = clamp(d.progress, 0, 1);
    const out = d.dir === 'out';
    document.getElementById('driveRouteDot').style.left = (out ? p : 1 - p) * 100 + '%';
    document.getElementById('driveFuelBar').style.width = clamp(st.vehicle.fuel, 0, 100) + '%';
    document.getElementById('driveFuelVal').textContent = Math.round(st.vehicle.fuel) + '%';
    document.getElementById('driveCondBar').style.width = clamp(st.vehicle.condition, 0, 100) + '%';
    document.getElementById('driveCondVal').textContent = Math.round(st.vehicle.condition) + '%';
    document.getElementById('driveSpeedNum').textContent = Math.round(d.speed);
    document.getElementById('driveGear').textContent = d.speed < 7 ? 'Idle' : (d.brakeHeld ? 'Brake' : (d.gasVis > 0.3 ? 'Boost' : 'Drive'));
    document.getElementById('driveRange').textContent = Math.max(0, Math.round(st.vehicle.fuel * 0.85)) + ' mi';
    const cargo = HF.State.usedSlots(run.pack);
    document.getElementById('driveCargoMeta').textContent = `${cargo} / ${HF.State.backpackCap(HF.State.active())} slots`;
    const tags = HF.State.runCargoList(run);
    document.getElementById('driveCargoTags').innerHTML = tags.length ? tags.map((t) => `<span>${t}</span>`).join('') : '<span class="muted-tag">EMPTY</span>';

    // Alert banner: nearest unresolved hazard ahead.
    let near = null;
    for (const o of d.obstacles) {
      if (o.resolved) continue;
      const rel = o.at - p;
      if (rel > 0.06 && rel < 0.38 && (!near || rel < near.rel)) near = { o, rel };
    }
    const alert = document.getElementById('roadAlert');
    if (near && !d.failTimer) {
      const m = Math.max(10, Math.round((near.rel * d.km * 1000) / 10) * 10);
      let text = `${near.o.label} AHEAD · ${m} M`;
      if (near.rel < 0.105) text = `${near.o.label} · IMPACT`;
      document.getElementById('roadAlertText').textContent = text;
      alert.classList.add('show');
      alert.classList.toggle('danger', near.rel < 0.12);
    } else {
      alert.classList.remove('show', 'danger');
    }
    const remainingNight = Math.max(0, HF.CONFIG.SUNSET - st.minutes);
    document.getElementById('driveAlertLineText').textContent = remainingNight > 0 ? `Nightfall in ${Math.floor(remainingNight / 60)}h ${String(Math.floor(remainingNight % 60)).padStart(2, '0')}m` : 'Dark · keep the headlights on';
    HF.UI.updateHudTime();
  };

  D.loop = function (ts) {
    if (!D.active) return;
    D.raf = requestAnimationFrame(D.loop);
    let dt = (ts - D.last) / 1000; D.last = ts;
    if (dt > 0.06) dt = 0.06;
    if (HF.game.paused || HF.UI.modalOpen()) {
      if (!D.engineSilenced) { D.engineSilenced = true; HF.Audio.stopEngine(); }
      D.clearInput();
      return;
    }
    if (D.engineSilenced) {
      D.engineSilenced = false;
      if (HF.Audio.enabled) HF.Audio.startEngine();
    }
    D.update(dt);
    if (!D.active) return;
    D.render();
    if (ts - D.lastHud > 90) { D.lastHud = ts; D.updateHud(); }
    if (ts - D.lastEngine > 110) {
      D.lastEngine = ts;
      if (D.d && D.active) HF.Audio.updateEngine(D.d.speed, D.d.shake > 0.05);
    }
  };

  D.update = function (dt) {
    const d = D.d; if (!d) return;
    if (d.failTimer > 0) {
      d.failTimer -= dt;
      d.speed = Math.max(0, d.speed - 36 * dt);
      d.shake = Math.max(0, d.shake - dt * 2);
      d.flash = Math.max(0, d.flash - dt * 2);
      if (d.failTimer <= 0 && d.onFail) { const cb = d.onFail, reason = d.failReason; D.stop(); cb(reason); }
      return;
    }
    const st = HF.State.state;
    const left = D.input.left || D.keys.left, right = D.input.right || D.keys.right;
    const gas = D.input.gas || D.keys.gas, brake = D.input.brake || D.keys.brake;
    d.t += dt;
    d.honkCooldown = Math.max(0, d.honkCooldown - dt);
    d.brakeHeld = brake;
    d.gasVis += ((gas && !brake ? 1 : 0) - d.gasVis) * Math.min(1, dt * 6);
    d.brakeVis += ((brake ? 1 : 0) - d.brakeVis) * Math.min(1, dt * 8);

    // Steering and speed.
    const steer = (right ? 1 : 0) - (left ? 1 : 0);
    d.lane = clamp(d.lane + steer * dt * (1.28 - d.speed * 0.007), -0.72, 0.72);
    const target = brake ? 4 : (gas ? 45 : 25);
    const rate = brake ? 34 : (gas ? 20 : 13);
    if (d.speed < target) d.speed = Math.min(target, d.speed + rate * dt);
    else d.speed = Math.max(target, d.speed - rate * dt);
    if (D.keys.brake || D.input.brake) d.speed = Math.max(3, d.speed);

    // Distance, fuel and clock.
    d.prevProgress = d.progress;
    const dp = dt * d.speed * 0.00155;
    d.progress = clamp(d.progress + dp, 0, 1);
    d.roadTravel += d.speed * dt;
    const fuelStep = d.tripFuel * (d.brakeHeld ? 0.55 : (gas ? 1.13 : 1.0)) * dp;
    if (d.progress < 0.998) {
      st.vehicle.fuel = Math.max(0, st.vehicle.fuel - fuelStep);
      d.fuelUsed += fuelStep;
    }
    HF.State.advanceClock(dt * 0.62);

    // Obstacles.
    for (const o of d.obstacles) {
      if (o.resolved) continue;
      const line = o.at - 0.09;
      if (d.prevProgress < line && d.progress >= line) {
        if (Math.abs(d.lane - o.lane) < o.threshold) {
          o.resolved = true;
          st.vehicle.condition = Math.max(0, st.vehicle.condition - o.damage);
          d.speed = Math.min(d.speed, 9);
          d.shake = 1; d.flash = 1;
          HF.Audio.play('crash');
          HF.UI.toast(`${o.label}: truck condition −${o.damage}%`, 'bad');
          if (st.vehicle.condition <= 0) { d.failTimer = 0.95; d.failReason = 'The truck broke down after a hard hit.'; return; }
        } else {
          o.resolved = true;
        }
      } else if (d.progress > o.at + 0.015) {
        o.resolved = true;
      }
    }
    if (st.vehicle.fuel <= 0) {
      d.failTimer = 0.95; d.failReason = 'The truck ran out of fuel.'; d.shake = 0.6; return;
    }
    if (!d.warnedFuel && st.vehicle.fuel < 8 && d.progress < 0.8) {
      d.warnedFuel = true; HF.UI.toast('Fuel is low. Ease off the gas.', 'warn');
    }
    d.shake = Math.max(0, d.shake - dt * 2.2);
    d.flash = Math.max(0, d.flash - dt * 2.5);
    if (d.progress >= 1 && !D.arrived) {
      D.arrived = true;
      const cb = d.onArrive;
      D.stop();
      if (cb) cb();
    }
  };

  /* ---------- rendering ---------- */
  function proj(w, h, p, rel, lane) {
    rel = clamp(rel, 0, 1);
    const t = Math.pow(1 - rel, 1.65);
    const hy = h * 0.34;
    const y = hy + (h * 0.98 - hy) * t;
    const hw = w * (0.045 + 0.40 * Math.pow(t, 1.38));
    const center = w / 2 + curveAt(p * 2.2 + (1 - t) * 1.35) * Math.pow(1 - t, 1.35) * w * 0.31;
    return { x: center + lane * hw * 0.84, y, t, hw, center };
  }

  D.render = function () {
    const c = D.canvas, ctx = D.ctx, d = D.d;
    if (!c || !ctx || !d) return;
    D.resize();
    const w = D.w, h = D.h, dpr = D.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const st = HF.State.state;
    const night = HF.State.nightFactor(st.minutes);
    const p = d.progress;
    const weather = HF.State.weather();
    const hy = h * 0.34;

    // --- sky ---
    const sky = ctx.createLinearGradient(0, 0, 0, hy + 20);
    sky.addColorStop(0, night > 0.5 ? '#060c10' : '#111a1c');
    sky.addColorStop(0.62, night > 0.5 ? '#101b21' : '#334247');
    sky.addColorStop(1, night > 0.5 ? '#1a252a' : '#71807f');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, hy + 24);
    // cloud bands
    for (let i = 0; i < 5; i++) {
      const cx = ((i * 0.23 + d.roadTravel * 0.00002) % 1.2 - 0.1) * w;
      const cy = hy * (0.17 + i * 0.14);
      const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, w * (0.2 + i * 0.03));
      cg.addColorStop(0, night > 0.5 ? 'rgba(57,74,82,.2)' : 'rgba(178,192,190,.17)');
      cg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.ellipse(cx, cy, w * (0.24 + i * 0.03), h * 0.07, 0, 0, Math.PI * 2); ctx.fill();
    }
    // far tree line
    ctx.fillStyle = night > 0.5 ? '#0b1516' : '#1b2a29';
    ctx.beginPath(); ctx.moveTo(0, hy + 14);
    for (let i = 0; i <= 42; i++) {
      const x = (i / 42) * w;
      const th = 16 + hash(i + 3) * 52 + Math.sin(i * 1.7) * 10;
      ctx.lineTo(x - w * 0.012, hy + 14);
      ctx.lineTo(x, hy + 14 - th);
      ctx.lineTo(x + w * 0.012, hy + 14);
    }
    ctx.lineTo(w, hy + 26); ctx.lineTo(0, hy + 26); ctx.closePath(); ctx.fill();
    // fog
    ctx.fillStyle = night > 0.5 ? 'rgba(92,114,122,.16)' : 'rgba(197,211,205,.22)';
    ctx.fillRect(0, hy - 16, w, 46);

    const sx = (Math.random() - 0.5) * 16 * d.shake;
    const sy = (Math.random() - 0.5) * 12 * d.shake;
    ctx.save();
    ctx.translate(sx, sy);

    // --- ground ---
    const gg = ctx.createLinearGradient(0, hy, 0, h);
    gg.addColorStop(0, night > 0.5 ? '#0e1714' : '#1c2822');
    gg.addColorStop(1, night > 0.5 ? '#0b100e' : '#222c25');
    ctx.fillStyle = gg; ctx.fillRect(-20, hy - 6, w + 40, h - hy + 30);

    // --- road strips ---
    const N = 30;
    const strips = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const y = hy + (h * 0.98 - hy) * t;
      const hw = w * (0.045 + 0.40 * Math.pow(t, 1.38));
      const center = w / 2 + curveAt(p * 2.2 + (1 - t) * 1.35) * Math.pow(1 - t, 1.35) * w * 0.31;
      strips.push({ t, y, hw, center });
    }
    // shoulders
    for (let i = 0; i < N; i++) {
      const a = strips[i], b = strips[i + 1];
      ctx.fillStyle = night > 0.5 ? '#121614' : '#2a302c';
      ctx.beginPath(); ctx.moveTo(a.center - a.hw * 1.11, a.y); ctx.lineTo(a.center + a.hw * 1.11, a.y);
      ctx.lineTo(b.center + b.hw * 1.11, b.y); ctx.lineTo(b.center - b.hw * 1.11, b.y); ctx.closePath(); ctx.fill();
    }
    for (let i = 0; i < N; i++) {
      const a = strips[i], b = strips[i + 1];
      const shade = (Math.floor((i + p * 42) / 2) % 2) === 0;
      ctx.fillStyle = night > 0.5 ? (shade ? '#1b2223' : '#171d1e') : (shade ? '#363d3d' : '#303738');
      ctx.beginPath(); ctx.moveTo(a.center - a.hw, a.y); ctx.lineTo(a.center + a.hw, a.y);
      ctx.lineTo(b.center + b.hw, b.y); ctx.lineTo(b.center - b.hw, b.y); ctx.closePath(); ctx.fill();
    }
    // wet reflection streaks
    ctx.save();
    for (let i = 0; i < 7; i++) {
      const idx = Math.floor(hash(i + 9) * N);
      const s = strips[idx], s2 = strips[Math.min(N, idx + 2)];
      if (s.hw < w * 0.08) continue;
      ctx.fillStyle = night > 0.5 ? 'rgba(118,142,150,.07)' : 'rgba(190,205,204,.07)';
      ctx.beginPath(); ctx.moveTo(s.center - s.hw * 0.7, s.y); ctx.lineTo(s.center - s.hw * 0.25, s.y);
      ctx.lineTo(s2.center + s2.hw * 0.1, s2.y); ctx.lineTo(s2.center - s2.hw * 0.3, s2.y); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // edge lines
    for (const side of [-1, 1]) {
      for (let i = 0; i < N; i++) {
        const a = strips[i], b = strips[i + 1];
        const wa = Math.max(1, a.hw * 0.035), wb = Math.max(1, b.hw * 0.035);
        ctx.fillStyle = night > 0.5 ? 'rgba(170,170,150,.42)' : 'rgba(214,208,188,.62)';
        ctx.beginPath();
        ctx.moveTo(a.center + side * a.hw - wa, a.y); ctx.lineTo(a.center + side * a.hw + wa, a.y);
        ctx.lineTo(b.center + side * b.hw + wb, b.y); ctx.lineTo(b.center + side * b.hw - wb, b.y); ctx.closePath(); ctx.fill();
      }
    }
    // center dashes
    for (let i = 0; i < N; i++) {
      if ((i + Math.floor(p * 46)) % 2 !== 0) continue;
      const a = strips[i], b = strips[i + 1];
      const wa = Math.max(1, a.hw * 0.032), wb = Math.max(1, b.hw * 0.032);
      ctx.fillStyle = night > 0.5 ? 'rgba(210,170,90,.5)' : 'rgba(228,188,104,.72)';
      ctx.beginPath();
      ctx.moveTo(a.center - wa, a.y); ctx.lineTo(a.center + wa, a.y);
      ctx.lineTo(b.center + wb, b.y); ctx.lineTo(b.center - wb, b.y); ctx.closePath(); ctx.fill();
    }

    // --- roadside pines and posts ---
    const items = [];
    for (let k = 0; k < 18; k++) {
      let rel = ((k * 0.058 + 0.06) - p * 1.28) % 1; if (rel < 0) rel += 1;
      if (rel < 0.045) continue;
      const pr = proj(w, h, p, rel, 0);
      for (const side of [-1, 1]) {
        const kk = k * 2 + (side > 0 ? 1 : 0);
        const off = w * (0.034 + hash(kk + 22) * 0.075) * (0.35 + pr.t);
        const x = pr.center + side * (pr.hw * 1.045 + off);
        const size = w * (0.035 + hash(kk + 5) * 0.03) * (0.24 + 0.95 * pr.t);
        items.push({ y: pr.y, kind: 'pine', x, size, side });
      }
    }
    for (let k = 0; k < 7; k++) {
      let rel = ((k * 0.15 + 0.12) - p * 1.28) % 1; if (rel < 0) rel += 1;
      if (rel < 0.05) continue;
      const pr = proj(w, h, p, rel, 0);
      for (const side of [-1, 1]) {
        items.push({ y: pr.y, kind: 'post', x: pr.center + side * (pr.hw * 1.065), t: pr.t, side, k });
      }
    }
    items.sort((a, b) => a.y - b.y);
    for (const it of items) {
      if (it.kind === 'pine') drawPine(ctx, it.x, it.y, it.size, night);
      else drawPost(ctx, it, w, night, d.lights);
    }

    // --- headlight pools ---
    const truckX = w / 2 + d.lane * strips[N].hw * 0.84;
    if (d.lights) {
      const tx = strips[N].center + curveAt(p * 2.2 + 0) * 0; // near center
      const topY = h * 0.93 - Math.min(w * 0.19, h * 0.34) * (214 / 300);
      const horizonShift = curveAt(p * 2.2 + 1.35) * w * 0.31;
      for (const side of [-1, 1]) {
        const g = ctx.createLinearGradient(0, topY, 0, hy + 26);
        g.addColorStop(0, 'rgba(255,205,130,.15)'); g.addColorStop(0.6, 'rgba(255,205,130,.05)'); g.addColorStop(1, 'rgba(255,205,130,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(truckX + side * w * 0.065, topY);
        ctx.lineTo(truckX + side * w * 0.095, topY);
        ctx.lineTo(w / 2 + horizonShift + side * w * 0.2, hy + 30);
        ctx.lineTo(w / 2 + horizonShift + side * w * 0.04, hy + 30);
        ctx.closePath(); ctx.fill();
      }
    }

    // --- obstacles, far to near ---
    const obs = [];
    for (const o of d.obstacles) {
      if (o.resolved) continue;
      const rel = o.at - p;
      if (rel < 0.075 || rel > 1) continue;
      obs.push({ o, rel });
    }
    obs.sort((a, b) => b.rel - a.rel);
    for (const item of obs) {
      const pr = proj(w, h, p, item.rel, item.o.lane);
      const size = w * 0.15 * (0.18 + 0.82 * pr.t);
      if (item.o.type === 'stalled') drawStalled(ctx, pr.x, pr.y, size, item.o.color, night);
      else if (item.o.type === 'roadblock') drawBarrier(ctx, pr.x, pr.y, size, night, d.t);
      else drawHerd(ctx, pr.x, pr.y, size, night, d.t);
    }

    // --- truck ---
    const s = Math.min(w * 0.19, h * 0.34) / 300;
    const bounce = Math.sin(d.t * 17) * (d.speed > 5 ? 1.3 : 0) + (d.shake > 0.05 ? Math.sin(d.t * 60) * 4 * d.shake : 0);
    drawTruck(ctx, truckX, h * 0.93, s, {
      steer: (D.input.right || D.keys.right ? 1 : 0) - (D.input.left || D.keys.left ? 1 : 0),
      lights: d.lights, brake: d.brakeVis, gas: d.gasVis, bounce, t: d.t, speed: d.speed
    });
    ctx.restore();

    // --- weather overlay ---
    if (weather === 'Rain' || weather === 'Drizzle' || weather === 'Fog' || weather === 'Mist') {
      const count = weather === 'Rain' ? 100 : weather === 'Drizzle' ? 55 : 0;
      ctx.strokeStyle = 'rgba(202,218,220,.2)'; ctx.lineWidth = 1.1;
      for (let i = 0; i < count; i++) {
        const rx = ((i * 89 + d.t * (220 + (i % 5) * 30)) % (w + 80)) - 40;
        const ry = ((i * 47 + d.t * (420 + (i % 3) * 90)) % (h + 60)) - 30;
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 5, ry + 15 + (i % 4) * 2); ctx.stroke();
      }
    }
    // night and fog tint
    if (night > 0) { ctx.fillStyle = `rgba(5,10,15,${(night * 0.5).toFixed(3)})`; ctx.fillRect(0, 0, w, h); }
    const fog = ctx.createLinearGradient(0, hy - 30, 0, hy + 120);
    fog.addColorStop(0, 'rgba(196,209,204,0)'); fog.addColorStop(0.35, night > 0.5 ? 'rgba(90,110,118,.22)' : 'rgba(196,209,204,.18)'); fog.addColorStop(1, 'rgba(196,209,204,0)');
    ctx.fillStyle = fog; ctx.fillRect(0, hy - 30, w, 150);

    // vignette
    const vg = ctx.createRadialGradient(w / 2, h * 0.55, h * 0.28, w / 2, h * 0.55, w * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(2,5,4,.62)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
    const topShade = ctx.createLinearGradient(0, 0, 0, h * 0.2);
    topShade.addColorStop(0, 'rgba(3,6,5,.62)'); topShade.addColorStop(1, 'rgba(3,6,5,0)');
    ctx.fillStyle = topShade; ctx.fillRect(0, 0, w, h * 0.2);
    if (d.flash > 0) { ctx.fillStyle = `rgba(210,64,48,${(d.flash * 0.24).toFixed(3)})`; ctx.fillRect(0, 0, w, h); }
  };

  function drawPine(c, x, y, size, night) {
    c.save();
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(x + size * 0.1, y, size * 0.42, size * 0.11, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = night > 0.5 ? '#0a1211' : '#16211e';
    c.fillRect(x - size * 0.045, y - size * 0.35, size * 0.09, size * 0.35);
    const cols = night > 0.5 ? ['#0d1b18', '#10221d', '#142a23'] : ['#15251f', '#1a2e26', '#20382d'];
    for (let i = 0; i < 3; i++) {
      const wTier = size * (0.42 - i * 0.09), yTop = y - size * (0.9 + i * 0.42), yBot = y - size * (0.22 + i * 0.35);
      c.fillStyle = cols[i];
      c.beginPath(); c.moveTo(x, yTop); c.lineTo(x + wTier, yBot); c.lineTo(x - wTier, yBot); c.closePath(); c.fill();
    }
    c.restore();
  }
  function drawPost(c, it, w, night, lightsOn) {
    const size = w * 0.02 * (0.25 + 0.9 * it.t);
    if (it.side > 0 && it.k % 2 === 0) {
      // occasional road sign / lamp
      c.save();
      c.fillStyle = night > 0.5 ? '#0b1110' : '#1b2320';
      c.fillRect(it.x - size * 0.08, it.y - size * 2.3, size * 0.16, size * 2.3);
      c.fillStyle = night > 0.5 ? '#26302c' : '#3e4a43';
      c.fillRect(it.x - size * 0.75, it.y - size * 2.35, size * 1.5, size * 0.12);
      if (night > 0.2 || lightsOn) {
        const g = c.createRadialGradient(it.x, it.y - size * 1.9, 0, it.x, it.y - size * 1.9, size * 2.4);
        g.addColorStop(0, 'rgba(255,198,110,.48)'); g.addColorStop(0.4, 'rgba(255,180,90,.12)'); g.addColorStop(1, 'rgba(255,180,90,0)');
        c.fillStyle = g; c.beginPath(); c.arc(it.x, it.y - size * 1.9, size * 2.4, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#ffd18a'; c.beginPath(); c.arc(it.x, it.y - size * 1.9, size * 0.22, 0, Math.PI * 2); c.fill();
      }
      c.restore();
    } else {
      c.fillStyle = night > 0.5 ? '#242a27' : '#c9c2a8';
      c.fillRect(it.x - size * 0.11, it.y - size * 0.95, size * 0.22, size * 0.95);
      c.fillStyle = 'rgba(200,90,60,.75)';
      c.fillRect(it.x - size * 0.11, it.y - size * 0.75, size * 0.22, size * 0.16);
    }
  }

  function drawStalled(c, x, y, size, color, night) {
    c.save(); c.translate(x, y);
    c.fillStyle = 'rgba(0,0,0,.5)'; c.beginPath(); c.ellipse(0, 2, size * 0.62, size * 0.14, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#0f1212';
    rr(c, -size * 0.52, -size * 0.22, size * 0.17, size * 0.3, 4); c.fill();
    rr(c, size * 0.35, -size * 0.22, size * 0.17, size * 0.3, 4); c.fill();
    const g = c.createLinearGradient(0, -size * 0.62, 0, -size * 0.08);
    g.addColorStop(0, color); g.addColorStop(1, night > 0.5 ? '#1b2422' : '#29302d');
    c.fillStyle = g; rr(c, -size * 0.56, -size * 0.55, size * 1.12, size * 0.5, size * 0.07); c.fill();
    c.fillStyle = 'rgba(10,16,18,.85)'; rr(c, -size * 0.34, -size * 0.5, size * 0.68, size * 0.2, size * 0.04); c.fill();
    c.fillStyle = 'rgba(236,231,216,.08)'; rr(c, -size * 0.38, -size * 0.57, size * 0.76, size * 0.07, 3); c.fill();
    c.fillStyle = 'rgba(170,70,52,.8)';
    rr(c, -size * 0.5, -size * 0.34, size * 0.12, size * 0.08, 2); c.fill();
    rr(c, size * 0.38, -size * 0.34, size * 0.12, size * 0.08, 2); c.fill();
    // hazard glow
    c.strokeStyle = 'rgba(240,166,58,.28)'; c.lineWidth = Math.max(1, size * 0.012);
    c.beginPath(); c.moveTo(-size * 0.6, -size * 0.65); c.lineTo(-size * 0.6, -size * 0.02); c.stroke();
    c.beginPath(); c.moveTo(size * 0.6, -size * 0.65); c.lineTo(size * 0.6, -size * 0.02); c.stroke();
    c.restore();
  }

  function drawBarrier(c, x, y, size, night, t) {
    c.save(); c.translate(x, y);
    c.fillStyle = 'rgba(0,0,0,.5)'; c.beginPath(); c.ellipse(0, 2, size * 0.7, size * 0.14, 0, 0, Math.PI * 2); c.fill();
    // legs
    c.strokeStyle = '#1a1e1c'; c.lineWidth = Math.max(2, size * 0.045); c.lineCap = 'round';
    c.beginPath(); c.moveTo(-size * 0.42, -size * 0.3); c.lineTo(-size * 0.55, 0); c.moveTo(-size * 0.42, -size * 0.3); c.lineTo(-size * 0.28, 0);
    c.moveTo(size * 0.42, -size * 0.3); c.lineTo(size * 0.55, 0); c.moveTo(size * 0.42, -size * 0.3); c.lineTo(size * 0.28, 0); c.stroke();
    // plank
    rr(c, -size * 0.7, -size * 0.46, size * 1.4, size * 0.2, size * 0.025); c.fillStyle = '#d9d1bb'; c.fill();
    c.save(); rr(c, -size * 0.7, -size * 0.46, size * 1.4, size * 0.2, 4); c.clip();
    c.fillStyle = '#d47b2e';
    for (let i = -2; i < 8; i++) { c.beginPath(); c.moveTo(-size * 0.7 + i * size * 0.22, -size * 0.46); c.lineTo(-size * 0.7 + i * size * 0.22 + size * 0.1, -size * 0.46); c.lineTo(-size * 0.7 + i * size * 0.22 - size * 0.06, -size * 0.26); c.lineTo(-size * 0.7 + i * size * 0.22 - size * 0.16, -size * 0.26); c.closePath(); c.fill(); }
    c.restore();
    // warning lamps
    for (const lx of [-size * 0.56, size * 0.56]) {
      const on = (Math.sin(t * 7 + lx) > 0);
      if (on) { const g = c.createRadialGradient(lx, -size * 0.52, 0, lx, -size * 0.52, size * 0.36); g.addColorStop(0, 'rgba(255,180,75,.65)'); g.addColorStop(1, 'rgba(255,180,75,0)'); c.fillStyle = g; c.beginPath(); c.arc(lx, -size * 0.52, size * 0.36, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = on ? '#ffc160' : '#6d4a25'; c.beginPath(); c.arc(lx, -size * 0.52, size * 0.065, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  function drawHerd(c, x, y, size, night, t) {
    c.save(); c.translate(x, y);
    c.fillStyle = 'rgba(0,0,0,.42)'; c.beginPath(); c.ellipse(0, 2, size * 0.62, size * 0.13, 0, 0, Math.PI * 2); c.fill();
    const offs = [-0.34, 0.05, 0.36];
    for (let i = 0; i < offs.length; i++) {
      const ox = offs[i] * size, hgt = size * (0.48 + (i === 1 ? 0.16 : 0));
      const sway = Math.sin(t * 3 + i * 1.8) * size * 0.025;
      c.fillStyle = night > 0.5 ? '#252c29' : '#3d4640';
      rr(c, ox - size * 0.09, -hgt * 0.66, size * 0.18, hgt * 0.62, size * 0.045); c.fill();
      c.strokeStyle = night > 0.5 ? '#343c36' : '#4b544c'; c.lineWidth = Math.max(2, size * 0.032); c.lineCap = 'round';
      c.beginPath(); c.moveTo(ox - size * 0.05, -hgt * 0.56); c.lineTo(ox - size * 0.17, -hgt * (0.42 + sway * 0.2)); c.stroke();
      c.beginPath(); c.moveTo(ox + size * 0.05, -hgt * 0.56); c.lineTo(ox + size * 0.17, -hgt * (0.46 - sway * 0.2)); c.stroke();
      c.fillStyle = night > 0.5 ? '#7d8476' : '#949b89';
      c.beginPath(); c.arc(ox + sway, -hgt * 0.76, size * 0.075, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  function drawTruck(c, x, baseY, s, input) {
    c.save();
    c.translate(x, baseY + input.bounce * s);
    c.scale(s, s);
    c.rotate(input.steer * 0.032 + Math.sin(input.t * 11) * 0.004);

    // shadow
    c.fillStyle = 'rgba(0,0,0,.58)'; c.beginPath(); c.ellipse(0, 9, 176, 27, 0, 0, Math.PI * 2); c.fill();

    // rear wheels
    c.fillStyle = '#0c0f0e';
    rr(c, -164, -64, 48, 70, 13); c.fill();
    rr(c, 116, -64, 48, 70, 13); c.fill();
    c.fillStyle = 'rgba(236,231,216,.08)'; rr(c, -158, -58, 36, 34, 10); c.fill(); rr(c, 122, -58, 36, 34, 10); c.fill();

    // lower body
    const bodyG = c.createLinearGradient(0, -128, 0, -34);
    bodyG.addColorStop(0, '#47675a'); bodyG.addColorStop(0.5, '#385247'); bodyG.addColorStop(1, '#243730');
    c.fillStyle = bodyG; rr(c, -152, -128, 304, 96, 15); c.fill();
    c.strokeStyle = 'rgba(236,231,216,.13)'; c.lineWidth = 2; c.stroke();

    // tailgate
    c.fillStyle = '#3c594d'; rr(c, -128, -121, 256, 49, 6); c.fill();
    c.strokeStyle = 'rgba(10,16,14,.45)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-124, -100); c.lineTo(124, -100); c.stroke();
    c.fillStyle = 'rgba(10,16,14,.55)'; rr(c, -20, -86, 40, 6, 3); c.fill();
    c.font = '700 17px "Barlow Condensed", sans-serif'; c.textAlign = 'center'; c.fillStyle = 'rgba(236,231,216,.26)';
    c.fillText('M U L E', 0, -105);

    // rust patches
    const rust = [[-112, -72, 24, 12, 0.3, 0.5], [84, -84, 18, 9, -0.4, 0.42], [128, -68, 14, 8, 0.2, 0.5], [-54, -64, 20, 7, 0.0, 0.36], [30, -74, 10, 6, 0.6, 0.4], [-94, -116, 15, 6, -0.2, 0.35]];
    for (const [rx, ry, rw, rh, rot, a] of rust) {
      c.save(); c.translate(rx, ry); c.rotate(rot); c.fillStyle = `rgba(154,91,60,${a})`; c.beginPath(); c.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2); c.fill(); c.restore();
    }

    // tail lights
    for (const side of [-1, 1]) {
      const lx = side * 131;
      c.save();
      if (input.lights || input.brake > 0.1) {
        const glow = c.createRadialGradient(lx, -96, 2, lx, -96, 46 + input.brake * 26);
        glow.addColorStop(0, `rgba(255,88,62,${0.5 + input.brake * 0.35})`); glow.addColorStop(1, 'rgba(255,88,62,0)');
        c.fillStyle = glow; c.beginPath(); c.arc(lx, -96, 46 + input.brake * 26, 0, Math.PI * 2); c.fill();
      }
      c.fillStyle = (input.lights || input.brake > 0.1) ? '#ff5d47' : '#7a332b';
      rr(c, lx - 17, -114, 34, 38, 7); c.fill();
      c.fillStyle = input.brake > 0.1 ? '#ffd9c4' : '#ff9a7d';
      rr(c, lx - 9, -108, 18, 11, 3); c.fill();
      c.fillStyle = 'rgba(50,15,10,.6)'; rr(c, lx - 17, -88, 34, 12, 4); c.fill();
      c.restore();
    }

    // bumper
    const bumpG = c.createLinearGradient(0, -52, 0, -27);
    bumpG.addColorStop(0, '#6d7972'); bumpG.addColorStop(0.3, '#3d4743'); bumpG.addColorStop(1, '#232a28');
    c.fillStyle = bumpG; rr(c, -162, -52, 324, 25, 7); c.fill();
    c.fillStyle = 'rgba(236,231,216,.16)'; rr(c, -156, -50, 312, 3, 2); c.fill();
    // license plate
    c.fillStyle = '#cfc7ad'; rr(c, -28, -49, 56, 20, 3); c.fill();
    c.fillStyle = '#1d2420'; c.font = '600 10px "IBM Plex Mono", monospace'; c.fillText('HLD 409', 0, -35);
    // hitch
    c.fillStyle = '#161a19'; rr(c, -9, -29, 18, 14, 3); c.fill();

    // cab
    const cabG = c.createLinearGradient(0, -212, 0, -126);
    cabG.addColorStop(0, '#4f6f61'); cabG.addColorStop(0.55, '#3b574c'); cabG.addColorStop(1, '#2a4038');
    c.fillStyle = cabG; rr(c, -119, -194, 238, 82, 19); c.fill();
    c.strokeStyle = 'rgba(236,231,216,.14)'; c.lineWidth = 2; c.stroke();
    // rust on cab
    c.fillStyle = 'rgba(154,91,60,.42)'; c.beginPath(); c.ellipse(88, -138, 19, 9, 0.2, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(154,91,60,.34)'; c.beginPath(); c.ellipse(-102, -158, 10, 15, -0.2, 0, Math.PI * 2); c.fill();

    // rear window
    const winG = c.createLinearGradient(0, -180, 0, -134);
    winG.addColorStop(0, '#0c1416'); winG.addColorStop(0.55, '#162427'); winG.addColorStop(1, '#1f3033');
    c.fillStyle = winG; rr(c, -91, -181, 182, 46, 9); c.fill();
    c.strokeStyle = 'rgba(190,208,202,.2)'; c.lineWidth = 2; c.stroke();
    // headrests
    c.fillStyle = 'rgba(58,74,66,.75)'; rr(c, -63, -161, 38, 24, 7); c.fill(); rr(c, 25, -161, 38, 24, 7); c.fill();
    // glass reflection
    c.save(); rr(c, -91, -181, 182, 46, 9); c.clip();
    c.fillStyle = 'rgba(206,222,218,.1)'; c.beginPath(); c.moveTo(-60, -182); c.lineTo(-20, -182); c.lineTo(-62, -135); c.lineTo(-102, -135); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(-12, -182); c.lineTo(4, -182); c.lineTo(-38, -135); c.lineTo(-54, -135); c.closePath(); c.fill();
    c.restore();
    // wiper
    c.strokeStyle = '#0c1110'; c.lineWidth = 3; c.beginPath(); c.moveTo(34, -143); c.lineTo(74, -160); c.stroke();

    // roof rack
    c.fillStyle = '#1b211f'; rr(c, -126, -213, 252, 12, 5); c.fill();
    c.fillStyle = '#252d29';
    for (const rx of [-112, -56, 0, 56, 112]) { rr(c, rx - 4, -225, 8, 18, 3); c.fill(); }
    c.fillStyle = '#161b19'; rr(c, -116, -225, 232, 6, 3); c.fill();
    // rolled tarp on rack
    c.fillStyle = '#5d5744'; rr(c, -82, -238, 98, 15, 7); c.fill();
    c.strokeStyle = 'rgba(20,18,12,.5)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-62, -237); c.lineTo(-62, -224); c.moveTo(-22, -237); c.lineTo(-22, -224); c.moveTo(2, -237); c.lineTo(2, -224); c.stroke();

    // mirrors
    c.fillStyle = '#1d2522'; rr(c, -143, -172, 23, 19, 5); c.fill(); rr(c, 120, -172, 23, 19, 5); c.fill();

    // mud flaps under bumper edges
    c.fillStyle = '#121615'; rr(c, -158, -30, 34, 14, 3); c.fill(); rr(c, 124, -30, 34, 14, 3); c.fill();

    // exhaust puffs on gas
    if (input.gas > 0.2) {
      c.fillStyle = `rgba(190,196,188,${0.12 * input.gas})`;
      for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(-168 - i * 12, -18 - i * 5, 9 + i * 5, 0, Math.PI * 2); c.fill(); }
    }
    c.restore();
  }
})();
