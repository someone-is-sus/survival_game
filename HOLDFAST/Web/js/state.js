/* HOLDFAST — game state, save data and rules. No drawing code here. */
(function () {
  'use strict';
  const HF = window.HF;
  const C = HF.CONFIG;
  const State = (HF.State = { state: null });

  const clone = (v) => JSON.parse(JSON.stringify(v));
  State.clone = clone;

  State.emptyPack = () => ({ food: 0, meds: 0, parts: 0, fuel: 0, ammo: 0 });
  State.usedSlots = (pack) => {
    if (!pack) return 0;
    return (pack.food || 0) + (pack.meds || 0) + (pack.parts || 0) + (pack.fuel || 0) + Math.ceil((pack.ammo || 0) / 4);
  };
  State.packUnits = (pack) => (pack ? (pack.food || 0) + (pack.meds || 0) + (pack.parts || 0) + (pack.fuel || 0) + (pack.ammo || 0) : 0);

  State.initSites = function () {
    const sites = {};
    for (const id of HF.SITE_ORDER) {
      const def = HF.SITES[id];
      const containers = {};
      for (const c of def.containers) {
        containers[c.id] = { loot: clone(c.loot) };
      }
      sites[id] = { containers };
    }
    return sites;
  };

  State.makeFacilities = function (baseId, carried) {
    const out = {};
    for (const fid of HF.BASES[baseId].facilityOrder) {
      if (carried && carried[fid]) {
        out[fid] = clone(carried[fid]);
      } else {
        out[fid] = { level: 0, workers: [], building: null };
      }
    }
    return out;
  };

  State.newGame = function () {
    const facilities = {
      workshop: { level: 1, workers: ['mara'], building: null },
      garden: { level: 1, workers: ['jonah'], building: null },
      infirmary: { level: 1, workers: ['june'], building: null },
      watchtower: { level: 1, workers: ['dev'], building: null }
    };
    const survivors = HF.SURVIVORS.map((d) => ({
      id: d.id, name: d.name, initials: d.initials, role: d.role, age: d.age, color: d.color, accent: d.accent, quote: d.quote || '',
      level: 1, xp: 0, health: 100, maxHealth: 100, stamina: 100, maxStamina: 100,
      assignment: null, kills: 0, runs: 0, builds: 0, joinedDay: 1
    }));
    const s = {
      version: C.VERSION,
      phase: 'base', view: 'home', day: C.START_DAY, minutes: C.START_MINUTES,
      baseId: 'motel', activeId: 'jonah',
      resources: { food: 8, meds: 3, ammo: 12, parts: 8, fuel: 5 },
      vehicle: { fuel: 68, condition: 82 },
      survivors, dead: [],
      bases: {
        motel: { facilities: State.makeFacilities('motel', facilities), moved: false },
        farm: { facilities: State.makeFacilities('farm', facilities), moved: false }
      },
      sites: State.initSites(),
      bags: [],
      morale: 62,
      log: [],
      pendingMemorial: null,
      settings: { sound: true },
      stats: { runsCompleted: 0, deaths: 0, kills: 0 },
      flags: {},
      updatedAt: Date.now()
    };
    for (const fid of Object.keys(facilities)) {
      for (const wid of facilities[fid].workers) {
        const w = survivors.find((x) => x.id === wid);
        if (w) w.assignment = fid;
      }
    }
    state = s;
    State.addLog('The community settles in at Holden Motel.', 'info');
    State.save();
    return s;
  };

  State.addLog = function (text, kind) {
    if (!state) return;
    state.log.unshift({ day: state.day, minutes: state.minutes, text, kind: kind || 'info' });
    if (state.log.length > 80) state.log.length = 80;
  };

  /* ---------- save / load ---------- */
  State.save = function () {
    if (!state) return;
    state.updatedAt = Date.now();
    let raw;
    try { raw = JSON.stringify(state); } catch (e) { return; }
    window.__HOLDFAST_SAVE__ = raw;
    try { window.localStorage.setItem(C.SAVE_KEY, raw); } catch (e) { /* native bridge is the backup */ }
    try {
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.holdfast) {
        window.webkit.messageHandlers.holdfast.postMessage({ type: 'save', data: raw });
      }
    } catch (e) { /* browser */ }
  };

  State.clearSave = function () {
    window.__HOLDFAST_SAVE__ = null;
    try { window.localStorage.removeItem(C.SAVE_KEY); } catch (e) {}
    try {
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.holdfast) {
        window.webkit.messageHandlers.holdfast.postMessage({ type: 'clear' });
      }
    } catch (e) {}
  };

  State.load = function () {
    let raw = null;
    if (window.__HOLDFAST_SAVE__ != null) raw = window.__HOLDFAST_SAVE__;
    if (raw == null) {
      try { raw = window.localStorage.getItem(C.SAVE_KEY); } catch (e) {}
    }
    if (raw == null) return false;
    let parsed;
    try { parsed = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return false; }
    if (!parsed || parsed.version !== C.VERSION || !Array.isArray(parsed.survivors)) return false;
    if (!parsed.bases || !parsed.bases.motel || !parsed.sites || !parsed.resources) return false;
    // A save is a safe point. Mid-run data is never written, so only base and memorial can resume.
    if (parsed.phase !== 'memorial') parsed.phase = 'base';
    if (!parsed.pendingMemorial) parsed.phase = 'base';
    if (!parsed.settings) parsed.settings = { sound: true };
    if (!parsed.flags) parsed.flags = {};
    if (!Array.isArray(parsed.bags)) parsed.bags = [];
    if (!parsed.stats) parsed.stats = { runsCompleted: 0, deaths: 0, kills: 0 };
    state = parsed;
    return true;
  };

  State.hasSave = function () {
    if (window.__HOLDFAST_SAVE__ != null) return true;
    try { return !!window.localStorage.getItem(C.SAVE_KEY); } catch (e) { return false; }
  };

  State.saveSummary = function () {
    let raw = null;
    if (window.__HOLDFAST_SAVE__ != null) raw = window.__HOLDFAST_SAVE__;
    if (raw == null) { try { raw = window.localStorage.getItem(C.SAVE_KEY); } catch (e) {} }
    if (raw == null) return null;
    try {
      const p = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return { day: p.day, alive: p.survivors ? p.survivors.length : 0, base: p.baseId };
    } catch (e) { return null; }
  };

  /* ---------- small selectors ---------- */
  State.current = () => state;
  State.active = () => state.survivors.find((s) => s.id === state.activeId) || state.survivors[0];
  State.alive = () => state.survivors;
  State.survivor = (id) => state.survivors.find((s) => s.id === id);
  State.baseDef = () => HF.BASES[state.baseId];
  State.facility = (fid) => state.bases[state.baseId].facilities[fid];
  State.aliveWorkers = (fac) => (fac && fac.workers ? fac.workers.filter((id) => !!State.survivor(id)) : []);
  State.baseFacilities = () => {
    const b = state.bases[state.baseId];
    return HF.BASES[state.baseId].facilityOrder.map((fid) => ({ id: fid, def: HF.FACILITIES[fid], ...b.facilities[fid] }));
  };
  State.roleName = (s) => HF.ROLES[s.role].name;
  State.role = (s) => HF.ROLES[s.role];
  State.xpForNext = (s) => (s.level >= HF.LEVEL_THRESHOLDS.length ? null : HF.LEVEL_THRESHOLDS[s.level]);
  State.conditionOf = (s) => {
    const p = s.health / s.maxHealth;
    if (p >= 0.7) return { key: 'ready', label: 'Ready', cls: 'green' };
    if (p >= 0.35) return { key: 'hurt', label: 'Injured', cls: 'amber' };
    return { key: 'critical', label: 'Critical', cls: 'red' };
  };
  State.addXP = (surv, amount) => {
    if (!surv) return false;
    surv.xp += amount;
    let leveled = false;
    while (surv.level < HF.LEVEL_THRESHOLDS.length && surv.xp >= HF.LEVEL_THRESHOLDS[surv.level]) {
      surv.level += 1;
      surv.maxHealth += 10;
      surv.health = Math.min(surv.maxHealth, surv.health + 15);
      surv.maxStamina += 5;
      leveled = true;
    }
    return leveled;
  };
  State.backpackCap = (surv) => 8 + (surv && surv.role === 'scavenger' ? 1 : 0);

  /* ---------- time & weather ---------- */
  State.weather = () => HF.WEATHER[(state.day - 1) % HF.WEATHER.length];
  State.clock = (minutes) => {
    const m = Math.max(0, Math.min(24 * 60 - 1, Math.floor(minutes == null ? state.minutes : minutes)));
    return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  };
  State.dayPart = (minutes) => {
    const m = minutes == null ? state.minutes : minutes;
    const h = m / 60;
    if (h < 6) return 'Night';
    if (h < 8) return 'Dawn';
    if (h < 12) return 'Morning';
    if (h < 17) return 'Day';
    if (h < 20) return 'Dusk';
    return 'Night';
  };
  State.advanceClock = (minutes) => {
    state.minutes = Math.min(24 * 60 - 1, state.minutes + minutes);
  };
  State.nightFactor = (minutes) => {
    const m = minutes == null ? state.minutes : minutes;
    const h = m / 60;
    if (h >= 20 || h < 5) return 1;
    if (h >= 19) return (h - 19);
    if (h >= 17.5) return Math.max(0, (h - 17.5) * 0.25);
    if (h < 6) return 0.7 + (6 - h) * 0.15;
    if (h < 7) return Math.max(0.1, 0.8 - (h - 6) * 0.7);
    return 0;
  };
  State.distanceKm = (km) => (km < 1.5 ? (km * 1000).toFixed(0) + ' m' : km.toFixed(1) + ' km');

  /* ---------- morale & beds ---------- */
  State.moraleLabel = (v) => {
    const x = v == null ? state.morale : v;
    if (x >= 80) return 'Hopeful';
    if (x >= 60) return 'Steady';
    if (x >= 40) return 'Uneasy';
    if (x >= 25) return 'Shaken';
    return 'Broken';
  };
  State.moraleSegments = (v) => Math.max(0, Math.min(10, Math.round((v == null ? state.morale : v) / 10)));
  State.beds = () => State.baseDef().beds;
  State.freeBeds = () => State.beds() - state.survivors.length;

  /* ---------- facilities ---------- */
  State.hasWorker = (fac) => State.aliveWorkers(fac).length > 0;
  State.workerHas = (fac, id) => State.aliveWorkers(fac).includes(id);
  State.facilityBuilding = (fac) => !!(fac && fac.building);
  State.facilityTarget = (fid, fac) => {
    const def = HF.FACILITIES[fid];
    if (!fac || fac.building) return null;
    if (fac.level >= def.maxLevel) return null;
    return fac.level + 1;
  };
  State.upgradeCost = (fid, fac) => {
    const target = fac.building ? fac.building.target : fac.level + 1;
    const def = HF.FACILITIES[fid];
    const baseCost = def.costs[target] || def.costs[fac.level + 1];
    if (!baseCost) return null;
    const cost = { ...baseCost };
    if (cost.parts && State.workerHas(fac, 'lena')) cost.parts = Math.max(1, Math.ceil(cost.parts * 0.8));
    return cost;
  };
  State.canAfford = (cost) => Object.keys(cost || {}).every((k) => (state.resources[k] || 0) >= cost[k]);
  State.facilityEffect = (fid, fac) => {
    const def = HF.FACILITIES[fid];
    const lvl = fac.level;
    if (lvl <= 0) return 'Not built yet.';
    const staffed = State.hasWorker(fac);
    const n = State.aliveWorkers(fac).length;
    const building = !!fac.building;
    const ma = (id) => State.workerHas(fac, id);
    switch (fid) {
      case 'workshop': {
        const out = staffed && !building ? lvl + (ma('mara') ? 2 : 0) : 0;
        return out > 0 ? `Ammo +${out} / night` + (ma('mara') ? ' · Mara +2' : '') : (building ? 'Upgrade underway' : 'Idle · assign a survivor');
      }
      case 'garden': {
        const out = staffed && !building ? lvl * 2 + 2 + (n >= 2 ? 1 : 0) : 1;
        return `Food +${out} / night` + (staffed ? '' : ' · unstaffed');
      }
      case 'infirmary': {
        const heal = staffed && !building ? 18 + 9 * lvl + (ma('june') ? 15 : 0) : 5;
        return `Heals ${heal} health / night` + (ma('june') ? ' · June +15' : '');
      }
      case 'watchtower': {
        const cut = staffed && !building ? lvl * 6 + (ma('dev') ? 6 : 0) : 0;
        return cut > 0 ? `Raid risk −${cut}%` + (ma('dev') ? ' · Dev +6%' : '') : 'Blind at night · assign a survivor';
      }
      case 'garage': {
        const repair = staffed && !building ? 4 * lvl + (ma('tommy') ? 3 : 0) : 0;
        const save = staffed && !building ? 5 * lvl : 0;
        return `Truck repair +${repair}%, fuel use −${save}%`;
      }
      case 'kitchen': {
        const save = staffed && !building ? lvl : 0;
        return save > 0 ? `Food use −${save} / night · Morale +2` : 'Cold hearth · assign a survivor';
      }
      default: return def.desc;
    }
  };
  State.facilityNote = (fid, fac) => {
    const target = fac.building ? fac.building.target : fac.level + 1;
    const lvlName = `Level ${target}`;
    if (fac.building) return `Work is underway. It finishes when you end the day. The facility stays quiet tonight.`;
    if (fac.level >= HF.FACILITIES[fid].maxLevel) return `${HF.FACILITIES[fid].name} is fully upgraded.`;
    return `Needs one assigned survivor and one night. ${lvlName} starts work tomorrow.`;
  };

  State.assignWorker = function (fid, sid) {
    const fac = State.facility(fid);
    const surv = State.survivor(sid);
    if (!fac || !surv) return { ok: false, msg: 'Not available.' };
    const idx = fac.workers.indexOf(sid);
    if (idx >= 0) {
      fac.workers.splice(idx, 1);
      if (surv.assignment === fid) surv.assignment = null;
      State.save();
      return { ok: true, msg: `${surv.name.split(' ')[0]} is off ${HF.FACILITIES[fid].name}.` };
    }
    const cap = fac.level >= 2 ? 2 : 1;
    if (fac.workers.length >= cap) return { ok: false, msg: 'This facility is full. Remove a worker first.' };
    // Remove the survivor from any other facility at this base.
    for (const other of Object.values(state.bases[state.baseId].facilities)) {
      const i = other.workers.indexOf(sid);
      if (i >= 0) other.workers.splice(i, 1);
    }
    fac.workers.push(sid);
    surv.assignment = fid;
    State.save();
    return { ok: true, msg: `${surv.name.split(' ')[0]} now works the ${HF.FACILITIES[fid].name}.` };
  };

  State.startUpgrade = function (fid) {
    const fac = State.facility(fid);
    const def = HF.FACILITIES[fid];
    if (!fac) return { ok: false, msg: 'Unknown facility.' };
    if (fac.building) return { ok: false, msg: 'Already under construction.' };
    if (fac.level >= def.maxLevel) return { ok: false, msg: 'Already at maximum level.' };
    const workers = State.aliveWorkers(fac);
    if (!workers.length) return { ok: false, msg: 'Assign a survivor to this facility first.' };
    const cost = State.upgradeCost(fid, fac);
    if (!cost || !State.canAfford(cost)) return { ok: false, msg: 'Not enough supplies.' };
    for (const k of Object.keys(cost)) state.resources[k] -= cost[k];
    fac.building = { target: fac.level + 1, nights: 1 };
    State.addLog(`${def.name} ${fac.level === 0 ? 'construction' : 'upgrade to Level ' + fac.building.target} started.`, 'info');
    State.save();
    return { ok: true, msg: `${def.name}: work started.` };
  };

  State.relocateCost = () => ({ ...HF.RELOCATE_COST });
  State.canRelocate = () => !!State.baseDef().relocateTo;
  State.relocate = function () {
    const targetId = State.baseDef().relocateTo;
    if (!targetId) return { ok: false, msg: 'No larger site is open.' };
    const cost = State.relocateCost();
    if (!State.canAfford(cost)) return { ok: false, msg: 'Not enough parts or fuel to move.' };
    for (const k of Object.keys(cost)) state.resources[k] -= cost[k];
    const old = state.bases[state.baseId];
    const next = state.bases[targetId];
    next.facilities = State.makeFacilities(targetId, old.facilities);
    next.moved = true;
    old.moved = true;
    state.baseId = targetId;
    state.morale = Math.min(100, state.morale + 4);
    State.addLog(`The community moved to ${HF.BASES[targetId].name}.`, 'good');
    State.save();
    return { ok: true, msg: `Welcome to ${HF.BASES[targetId].name}.` };
  };

  /* ---------- night ---------- */
  State.advanceDay = function () {
    const s = state;
    const report = [];
    const baseFacs = s.bases[s.baseId].facilities;
    const fac = (id) => baseFacs[id];
    const staff = (f, id) => State.workerHas(f, id);
    const count = s.survivors.length;
    const before = { ...s.resources };
    const add = (k, d) => { s.resources[k] = Math.max(0, s.resources[k] + d); };

    // 1. Finish building projects.
    for (const fid of Object.keys(baseFacs)) {
      const f = baseFacs[fid];
      if (!f.building) continue;
      const w = State.aliveWorkers(f);
      if (!w.length) {
        report.push({ text: `${HF.FACILITIES[fid].name} work paused: no worker assigned.`, kind: 'warn' });
        continue;
      }
      const newLevel = f.building.target;
      f.level = newLevel;
      f.building = null;
      const first = State.survivor(w[0]);
      if (first) first.builds += 1;
      report.push({ text: `${HF.FACILITIES[fid].name} is now Level ${newLevel}.`, kind: 'good' });
      State.addLog(`${HF.FACILITIES[fid].name} reached Level ${newLevel}.`, 'good');
    }

    // 2. Production.
    const g = fac('garden');
    if (g) {
      if (g.building) {
        report.push({ text: 'Garden work paused. No harvest tonight.', kind: 'info' });
      } else {
        const w = g.level > 0 ? State.aliveWorkers(g) : [];
        const out = w.length ? g.level * 2 + 2 + (w.length >= 2 ? 1 : 0) : (g.level > 0 ? 1 : 0);
        if (out > 0) { add('food', out); report.push({ text: `Garden harvest: +${out} food.`, kind: 'good' }); }
      }
    }
    const ws = fac('workshop');
    if (ws) {
      if (ws.building) {
        report.push({ text: 'Workshop is quiet during the upgrade.', kind: 'info' });
      } else if (ws.level > 0 && State.hasWorker(ws)) {
        const out = ws.level + (staff(ws, 'mara') ? 2 : 0);
        add('ammo', out);
        report.push({ text: `Workshop pressed +${out} ammo.`, kind: 'good' });
      }
    }

    // 3. Kitchen saving, then food use.
    const k = fac('kitchen');
    let foodSaved = 0;
    if (k && k.level > 0 && !k.building && State.hasWorker(k)) foodSaved = k.level;
    const needed = Math.max(Math.min(count, 1), count - foodSaved);
    const available = s.resources.food;
    let shortage = false;
    if (available >= needed) {
      s.resources.food -= needed;
      report.push({ text: `The community ate ${needed} food.` + (foodSaved ? ' Kitchen stretched the meal.' : ''), kind: 'info' });
    } else {
      s.resources.food = 0;
      shortage = true;
      report.push({ text: `Food ran short. Everyone lost 10 health.`, kind: 'bad' });
      for (const p of s.survivors) p.health = Math.max(8, p.health - 10);
    }

    // 4. Infirmary and rest.
    const inf = fac('infirmary');
    let heal = 5;
    if (inf && inf.level > 0 && !inf.building && State.hasWorker(inf)) {
      if (s.resources.meds >= 1) {
        s.resources.meds -= 1;
        heal = 18 + 9 * inf.level + (staff(inf, 'june') ? 15 : 0);
        report.push({ text: `Infirmary used 1 meds. The hurt recovered +${heal} health.`, kind: 'good' });
      } else {
        heal = 6 + 2 * inf.level;
        report.push({ text: `No medicine. The hurt rested and recovered +${heal} health.`, kind: 'warn' });
      }
    } else {
      report.push({ text: `The community rested. The hurt recovered +${heal} health.`, kind: 'info' });
    }
    for (const p of s.survivors) {
      if (p.health < p.maxHealth) p.health = Math.min(p.maxHealth, p.health + heal);
      p.stamina = p.maxStamina;
    }

    // 5. Morale.
    let m = s.morale;
    m += shortage ? -14 : 10;
    if (State.freeBeds() >= 1) m += 5;
    if (g && g.level > 0 && State.hasWorker(g) && !g.building) m += 3;
    const wt = fac('watchtower');
    if (wt && wt.level > 0 && State.hasWorker(wt) && !wt.building) m += 4;
    if (k && k.level > 0 && State.hasWorker(k) && !k.building) m += 2;
    if (s.survivors.every((p) => p.health >= 70)) m += 3;
    s.morale = Math.max(5, Math.min(100, m));

    // 6. Night raid check.
    let risk = 0.10;
    if (wt && wt.level > 0 && State.hasWorker(wt) && !wt.building) risk -= 0.035 * wt.level + (staff(wt, 'dev') ? 0.04 : 0);
    if (ws && ws.level > 0 && State.hasWorker(ws) && !ws.building) risk -= 0.015;
    if (shortage) risk += 0.05;
    risk = Math.max(0.015, Math.min(0.3, risk));
    if (Math.random() < risk) {
      const kinds = ['food', 'fuel', 'meds'];
      const hit = kinds[Math.floor(Math.random() * kinds.length)];
      const lost = Math.min(s.resources[hit], 2 + Math.floor(Math.random() * 2));
      if (lost > 0) s.resources[hit] -= lost;
      const target = s.survivors[Math.floor(Math.random() * s.survivors.length)];
      if (target) target.health = Math.max(12, target.health - 12);
      s.morale = Math.max(5, s.morale - 6);
      if (wt && wt.level > 0 && State.hasWorker(wt) && !wt.building) {
        report.push({ text: `Night raid. The watchtower warned the camp. ${lost ? 'Lost ' + lost + ' ' + hit + '.' : ''} ${target ? target.name.split(' ')[0] + ' was hurt.' : ''}`, kind: 'bad' });
        State.addLog('A night raid got through. The watchtower gave warning.', 'bad');
      } else {
        report.push({ text: `Night raid! ${lost ? 'Lost ' + lost + ' ' + hit + '.' : ''} ${target ? target.name.split(' ')[0] + ' was hurt.' : ''}`, kind: 'bad' });
        State.addLog('A night raid hit the compound.', 'bad');
      }
    } else if (wt && wt.level > 0 && State.hasWorker(wt) && !wt.building) {
      report.push({ text: 'The watchtower reports a quiet night.', kind: 'info' });
    }

    // 7. New morning.
    s.day += 1;
    s.minutes = C.START_MINUTES;
    State.addLog(`Day ${s.day} began in ${State.weather().toLowerCase()}.`, 'info');

    const changes = {};
    for (const key of Object.keys(s.resources)) {
      const d = s.resources[key] - before[key];
      if (d !== 0) changes[key] = d;
    }
    State.save();
    return { day: s.day, report, changes, morale: s.morale, shortage };
  };

  /* ---------- run departure & return ---------- */
  State.prepareLoadout = function (opts) {
    // Called on the map screen, before anything is spent. No mutation.
    const surv = State.active();
    opts = opts || {};
    const extra = !!opts.extraBandage;
    const rifle = !!opts.rifle;
    const kit = { bandage: 2 + (extra ? 1 : 0), food: 1, molotov: 1 };
    const cost = { meds: extra ? 1 : 0, ammo: rifle ? 6 : 0 };
    const errors = [];
    if (extra && state.resources.meds < 1) errors.push('Not enough meds for an extra bandage.');
    if (rifle && state.resources.ammo < 6) errors.push('Not enough ammo for a rifle (needs 6).');
    if (state.vehicle.fuel <= 0) errors.push('The truck is out of fuel. Load a fuel can first.');
    if (state.vehicle.condition <= 0) errors.push('The truck needs repairs before it can move.');
    return { survivor: surv, kit, extra, rifle, cost, errors, capacity: State.backpackCap(surv) };
  };

  State.depart = function (siteId, opts) {
    const prep = State.prepareLoadout(opts);
    if (prep.errors.length) return { error: prep.errors[0] };
    if (!HF.SITES[siteId]) return { error: 'Unknown destination.' };
    if (prep.extra) state.resources.meds -= 1;
    if (prep.rifle) state.resources.ammo -= 6;
    State.addLog(`Supply run started: ${HF.SITES[siteId].name}.`, 'info');
    return {
      siteId, dir: 'out', startedDay: state.day,
      kit: prep.kit, pack: State.emptyPack(),
      extraBandage: prep.extra, paidRifle: prep.rifle,
      hasRifle: prep.rifle, rifleAmmo: prep.rifle ? 6 : 0,
      weaponMode: prep.rifle ? 'rifle' : 'melee',
      hornCount: 0, lights: true,
      departureMinutes: state.minutes,
      startFuel: state.vehicle.fuel, startCondition: state.vehicle.condition
    };
  };

  State.runCargoList = (run) => {
    if (!run) return [];
    const out = [];
    for (const k of ['food', 'meds', 'parts', 'fuel', 'ammo']) {
      if (run.pack[k] > 0) out.push((run.pack[k]) + '× ' + HF.ITEMS[k].label.toUpperCase());
    }
    return out;
  };

  State.completeRun = function (run) {
    const s = state;
    const surv = State.active();
    const lines = [];
    const before = { ...s.resources };
    for (const k of ['food', 'meds', 'parts', 'fuel', 'ammo']) {
      const add = (run.pack[k] || 0) + (k === 'ammo' ? Math.max(0, run.rifleAmmo || 0) : 0);
      if (add > 0) { s.resources[k] += add; lines.push({ text: `+${add} ${HF.ITEMS[k].label.toLowerCase()} brought home.`, kind: 'good' }); }
    }
    surv.runs += 1;
    surv.stamina = surv.maxStamina;
    s.stats.runsCompleted += 1;
    const garage = s.bases[s.baseId].facilities.garage;
    if (garage && garage.level > 0 && !garage.building && State.hasWorker(garage)) {
      const repair = 4 * garage.level + (State.workerHas(garage, 'tommy') ? 3 : 0);
      const old = s.vehicle.condition;
      s.vehicle.condition = Math.min(100, s.vehicle.condition + repair);
      if (s.vehicle.condition > old) lines.push({ text: `Garage patched the truck (+${s.vehicle.condition - old}% condition).`, kind: 'good' });
    }
    s.phase = 'base';
    s.view = 'home';
    State.addLog(`Run complete at ${HF.SITES[run.siteId].name}.`, 'good');
    const changes = {};
    for (const k of Object.keys(s.resources)) { const d = s.resources[k] - before[k]; if (d !== 0) changes[k] = d; }
    const report = {
      title: 'Back at base', kicker: 'Run complete · ' + HF.SITES[run.siteId].name,
      lines, changes, morale: s.morale
    };
    State.save();
    return report;
  };

  State.failRun = function (run, reason) {
    const s = state;
    const surv = State.active();
    surv.health = Math.max(15, surv.health - 12);
    surv.stamina = surv.maxStamina;
    s.vehicle.fuel = Math.max(8, s.vehicle.fuel);
    s.vehicle.condition = Math.max(20, s.vehicle.condition);
    State.advanceClock(90);
    s.phase = 'base';
    s.view = 'home';
    State.addLog(`Run failed: ${reason}. The truck was towed home.`, 'bad');
    const report = {
      title: 'Truck disabled', kicker: 'Run failed · ' + HF.SITES[run.siteId].name,
      lines: [
        { text: reason + '.', kind: 'bad' },
        { text: 'The cargo was lost. The truck was towed back to base.', kind: 'warn' },
        { text: `${surv.name.split(' ')[0]} walked home hurt (−12 health).`, kind: 'info' }
      ],
      changes: {}, morale: s.morale
    };
    State.save();
    return report;
  };

  /* ---------- permanent death ---------- */
  State.handleDeath = function (run, cause) {
    const s = state;
    const idx = s.survivors.findIndex((x) => x.id === s.activeId);
    if (idx < 0) return null;
    const surv = s.survivors[idx];
    const facId = surv.assignment || null;
    const facName = facId && HF.FACILITIES[facId] ? HF.FACILITIES[facId].name : null;
    const site = HF.SITES[run.siteId];
    const bag = {
      id: 'bag-' + (s.stats.deaths + 1) + '-' + surv.id,
      siteId: run.siteId, x: Math.round(run.deathX), y: Math.round(run.deathY),
      ownerId: surv.id, owner: surv.name, ownerInitials: surv.initials,
      day: s.day, pack: clone(run.pack),
      kit: { bandage: run.kit.bandage, food: run.kit.food, molotov: run.kit.molotov, hasRifle: !!run.hasRifle, rifleAmmo: run.rifleAmmo || 0 }
    };
    s.bags.push(bag);
    // Remove the survivor from the community and from every duty roster.
    s.survivors.splice(idx, 1);
    for (const base of Object.values(s.bases)) {
      for (const f of Object.values(base.facilities)) {
        const i = f.workers.indexOf(surv.id);
        if (i >= 0) f.workers.splice(i, 1);
      }
    }
    const dead = {
      ...clone(surv), diedDay: s.day, cause: cause || 'Infected', assignmentAtDeath: facId,
      siteId: run.siteId, siteName: site.name,
      daysSurvived: Math.max(1, s.day - surv.joinedDay + 1),
      facilityAtDeath: facName
    };
    s.dead.push(dead);
    s.morale = Math.max(5, s.morale - 28);
    s.stats.deaths += 1;
    const pending = {
      deadId: surv.id, name: surv.name, initials: surv.initials, age: surv.age, role: surv.role,
      roleName: State.roleName(surv), color: surv.color, accent: surv.accent,
      day: s.day, cause: cause || 'Infected', siteId: run.siteId, siteName: site.name,
      daysSurvived: dead.daysSurvived, kills: surv.kills, runs: surv.runs, builds: surv.builds,
      facilityName: facName, bagId: bag.id,
      quote: surv.quote || '“They held fast when it mattered.”',
      bagDesc: 'Their pack lies at ' + site.name + '. It is marked on the field map and minimap. Any survivor can recover it.',
      bonusDesc: facName ? `${facName} loses ${surv.name.split(' ')[0]}’s ${State.roleName(surv)} bonus.` : `${surv.name.split(' ')[0]} held no facility post.`
    };
    s.pendingMemorial = pending;
    s.phase = 'memorial';
    State.addLog(`${surv.name} died at ${site.name}. Permanent death.`, 'bad');
    State.save();
    return pending;
  };

  State.resolveMemorial = function (newActiveId) {
    const s = state;
    if (!s || !s.pendingMemorial) return { ok: false };
    const next = s.survivors.find((x) => x.id === newActiveId);
    if (!next) return { ok: false, msg: 'That survivor is not available.' };
    s.activeId = next.id;
    State.addLog(`${next.name} takes control of the community.`, 'info');
    s.pendingMemorial = null;
    s.phase = 'base';
    s.view = 'home';
    State.save();
    return { ok: true, survivor: next };
  };

  State.bagsAt = (siteId) => (state.bags || []).filter((b) => b.siteId === siteId);
  State.siteIntel = function (siteId) {
    const totals = { food: 0, meds: 0, parts: 0, fuel: 0, ammo: 0 };
    const siteState = state.sites[siteId];
    const def = HF.SITES[siteId];
    if (!siteState) return totals;
    for (const c of def.containers) {
      const st = siteState.containers[c.id];
      if (!st) continue;
      for (const it of st.loot) totals[it.type] = (totals[it.type] || 0) + it.qty;
    }
    return totals;
  };
  State.siteEmpty = function (siteId) {
    const t = State.siteIntel(siteId);
    return Object.values(t).every((v) => !v);
  };
  State.hasSiteState = (siteId, cid) => !!(state.sites[siteId] && state.sites[siteId].containers[cid]);
  State.containerLoot = (siteId, cid) => {
    const st = state.sites[siteId] && state.sites[siteId].containers[cid];
    return st ? st.loot : [];
  };
  State.setContainerLoot = (siteId, cid, loot) => {
    if (state.sites[siteId] && state.sites[siteId].containers[cid]) state.sites[siteId].containers[cid].loot = loot;
  };

  State.repairTruck = function () {
    if (state.resources.parts < 2) return { ok: false, msg: 'Needs 2 parts.' };
    if (state.vehicle.condition >= 100) return { ok: false, msg: 'The truck is already in good shape.' };
    state.resources.parts -= 2;
    state.vehicle.condition = Math.min(100, state.vehicle.condition + 20);
    State.save();
    return { ok: true, msg: 'Truck patched (+20% condition).' };
  };
  State.refuelTruck = function () {
    if (state.resources.fuel < 1) return { ok: false, msg: 'No fuel cans in stock.' };
    if (state.vehicle.fuel >= 95) return { ok: false, msg: 'The tank is almost full.' };
    state.resources.fuel -= 1;
    state.vehicle.fuel = Math.min(100, state.vehicle.fuel + 25);
    State.save();
    return { ok: true, msg: 'Loaded a fuel can (+25% fuel).' };
  };

  let state = null;
  // Keep HF.State.state in sync with the module-local state used by the rules above.
  Object.defineProperty(State, 'state', { get: () => state, set: (v) => { state = v; }, configurable: true });
})();
