/* HOLDFAST — on foot. Top-down stealth scavenging with melee, stealth, loot and permanent death. */
(function () {
  'use strict';
  const HF = window.HF;
  const C = HF.CONFIG;
  const S = (HF.Scavenge = {
    active: false, raf: 0, d: null, canvas: null, ctx: null, mini: null, mctx: null, dpr: 1, w: 0, h: 0,
    joy: { x: 0, y: 0, mag: 0 }, keys: {}, bound: false, last: 0, started: false
  });
  const RUN_TITLES = { diner: 'Search the diner', gas: 'Drain the pumps', pharmacy: 'Search the pharmacy', hardware: 'Search the yard' };
  const Z = HF.ZOMBIES;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function rand(a, b) { return a + Math.random() * (b - a); }
  function seedRand(seed) { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
  function angleDiff(a, b) { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return Math.abs(d); }
  function rr(c, x, y, w, h, r) {
    const q = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(x + q, y); c.lineTo(x + w - q, y); c.quadraticCurveTo(x + w, y, x + w, y + q);
    c.lineTo(x + w, y + h - q); c.quadraticCurveTo(x + w, y + h, x + w - q, y + h);
    c.lineTo(x + q, y + h); c.quadraticCurveTo(x, y + h, x, y + h - q);
    c.lineTo(x, y + q); c.quadraticCurveTo(x, y, x + q, y); c.closePath();
  }
  function segRect(x1, y1, x2, y2, r) {
    // Liang-Barsky clip test. True when the segment crosses the rectangle.
    let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1;
    const p = [-dx, dx, -dy, dy], q = [x1 - r.x, r.x + r.w - x1, y1 - r.y, r.y + r.h - y1];
    for (let i = 0; i < 4; i++) {
      if (p[i] === 0) { if (q[i] < 0) return false; }
      else { const t = q[i] / p[i]; if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } }
    }
    return true;
  }

  /* ---------- setup ---------- */
  S.init = function () {
    S.canvas = document.getElementById('scavCanvas'); S.ctx = S.canvas.getContext('2d');
    S.mini = document.getElementById('scavMinimap'); S.mctx = S.mini.getContext('2d');
    if (S.bound) return;
    S.bound = true;
    const joy = document.getElementById('scavJoy'), knob = document.getElementById('scavKnob');
    let joyId = null;
    const setJoy = (ev) => {
      const r = joy.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const max = r.width * 0.3; let dx = ev.clientX - cx, dy = ev.clientY - cy; const len = Math.hypot(dx, dy);
      if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
      S.joy = { x: dx / max, y: dy / max, mag: Math.min(1, len / max) };
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    };
    const endJoy = () => { joyId = null; S.joy = { x: 0, y: 0, mag: 0 }; knob.style.transform = 'translate(-50%, -50%)'; joy.classList.remove('active'); };
    joy.addEventListener('pointerdown', (ev) => { ev.preventDefault(); if (!S.active) return; joyId = ev.pointerId; try { joy.setPointerCapture(ev.pointerId); } catch (e) {} joy.classList.add('active'); setJoy(ev); HF.Audio.unlock(); });
    joy.addEventListener('pointermove', (ev) => { if (joyId === ev.pointerId) { ev.preventDefault(); setJoy(ev); } });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) joy.addEventListener(t, (ev) => { if (joyId === ev.pointerId) endJoy(); });
    joy.addEventListener('contextmenu', (e) => e.preventDefault());

    const press = (id, fn) => {
      const el = document.getElementById(id); if (!el) return;
      el.addEventListener('pointerdown', (ev) => { ev.preventDefault(); HF.Audio.unlock(); if (S.active) fn(); });
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    };
    press('btnStrike', () => S.doStrike());
    press('btnShove', () => S.doShove());
    press('btnUse', () => S.doUse());
    press('btnCrouch', () => S.toggleCrouch());
    press('qBandage', () => S.useQuick('bandage'));
    press('qFood', () => S.useQuick('food'));
    press('qMolotov', () => S.useQuick('molotov'));
    press('qWeapon', () => S.useQuick('weapon'));

    window.addEventListener('keydown', (e) => {
      if (!S.active || HF.game.paused || HF.UI.modalOpen()) return;
      const k = e.key.toLowerCase();
      const moves = ['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright'];
      if (moves.includes(k)) { S.keys[k] = true; e.preventDefault(); return; }
      if (e.repeat) return;
      if (k === ' ' || k === 'j') { S.doStrike(); e.preventDefault(); }
      else if (k === 'k') { S.doShove(); e.preventDefault(); }
      else if (k === 'e' || k === 'f') { S.doUse(); e.preventDefault(); }
      else if (k === 'c') { S.toggleCrouch(); e.preventDefault(); }
      else if (k === '1') { S.useQuick('bandage'); e.preventDefault(); }
      else if (k === '2') { S.useQuick('food'); e.preventDefault(); }
      else if (k === '3') { S.useQuick('molotov'); e.preventDefault(); }
      else if (k === '4') { S.useQuick('weapon'); e.preventDefault(); }
    });
    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      if (k in S.keys) S.keys[k] = false;
    });
    window.addEventListener('blur', () => { S.keys = {}; S.joy = { x: 0, y: 0, mag: 0 }; });
  };

  S.stop = function () {
    S.active = false;
    if (S.raf) cancelAnimationFrame(S.raf);
    S.raf = 0;
    S.keys = {}; S.joy = { x: 0, y: 0, mag: 0 };
    const knob = document.getElementById('scavKnob'); if (knob) knob.style.transform = 'translate(-50%, -50%)';
    HF.Audio.stopAmbient();
    const use = document.getElementById('btnUse'); if (use) use.classList.remove('searching');
    if (HF.Scavenge3D) HF.Scavenge3D.stop();
  };

  S.start = function (run, onLeave, onDeath) {
    S.init(); S.stop();
    const site = HF.SITES[run.siteId];
    const surv = HF.State.active();
    const def = site;
    const d = (S.d = {
      run, def, site, surv, cap: HF.State.backpackCap(surv),
      kit: run.kit, pack: run.pack, bags: HF.State.bagsAt(site.id).slice(),
      hasRifle: !!run.hasRifle, rifleAmmo: run.rifleAmmo || 0, weaponMode: run.weaponMode || (run.hasRifle ? 'rifle' : 'melee'),
      player: { x: site.spawn.x, y: site.spawn.y, r: 13, face: -Math.PI / 2, hp: surv.health, maxHp: surv.maxHealth, stamina: surv.stamina, maxStamina: surv.maxStamina, anim: 0, moving: false },
      cam: { x: site.spawn.x, y: site.spawn.y, zoom: 1, init: false },
      noise: 0, crouched: false, focus: null, focusKey: '', search: null,
      strikeCd: 0, shoveCd: 0, lastAction: 0, stepT: 0, growlT: 0, deathT: 0,
      swing: null, shock: null, muzzle: 0, hurtFlash: 0, shake: 0, tracers: [], fires: [], floaters: [], decals: [], particles: [],
      zombies: [], trees: [], rects: [], lights: [], over: false, t: 0, last: 0, hudT: 0,
      onLeave, onDeath, hornExtra: (run.hornCount || 0) >= 2, critWarned: false
    });
    S.buildWorld();
    if (HF.Scavenge3D) HF.Scavenge3D.start(d);
    // Load the crew of infected.
    const spawns = site.spawns.slice();
    if (d.hornExtra) spawns.push({ x: site.spawn.x - 180, y: site.truck.y - 20, type: 'walker' });
    d.zombies = spawns.map((sp, i) => {
      const zd = Z[sp.type];
      return { id: i, type: sp.type, x: sp.x, y: sp.y, home: { x: sp.x, y: sp.y }, target: { x: sp.x, y: sp.y }, hp: zd.hp, maxHp: zd.hp,
        state: 'idle', face: Math.random() * 6.28, speed: zd.speed, stun: 0, atkCd: 0, hitFlash: 0, waitT: rand(0.5, 2.5), invT: 0,
        lastKnown: { x: sp.x, y: sp.y }, lostT: 0, growlT: rand(1, 4), dead: false, deadT: 0, alert: false, burnT: 0 };
    });

    S.resize();
    const p = d.player, zoom = d.cam.zoom;
    d.cam.x = clamp(p.x, d.vw / 2, C.WORLD_W - d.vw / 2); d.cam.y = clamp(p.y, d.vh / 2, C.WORLD_H - d.vh / 2);
    d.cam.init = true;

    // Static HUD for this run.
    const outOf = (t) => (t === 'ammo' ? 'AMMO' : HF.ITEMS[t].short);
    document.getElementById('scavKicker').textContent = `Active run · ${d.run.startedDay} · ${HF.State.clock()}`;
    document.getElementById('scavTitle').textContent = RUN_TITLES[site.id] || 'Search the site';
    document.getElementById('scavSub').textContent = d.bags.length ? `A lost pack waits here. ${site.sub}` : site.sub;
    document.getElementById('scavMinimapWrap').classList.remove('hidden');
    const useBtn = document.getElementById('btnUse'); if (useBtn) useBtn.classList.remove('searching');
    const cozy = document.getElementById('scavPackVal'); if (cozy) { /* no-op, keeps lint quiet */ }
    S.updateRunPanel(); S.updateFocus(); S.updateHud(true); S.updateQuickbar();
    // Comfortable start: face the building.
    p.face = Math.atan2((site.floors[0].y + site.floors[0].h * 0.6) - p.y, (site.floors[0].x + site.floors[0].w * 0.5) - p.x);

    S.active = true;
    if (HF.Audio.enabled) { const w = HF.State.weather(); HF.Audio.startAmbient(w === 'Rain' || w === 'Drizzle' ? 'rain' : 'wind'); }
    S.last = performance.now();
    S.raf = requestAnimationFrame(S.loop);
  };

  S.buildWorld = function () {
    const d = S.d, def = d.def;
    d.rects = [];
    for (const w of def.walls) d.rects.push({ x: w.x, y: w.y, w: w.w, h: w.h, kind: 'wall' });
    for (const s of def.solids) d.rects.push({ x: s.x, y: s.y, w: s.w, h: s.h, kind: s.kind || 'solid' });
    for (const c of def.containers) d.rects.push({ x: c.x - c.w / 2, y: c.y - c.h / 2, w: c.w, h: c.h, kind: 'container', cid: c.id });
    // Trees: keep the yard open, let the forest frame the site.
    const rng = seedRand(def.seed);
    const trees = [];
    const blocked = def.floors.map((f) => ({ x: f.x - 42, y: f.y - 42, w: f.w + 84, h: f.h + 84 }));
    let guard = 0;
    while (trees.length < 66 && guard++ < 3000) {
      const x = 24 + rng() * (C.WORLD_W - 48), y = 30 + rng() * 760;
      if (y > 558 && x > 100 && x < C.WORLD_W - 100) continue;
      if (y > def.roadY - 22) continue;
      if (blocked.some((b) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h)) continue;
      if (Math.hypot(x - def.truck.x, y - def.truck.y) < 130) continue;
      if (Math.hypot(x - def.spawn.x, y - def.spawn.y) < 120) continue;
      if (def.containers.some((c) => Math.hypot(x - c.x, y - c.y) < 70)) continue;
      if (trees.some((t) => Math.hypot(x - t.x, y - t.y) < 38)) continue;
      trees.push({ x, y, r: 16, size: 40 + rng() * 22, rot: rng() * 6.28, shade: Math.floor(rng() * 3) });
    }
    // Outer wall of trees along the far edges.
    for (let x = 24; x < C.WORLD_W; x += 46) {
      if (rng() < 0.45) trees.push({ x: x + rng() * 20, y: 22 + rng() * 28, r: 15, size: 44 + rng() * 16, rot: rng() * 6.28, shade: Math.floor(rng() * 3) });
      if (x < 110 || x > C.WORLD_W - 110) trees.push({ x: x + rng() * 24, y: 520 + rng() * 110, r: 15, size: 44 + rng() * 16, rot: rng() * 6.28, shade: Math.floor(rng() * 3) });
    }
    d.trees = trees;
    d.patches = [];
    const prng = seedRand(def.seed + 99);
    for (let i = 0; i < 46; i++) d.patches.push({ x: prng() * C.WORLD_W, y: prng() * (def.roadY - 20), rx: 30 + prng() * 90, ry: 16 + prng() * 44, light: prng() < 0.5 });
    // A few warm practical lights at each site for dusk and night.
    d.lights = [];
    for (const c of def.containers) if (c.kind === 'pump') d.lights.push({ x: c.x, y: c.y - 10, r: 170, a: 0.2, flicker: false });
    if (def.id === 'gas') { d.lights.push({ x: 880, y: 370, r: 310, a: 0.22 }); d.lights.push({ x: 500, y: 190, r: 130, a: 0.16 }); }
    else if (def.id === 'diner') d.lights.push({ x: 640, y: 190, r: 160, a: 0.16 });
    else if (def.id === 'pharmacy') d.lights.push({ x: 640, y: 170, r: 170, a: 0.16 });
    else if (def.id === 'hardware') d.lights.push({ x: 650, y: 190, r: 180, a: 0.14 });
  };

  S.resize = function () {
    const c = S.canvas; if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    S.dpr = dpr; S.w = w; S.h = h;
    if (S.d) { S.d.cam.zoom = Math.max(w / 1200, h / 640); S.d.vw = w / S.d.cam.zoom; S.d.vh = h / S.d.cam.zoom; }
  };

  /* ---------- input helpers ---------- */
  const moveInput = () => {
    let x = 0, y = 0;
    if (S.joy.mag > 0.08) { x += S.joy.x; y += S.joy.y; }
    if (S.keys.a || S.keys.arrowleft) x -= 1;
    if (S.keys.d || S.keys.arrowright) x += 1;
    if (S.keys.w || S.keys.arrowup) y -= 1;
    if (S.keys.s || S.keys.arrowdown) y += 1;
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; return { x, y, mag: 1 }; }
    return { x, y, mag: len };
  };

  function collide(e, r) {
    const d = S.d;
    for (const rect of d.rects) {
      const nx = clamp(e.x, rect.x, rect.x + rect.w), ny = clamp(e.y, rect.y, rect.y + rect.h);
      let dx = e.x - nx, dy = e.y - ny; const dd = dx * dx + dy * dy;
      if (dd < r * r) {
        if (dd < 0.0001) {
          // Centre is inside the rect: push out on the shallowest side.
          const left = e.x - rect.x, right = rect.x + rect.w - e.x, top = e.y - rect.y, bottom = rect.y + rect.h - e.y;
          const m = Math.min(left, right, top, bottom);
          if (m === left) e.x = rect.x - r; else if (m === right) e.x = rect.x + rect.w + r; else if (m === top) e.y = rect.y - r; else e.y = rect.y + rect.h + r;
        } else { const dd2 = Math.sqrt(dd), push = r - dd2; e.x += (dx / dd2) * push; e.y += (dy / dd2) * push; }
      }
    }
    for (const t of d.trees) {
      const dx = e.x - t.x, dy = e.y - t.y, rr2 = r + 14, dd = Math.hypot(dx, dy);
      if (dd < rr2 && dd > 0.001) { e.x += (dx / dd) * (rr2 - dd); e.y += (dy / dd) * (rr2 - dd); }
    }
    const tr = d.def.truck; const dx = e.x - tr.x, dy = e.y - tr.y, rr3 = r + 32, td = Math.hypot(dx, dy);
    if (td < rr3 && td > 0.001) { e.x += (dx / td) * (rr3 - td); e.y += (dy / td) * (rr3 - td); }
    e.x = clamp(e.x, 22 + r, C.WORLD_W - 22 - r); e.y = clamp(e.y, 22 + r, C.WORLD_H - 22 - r);
  }

  function losClear(x1, y1, x2, y2) {
    const d = S.d;
    for (const rect of d.rects) if (segRect(x1, y1, x2, y2, rect)) return false;
    return true;
  }

  /* ---------- focus, Use button ---------- */
  S.updateFocus = function () {
    const d = S.d; if (!d || d.over) return;
    const p = d.player, tr = d.def.truck;
    let best = null, bestD = Infinity, key = '';
    const td = Math.hypot(p.x - tr.x, p.y - tr.y);
    if (td <= 80) { best = { kind: 'truck', x: tr.x, y: tr.y, ay: tr.y - 54, label: 'TRUCK · LEAVE FOR HOME', verb: 'LEAVE' }; bestD = td; key = 'truck'; }
    for (const b of d.bags) {
      const bd = Math.hypot(p.x - b.x, p.y - b.y);
      if (bd <= 58 && bd < bestD) { best = { kind: 'bag', bag: b, x: b.x, y: b.y, ay: b.y - 36, label: `RECOVER ${b.owner.split(' ')[0].toUpperCase()}’S PACK`, verb: 'RECOVER' }; bestD = bd; key = 'bag:' + b.id; }
    }
    for (const c of d.def.containers) {
      const loot = HF.State.containerLoot(d.site.id, c.id);
      if (!loot.length) continue;
      const rx = c.x - c.w / 2, ry = c.y - c.h / 2;
      const nx = clamp(p.x, rx - 8, rx + c.w + 8), ny = clamp(p.y, ry - 8, ry + c.h + 8);
      const cd = Math.hypot(p.x - nx, p.y - ny);
      if (cd <= 46 && cd < bestD) { best = { kind: 'container', cont: c, x: c.x, y: c.y, ay: c.y - c.h / 2 - 24, label: 'SEARCH · ' + c.name.toUpperCase(), verb: 'SEARCH' }; bestD = cd; key = 'c:' + c.id; }
    }
    if (d.search && (!best || best.kind !== 'container' || best.cont.id !== d.search.id)) S.cancelSearch('Moved');
    d.focus = best;
    if (key !== d.focusKey) {
      d.focusKey = key;
      if (S.active) S.updateRunPanel();
    }
    S.syncUseButton();
  };

  S.syncUseButton = function () {
    const d = S.d, btn = document.getElementById('btnUse'), label = document.getElementById('btnUseLabel'); if (!d || !btn || !label) return;
    if (d.search) { btn.classList.add('ready', 'searching'); label.textContent = 'STOP'; }
    else { btn.classList.remove('searching'); label.textContent = d.focus ? d.focus.verb : 'USE'; btn.classList.toggle('ready', !!d.focus); }
  };

  /* ---------- run panel & HUD ---------- */
  S.updateRunPanel = function () {
    const d = S.d; if (!d) return;
    const list = document.getElementById('scavChecklist'); if (!list) return;
    const rows = d.def.containers.map((c) => {
      const loot = HF.State.containerLoot(d.site.id, c.id);
      const taken = !loot.length;
      const cur = d.search ? d.search.id === c.id : (d.focus && d.focus.kind === 'container' && d.focus.cont.id === c.id);
      const lootTxt = taken ? 'EMPTY' : Array.from(new Set(loot.map((it) => it.type === 'ammo' ? 'AMMO' : HF.ITEMS[it.type].short))).join(' · ');
      const state = taken ? 'TAKEN' : cur ? (d.search ? 'SEARCHING' : 'SEARCH') : 'OPEN';
      return `<div class="check ${taken ? 'done' : ''} ${cur && !taken ? 'current' : ''}">
        <span class="box">${taken ? '<svg class="ic"><use href="#i-check"></use></svg>' : ''}</span>
        <span class="c-name">${c.name}</span><span class="c-loot">${lootTxt}</span><span class="c-state">${state}</span></div>`;
    }).join('');
    list.innerHTML = rows;
    const kicker = document.getElementById('scavKicker');
    if (kicker) kicker.textContent = `Active run · Day ${d.run.startedDay} · ${HF.State.clock()}`;
  };

  S.updateQuickbar = function () {
    const d = S.d; if (!d) return;
    document.getElementById('qBandageCount').textContent = d.kit.bandage;
    document.getElementById('qFoodCount').textContent = d.kit.food;
    document.getElementById('qMolotovCount').textContent = d.kit.molotov;
    const rifle = d.weaponMode === 'rifle' && d.hasRifle;
    document.getElementById('qWeaponCount').textContent = rifle ? d.rifleAmmo : '∞';
    const qw = document.getElementById('qWeapon');
    qw.classList.toggle('active', true);
    qw.setAttribute('data-weapon', rifle ? 'rifle' : 'melee');
    const use = qw.querySelector('use'); if (use) use.setAttribute('href', rifle ? '#i-ammo' : '#i-pry');
    const lbl = document.getElementById('btnStrikeLabel'); if (lbl) lbl.textContent = rifle ? 'Fire' : 'Strike';
    const ic = document.querySelector('#btnStrike use'); if (ic) ic.setAttribute('href', rifle ? '#i-fire' : '#i-pry');
    document.getElementById('qBandage').classList.toggle('disabled', d.kit.bandage <= 0);
    document.getElementById('qFood').classList.toggle('disabled', d.kit.food <= 0);
    document.getElementById('qMolotov').classList.toggle('disabled', d.kit.molotov <= 0);
  };

  S.updateHud = function (force) {
    const d = S.d; if (!d || d.over) return;
    const p = d.player, surv = d.surv;
    const hp = Math.max(0, Math.ceil(p.hp)), hpPct = clamp((p.hp / p.maxHp) * 100, 0, 100);
    const stPct = clamp((p.stamina / p.maxStamina) * 100, 0, 100);
    document.getElementById('scavHealthBar').style.width = hpPct + '%';
    document.getElementById('scavHealthVal').textContent = hp;
    document.getElementById('scavStaminaBar').style.width = stPct + '%';
    document.getElementById('scavStaminaVal').textContent = Math.round(p.stamina);
    document.getElementById('scavName').textContent = surv.name;
    document.getElementById('scavRole').textContent = `${HF.State.roleName(surv).toUpperCase()} · LV ${surv.level}`;
    document.getElementById('scavAvatar').textContent = surv.initials;
    document.getElementById('scavAvatar').style.background = `radial-gradient(circle at 35% 28%, ${surv.color}, #232b25 88%)`;
    document.getElementById('qBandageCount').textContent = d.kit.bandage;
    document.getElementById('qFoodCount').textContent = d.kit.food;
    document.getElementById('qMolotovCount').textContent = d.kit.molotov;
    const used = HF.State.usedSlots(d.pack);
    document.getElementById('scavPackVal').textContent = `${used} / ${d.cap} SLOTS`;
    document.getElementById('scavPackVal').classList.toggle('red', used >= d.cap);
    const cond = p.hp / p.maxHp;
    const condEl = document.getElementById('scavCondVal');
    condEl.textContent = cond >= 0.7 ? 'UNHURT' : cond >= 0.35 ? 'INJURED' : 'CRITICAL';
    condEl.className = cond >= 0.7 ? 'green' : cond >= 0.35 ? 'amber' : 'red';

    const bars = clamp(Math.ceil((d.noise / 100) * 6), d.noise > 1.5 ? 1 : 0, 6);
    document.getElementById('scavNoiseVal').textContent = `${d.noise < 20 ? 'LOW' : d.noise < 45 ? 'RISING' : d.noise < 70 ? 'LOUD' : d.noise < 86 ? 'VERY LOUD' : 'DEAFENING'} · ${bars}/6`;
    const seg = document.querySelectorAll('#scavNoiseBars i');
    seg.forEach((el, i) => { el.className = i < bars ? (bars >= 5 ? 'hot' : 'on') : ''; });
    document.getElementById('scavNoiseNote').textContent = d.noise < 12 ? 'Wind covers your steps.' : d.noise < 35 ? 'Quiet steps. Crouch to stay hidden.' : d.noise < 60 ? 'Infected are listening.' : 'They know where you are.';
    const tag = document.getElementById('scavTag');
    if (tag) { tag.textContent = bars <= 1 ? 'QUIET' : bars <= 3 ? 'RISING' : bars <= 4 ? 'LOUD' : 'EXPOSED'; tag.className = 'tag ' + (bars >= 5 ? 'red' : bars >= 4 ? 'amber' : ''); }
    const kicker = document.getElementById('scavKicker');
    if (kicker) kicker.textContent = `Active run · Day ${d.run.startedDay} · ${HF.State.clock()}`;
    HF.UI.updateHudTime();
    S.drawMinimap();
  };

  /* ---------- actions ---------- */
  S.toggleCrouch = function () {
    const d = S.d; if (!d || d.over) return;
    d.crouched = !d.crouched;
    document.getElementById('btnCrouch').classList.toggle('active', d.crouched);
    HF.Audio.play('ui');
    HF.UI.toast(d.crouched ? 'Crouched. Steps are quiet and harder to see.' : 'Standing. You move faster and louder.', 'info');
  };

  S.doUse = function () {
    const d = S.d; if (!d || d.over || HF.game.paused) return;
    if (d.search) { S.cancelSearch('Stopped'); return; }
    const f = d.focus;
    if (!f) { HF.UI.toast('Move closer to a crate, a lost pack, or the truck.', 'info'); return; }
    if (f.kind === 'truck') { S.leaveSite(); return; }
    if (f.kind === 'bag') { recoverBag(f.bag); return; }
    if (f.kind === 'container') S.startSearch(f.cont);
  };

  S.startSearch = function (cont) {
    const d = S.d, p = d.player;
    if (HF.State.usedSlots(d.pack) >= d.cap) { HF.UI.toast('Pack is full. Bring loot home or recover a pack first.', 'warn'); HF.Audio.play('ui'); return; }
    const loot = HF.State.containerLoot(d.site.id, cont.id); if (!loot.length) return;
    S.cancelSearch();
    d.search = { id: cont.id, cont, t: 0, dur: cont.duration, noise: cont.noise };
    p.face = Math.atan2(cont.y - p.y, cont.x - p.x);
    HF.Audio.play('search');
    S.syncUseButton(); S.updateRunPanel();
  };
  S.cancelSearch = function (why) {
    const d = S.d; if (!d || !d.search) return;
    d.search = null;
    document.getElementById('btnUse').classList.remove('searching');
    S.syncUseButton();
    if (why === 'Moved') HF.UI.toast('Search cancelled.', 'info');
    S.updateRunPanel();
  };

  function packLootFromContainer(cont) {
    const d = S.d;
    let free = d.cap - HF.State.usedSlots(d.pack);
    const loot = HF.State.containerLoot(d.site.id, cont.id).map((x) => ({ type: x.type, qty: x.qty }));
    const leftover = [], got = [];
    for (const it of loot) {
      if (free <= 0) { leftover.push(it); continue; }
      if (it.type === 'ammo') {
        const bundles = Math.ceil(it.qty / 4); const take = Math.min(bundles, free);
        if (take > 0) { d.pack.ammo += take * 4; got.push(take * 4 + ' ammo'); free -= take; }
        if (take < bundles) leftover.push({ type: 'ammo', qty: it.qty - take * 4 });
      } else {
        const take = Math.min(it.qty, free);
        if (take > 0) { d.pack[it.type] += take; got.push(take + ' ' + HF.ITEMS[it.type].label.toLowerCase()); free -= take; }
        if (take < it.qty) leftover.push({ type: it.type, qty: it.qty - take });
      }
    }
    HF.State.setContainerLoot(d.site.id, cont.id, leftover);
    return { got, leftover };
  }

  S.finishSearch = function () {
    const d = S.d; const s = d.search; if (!s) return;
    const cont = s.cont; d.search = null; d.lastAction = 0;
    document.getElementById('btnUse').classList.remove('searching');
    const res = packLootFromContainer(cont);
    if (res.got.length) {
      HF.Audio.play('pickup');
      HF.UI.toast(`Found ${res.got.join(', ')}.` + (res.leftover.length ? ' Pack full: some loot stayed behind.' : ''), res.leftover.length ? 'warn' : 'good');
      floater(cont.x, cont.y - 26, '+' + res.got.join(' + ').toUpperCase(), '#f0a63a');
      awardXP(1, cont.x, cont.y - 10);
    } else {
      HF.Audio.play('ui');
      HF.UI.toast('Pack is full. Nothing more fits.', 'warn');
    }
    d.run.rifleAmmo = d.rifleAmmo; d.run.weaponMode = d.weaponMode;
    S.updateRunPanel(); S.updateFocus(); S.updateHud(); S.updateQuickbar();
  };

  function awardXP(n, x, y) {
    const d = S.d, surv = d.surv, before = surv.level;
    const leveled = HF.State.addXP(surv, n);
    surv.health = Math.max(1, Math.ceil(d.player.hp));
    if (leveled && surv.level > before) {
      d.player.maxHp = surv.maxHealth; d.player.maxStamina = surv.maxStamina;
      d.player.hp = Math.min(d.player.maxHp, d.player.hp + 15);
      floater(x, y - 22, `LEVEL ${surv.level}`, '#ffc160');
      HF.UI.toast(`${surv.name.split(' ')[0]} reached Level ${surv.level}. Max health and stamina up.`, 'good');
      HF.Audio.play('pickupBig');
    }
  }

  S.useQuick = function (slot) {
    const d = S.d; if (!d || d.over) return;
    const p = d.player, surv = d.surv;
    if (slot === 'bandage') {
      if (d.kit.bandage <= 0) { HF.UI.toast('No bandages left.', 'warn'); return; }
      if (p.hp >= p.maxHp - 0.5) { HF.UI.toast('Health is already full.', 'info'); return; }
      const heal = 35 + (surv.role === 'nurse' ? 15 : 0);
      d.kit.bandage -= 1; p.hp = Math.min(p.maxHp, p.hp + heal); surv.health = Math.ceil(p.hp);
      HF.Audio.play('bandage'); floater(p.x, p.y - 24, `+${heal} HEALTH`, '#a3b47b'); HF.UI.toast(`Bandaged (+${heal} health).`, 'good');
    } else if (slot === 'food') {
      if (d.kit.food <= 0) { HF.UI.toast('No food left.', 'warn'); return; }
      if (p.stamina >= p.maxStamina - 1) { HF.UI.toast('Stamina is already full.', 'info'); return; }
      d.kit.food -= 1; p.stamina = Math.min(p.maxStamina, p.stamina + 45); surv.stamina = p.stamina;
      HF.Audio.play('eat'); floater(p.x, p.y - 24, '+45 STAMINA', '#f0a63a'); HF.UI.toast('Ate some food (+45 stamina).', 'good');
    } else if (slot === 'molotov') {
      if (d.kit.molotov <= 0) { HF.UI.toast('No molotovs left.', 'warn'); return; }
      const alive = d.zombies.filter((z) => !z.dead);
      let best = null, bd = 230;
      for (const z of alive) { const dd = Math.hypot(z.x - p.x, z.y - p.y); if (dd < bd) { bd = dd; best = z; } }
      if (!best) { HF.UI.toast('No infected in reach. Save the bottle.', 'info'); return; }
      d.kit.molotov -= 1;
      d.fires.push({ x: best.x, y: best.y, r: 82, ttl: 4.4, tick: 0, seed: Math.random() * 10 });
      d.noise = Math.min(100, d.noise + 38); p.face = Math.atan2(best.y - p.y, best.x - p.x);
      HF.Audio.play('fire'); HF.UI.toast('Molotov away. The fire will draw them in.', 'warn');
    } else if (slot === 'weapon') {
      if (!d.hasRifle) { HF.UI.toast('Only the pry bar. Find a rifle from the truck kit on the map.', 'info'); return; }
      d.weaponMode = d.weaponMode === 'rifle' ? 'melee' : 'rifle'; d.run.weaponMode = d.weaponMode;
      HF.Audio.play('click'); HF.UI.toast(d.weaponMode === 'rifle' ? `Rifle up (${d.rifleAmmo} rounds). Loud, but it drops them fast.` : 'Pry bar up. Quiet work.', 'info');
    }
    S.updateQuickbar(); S.updateHud();
  };

  S.doStrike = function () {
    const d = S.d; if (!d || d.over || HF.game.paused || d.strikeCd > 0) return;
    const p = d.player, surv = d.surv;
    if (d.search) S.cancelSearch();
    if (d.weaponMode === 'rifle' && d.hasRifle) {
      if (d.rifleAmmo <= 0) {
        d.weaponMode = 'melee'; d.run.weaponMode = 'melee'; S.updateQuickbar();
        HF.UI.toast('Out of ammo. Pry bar ready.', 'warn'); return;
      }
      d.strikeCd = 0.55; d.rifleAmmo -= 1; d.run.rifleAmmo = d.rifleAmmo; d.lastAction = 0;
      d.noise = Math.min(100, d.noise + 55); d.muzzle = 0.09; HF.Audio.play('shot');
      // Auto-aim at the nearest infected with a clear line of fire.
      let target = null, bd = 440;
      for (const z of d.zombies) {
        if (z.dead) continue; const dd = Math.hypot(z.x - p.x, z.y - p.y);
        if (dd < bd && losClear(p.x, p.y, z.x, z.y)) { bd = dd; target = z; }
      }
      let ang = p.face;
      if (target) { ang = Math.atan2(target.y - p.y, target.x - p.x); p.face = ang; }
      const ex = p.x + Math.cos(ang) * (target ? bd : 320), ey = p.y + Math.sin(ang) * (target ? bd : 320);
      d.tracers.push({ x1: p.x + Math.cos(ang) * 16, y1: p.y + Math.sin(ang) * 16, x2: ex, y2: ey, ttl: 0.12, max: 0.12 });
      if (target) {
        target.aggro = true; if (target.state === 'idle') target.state = 'chase';
        target.lastKnown = { x: p.x, y: p.y }; target.lostT = 0;
        const dmg = 68 + (surv.level - 1) * 6;
        applyZombieDamage(target, dmg, ang, 'rifle');
      }
      // Gunfire wakes the whole site.
      for (const z of d.zombies) {
        if (z.dead) continue;
        if (Math.hypot(z.x - p.x, z.y - p.y) < 620 && z.state === 'idle') { z.state = 'investigate'; z.target = { x: p.x, y: p.y }; z.invT = 6; }
      }
      S.updateQuickbar(); S.updateHud();
      return;
    }
    // Melee swing.
    if (p.stamina < 8) { HF.UI.toast('Too tired to swing. Eat something or step back.', 'warn'); return; }
    p.stamina -= 12; d.lastAction = 0; d.strikeCd = 0.52;
    d.noise = Math.min(100, d.noise + 14); d.swing = { t: 0, dur: 0.22, angle: p.face }; HF.Audio.play('swing');
    const range = 84, arc = 1.12;
    let hitCount = 0;
    const dmg = 32 + (surv.role === 'mechanic' ? 8 : 0) + (surv.level - 1) * 4;
    for (const z of d.zombies) {
      if (z.dead) continue;
      const zd = Z[z.type]; const dd = Math.hypot(z.x - p.x, z.y - p.y);
      if (dd <= range + zd.r && angleDiff(Math.atan2(z.y - p.y, z.x - p.x), p.face) <= arc) {
        applyZombieDamage(z, dmg, p.face, 'melee'); hitCount++;
      }
    }
    if (hitCount > 0) { HF.Audio.play('hit'); d.shake = Math.max(d.shake, 0.4); }
    S.updateHud();
  };

  S.doShove = function () {
    const d = S.d; if (!d || d.over || HF.game.paused || d.shoveCd > 0) return;
    const p = d.player;
    if (d.search) S.cancelSearch();
    if (p.stamina < 6) { HF.UI.toast('Too tired to shove.', 'warn'); return; }
    p.stamina -= 8; d.lastAction = 0; d.shoveCd = 1.5; d.noise = Math.min(100, d.noise + 10);
    d.shock = { t: 0, dur: 0.28, angle: p.face }; HF.Audio.play('shove');
    for (const z of d.zombies) {
      if (z.dead) continue; const zd = Z[z.type]; const dd = Math.hypot(z.x - p.x, z.y - p.y);
      if (dd <= 98 + zd.r && angleDiff(Math.atan2(z.y - p.y, z.x - p.x), p.face) <= 1.3) {
        const a = Math.atan2(z.y - p.y, z.x - p.x);
        z.x += Math.cos(a) * 54; z.y += Math.sin(a) * 54; collide(z, zd.r);
        z.stun = Math.max(z.stun, z.type === 'brute' ? 0.6 : 1.35);
        z.state = 'chase'; z.aggro = true; z.lastKnown = { x: p.x, y: p.y }; z.lostT = 0;
      }
    }
    S.updateHud();
  };

  function applyZombieDamage(z, dmg, angle, kind) {
    const d = S.d; if (z.dead) return;
    z.hp -= dmg; z.hitFlash = 0.16; z.aggro = true;
    if (z.state === 'idle') z.state = 'chase';
    z.lastKnown = { x: d.player.x, y: d.player.y }; z.lostT = 0;
    if (z.hp <= 0) { killZombie(z, kind); return; }
    const push = kind === 'rifle' ? 10 : 22;
    z.x += Math.cos(angle) * push; z.y += Math.sin(angle) * push; collide(z, Z[z.type].r);
    z.stun = Math.max(z.stun, kind === 'rifle' ? 0.45 : 0.3);
  }

  function killZombie(z, kind) {
    const d = S.d, surv = d.surv, zd = Z[z.type];
    z.dead = true; z.deadT = 0; z.hp = 0;
    surv.kills += 1; HF.State.state.stats.kills += 1;
    d.decals.push({ x: z.x + rand(-4, 4), y: z.y + rand(-4, 4), rx: 13 + rand(0, 9) * (z.type === 'brute' ? 1.5 : 1), ry: 8 + rand(0, 6), rot: Math.random() * 3, a: 0.34 });
    if (d.decals.length > 26) d.decals.shift();
    floater(z.x, z.y - 22, `+${zd.xp} XP`, '#f0a63a');
    HF.Audio.play('kill');
    awardXP(zd.xp, z.x, z.y);
    d.shake = Math.max(d.shake, kind === 'fire' ? 0.2 : 0.5);
  }

  function damagePlayer(amount, z) {
    const d = S.d, p = d.player; if (d.over) return;
    p.hp -= amount; d.hurtFlash = 1; d.shake = 1; d.lastAction = 0;
    if (d.search) S.cancelSearch('Hit');
    d.surv.health = Math.max(0, Math.ceil(p.hp));
    HF.Audio.play('hurt'); floater(p.x, p.y - 26, `-${amount}`, '#dd6455');
    if (p.hp <= 0) { die('Infected'); return; }
    if (p.hp / p.maxHp < 0.35 && !d.critWarned) { d.critWarned = true; HF.UI.toast('Critical. Use a bandage (Q1) or get to the truck.', 'bad'); }
    S.updateHud();
  }

  function recoverBag(bag) {
    const d = S.d, p = d.player;
    let free = d.cap - HF.State.usedSlots(d.pack);
    // Kit and weapon first: they do not use pack slots.
    let extras = [];
    if (bag.kit.bandage > 0) { d.kit.bandage += bag.kit.bandage; extras.push(bag.kit.bandage + ' bandages'); bag.kit.bandage = 0; }
    if (bag.kit.food > 0) { d.kit.food += bag.kit.food; extras.push(bag.kit.food + ' food'); bag.kit.food = 0; }
    if (bag.kit.molotov > 0) { d.kit.molotov += bag.kit.molotov; extras.push(bag.kit.molotov + ' molotovs'); bag.kit.molotov = 0; }
    if (bag.kit.hasRifle) {
      if (!d.hasRifle) { d.hasRifle = true; d.weaponMode = 'rifle'; extras.push('a rifle'); }
      d.rifleAmmo += bag.kit.rifleAmmo || 0; bag.kit.rifleAmmo = 0; bag.kit.hasRifle = false;
      d.run.hasRifle = d.hasRifle; d.run.rifleAmmo = d.rifleAmmo; d.run.weaponMode = d.weaponMode;
    }
    // Pack ammo comes in four-round bundles.
    let moved = 0;
    const bundles = Math.ceil(bag.pack.ammo / 4);
    if (bundles > 0 && free > 0) {
      const take = Math.min(bundles, free); d.pack.ammo += take * 4; bag.pack.ammo -= take * 4; free -= take; moved += take * 4;
      if (bag.pack.ammo <= 0) bag.pack.ammo = 0;
    }
    for (const k of ['food', 'meds', 'parts', 'fuel']) {
      if (free <= 0 || bag.pack[k] <= 0) continue;
      const take = Math.min(bag.pack[k], free); d.pack[k] += take; bag.pack[k] -= take; free -= take; moved += take;
    }
    const leftItems = HF.State.usedSlots(bag.pack);
    if (leftItems <= 0) {
      const i = HF.State.state.bags.indexOf(bag); if (i >= 0) HF.State.state.bags.splice(i, 1);
      const j = d.bags.indexOf(bag); if (j >= 0) d.bags.splice(j, 1);
      HF.Audio.play('pickupBig');
      HF.UI.toast(`Recovered ${bag.owner.split(' ')[0]}’s pack.` + (extras.length ? ' Took ' + extras.join(', ') + '.' : ''), 'good');
      floater(p.x, p.y - 30, 'PACK RECOVERED', '#a3b47b');
    } else {
      HF.Audio.play('pickup');
      HF.UI.toast(`Recovered ${moved + extras.length ? (moved > 0 ? moved + ' items' : '') + (extras.length ? ' and ' + extras.join(', ') : '') : 'nothing'}. ${leftItems} item${leftItems === 1 ? '' : 's'} left in the pack.`, 'warn');
    }
    d.run.pack = d.pack;
    awardXP(2, bag.x, bag.y - 10);
    S.updateRunPanel(); S.updateFocus(); S.updateHud(); S.updateQuickbar();
  }

  function floater(x, y, text, color) { S.d.floaters.push({ x, y, text, color: color || '#ece7d8', ttl: 1.25, max: 1.25 }); }

  S.leaveSite = function () {
    const d = S.d; if (!d || d.over) return;
    d.run.rifleAmmo = d.rifleAmmo; d.run.weaponMode = d.weaponMode; d.run.kit = d.kit; d.run.pack = d.pack;
    d.surv.health = Math.max(1, Math.ceil(d.player.hp));
    d.surv.stamina = d.player.stamina;
    d.over = true;
    const cb = d.onLeave;
    S.stop();
    HF.Audio.play('ui');
    if (cb) cb();
  };

  function die(cause) {
    const d = S.d; if (!d || d.over) return;
    d.over = true; d.player.hp = 0; d.surv.health = 0;
    d.run.deathX = d.player.x; d.run.deathY = d.player.y;
    d.run.rifleAmmo = d.rifleAmmo; d.run.weaponMode = d.weaponMode; d.run.kit = d.kit; d.run.pack = d.pack;
    d.run.hasRifle = d.hasRifle;
    HF.Audio.play('death');
    const cb = d.onDeath;
    S.stop();
    if (cb) cb(cause || 'Infected');
  }

  /* ---------- simulation ---------- */
  S.loop = function (ts) {
    if (!S.active) return;
    S.raf = requestAnimationFrame(S.loop);
    let dt = (ts - S.last) / 1000; S.last = ts;
    if (dt > 0.06) dt = 0.06;
    if (HF.game.paused || HF.UI.modalOpen()) { S.keys = {}; S.joy = { x: 0, y: 0, mag: 0 }; return; }
    S.update(dt);
    if (!S.active || !S.d) return;
    if (HF.Scavenge3D && HF.Scavenge3D.active) HF.Scavenge3D.render(S.d);
    else S.render();
    if (ts - S.d.hudT > 95) { S.d.hudT = ts; S.updateHud(); }
  };

  S.update = function (dt) {
    const d = S.d, p = d.player, surv = d.surv, site = d.def;
    if (!d || d.over) return;
    const night = HF.State.nightFactor();
    d.t += dt;
    d.strikeCd = Math.max(0, d.strikeCd - dt); d.shoveCd = Math.max(0, d.shoveCd - dt);
    d.lastAction += dt; d.stepT -= dt; d.growlT -= dt; d.muzzle = Math.max(0, d.muzzle - dt);
    d.hurtFlash = Math.max(0, d.hurtFlash - dt * 2.2); d.shake = Math.max(0, d.shake - dt * 2.4);
    if (Math.random() < dt * 19) d.particles.push({ x: rand(0, C.WORLD_W), y: 0, vx: rand(-8, 8), vy: rand(60, 110), ttl: rand(0.5, 1.1), max: 1.1, kind: 'rain' });
    HF.State.advanceClock(dt * 0.82);

    S.updateFocus();
    const mi = moveInput();
    // Search locks you in place.
    if (d.search) {
      if (mi.mag > 0.3) { S.cancelSearch('Moved'); }
      else {
        d.search.t += dt; d.noise = Math.min(100, d.noise + d.search.noise * dt);
        if (d.search.t >= d.search.dur) S.finishSearch();
      }
    }
    // Move.
    let moving = false;
    if (!d.search && mi.mag > 0.06) {
      const low = p.stamina < 10 ? 0.82 : 1;
      const spd = 138 * (d.crouched ? 0.55 : 1) * low;
      p.x += mi.x * spd * dt; p.y += mi.y * spd * dt; p.face = Math.atan2(mi.y, mi.x);
      collide(p, p.r); moving = true; p.anim += dt * (d.crouched ? 6 : 11);
      if (!d.crouched) {
        const gain = 6.4 + 3.4 * Math.max(0, mi.mag - 0.82) / 0.18;
        d.noise = Math.min(100, d.noise + gain * dt * (surv.role === 'lookout' ? 0.7 : 1));
      } else d.noise = Math.min(100, d.noise + 0.7 * dt);
    } else if (!d.search) {
      d.noise = Math.max(0, d.noise - dt * (d.crouched ? 16 : 11));
    }
    p.moving = moving;
    if (moving && d.stepT <= 0) { d.stepT = d.crouched ? 0.56 : 0.36; HF.Audio.play('step'); }
    if (d.lastAction > 0.9 && !d.search) p.stamina = Math.min(p.maxStamina, p.stamina + (d.crouched ? 18 : 13) * dt);

    // Swing / shock visuals.
    if (d.swing) { d.swing.t += dt; if (d.swing.t >= d.swing.dur) d.swing = null; }
    if (d.shock) { d.shock.t += dt; if (d.shock.t >= d.shock.dur) d.shock = null; }
    for (const f of d.floaters) { f.ttl -= dt; f.y -= dt * 22; }
    d.floaters = d.floaters.filter((f) => f.ttl > 0);
    for (const tr of d.tracers) tr.ttl -= dt;
    d.tracers = d.tracers.filter((tr) => tr.ttl > 0);
    for (const pt of d.particles) { pt.ttl -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; }
    d.particles = d.particles.filter((pt) => pt.ttl > 0);

    // Fires.
    for (const f of d.fires) {
      f.ttl -= dt; f.tick += dt;
      if (f.tick >= 0.28) {
        f.tick = 0;
        for (const z of d.zombies) {
          if (z.dead) continue; const zd = Z[z.type];
          if (Math.hypot(z.x - f.x, z.y - f.y) <= f.r + zd.r * 0.5) {
            applyZombieDamage(z, 22, Math.atan2(z.y - f.y, z.x - f.x), 'fire');
            z.lastKnown = { x: p.x, y: p.y };
          }
        }
      }
    }
    d.fires = d.fires.filter((f) => f.ttl > 0);
    if (d.over) return;

    // Infected.
    const hearBase = 14 + d.noise * 2.45;
    for (const z of d.zombies) {
      if (z.dead) { z.deadT += dt; continue; }
      const zd = Z[z.type];
      z.hitFlash = Math.max(0, z.hitFlash - dt); z.atkCd = Math.max(0, z.atkCd - dt); z.growlT -= dt;
      if (z.stun > 0) { z.stun -= dt; continue; }
      const dx = p.x - z.x, dy = p.y - z.y, dd = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
      const sight = zd.sight * (d.crouched ? 0.58 : 1) * (1 - night * 0.16);
      const clear = dd < sight * 1.7 ? losClear(z.x, z.y, p.x, p.y) : false;
      let mvx = 0, mvy = 0, spd = 0;
      for (const q of [z]) { q.canSee = dd < sight && clear; }
      if (z.state === 'idle') {
        if (dd < sight && clear) {
          z.state = 'chase'; z.aggro = true; z.lastKnown = { x: p.x, y: p.y }; z.lostT = 0;
          if (d.growlT <= 0) { d.growlT = 1.8; HF.Audio.play('growl'); }
        } else if (d.noise > 12 && dd < hearBase * (z.type === 'runner' ? 1.12 : 1)) {
          z.state = 'investigate'; z.target = { x: p.x, y: p.y }; z.invT = 4.5; z.lastKnown = { x: p.x, y: p.y };
        } else {
          z.waitT -= dt;
          if (z.waitT <= 0) { z.target = { x: z.home.x + rand(-55, 55), y: z.home.y + rand(-45, 45) }; z.waitT = rand(1.6, 4.2); }
          const tx = z.target.x - z.x, ty = z.target.y - z.y, td = Math.hypot(tx, ty);
          if (td > 8) { mvx = tx / td; mvy = ty / td; spd = zd.speed * 0.34; z.face = Math.atan2(ty, tx); } else { z.waitT = Math.min(z.waitT, 0.6); }
        }
      }
      if (z.state === 'investigate') {
        z.invT -= dt;
        if (dd < sight && clear) { z.state = 'chase'; z.aggro = true; z.lastKnown = { x: p.x, y: p.y }; z.lostT = 0; }
        else if (d.noise > 12 && dd < hearBase * (z.type === 'runner' ? 1.12 : 1)) { z.target = { x: p.x, y: p.y }; z.invT = Math.max(z.invT, 3.4); }
        else if (z.invT <= 0) { z.state = 'idle'; z.waitT = rand(1, 2.5); z.target = { x: z.home.x, y: z.home.y }; }
        const tx = z.target.x - z.x, ty = z.target.y - z.y, td = Math.hypot(tx, ty);
        if (td > 16) { mvx = tx / td; mvy = ty / td; spd = zd.speed * 1.0; z.face = Math.atan2(ty, tx); }
        else if (d.noise <= 12) z.invT = Math.min(z.invT, 1.6);
      }
      if (z.state === 'chase') {
        z.aggro = true;
        const sees = dd < sight * 1.9 && clear;
        if (sees) { z.lastKnown = { x: p.x, y: p.y }; z.lostT = 0; }
        else z.lostT += dt * (d.noise > 26 ? 0.35 : 1);
        if (z.lostT > 2.6) { z.state = 'investigate'; z.target = { x: z.lastKnown.x, y: z.lastKnown.y }; z.invT = 4; z.aggro = false; }
        else {
          const hitDist = 31 + zd.r * 0.35;
          if (sees && dd < hitDist) {
            if (z.atkCd <= 0) { z.atkCd = z.type === 'runner' ? 0.95 : 1.2; z.stun = 0.18; damagePlayer(zd.damage, z); if (d.over) return; }
            z.face = ang;
          } else {
            const tx = (sees ? p.x : z.lastKnown.x) - z.x, ty = (sees ? p.y : z.lastKnown.y) - z.y, td = Math.hypot(tx, ty) || 1;
            mvx = tx / td; mvy = ty / td; spd = zd.chase; z.face = Math.atan2(mvy, mvx);
          }
        }
      }
      if (spd > 0) { z.x += mvx * spd * dt; z.y += mvy * spd * dt; collide(z, zd.r); }
      if (z.growlT <= 0 && z.state !== 'idle' && dd < 440) { z.growlT = rand(2.4, 4.6) * (z.type === 'runner' ? 0.6 : 1); if (d.growlT <= 0) { d.growlT = 0.8; HF.Audio.play('growl'); } }
    }
    if (d.over) return;

    // Camera follow.
    const zoom = d.cam.zoom, vw = d.vw, vh = d.vh;
    const tx = clamp(p.x, vw / 2, C.WORLD_W - vw / 2), ty = clamp(p.y, vh / 2, C.WORLD_H - vh / 2);
    const k = 1 - Math.exp(-7 * dt);
    d.cam.x += (tx - d.cam.x) * k; d.cam.y += (ty - d.cam.y) * k;
  };

  /* ---------- minimap ---------- */
  S.drawMinimap = function () {
    const d = S.d, c = S.mini, ctx = S.mctx; if (!d || !c || !ctx) return;
    const r = c.getBoundingClientRect(); if (r.width < 2) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(r.width), H = Math.round(r.height);
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const sc = Math.min(W / C.WORLD_W, H / C.WORLD_H), ox = (W - C.WORLD_W * sc) / 2, oy = (H - C.WORLD_H * sc) / 2;
    ctx.fillStyle = 'rgba(8,12,10,.92)'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(ox, oy); ctx.scale(sc, sc);
    ctx.fillStyle = '#24312b'; ctx.fillRect(0, 0, C.WORLD_W, C.WORLD_H);
    ctx.fillStyle = '#313938'; ctx.fillRect(0, d.def.roadY, C.WORLD_W, C.WORLD_H - d.def.roadY);
    for (const f of d.def.floors) { ctx.fillStyle = '#4b4a3f'; ctx.fillRect(f.x, f.y, f.w, f.h); }
    ctx.fillStyle = '#181d19'; for (const w of d.def.walls) ctx.fillRect(w.x, w.y, w.w, w.h);
    ctx.strokeStyle = 'rgba(236,231,216,.14)'; ctx.lineWidth = 4; ctx.strokeRect(4, 4, C.WORLD_W - 8, C.WORLD_H - 8);
    // truck
    const tr = d.def.truck; ctx.fillStyle = '#d8d2be'; rr(ctx, tr.x - 46, tr.y - 18, 92, 36, 6); ctx.fill();
    // containers
    for (const cn of d.def.containers) {
      const loot = HF.State.containerLoot(d.site.id, cn.id);
      ctx.fillStyle = loot.length ? '#f0a63a' : 'rgba(170,176,160,.35)';
      ctx.fillRect(cn.x - 17, cn.y - 13, 34, 26);
    }
    // zombies (nearby ones only)
    for (const z of d.zombies) {
      if (z.dead) continue; if (Math.hypot(z.x - d.player.x, z.y - d.player.y) > 620 && z.state === 'idle') continue;
      ctx.fillStyle = z.state === 'chase' ? '#ff6b5b' : 'rgba(221,100,85,.55)';
      ctx.beginPath(); ctx.arc(z.x, z.y, 15, 0, Math.PI * 2); ctx.fill();
    }
    // fire
    for (const f of d.fires) { ctx.strokeStyle = 'rgba(240,166,58,.7)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.stroke(); }
    // lost packs: large highlight with pulse
    const pulse = 0.5 + 0.5 * Math.sin(d.t * 5);
    for (const b of d.bags) {
      ctx.strokeStyle = `rgba(255,193,96,${0.35 + 0.45 * pulse})`; ctx.lineWidth = 14; ctx.beginPath(); ctx.arc(b.x, b.y, 62 + pulse * 22, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(10,14,12,.95)'; ctx.beginPath(); ctx.arc(b.x, b.y, 56, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffc160'; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(b.x, b.y, 56, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffc160'; rr(ctx, b.x - 28, b.y - 24, 56, 50, 10); ctx.fill();
      ctx.fillStyle = '#1b1608'; ctx.font = '700 46px "IBM Plex Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', b.x, b.y + 3);
    }
    ctx.textBaseline = 'alphabetic';
    // player
    ctx.fillStyle = '#0b100e'; ctx.beginPath(); ctx.arc(d.player.x, d.player.y, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f0a63a'; ctx.beginPath(); ctx.arc(d.player.x, d.player.y, 22, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(240,166,58,.5)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(d.player.x, d.player.y, 36 + pulse * 8, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    if (d.bags.length) {
      ctx.fillStyle = 'rgba(8,12,10,.85)'; rr(ctx, 4, 4, 98, 20, 2); ctx.fill();
      ctx.fillStyle = '#ffc160'; ctx.font = '600 10px "IBM Plex Mono", monospace'; ctx.textAlign = 'left'; ctx.fillText('PACK MARKED', 9, 18);
    }
    ctx.fillStyle = 'rgba(8,12,10,.82)'; rr(ctx, W - 52, H - 22, 48, 18, 2); ctx.fill();
    ctx.fillStyle = '#aab0a0'; ctx.font = '600 9px "IBM Plex Mono", monospace'; ctx.textAlign = 'center'; ctx.fillText('SITE', W - 28, H - 9);
  };

  /* ---------- render ---------- */
  S.render = function () {
    const c = S.canvas, ctx = S.ctx, d = S.d; if (!c || !ctx || !d) return;
    S.resize();
    const w = S.w, h = S.h, dpr = S.dpr, cam = d.cam, zoom = cam.zoom;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const st = HF.State.state, def = d.def, p = d.player;
    const night = HF.State.nightFactor();
    const weather = HF.State.weather();
    const sx = (Math.random() - 0.5) * 14 * d.shake, sy = (Math.random() - 0.5) * 12 * d.shake;
    const ox = w / 2 - cam.x * zoom + sx, oy = h / 2 - cam.y * zoom + sy;
    const w2s = (x, y) => [(x - cam.x) * zoom + w / 2 + sx, (y - cam.y) * zoom + h / 2 + sy];
    const inView = (x, y, m) => x > cam.x - d.vw / 2 - m && x < cam.x + d.vw / 2 + m && y > cam.y - d.vh / 2 - m && y < cam.y + d.vh / 2 + m;

    ctx.fillStyle = '#1b2420'; ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, ox * dpr, oy * dpr);

    // ground
    ctx.fillStyle = def.ground; ctx.fillRect(0, 0, C.WORLD_W, C.WORLD_H);
    for (const pa of d.patches) {
      ctx.fillStyle = pa.light ? 'rgba(122,142,114,.06)' : 'rgba(8,14,11,.16)';
      ctx.beginPath(); ctx.ellipse(pa.x, pa.y, pa.rx, pa.ry, 0.3, 0, Math.PI * 2); ctx.fill();
    }
    // road
    ctx.fillStyle = '#343b3a'; ctx.fillRect(0, def.roadY, C.WORLD_W, C.WORLD_H - def.roadY);
    ctx.fillStyle = '#2b3130'; ctx.fillRect(0, def.roadY, C.WORLD_W, 18); ctx.fillStyle = 'rgba(210,203,181,.32)'; ctx.fillRect(0, def.roadY + 5, C.WORLD_W, 3);
    ctx.fillStyle = 'rgba(218,188,106,.45)'; for (let x = 24; x < C.WORLD_W; x += 84) ctx.fillRect(x, 812, 44, 5);
    ctx.strokeStyle = 'rgba(10,14,13,.45)'; ctx.lineWidth = 2;
    for (let i = 0; i < 13; i++) { const x = 40 + i * 107, y = def.roadY + 34 + ((i * 47) % 120); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 22, y + 9); ctx.lineTo(x + 36, y + 4); ctx.lineTo(x + 58, y + 16); ctx.stroke(); }
    // parking apron
    ctx.fillStyle = '#393f3d'; rr(ctx, 935, 576, 362, def.roadY - 566, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(218,204,168,.22)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(970, 586); ctx.lineTo(970, def.roadY - 8); ctx.stroke();
    // decor puddles on road
    for (const dc of def.decor) {
      if (dc.kind === 'puddle') {
        ctx.fillStyle = night > 0.4 ? 'rgba(72,98,104,.42)' : 'rgba(92,114,118,.46)';
        ctx.beginPath(); ctx.ellipse(dc.x, dc.y, dc.rx, dc.ry, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(190,210,207,.12)';
        ctx.beginPath(); ctx.ellipse(dc.x - dc.rx * 0.2, dc.y - dc.ry * 0.25, dc.rx * 0.5, dc.ry * 0.35, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    // floors
    for (const f of def.floors) {
      if (!inView(f.x + f.w / 2, f.y + f.h / 2, Math.max(f.w, f.h))) continue;
      ctx.fillStyle = f.color; ctx.fillRect(f.x, f.y, f.w, f.h);
      // floor texture lines
      ctx.strokeStyle = 'rgba(10,12,10,.16)'; ctx.lineWidth = 1.5;
      for (let y = f.y + 26; y < f.y + f.h; y += 26) { ctx.beginPath(); ctx.moveTo(f.x, y); ctx.lineTo(f.x + f.w, y); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(10,12,10,.25)'; ctx.lineWidth = 6; ctx.strokeRect(f.x, f.y, f.w, f.h);
      if (f.label) {
        ctx.save(); ctx.fillStyle = 'rgba(236,231,216,.09)'; ctx.font = '700 44px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(f.label, f.x + f.w / 2, f.y + f.h * 0.56); ctx.restore();
      }
    }
    // door mats
    for (const m of def.mats) { ctx.fillStyle = '#5d4f3c'; ctx.fillRect(m.x, m.y, m.w, m.h); ctx.fillStyle = 'rgba(240,166,58,.25)'; ctx.fillRect(m.x + 4, m.y + 3, m.w - 8, 2); }

    // trees
    for (const t of d.trees) {
      if (!inView(t.x, t.y, 70)) continue;
      drawTree(ctx, t, night);
    }
    // props
    for (const pr of def.props) drawProp(ctx, pr);

    // walls
    for (const wl of def.walls) {
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(wl.x + 6, wl.y + 7, wl.w, wl.h);
      ctx.fillStyle = night > 0.5 ? '#151513' : '#1d1c18'; ctx.fillRect(wl.x, wl.y, wl.w, wl.h);
      ctx.fillStyle = 'rgba(150,134,104,.28)'; ctx.fillRect(wl.x, wl.y, wl.w, Math.min(3, wl.h)); ctx.fillRect(wl.x, wl.y, Math.min(3, wl.w), wl.h);
    }
    for (const wd of def.windowDots) { ctx.fillStyle = 'rgba(142,178,175,.55)'; ctx.fillRect(wd.x, wd.y, wd.w, wd.h); }

    // decals (blood)
    for (const dc of d.decals) {
      ctx.save(); ctx.translate(dc.x, dc.y); ctx.rotate(dc.rot); ctx.fillStyle = `rgba(84,24,19,${dc.a})`;
      ctx.beginPath(); ctx.ellipse(0, 0, dc.rx, dc.ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(dc.rx * 0.8, dc.ry * 0.4, dc.rx * 0.3, dc.ry * 0.3, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }

    // containers
    for (const cn of def.containers) {
      if (!inView(cn.x, cn.y, 60)) continue;
      drawContainer(ctx, cn, !HF.State.containerLoot(d.site.id, cn.id).length, d, p, night);
    }

    // truck
    if (inView(def.truck.x, def.truck.y, 100)) drawSiteTruck(ctx, def.truck, night, d);

    // fires (glow + base)
    for (const f of d.fires) {
      const gr = ctx.createRadialGradient(f.x, f.y, 4, f.x, f.y, f.r * 1.3);
      gr.addColorStop(0, 'rgba(255,156,54,.46)'); gr.addColorStop(0.55, 'rgba(220,96,34,.2)'); gr.addColorStop(1, 'rgba(220,96,34,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 1.3, 0, Math.PI * 2); ctx.fill();
    }

    // lost packs
    for (const b of d.bags) {
      if (!inView(b.x, b.y, 60)) continue;
      const pulse = 0.5 + 0.5 * Math.sin(d.t * 4.6);
      ctx.strokeStyle = `rgba(255,193,96,${0.16 + 0.24 * pulse})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(b.x, b.y, 26 + pulse * 8, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(b.x + 3, b.y + 8, 19, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(-0.12);
      ctx.fillStyle = '#6f6045'; rr(ctx, -13, -15, 26, 30, 7); ctx.fill(); ctx.strokeStyle = '#ffc160'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#8b7957'; rr(ctx, -11, -11, 22, 11, 4); ctx.fill(); ctx.fillStyle = '#2a2a24'; rr(ctx, -5, -19, 10, 6, 3); ctx.fill(); ctx.restore();
    }

    // zombies + player sorted by depth
    const actors = d.zombies.filter((z) => inView(z.x, z.y, 50) && (!z.dead || z.deadT < 0.5)).map((z) => ({ y: z.y, z }));
    actors.push({ y: p.y, player: true });
    actors.sort((a, b) => a.y - b.y);
    for (const a of actors) { if (a.player) drawPlayer(ctx, d, night); else drawZombie(ctx, a.z, d); }

    // fire flames above actors
    for (const f of d.fires) {
      for (let i = 0; i < 7; i++) {
        const fx = f.x + Math.sin(d.t * 5 + i * 2.1 + f.seed) * f.r * 0.55, fy = f.y + Math.cos(d.t * 4 + i * 1.7) * f.r * 0.35;
        const hgt = 14 + 12 * Math.abs(Math.sin(d.t * 8 + i * 1.3));
        const al = clamp(f.ttl / 1.2, 0, 1) * (0.55 + 0.3 * Math.sin(d.t * 12 + i));
        ctx.fillStyle = i % 2 ? `rgba(255,180,74,${al})` : `rgba(235,102,44,${al})`;
        ctx.beginPath(); ctx.moveTo(fx - 7, fy); ctx.quadraticCurveTo(fx - 3, fy - hgt * 0.6, fx + Math.sin(d.t * 9 + i) * 4, fy - hgt); ctx.quadraticCurveTo(fx + 5, fy - hgt * 0.5, fx + 7, fy); ctx.closePath(); ctx.fill();
      }
    }
    // tracers, muzzle flash, swing arcs
    for (const tr of d.tracers) {
      ctx.strokeStyle = `rgba(255,224,170,${clamp(tr.ttl / tr.max, 0, 1)})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(tr.x1, tr.y1); ctx.lineTo(tr.x2, tr.y2); ctx.stroke();
    }
    if (d.muzzle > 0) { const m = d.weaponMode === 'rifle' ? 1 : 0; if (m) { const a = d.player.face; const mx = p.x + Math.cos(a) * 22, my = p.y + Math.sin(a) * 22; const g = ctx.createRadialGradient(mx, my, 1, mx, my, 38); g.addColorStop(0, 'rgba(255,236,170,.95)'); g.addColorStop(0.4, 'rgba(255,178,72,.55)'); g.addColorStop(1, 'rgba(255,170,60,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(mx, my, 38, 0, Math.PI * 2); ctx.fill(); } }
    if (d.swing) {
      const sw = d.swing, prog = sw.t / sw.dur, a = sw.angle + (-0.95 + prog * 1.9);
      ctx.strokeStyle = `rgba(255,224,170,${(1 - prog) * 0.85})`; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(p.x, p.y, 62, a - 0.55, a + 0.55); ctx.stroke();
    }
    if (d.shock) {
      const sh = d.shock, prog = sh.t / sh.dur, a = sh.angle;
      ctx.strokeStyle = `rgba(236,231,216,${(1 - prog) * 0.55})`; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(p.x, p.y, 42 + prog * 44, a - 0.95, a + 0.95); ctx.stroke();
    }
    // search progress ring around container
    if (d.search) {
      const cn = d.search.cont, prog = clamp(d.search.t / d.search.dur, 0, 1);
      const r = Math.max(cn.w, cn.h) / 2 + 22;
      ctx.strokeStyle = 'rgba(8,12,10,.6)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(cn.x, cn.y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#f0a63a'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(cn.x, cn.y, r, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(240,166,58,.9)'; ctx.font = '600 11px "IBM Plex Mono", monospace'; ctx.textAlign = 'center'; ctx.fillText(Math.round(prog * 100) + '%', cn.x, cn.y - r - 9);
    }
    ctx.restore();

    // --- darkness and lights, in screen space ---
    if (night > 0) {
      ctx.fillStyle = `rgba(4,9,13,${(night * 0.58).toFixed(3)})`; ctx.fillRect(0, 0, w, h);
      const glow = (gx, gy, gr, alpha, col) => {
        const [x, y] = w2s(gx, gy); const R = gr * zoom;
        if (x < -R || x > w + R || y < -R || y > h + R) return;
        const grd = ctx.createRadialGradient(x, y, 2, x, y, R);
        grd.addColorStop(0, `rgba(${col},${alpha})`); grd.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();
      };
      for (const l of d.lights) glow(l.x, l.y, l.r, l.a * (0.75 + night * 0.7), '255,188,100');
      // truck headlights
      if (d.run.lights !== false) {
        const tr = def.truck;
        glow(tr.x - 48, tr.y - 6, 200, 0.22, '255,214,140');
      }
      for (const f of d.fires) glow(f.x, f.y, f.r * 1.8 * clamp(f.ttl / 2, 0.3, 1), 0.32, '255,150,60');
      glow(p.x, p.y, 190, 0.12, '255,208,142');
    }

    // fog layers
    if (weather === 'Fog' || weather === 'Mist' || weather === 'Overcast' || weather === 'Drizzle' || weather === 'Rain') {
      const fogStrength = weather === 'Fog' ? 0.15 : weather === 'Mist' ? 0.09 : weather === 'Overcast' ? 0.05 : 0.04;
      ctx.fillStyle = `rgba(196,209,204,${fogStrength})`; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4; i++) {
        const fx = ((i * 0.27 + d.t * (0.012 + i * 0.004)) % 1.25 - 0.15) * w, fy = h * (0.28 + i * 0.18);
        const grd = ctx.createRadialGradient(fx, fy, 0, fx, fy, w * 0.33);
        grd.addColorStop(0, `rgba(203,214,205,${weather === 'Fog' ? 0.11 : 0.06})`); grd.addColorStop(1, 'rgba(203,214,205,0)');
        ctx.fillStyle = grd; ctx.beginPath(); ctx.ellipse(fx, fy, w * 0.38, h * 0.17, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    // rain
    if (weather === 'Rain' || weather === 'Drizzle') {
      const count = weather === 'Rain' ? 95 : 46;
      ctx.strokeStyle = 'rgba(205,220,222,.2)'; ctx.lineWidth = 1.1;
      for (let i = 0; i < count; i++) {
        const rx = ((i * 89 + d.t * (210 + (i % 5) * 28)) % (w + 80)) - 40, ry = ((i * 47 + d.t * (430 + (i % 3) * 80)) % (h + 60)) - 30;
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 5, ry + 15 + (i % 4) * 2); ctx.stroke();
      }
    }
    // close to death red vignette
    const low = 1 - clamp(p.hp / p.maxHp / 0.35, 0, 1);
    if (low > 0.05) {
      const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.7);
      vg.addColorStop(0, 'rgba(120,20,14,0)'); vg.addColorStop(1, `rgba(120,20,14,${(0.28 + 0.16 * Math.sin(d.t * 5)) * low})`);
      ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
    }
    // vignette
    const vg2 = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.max(w, h) * 0.72);
    vg2.addColorStop(0, 'rgba(0,0,0,0)'); vg2.addColorStop(1, 'rgba(2,5,4,.62)');
    ctx.fillStyle = vg2; ctx.fillRect(0, 0, w, h);
    const topShade = ctx.createLinearGradient(0, 0, 0, h * 0.18);
    topShade.addColorStop(0, 'rgba(3,6,5,.62)'); topShade.addColorStop(1, 'rgba(3,6,5,0)');
    ctx.fillStyle = topShade; ctx.fillRect(0, 0, w, h * 0.18);
    if (d.hurtFlash > 0) { ctx.fillStyle = `rgba(200,50,38,${(d.hurtFlash * 0.26).toFixed(3)})`; ctx.fillRect(0, 0, w, h); }

    // --- screen-space world markers and floating text ---
    for (const b of d.bags) {
      const [x, y] = w2s(b.x, b.y - 36);
      if (x < 30 || x > w - 30 || y < 60 || y > h - 30) continue;
      if (d.focus && d.focus.kind === 'bag' && d.focus.bag === b) continue;
      drawWorldLabel(ctx, x, y, `PACK · ${b.owner.split(' ')[0].toUpperCase()}`, 'pack');
    }
    if (d.focus) {
      const [x0, y0] = w2s(d.focus.x, d.focus.ay); const x = clamp(x0, 96, w - 96), y = clamp(y0, 72, h - 96);
      drawWorldLabel(ctx, x, y, d.focus.label, d.focus.kind === 'truck' ? 'truck' : 'focus');
    }
    for (const f of d.floaters) {
      const [x, y] = w2s(f.x, f.y); const a = clamp(f.ttl / f.max, 0, 1);
      ctx.globalAlpha = a; ctx.font = '600 11px "IBM Plex Mono", monospace'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(5,8,7,.7)'; const tw = ctx.measureText(f.text).width; ctx.fillRect(x - tw / 2 - 6, y - 12, tw + 12, 17);
      ctx.fillStyle = f.color; ctx.fillText(f.text, x, y + 1); ctx.globalAlpha = 1;
    }
    // crouch state pill near player
    if (d.crouched) {
      const [x, y] = w2s(p.x, p.y - 34);
      ctx.fillStyle = 'rgba(8,12,10,.74)'; rr(ctx, x - 36, y - 10, 72, 18, 2); ctx.fill();
      ctx.fillStyle = '#a3b47b'; ctx.font = '600 9px "IBM Plex Mono", monospace'; ctx.textAlign = 'center'; ctx.fillText('CROUCHED', x, y + 3);
    }
  };

  function drawWorldLabel(ctx, x, y, text, kind) {
    ctx.save(); ctx.font = '600 10.5px "IBM Plex Mono", monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(text).width; const ww = tw + 30, hh = 24, left = x - ww / 2, top = y - hh;
    ctx.fillStyle = kind === 'pack' ? 'rgba(26,16,10,.9)' : 'rgba(8,12,10,.86)';
    rr(ctx, left, top, ww, hh, 2); ctx.fill();
    ctx.strokeStyle = kind === 'pack' ? 'rgba(255,193,96,.8)' : (kind === 'truck' ? 'rgba(240,166,58,.55)' : 'rgba(240,166,58,.62)'); ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = kind === 'pack' ? '#ffc160' : '#f0a63a'; ctx.beginPath(); ctx.arc(left + 11, top + hh / 2, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = kind === 'pack' ? '#ffd9a0' : '#ffc160'; ctx.fillText(text, left + 20, top + hh / 2 + 0.5);
    // little stem under the label
    ctx.fillStyle = 'rgba(8,12,10,.8)'; ctx.beginPath(); ctx.moveTo(x - 4, top + hh); ctx.lineTo(x + 4, top + hh); ctx.lineTo(x, top + hh + 5); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawTree(ctx, t, night) {
    const cols = night > 0.5 ? [['#0b1916', '#0f221c', '#143026'], ['#0d1b18', '#12271f', '#173429'], ['#0a1714', '#0e211b', '#122b23']] : [['#162a23', '#1c352b', '#244536'], ['#1a3028', '#214032', '#2b4d3c'], ['#132620', '#193228', '#204031']][t.shade % 3];
    ctx.save(); ctx.translate(t.x + 7, t.y + 9); ctx.fillStyle = 'rgba(0,0,0,.32)'; ctx.beginPath(); ctx.ellipse(0, 0, t.size * 0.86, t.size * 0.66, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(t.rot);
    ctx.fillStyle = '#1a1611'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
    const layers = [[0.95, cols[0]], [0.7, cols[1]], [0.43, cols[2]]];
    for (let l = 0; l < 3; l++) {
      const R = t.size * layers[l][0], spikes = 9, off = l * 0.7;
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) { const a = (i / (spikes * 2)) * Math.PI * 2 + off, r = i % 2 === 0 ? R : R * 0.68; const px = Math.cos(a) * r, py = Math.sin(a) * r; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
      ctx.closePath(); ctx.fillStyle = layers[l][1]; ctx.fill();
      ctx.strokeStyle = 'rgba(130,164,132,.12)'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    ctx.restore();
  }

  function drawProp(ctx, pr) {
    switch (pr.kind) {
      case 'counter':
        ctx.fillStyle = 'rgba(0,0,0,.35)'; rr(ctx, pr.x + 5, pr.y + 6, pr.w, pr.h, 4); ctx.fill();
        ctx.fillStyle = '#5c5546'; rr(ctx, pr.x, pr.y, pr.w, pr.h, 4); ctx.fill();
        ctx.fillStyle = 'rgba(236,231,216,.15)'; rr(ctx, pr.x + 4, pr.y + 3, pr.w - 8, 4, 2); ctx.fill();
        ctx.strokeStyle = 'rgba(12,14,12,.5)'; ctx.lineWidth = 1.5; ctx.strokeRect(pr.x + pr.w * 0.33, pr.y + 6, 1, pr.h - 12); ctx.strokeRect(pr.x + pr.w * 0.66, pr.y + 6, 1, pr.h - 12);
        break;
      case 'booth':
        ctx.fillStyle = 'rgba(0,0,0,.32)'; rr(ctx, pr.x + 4, pr.y + 5, pr.w, pr.h, 8); ctx.fill();
        ctx.fillStyle = '#63483a'; rr(ctx, pr.x, pr.y, pr.w, pr.h, 8); ctx.fill();
        ctx.fillStyle = '#7d6d58'; rr(ctx, pr.x + 12, pr.y + 8, pr.w - 24, pr.h - 16, 5); ctx.fill();
        ctx.fillStyle = '#4d392d'; rr(ctx, pr.x + 6, pr.y + 3, pr.w - 12, 5, 2); ctx.fill(); rr(ctx, pr.x + 6, pr.y + pr.h - 8, pr.w - 12, 5, 2); ctx.fill();
        break;
      case 'bench':
        ctx.fillStyle = 'rgba(0,0,0,.3)'; rr(ctx, pr.x + 4, pr.y + 5, pr.w, pr.h, 6); ctx.fill();
        ctx.fillStyle = '#5c5142'; rr(ctx, pr.x, pr.y, pr.w, pr.h, 6); ctx.fill();
        ctx.fillStyle = 'rgba(236,231,216,.12)'; for (let x = pr.x + 8; x < pr.x + pr.w - 6; x += 22) ctx.fillRect(x, pr.y + 4, 2, pr.h - 8);
        break;
      case 'rug':
        ctx.fillStyle = pr.color || '#5b4435'; ctx.globalAlpha = 0.82; rr(ctx, pr.x, pr.y, pr.w, pr.h, 3); ctx.fill(); ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(236,231,216,.16)'; ctx.lineWidth = 2; ctx.strokeRect(pr.x + 5, pr.y + 5, pr.w - 10, pr.h - 10);
        break;
      case 'sign':
        ctx.fillStyle = '#2e2a22'; rr(ctx, pr.x, pr.y, pr.w, pr.h, 3); ctx.fill(); ctx.strokeStyle = 'rgba(240,166,58,.45)'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = '#f0a63a'; ctx.font = '600 11px "IBM Plex Mono", monospace'; ctx.textAlign = 'center'; ctx.fillText(pr.text, pr.x + pr.w / 2, pr.y + 14);
        break;
      case 'rack': {
        ctx.fillStyle = 'rgba(0,0,0,.3)'; rr(ctx, pr.x + 4, pr.y + 5, pr.w, pr.h, 3); ctx.fill();
        ctx.fillStyle = '#4a514d'; rr(ctx, pr.x, pr.y, pr.w, pr.h, 3); ctx.fill();
        ctx.fillStyle = 'rgba(236,231,216,.12)'; rr(ctx, pr.x + 4, pr.y + 3, pr.w - 8, 3, 2); ctx.fill();
        const cols = ['#9a6a3e', '#5e7a82', '#8a8a6a', '#744b42', '#a08b5c'];
        for (let x = pr.x + 10; x < pr.x + pr.w - 8; x += 19) { ctx.fillStyle = cols[Math.floor(x) % cols.length]; ctx.fillRect(x + ((Math.floor(x / 19)) % 2) * 3, pr.y + pr.h / 2 - 2, 11, pr.h / 2 - 4); }
        break;
      }
      case 'barrel':
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(pr.x + 4, pr.y + 5, 15, 12, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#465556'; ctx.beginPath(); ctx.arc(pr.x, pr.y, 14, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(216,222,206,.25)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(pr.x, pr.y, 9, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#5c6c6b'; ctx.beginPath(); ctx.arc(pr.x - 3, pr.y - 3, 5, 0, Math.PI * 2); ctx.fill();
        break;
      case 'pallet':
        ctx.fillStyle = 'rgba(0,0,0,.3)'; rr(ctx, pr.x + 4, pr.y + 5, pr.w, pr.h, 2); ctx.fill();
        ctx.fillStyle = '#63523f'; rr(ctx, pr.x, pr.y, pr.w, pr.h, 2); ctx.fill();
        ctx.fillStyle = '#3d3429'; for (let x = pr.x + 5; x < pr.x + pr.w - 4; x += 14) ctx.fillRect(x, pr.y + 3, 3, pr.h - 6);
        ctx.strokeStyle = '#7d6a52'; ctx.lineWidth = 2; ctx.strokeRect(pr.x + 1, pr.y + 1, pr.w - 2, pr.h - 2);
        break;
      case 'pillar':
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(pr.x + 4, pr.y + 5, pr.w, pr.h);
        ctx.fillStyle = '#5f655f'; ctx.fillRect(pr.x, pr.y, pr.w, pr.h); ctx.fillStyle = 'rgba(236,231,216,.16)'; ctx.fillRect(pr.x, pr.y, pr.w, 3);
        break;
      case 'canopyStripe':
        ctx.fillStyle = 'rgba(214,182,96,.36)'; ctx.fillRect(pr.x, pr.y, pr.w, pr.h);
        break;
      case 'air':
        ctx.fillStyle = '#3f4b4c'; rr(ctx, pr.x, pr.y, pr.w, pr.h, 5); ctx.fill(); ctx.strokeStyle = '#1b2222'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(pr.x + pr.w / 2, pr.y + pr.h / 2, 8, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(pr.x + pr.w / 2, pr.y + pr.h / 2); ctx.lineTo(pr.x + pr.w / 2 + 5, pr.y + pr.h / 2 - 5); ctx.stroke();
        break;
      case 'shelves': {
        ctx.fillStyle = '#3e4743'; rr(ctx, pr.x, pr.y, pr.w, pr.h, 3); ctx.fill();
        const cols = ['#845a48', '#5d7d78', '#a18c58', '#6c7858'];
        for (let x = pr.x + 7; x < pr.x + pr.w - 5; x += 14) { ctx.fillStyle = cols[Math.floor(x / 14) % cols.length]; ctx.fillRect(x, pr.y + 6, 9, pr.h - 12); }
        break;
      }
      case 'cross':
        ctx.fillStyle = 'rgba(12,22,18,.85)'; ctx.beginPath(); ctx.arc(pr.x + pr.w / 2, pr.y + pr.h / 2, pr.w / 2 + 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#8fb0a0'; ctx.fillRect(pr.x + pr.w / 2 - 3, pr.y + 3, 6, pr.h - 6); ctx.fillRect(pr.x + 3, pr.y + pr.h / 2 - 3, pr.w - 6, 6);
        break;
      default: break;
    }
  }

  function drawContainer(ctx, cn, empty, d, p, night) {
    const x = cn.x - cn.w / 2, y = cn.y - cn.h / 2, w = cn.w, h = cn.h;
    ctx.save();
    if (empty) ctx.globalAlpha = 0.58;
    ctx.fillStyle = 'rgba(0,0,0,.38)'; rr(ctx, x + 4, y + 5, w, h, 3); ctx.fill();
    if (!empty && !d.search) {
      const pulse = 0.55 + 0.45 * Math.sin(d.t * 3.4 + cn.x * 0.02);
      ctx.fillStyle = `rgba(240,166,58,${0.35 + 0.4 * pulse})`; ctx.beginPath(); ctx.moveTo(cn.x, y - 21); ctx.lineTo(cn.x + 6, y - 14); ctx.lineTo(cn.x, y - 7); ctx.lineTo(cn.x - 6, y - 14); ctx.closePath(); ctx.fill();
    }
    if (cn.kind === 'pump') {
      ctx.fillStyle = '#7a7f76'; rr(ctx, x, y + 14, w, h - 14, 5); ctx.fill();
      ctx.fillStyle = '#2a312e'; rr(ctx, x + 4, y + 19, w - 8, 12, 2); ctx.fill();
      ctx.fillStyle = '#f0a63a'; ctx.fillRect(x + 6, y + 22, w - 12, 5);
      ctx.fillStyle = '#4f5650'; rr(ctx, x + 3, y + 8, w - 6, 9, 3); ctx.fill();
      ctx.strokeStyle = '#1e2321'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + w - 3, y + 16); ctx.quadraticCurveTo(x + w + 8, y + 8, x + w + 2, y - 1); ctx.stroke();
    } else if (cn.kind === 'shelf') {
      ctx.fillStyle = '#5c4f3d'; rr(ctx, x, y, w, h, 3); ctx.fill();
      ctx.fillStyle = '#2b2a23'; ctx.fillRect(x + 3, y + h * 0.34, w - 6, 3); ctx.fillRect(x + 3, y + h * 0.68, w - 6, 3);
      const cols = ['#b58a4d', '#73865e', '#9a5d47', '#617f83'];
      for (let i = 0; i < 5; i++) { ctx.fillStyle = cols[i % 4]; ctx.fillRect(x + 5 + i * (w - 10) / 5, y + 4, 6, 6); ctx.fillRect(x + 5 + ((i + 2) % 5) * (w - 10) / 5, y + h * 0.4, 6, 7); }
      ctx.fillStyle = 'rgba(236,231,216,.14)'; rr(ctx, x + 3, y + 2, w - 6, 3, 2); ctx.fill();
    } else if (cn.kind === 'cooler') {
      ctx.fillStyle = '#46585a'; rr(ctx, x, y, w, h, 4); ctx.fill();
      ctx.fillStyle = 'rgba(139,173,178,.55)'; rr(ctx, x + 4, y + 4, w - 8, h - 8, 3); ctx.fill();
      ctx.fillStyle = 'rgba(230,240,236,.22)'; rr(ctx, x + 7, y + 6, w * 0.25, h - 12, 2); ctx.fill();
      ctx.strokeStyle = 'rgba(10,16,15,.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cn.x, y + 3); ctx.lineTo(cn.x, y + h - 3); ctx.stroke();
    } else if (cn.kind === 'pump') {
      // handled above
    } else if (cn.kind === 'cage' || cn.kind === 'pallet') {
      ctx.fillStyle = cn.kind === 'cage' ? '#45504c' : '#66533e'; rr(ctx, x, y, w, h, 3); ctx.fill();
      ctx.strokeStyle = cn.kind === 'cage' ? 'rgba(200,214,204,.35)' : 'rgba(20,16,12,.5)'; ctx.lineWidth = 1.5;
      for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x + i * w / 4, y + 2); ctx.lineTo(x + i * w / 4, y + h - 2); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(x + 2, y + h / 2); ctx.lineTo(x + w - 2, y + h / 2); ctx.stroke();
      ctx.fillStyle = 'rgba(180,128,72,.8)'; ctx.beginPath(); ctx.arc(x + w * 0.3, y + h * 0.32, 6, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(x + w * 0.7, y + h * 0.7, 5, 0, Math.PI * 2); ctx.fill();
    } else if (cn.kind === 'desk' || cn.kind === 'cabinet' || cn.kind === 'register' || cn.kind === 'counter') {
      ctx.fillStyle = '#5c5344'; rr(ctx, x, y, w, h, 3); ctx.fill();
      ctx.fillStyle = '#786b55'; rr(ctx, x + 3, y + 3, w - 6, 5, 2); ctx.fill();
      if (cn.kind === 'desk' || cn.kind === 'register') { ctx.fillStyle = '#2e3330'; rr(ctx, x + w - 16, y + 9, 11, 9, 2); ctx.fill(); }
      ctx.fillStyle = '#c49a4e'; ctx.fillRect(x + w * 0.42, y + h - 10, w * 0.16, 4);
    } else {
      ctx.fillStyle = '#594b3a'; rr(ctx, x, y, w, h, 3); ctx.fill();
      ctx.strokeStyle = 'rgba(236,231,216,.18)'; ctx.lineWidth = 1.5; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      ctx.fillStyle = '#b38a4c'; ctx.fillRect(cn.x - 4, y + h * 0.42, 8, 8);
    }
    ctx.restore();
  }

  function drawSiteTruck(ctx, tr, night, d) {
    ctx.save();
    ctx.translate(tr.x, tr.y);
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.ellipse(5, 10, 62, 25, 0, 0, Math.PI * 2); ctx.fill();
    const focus = d.focus && d.focus.kind === 'truck';
    if (focus) { ctx.strokeStyle = 'rgba(240,166,58,.38)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 60 + Math.sin(d.t * 4) * 3, 0, Math.PI * 2); ctx.stroke(); }
    ctx.rotate(tr.facing < 0 ? Math.PI : 0);
    // wheels
    ctx.fillStyle = '#0f1211'; rr(ctx, -36, -25, 20, 10, 4); ctx.fill(); rr(ctx, 18, -25, 20, 10, 4); ctx.fill(); rr(ctx, -36, 15, 20, 10, 4); ctx.fill(); rr(ctx, 18, 15, 20, 10, 4); ctx.fill();
    // body
    const bg = ctx.createLinearGradient(0, -22, 0, 22); bg.addColorStop(0, '#3f5d50'); bg.addColorStop(1, '#253a32');
    ctx.fillStyle = bg; rr(ctx, -56, -20, 112, 40, 9); ctx.fill();
    ctx.strokeStyle = 'rgba(236,231,216,.14)'; ctx.lineWidth = 1.5; ctx.stroke();
    // bed
    ctx.fillStyle = '#345144'; rr(ctx, -54, -16, 50, 32, 5); ctx.fill(); ctx.strokeStyle = 'rgba(8,14,12,.5)'; ctx.lineWidth = 2; ctx.strokeRect(-50, -12, 42, 24);
    // cab
    ctx.fillStyle = '#436357'; rr(ctx, -2, -18, 34, 36, 7); ctx.fill();
    ctx.fillStyle = '#132023'; rr(ctx, 6, -14, 21, 28, 4); ctx.fill();
    ctx.fillStyle = 'rgba(166,196,194,.18)'; rr(ctx, 8, -12, 7, 24, 2); ctx.fill();
    // bonnet
    ctx.fillStyle = '#3b584c'; rr(ctx, 33, -15, 22, 30, 6); ctx.fill();
    // rust
    ctx.fillStyle = 'rgba(150,90,58,.45)'; ctx.beginPath(); ctx.ellipse(-22, 13, 13, 5, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.ellipse(40, -11, 8, 4, 0, 0, Math.PI * 2); ctx.fill();
    // headlights
    const on = d.run.lights !== false;
    ctx.fillStyle = on ? '#ffd68e' : '#6e6752'; rr(ctx, 51, -14, 5, 8, 2); ctx.fill(); rr(ctx, 51, 6, 5, 8, 2); ctx.fill();
    if (on) { ctx.fillStyle = 'rgba(255,208,130,.12)'; ctx.beginPath(); ctx.moveTo(55, -14); ctx.lineTo(118, -34); ctx.lineTo(118, 34); ctx.lineTo(55, 14); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = '#7a3329'; rr(ctx, -57, -14, 4, 8, 1); ctx.fill(); rr(ctx, -57, 6, 4, 8, 1); ctx.fill();
    // roof rack
    ctx.strokeStyle = '#1b2420'; ctx.lineWidth = 2.5; ctx.strokeRect(-1, -15, 31, 30);
    ctx.beginPath(); ctx.moveTo(7, -15); ctx.lineTo(7, 15); ctx.moveTo(16, -15); ctx.lineTo(16, 15); ctx.moveTo(25, -15); ctx.lineTo(25, 15); ctx.stroke();
    ctx.restore();
  }

  function drawZombie(ctx, z, d) {
    const zd = Z[z.type], s = z.type === 'brute' ? 1.36 : z.type === 'runner' ? 0.9 : 1;
    const fade = z.dead ? 1 - clamp(z.deadT / 0.5, 0, 1) : 1;
    ctx.save(); ctx.globalAlpha = fade;
    ctx.translate(z.x, z.y);
    ctx.fillStyle = 'rgba(0,0,0,.38)'; ctx.beginPath(); ctx.ellipse(4, 7 * s, 19 * s, 10 * s, 0, 0, Math.PI * 2); ctx.fill();
    if (z.dead) { ctx.rotate(1.2); ctx.scale(0.9, 0.6); }
    else ctx.rotate(z.face);
    const bob = z.dead ? 0 : Math.sin(d.t * (z.state === 'chase' ? 9 : 5) + z.id) * 1.2;
    // arms reaching forward
    ctx.strokeStyle = zd.color; ctx.lineWidth = 5.5 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(5 * s, -8 * s); ctx.lineTo((z.state === 'chase' ? 23 : 15) * s, (-10 + bob * 0.6) * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(5 * s, 8 * s); ctx.lineTo((z.state === 'chase' ? 22 : 14) * s, (10 + bob) * s); ctx.stroke();
    // torso
    ctx.fillStyle = zd.shirt; ctx.beginPath(); ctx.ellipse(0, bob * 0.5, 15 * s, 11 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(10,14,12,.45)'; ctx.lineWidth = 1.5; ctx.stroke();
    // torn cloth / stains
    if (z.type === 'brute') { ctx.fillStyle = 'rgba(20,24,21,.5)'; rr(ctx, -7, -9, 13, 18, 4); ctx.fill(); }
    // head
    ctx.fillStyle = zd.color; ctx.beginPath(); ctx.arc(8.5 * s, bob * 0.7, 7.5 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = z.state === 'chase' ? '#ff6b55' : '#3a3930'; ctx.beginPath(); ctx.arc(13 * s, -2.8 * s, 1.4 * s, 0, Math.PI * 2); ctx.arc(13 * s, 2.8 * s, 1.4 * s, 0, Math.PI * 2); ctx.fill();
    if (z.hitFlash > 0) { ctx.fillStyle = `rgba(255,236,214,${clamp(z.hitFlash / 0.16, 0, 1) * 0.45})`; ctx.beginPath(); ctx.arc(3 * s, 0, 14 * s, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    if (!z.dead && z.hp < z.maxHp) {
      const bw = 28 * s, pct = clamp(z.hp / z.maxHp, 0, 1);
      ctx.fillStyle = 'rgba(8,12,10,.75)'; ctx.fillRect(z.x - bw / 2, z.y - 27 * s, bw, 4);
      ctx.fillStyle = z.state === 'chase' ? '#dd6455' : '#c58d4a'; ctx.fillRect(z.x - bw / 2, z.y - 27 * s, bw * pct, 4);
    }
    if (!z.dead && z.state === 'chase') {
      ctx.fillStyle = '#ff6b55'; ctx.font = '700 15px "IBM Plex Mono", monospace'; ctx.textAlign = 'center'; ctx.fillText('!', z.x, z.y - 33 * s);
    }
  }

  function drawPlayer(ctx, d, night) {
    const p = d.player, surv = d.surv, s = d.crouched ? 0.88 : 1;
    ctx.save(); ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.ellipse(4, 8, 19, 11, 0, 0, Math.PI * 2); ctx.fill();
    // player ring (always visible under the feet, subtle)
    ctx.strokeStyle = 'rgba(240,166,58,.34)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, 1, 24, 0, Math.PI * 2); ctx.stroke();
    if (d.crouched) { ctx.setLineDash([4, 6]); ctx.strokeStyle = 'rgba(163,180,123,.5)'; ctx.beginPath(); ctx.arc(0, 1, 31, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
    if (d.run.lights !== false && night > 0.3) { /* personal halo comes from the screen-space glow pass */ }
    ctx.rotate(p.face); ctx.scale(s, s);
    const bob = p.moving ? Math.sin(p.anim) * 1.8 : 0;
    // legs
    ctx.fillStyle = '#2b302c';
    ctx.beginPath(); ctx.ellipse(-8, -6 + bob * 0.5, 7, 4.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-8, 6 - bob * 0.5, 7, 4.5, 0, 0, Math.PI * 2); ctx.fill();
    // arms
    ctx.strokeStyle = '#4a463a'; ctx.lineWidth = 5.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(3, -10); ctx.lineTo(12, -12 - bob * 0.8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(3, 10); ctx.lineTo(12, 12 + bob * 0.8); ctx.stroke();
    // torso
    ctx.fillStyle = surv.color; ctx.beginPath(); ctx.ellipse(0, 0, 14, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(8,12,10,.55)'; ctx.lineWidth = 1.5; ctx.stroke();
    // backpack
    ctx.fillStyle = '#5d5440'; rr(ctx, -16, -8, 11, 16, 4); ctx.fill();
    ctx.strokeStyle = '#2a251c'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-13, -5); ctx.lineTo(-8, -5); ctx.moveTo(-13, 5); ctx.lineTo(-8, 5); ctx.stroke();
    // weapon / arm hint
    ctx.strokeStyle = d.weaponMode === 'rifle' && d.hasRifle ? '#1d211f' : '#b7843b'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    if (d.weaponMode === 'rifle' && d.hasRifle) { ctx.beginPath(); ctx.moveTo(8, 7); ctx.lineTo(27, 2); ctx.stroke(); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(25, 3); ctx.lineTo(29, 2); ctx.stroke(); }
    else { ctx.beginPath(); ctx.moveTo(9, 9); ctx.lineTo(21, 13); ctx.stroke(); }
    // head
    ctx.fillStyle = '#c9aa88'; ctx.beginPath(); ctx.arc(7, bob * 0.2, 7.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#252a24'; ctx.beginPath(); ctx.arc(5.2, bob * 0.2, 6.2, Math.PI * 0.55, Math.PI * 1.45); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d9c3a2'; ctx.beginPath(); ctx.arc(7, bob * 0.2, 4, Math.PI * 0.2, Math.PI * 0.8); ctx.fill();
    ctx.restore();
  }
})();
