/* HOLDFAST — screens, panels, modals and button wiring. */
(function () {
  'use strict';
  const HF = window.HF;
  const UI = (HF.UI = {});
  const ICON = { food: 'food', meds: 'med', ammo: 'ammo', parts: 'wrench', fuel: 'fuel' };
  const RES_ORDER = ['food', 'meds', 'ammo', 'parts', 'fuel'];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  UI.esc = esc;
  const $ = (id) => document.getElementById(id);
  const pad = (n) => String(n).padStart(2, '0');
  UI.icon = (name, cls) => `<svg class="ic ${cls || ''}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  UI.avatar = (s, cls) => `<span class="avatar ${cls || ''}" style="background:radial-gradient(circle at 35% 28%, ${s.color || '#566452'}, #1d2620 90%)">${esc(s.initials || '??')}</span>`;

  /* ---------- toasts, screens, modals ---------- */
  UI.toast = function (text, kind) {
    const root = $('toasts'); if (!root) return;
    while (root.children.length >= 4) root.removeChild(root.firstChild);
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || 'info');
    el.textContent = text;
    root.appendChild(el);
    setTimeout(() => el.classList.add('out'), 2500);
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 2850);
  };

  UI.showScreen = function (name) {
    document.querySelectorAll('.screen').forEach((el) => el.classList.toggle('active', el.id === 'screen-' + name));
    HF.game.screen = name;
  };

  UI.modalOpen = () => !!document.querySelector('#modalRoot .modal-scrim');

  UI.openModal = function (html, kind) {
    const root = $('modalRoot');
    HF.game.modalKind = kind || 'info';
    root.innerHTML = `<div class="modal-scrim"><div class="modal panel notch" role="dialog" aria-modal="true">${html}</div></div>`;
    const first = root.querySelector('button, [tabindex]'); if (first) { try { first.focus({ preventScroll: true }); } catch (e) {} }
  };
  UI.closeModal = function () {
    const root = $('modalRoot'); if (!root) return;
    root.innerHTML = '';
    HF.game.modalKind = null;
    if (HF.Main && HF.Main.onModalClosed) HF.Main.onModalClosed();
  };
  UI.closeModalSilent = function () { const root = $('modalRoot'); if (root) root.innerHTML = ''; HF.game.modalKind = null; };

  /* ---------- top bars ---------- */
  function brandBlock(sub1, sub2) {
    return `<div class="brand">${UI.icon('mark')}<span class="brand-name">HOLDFAST</span><span class="brand-sub">${sub1}<br>${sub2}</span></div>`;
  }
  function navBlock(active) {
    const item = (view, label) => `<button type="button" class="nav-btn ${active === view ? 'active' : ''}" data-action="nav" data-view="${view}">${label}</button>`;
    return `<nav class="topnav">${item('map', 'Map')}${item('home', 'Home')}${item('survivors', 'Survivors')}${item('log', 'Field log')}</nav>`;
  }
  function compassBlock() {
    return `<div class="compass" aria-hidden="true"><span class="dir" style="left:8%">W</span><span class="dir" style="left:24%">NW</span><span class="dir north" style="left:47%">N</span><span class="dir" style="left:69%">NE</span><span class="dir" style="left:90%">E</span><i class="ticks"></i><i class="needle"></i></div>`;
  }
  function metaBlock(alive, meta) {
    const st = HF.State.state;
    const lost = st.stats.deaths || 0;
    return `<div class="meta">
      <div><div class="meta-time" data-hud="time">${HF.State.clock()}</div><div class="meta-sub" data-hud="sub">DAY ${pad(st.day)} · ${HF.State.weather().toUpperCase()}</div></div>
      <i class="vline"></i>
      <div class="meta-community"><b><em>${alive}</em> alive</b><span>${esc(meta)}</span></div>
      <button type="button" class="icon-btn" data-action="pause" aria-label="Pause">${UI.icon('pause')}</button>
    </div>`;
  }
  UI.topbarHTML = function (kind) {
    const st = HF.State.state; if (!st) return '';
    const run = HF.game.run; const site = run ? HF.SITES[run.siteId] : null;
    const alive = st.survivors.length;
    const free = HF.State.freeBeds();
    const freeTxt = `${free > 0 ? free + ' bed' + (free === 1 ? '' : 's') + ' free' : 'No beds free'}`;
    let html = '';
    if (kind === 'base' || kind === 'map') {
      html = brandBlock(kind === 'map' ? 'Field map' : 'Community', kind === 'map' ? 'Millbrook Valley' : 'Home base') +
        navBlock(kind === 'map' ? 'map' : 'home') + metaBlock(alive, freeTxt);
    } else if (kind === 'scavenge' || kind === 'drive') {
      const sub1 = kind === 'scavenge' ? 'Scavenge' : 'On the road';
      const sub2 = site ? (kind === 'scavenge' ? site.name : site.route) : 'Route 9';
      html = brandBlock(sub1, sub2) + compassBlock() + metaBlock(alive, site ? `Home ${site.km.toFixed(1)} km` : 'Home');
    } else if (kind === 'memorial') {
      const p = st.pendingMemorial || {};
      html = brandBlock('Community', 'After action') + metaBlock(alive, p.siteName || 'Aftermath');
    }
    return html;
  };
  UI.refreshTopbars = function () {
    document.querySelectorAll('[data-topbar]').forEach((el) => { el.innerHTML = UI.topbarHTML(el.dataset.topbar); });
  };
  UI.updateHudTime = function () {
    const st = HF.State.state; if (!st) return;
    const t = HF.State.clock(), sub = `DAY ${pad(st.day)} · ${HF.State.weather().toUpperCase()}`;
    document.querySelectorAll('.screen.active [data-hud="time"]').forEach((el) => { el.textContent = t; });
    document.querySelectorAll('.screen.active [data-hud="sub"]').forEach((el) => { el.textContent = sub; });
  };

  /* ---------- title ---------- */
  UI.renderTitle = function () {
    const sum = HF.State.saveSummary();
    const cont = $('btnContinue'), info = $('titleSaveInfo'), nw = $('btnNew');
    if (cont) cont.style.display = sum ? 'flex' : 'none';
    if (nw) nw.className = 'title-btn ' + (sum ? 'btn-secondary' : 'btn-primary');
    if (info) {
      info.style.display = sum ? 'block' : 'none';
      if (sum) info.innerHTML = `<span class="save-dot"></span>Saved community · Day ${sum.day} · ${sum.alive} alive · ${sum.base === 'farm' ? 'Valley Farm' : 'Holden Motel'}`;
    }
  };

  /* ---------- home base ---------- */
  function moraleSegsHTML(v) {
    const n = HF.State.moraleSegments(v); let h = '';
    for (let i = 0; i < 10; i++) { const cls = i < n ? (v < 45 ? 'hot' : v < 60 ? 'warm' : 'on') : ''; h += `<i class="${cls}"></i>`; }
    return h;
  }
  UI.moraleSegsHTML = moraleSegsHTML;
  function facShort(fid, fac) {
    const lvl = fac.level, staffed = HF.State.hasWorker(fac), n = HF.State.aliveWorkers(fac).length;
    if (fac.building) return 'BUILDING';
    if (lvl <= 0) return 'UNBUILT';
    if (!staffed) return 'UNSTAFFED';
    if (fid === 'workshop') return 'AMMO +' + (lvl + (HF.State.workerHas(fac, 'mara') ? 2 : 0));
    if (fid === 'garden') return 'FOOD +' + (lvl * 2 + 2 + (n >= 2 ? 1 : 0));
    if (fid === 'infirmary') return 'HEALS ' + (18 + 9 * lvl + (HF.State.workerHas(fac, 'june') ? 15 : 0));
    if (fid === 'watchtower') return 'RAID −' + (lvl * 6 + (HF.State.workerHas(fac, 'dev') ? 6 : 0)) + '%';
    if (fid === 'garage') return 'REPAIR +' + (4 * lvl + (HF.State.workerHas(fac, 'tommy') ? 3 : 0)) + '%';
    if (fid === 'kitchen') return 'FOOD −' + lvl + ' / NIGHT';
    return 'WORKING';
  }
  function segLabel(v) { return HF.State.moraleLabel(v).toUpperCase(); }
  function moraleNote() {
    const s = HF.State.state, free = HF.State.freeBeds(), bits = [];
    if (s.resources.food < s.survivors.length) bits.push('Food is short.');
    else bits.push('Enough food.');
    if (free > 0) bits.push(`${free} bed${free === 1 ? '' : 's'} free.`); else if (free === 0) bits.push('Beds are full.'); else bits.push('Too few beds.');
    if (s.stats.deaths > 0) bits.push(`${s.stats.deaths} lost.`); else bits.push('No one lost yet.');
    if (s.resources.meds === 0) bits.push('No meds in stock.');
    return bits.join(' ');
  }
  function conditionFor(s) { return HF.State.conditionOf(s); }
  UI.conditionFor = conditionFor;

  UI.renderBase = function () {
    const S = HF.State, st = S.state; if (!st) return;
    const base = S.baseDef(), bstate = st.bases[st.baseId];
    const order = base.facilityOrder;
    if (!order.includes(HF.game.selectedFacility)) HF.game.selectedFacility = order[0];
    const bg = $('baseBg'); if (bg) bg.src = base.art;
    UI.refreshTopbars();
    // resources
    const res = $('baseResources');
    if (res) res.innerHTML = RES_ORDER.map((k) => `<div class="res">${UI.icon(ICON[k])}<div><label>${HF.ITEMS[k].short}</label><b>${st.resources[k]}</b></div></div>`).join('');
    // left panel
    const facs = S.baseFacilities();
    const built = facs.filter((f) => f.level > 0).length;
    const workers = st.survivors.slice(0, 3);
    const more = st.survivors.length - workers.length;
    const relocate = S.canRelocate();
    const commRows = workers.map((s) => {
      const c = conditionFor(s);
      let label, cls = '';
      if (c.key !== 'ready') { label = c.key === 'critical' ? 'CRITICAL · RESTING' : 'INJURED · RESTING'; cls = c.key === 'critical' ? 'hurt' : 'hurt'; }
      else if (s.id === st.activeId) { label = 'ACTIVE · READY'; cls = 'away'; }
      else if (s.assignment) { label = 'ON ' + HF.FACILITIES[s.assignment].name.toUpperCase(); }
      else { label = 'READY'; }
      return `<div class="comm-row">${UI.avatar(s, 'comm-av')}<span class="comm-name">${esc(s.name)}</span><span class="comm-state ${cls}"><i></i>${label}</span></div>`;
    }).join('');
    const left = $('baseLeft');
    if (left) left.innerHTML = `
      <div class="panel-kicker">Home base · ${st.survivors.length} survivor${st.survivors.length === 1 ? '' : 's'}</div>
      <h2 class="base-title">${esc(base.name)}</h2>
      <div class="base-sub">${esc(base.kicker)} · ${base.beds} beds</div>
      ${relocate ? `<button type="button" class="relocate-btn" data-action="relocate">${UI.icon('arrow')} RELOCATE · VALLEY FARM</button>` : ''}
      <div class="morale">
        <div class="mrow"><span class="mlabel">MORALE</span><span class="mval" data-morale="${S.moraleLabel(st.morale).toLowerCase()}">${segLabel(st.morale)}</span></div>
        <div class="segbar">${moraleSegsHTML(st.morale)}</div>
        <div class="mnote">${esc(moraleNote())}</div>
      </div>
      <div class="divider"></div>
      <div class="section-label">Facilities <span>${built} / ${facs.length} built</span></div>
      <div class="facilities">
        ${facs.map((f) => {
          const cap = f.level >= 2 ? 2 : 1, n = S.aliveWorkers(f).length;
          const warn = f.level === 0 || n === 0 || !!f.building;
          const desc = f.building ? `${f.building.target === 1 ? 'Build' : 'Upgrade'} underway · finishes tonight` : S.facilityEffect(f.id, f);
          const stateLabel = f.building ? 'BUILDING' : n === 0 ? 'UNSTAFFED' : (f.id === 'watchtower' ? 'ON WATCH' : 'WORKING');
          return `<button type="button" class="facility ${HF.game.selectedFacility === f.id ? 'selected' : ''}" data-action="select-fac" data-fac="${f.id}">
            <span class="fac-icon">${UI.icon(f.def.icon)}</span>
            <span class="fac-body"><span class="fac-name">${f.def.name} <span class="lv">${f.level > 0 ? 'LV ' + f.level : 'UNBUILT'}</span></span><span class="fac-desc ${warn ? 'warn' : ''}">${esc(desc)}</span></span>
            <span class="fac-assign"><b>${n} / ${cap}</b><span>${stateLabel}</span></span>
          </button>`;
        }).join('')}
      </div>
      <div class="comm-block">
        <div class="divider"></div>
        <div class="section-label">Community <span>${workers.length} of ${st.survivors.length} shown</span></div>
        <div class="comm-list">${commRows || '<div class="muted-line">No survivors remain.</div>'}</div>
        <div class="more-line"><span>${more > 0 ? '+' + more + ' more survivor' + (more === 1 ? '' : 's') : 'Full roster under Survivors'}</span><span>${S.freeBeds()} bed${Math.abs(S.freeBeds()) === 1 ? '' : 's'} free</span></div>
      </div>
      <div class="base-bottom">
        <button type="button" class="btn-secondary end-day" data-action="end-day">${UI.icon('clock')} END DAY · NIGHT ${st.day}<span>FINISH BUILDS · FEED THE COMMUNITY</span></button>
      </div>`;
    // detail panel
    UI.renderBaseDetail();
    // callouts
    const co = $('baseCallouts');
    if (co) {
      co.innerHTML = base.callouts.map((c) => {
        const f = bstate.facilities[c.fac]; if (!f) return '';
        const def = HF.FACILITIES[c.fac];
        const selected = HF.game.selectedFacility === c.fac;
        const staffed = S.hasWorker(f);
        const alert = (f.level > 0 && !staffed) || (c.fac === 'infirmary' && st.resources.meds === 0);
        let label;
        if (selected) label = `${def.name} <b>LV ${f.level || '—'}</b> · SELECTED`;
        else if (f.building) label = `${def.name} · <b>BUILDING</b>`;
        else label = `${def.name} · <b>${esc(facShort(c.fac, f))}</b>`;
        return `<button type="button" class="callout ${c.side === 'left' ? 'left' : ''} ${selected ? 'selected' : ''} ${alert ? 'alert' : ''}" data-action="select-fac" data-fac="${c.fac}" style="left:${c.left}%;top:${c.top}%"><span class="pin"></span><span class="callout-label">${label}</span></button>`;
      }).join('');
    }
    const hint = $('baseHint');
    if (hint) hint.textContent = 'Tap a facility to inspect · Assign survivors · End the day to finish builds';
  };

  UI.renderBaseDetail = function () {
    const S = HF.State, st = S.state; if (!st) return;
    const fid = HF.game.selectedFacility, fac = S.facility(fid), def = HF.FACILITIES[fid];
    const panel = $('baseDetail'); if (!panel || !fac || !def) return;
    const workers = S.aliveWorkers(fac).map((id) => S.survivor(id)).filter(Boolean);
    const cap = fac.level >= 2 ? 2 : 1;
    const target = fac.building ? null : (fac.level < def.maxLevel ? fac.level + 1 : null);
    const cost = target ? S.upgradeCost(fid, fac) : null;
    const afford = cost ? S.canAfford(cost) : false;
    const staffing = workers.length > 0;
    const canDo = !fac.building && target && staffing && afford;
    const levelTxt = fac.level > 0 ? 'LV ' + fac.level : 'UNBUILT';
    let projTitle, projPct, projMetaL, projMetaR;
    if (fac.building) {
      projTitle = `${fac.level === 0 ? 'Build' : 'Upgrade to Level ' + fac.building.target} ${def.name}`;
      projPct = 52; projMetaL = 'UNDER CONSTRUCTION'; projMetaR = 'FINISHES TONIGHT';
    } else {
      projTitle = 'No project underway'; projPct = 0; projMetaL = 'READY TO START'; projMetaR = 'ONE NIGHT';
    }
    const costChips = cost ? Object.keys(cost).map((k) => {
      const have = st.resources[k] || 0, need = cost[k], bad = have < need;
      return `<div class="cost-chip ${bad ? 'bad' : ''}">${UI.icon(ICON[k])}<div><b>${have} / ${need}</b><span>${HF.ITEMS[k].short}${bad ? ' · SHORT' : ''}</span></div></div>`;
    }).join('') : '';
    const workersHTML = workers.length ? workers.map((w) => {
      const c = conditionFor(w), isLena = w.role === 'builder' && fid !== 'garden';
      return `<div class="worker-row">${UI.avatar(w)}<div><b>${esc(w.name)}</b><span>${esc(S.roleName(w))} ${w.level} · ${isLena ? '−20% parts here' : esc(S.role(w).trait)}</span></div><span class="ready ${c.key === 'ready' ? '' : c.key === 'hurt' ? 'amber' : 'red'}">${c.key === 'ready' ? 'READY' : c.label.toUpperCase()}</span></div>`;
    }).join('') : `<div class="empty-row">${UI.icon('users')} No survivor assigned. Pick one to work here.</div>`;
    let btnLabel, btnSub, btnClass = 'btn-primary';
    if (fac.building) { btnLabel = 'Work underway'; btnSub = 'FINISHES WHEN YOU END THE DAY'; btnClass += ' is-disabled'; }
    else if (!target) { btnLabel = 'Maximum level'; btnSub = 'FULLY UPGRADED'; btnClass += ' is-disabled'; }
    else if (!staffing) { btnLabel = 'Assign a survivor'; btnSub = 'NEEDED TO START'; btnClass += ' is-disabled'; }
    else if (!afford) { btnLabel = 'Not enough supplies'; btnSub = 'CHECK THE COST ABOVE'; btnClass += ' is-disabled'; }
    else { btnLabel = `${fac.level === 0 ? 'Build' : 'Upgrade'} ${def.name}`; btnSub = `1 NIGHT · ${Object.keys(cost).map((k) => cost[k] + ' ' + HF.ITEMS[k].short).join(' · ')}`; }
    panel.innerHTML = `
      <div class="panel-kicker">Selected facility</div>
      <div class="d-head"><h2>${esc(def.name)}</h2><span class="d-lv">${levelTxt}</span></div>
      <p class="d-desc">${esc(def.desc)}</p>
      <div class="effect-line"><span>${facShort(fid, fac) === 'UNBUILT' ? 'Not built yet.' : esc(S.facilityEffect(fid, fac))}</span></div>
      <div class="divider"></div>
      <div class="section-label">Active project <span>${fac.building ? 'NIGHT ' + fac.level + ' → ' + fac.building.target : ''}</span></div>
      <div class="project-name">${esc(projTitle)}</div>
      <div class="proj-bar"><i style="width:${projPct}%"></i></div>
      <div class="proj-meta"><span>${projMetaL}</span><span>${projMetaR}</span></div>
      <div class="section-label cost-label">${fac.building ? 'Next project after this one' : !target ? 'Fully upgraded' : (fac.level === 0 ? 'Build · cost' : 'Upgrade to Level ' + target) + ' · cost'} <span>${target && S.workerHas(fac, 'lena') && cost && cost.parts ? 'LENA −20% PARTS' : ''}</span></div>
      ${costChips ? `<div class="cost-row">${costChips}</div>` : ''}
      <div class="section-label worker-label">Assigned <span>${workers.length} / ${cap} working</span></div>
      <div class="worker-list">${workersHTML}</div>
      <button type="button" class="btn-secondary assign-btn" data-action="assign" data-fac="${fid}">${UI.icon('users')} ${workers.length ? 'MANAGE WORKERS' : 'ASSIGN A SURVIVOR'}</button>
      <button type="button" class="${btnClass}" data-action="upgrade" data-fac="${fid}">${esc(btnLabel)}<span>${btnSub}</span></button>
      <p class="d-note">${esc(S.facilityNote(fid, fac))}</p>`;
  };

  /* ---------- field map ---------- */
  UI.renderMap = function () {
    UI.refreshTopbars();
    UI.renderMapPrep(); UI.renderMapSites();
  };

  UI.renderMapSites = function () {
    const S = HF.State, st = S.state; if (!st) return;
    const root = $('mapSites'); if (!root) return;
    root.innerHTML = HF.SITE_ORDER.map((sid) => {
      const site = HF.SITES[sid], bags = S.bagsAt(sid), empty = S.siteEmpty(sid);
      const active = HF.game.mapSite === sid;
      const glyph = { diner: 'food', gas: 'fuel', pharmacy: 'med', hardware: 'wrench' }[sid];
      return `<button type="button" class="site-tab ${active ? 'active' : ''}" data-action="site-tab" data-site="${sid}">
        <span class="site-ico">${UI.icon(glyph)}</span>
        <span class="site-txt"><b>${esc(site.short)}</b><small>${empty ? 'PICKED CLEAN' : bags.length ? 'LOST PACK INSIDE' : site.threat.toUpperCase()} · ${site.km.toFixed(1)} KM</small></span>
        ${bags.length ? `<span class="bag-badge">${UI.icon('bag')}${bags.length}</span>` : ''}
      </button>`;
    }).join('');
  };

  UI.renderMapPrep = function () {
    const S = HF.State, st = S.state; if (!st) return;
    const root = $('mapPrep'); if (!root) return;
    const site = HF.SITES[HF.game.mapSite];
    if (!site) return;
    const prep = S.prepareLoadout(HF.game.mapPrep);
    const surv = prep.survivor;
    const cond = conditionFor(surv);
    const intel = S.siteIntel(site.id), bags = S.bagsAt(site.id);
    const intelChips = Object.keys(intel).filter((k) => intel[k] > 0).map((k) => `<span class="intel-chip">${UI.icon(ICON[k])}${HF.ITEMS[k].short} <b>${intel[k]}</b></span>`).join('');
    const kitChips = [`${prep.kit.bandage} BANDAGE${prep.kit.bandage === 1 ? '' : 'S'}`, `${prep.kit.food} FOOD`, `${prep.kit.molotov} MOLOTOV`, prep.rifle ? 'RIFLE · 6 RDS' : 'PRY BAR'];
    const errors = prep.errors;
    const fuel = st.vehicle.fuel, condV = st.vehicle.condition;
    const canFuel = st.resources.fuel >= 1 && fuel < 95, canFix = st.resources.parts >= 2 && condV < 100;
    root.innerHTML = `
      <div class="panel-kicker">Field map · Day ${st.day} · ${HF.State.weather()}</div>
      <div class="map-res-row">${RES_ORDER.map((k) => `<span>${UI.icon(ICON[k])}<b>${st.resources[k]}</b> ${HF.ITEMS[k].short}</span>`).join('')}</div>
      <div class="map-title-row"><h2>${esc(site.name)}</h2><span class="tag danger-${site.danger}">${site.threat}</span></div>
      <p class="map-sub">${esc(site.sub)}</p>
      <div class="intel-row">${intelChips || '<span class="intel-chip empty">PICKED CLEAN</span>'}${bags.length ? `<span class="intel-chip bag">${UI.icon('bag')}LOST PACK ×${bags.length}</span>` : ''}</div>
      <div class="map-stats"><span><b>${site.km.toFixed(1)}</b> KM AWAY</span><span><b>${site.spawns.length}</b> INFECTED SEEN</span></div>
      ${bags.length ? `<div class="bag-alert">${UI.icon('bag')}<div><b>LOST PACK AT ${esc(site.short)}</b><span>${esc(bags[0].owner)} · Day ${bags[0].day} · marked on map and minimap</span></div></div>` : ''}
      <div class="divider"></div>
      <div class="section-label">Who goes <span>Tap to change</span></div>
      <button type="button" class="survivor-row" data-action="change-survivor">
        ${UI.avatar(surv)}
        <span class="sr-main"><b>${esc(surv.name)}</b><small>${esc(S.roleName(surv))} · LV ${surv.level} · ${esc(S.role(surv).trait)}</small></span>
        <span class="sr-side"><b class="${cond.cls}">${Math.ceil(surv.health)} / ${surv.maxHealth}</b><small>${cond.label.toUpperCase()}</small></span>
        <span class="sr-arrow">${UI.icon('right')}</span>
      </button>
      <div class="kit-chips">${kitChips.map((c) => `<span>${c}</span>`).join('')}</div>
      <div class="prep-toggles">
        <button type="button" class="toggle ${prep.extra ? 'on' : ''} ${st.resources.meds < 1 && !prep.extra ? 'is-short' : ''}" data-action="toggle-prep" data-opt="extraBandage" aria-pressed="${prep.extra}">${UI.icon('bandage')}<span class="tg-txt"><b>Extra bandage</b><small>1 MEDS FROM STOCK</small></span><i class="tg-box">${prep.extra ? UI.icon('check') : ''}</i></button>
        <button type="button" class="toggle ${prep.rifle ? 'on' : ''} ${st.resources.ammo < 6 && !prep.rifle ? 'is-short' : ''}" data-action="toggle-prep" data-opt="rifle" aria-pressed="${prep.rifle}">${UI.icon('ammo')}<span class="tg-txt"><b>Take the rifle</b><small>6 AMMO FROM STOCK · LOUD</small></span><i class="tg-box">${prep.rifle ? UI.icon('check') : ''}</i></button>
      </div>
      <div class="divider"></div>
      <div class="section-label">Vehicle <span>The Mule · 4×4</span></div>
      <div class="veh-mini">
        <div class="vm-row"><span class="vm-label">${UI.icon('fuel')} FUEL</span><span class="vm-val">${Math.round(fuel)}%</span></div>
        <div class="vm-bar"><i style="width:${Math.max(0, Math.min(100, fuel))}%"></i></div>
        <div class="vm-row"><span class="vm-label">${UI.icon('shield')} CONDITION</span><span class="vm-val">${Math.round(condV)}%</span></div>
        <div class="vm-bar ok"><i style="width:${Math.max(0, Math.min(100, condV))}%"></i></div>
      </div>
      <div class="veh-actions">
        <button type="button" class="mini-btn ${canFuel ? '' : 'is-disabled'}" data-action="refuel">${UI.icon('fuel')}<span><b>LOAD CAN</b><small>+25% · 1 FUEL</small></span></button>
        <button type="button" class="mini-btn ${canFix ? '' : 'is-disabled'}" data-action="repair">${UI.icon('wrench')}<span><b>PATCH TRUCK</b><small>+20% · 2 PARTS</small></span></button>
      </div>
      ${errors.length ? `<div class="prep-errors">${UI.icon('warn')}<span>${errors.map(esc).join(' ')}</span></div>` : ''}
      <button type="button" class="btn-primary depart-btn ${errors.length ? 'is-disabled' : ''}" data-action="depart">DRIVE TO ${esc(site.short)}<span>${site.km.toFixed(1)} KM OUT · LOOT · DRIVE HOME</span></button>
      <p class="prep-note">Tip: loot leaves the site for good. Lost packs stay marked until a survivor brings them home.</p>`;
  };

  /* ---------- modals ---------- */
  function modalHead(kicker, title, icon) {
    return `<div class="modal-head"><div><div class="modal-kicker">${icon ? UI.icon(icon) : ''}${esc(kicker)}</div><h2>${esc(title)}</h2></div><button type="button" class="icon-btn" data-action="modal-close" aria-label="Close">${UI.icon('x')}</button></div>`;
  }
  UI.openConfirmNew = function () {
    UI.openModal(`${modalHead('New community', 'Start over?', 'warn')}
      <p class="modal-sub">This erases the saved community. Everyone alive and everyone lost will be gone. This cannot be undone.</p>
      <div class="modal-actions"><button type="button" class="btn-secondary" data-action="modal-close">KEEP MY COMMUNITY</button><button type="button" class="btn-primary danger" data-action="confirm-new">START NEW COMMUNITY<span>ERASE THE OLD SAVE</span></button></div>`, 'confirm');
  };

  UI.openHelp = function (fromPause) {
    HF.game.helpFromPause = !!fromPause;
    UI.openHelpRender();
  };
  UI.openHelpRender = function () {
    const fromPause = HF.game.helpFromPause;
    const btn = fromPause ? `<button type="button" class="btn-secondary" data-action="help-back">BACK TO PAUSE</button>` : `<button type="button" class="btn-primary" data-action="modal-close">GOT IT<span>BACK TO THE TITLE</span></button>`;
    UI.openModal(`${modalHead('Field manual', 'How to survive', 'mark')}
      <div class="help-grid">
        <div><h3>On foot</h3><p><b>Move</b> with the left stick (or WASD). Fill your pack from crates. <b>Use</b> searches, recovers packs, and leaves from the truck. <b>Crouch</b> to move quiet. <b>Strike</b> and <b>Shove</b> keep infected off you. Noise brings them in. Guns are loud.</p><p><b>Keyboard:</b> WASD / arrows, Space or J strike, K shove, E use, C crouch, 1–4 quick slots.</p></div>
        <div><h3>On the road</h3><p>Steer, gas and brake around stalled cars, roadblocks and herds. Every hit costs truck condition. Fuel burns on every trip. The horn is loud; it can draw more infected to the site.</p><p><b>Keyboard:</b> A/D or arrows steer, W gas, S brake, H horn, L lights.</p></div>
        <div><h3>At base</h3><p>Assign survivors to facilities. Each can hold one worker at level 1, and two from level 2. Start an upgrade with parts, fuel or meds. <b>End the day</b> to finish work, make food and ammo, heal the hurt and feed everyone.</p></div>
        <div><h3>Permanent death</h3><p>When health reaches zero, the survivor is gone for good. Their pack stays where they fell, marked on the field map and minimap. Any survivor can recover it. Their facility bonus is lost. Pick a living survivor to lead.</p></div>
      </div>
      <div class="modal-actions">${btn}</div>`, 'help');
  };

  UI.openPause = function () {
    const st = HF.State.state; if (!st) return;
    const screen = HF.game.screen;
    const inRun = screen === 'scavenge' || screen === 'drive';
    const sound = st.settings.sound !== false;
    const where = screen === 'base' ? HF.State.baseDef().name : screen === 'map' ? 'Field map' : screen === 'memorial' ? 'After action' : HF.game.run ? HF.SITES[HF.game.run.siteId].name : 'Millbrook Valley';
    UI.openModal(`${modalHead(`Paused · Day ${st.day} · ${where}`, 'Holdfast', 'mark')}
      <p class="modal-sub">${inRun ? 'The run is frozen. You can resume, or abandon the run and return to base.' : 'Take a breath. The valley waits.'}</p>
      <div class="menu-list">
        <button type="button" class="menu-btn primary" data-action="resume">${UI.icon('right')}<span><b>RESUME</b><small>BACK TO ${screen === 'base' ? 'HOME BASE' : screen === 'map' ? 'THE FIELD MAP' : 'THE ACTION'}</small></span></button>
        <button type="button" class="menu-btn" data-action="help">${UI.icon('eye')}<span><b>HOW TO PLAY</b><small>CONTROLS AND RULES</small></span></button>
        <button type="button" class="menu-btn" data-action="toggle-sound">${UI.icon('sound')}<span><b>SOUND · ${sound ? 'ON' : 'OFF'}</b><small>TAP TO TOGGLE</small></span></button>
        <button type="button" class="menu-btn" data-action="exit-title">${UI.icon(inRun ? 'warn' : 'arrow')}<span><b>${inRun ? 'ABANDON RUN' : 'SAVE & EXIT TO TITLE'}</b><small>${inRun ? 'RETURNS TO BASE BEFORE THIS RUN' : 'YOUR COMMUNITY IS SAVED'}</small></span></button>
      </div>`, 'pause');
  };

  UI.openMapSurvivorPicker = function () {
    const S = HF.State, st = S.state; if (!st) return;
    const rows = st.survivors.map((s) => {
      const c = conditionFor(s);
      const active = s.id === st.activeId;
      return `<button type="button" class="pick-row ${active ? 'selected' : ''}" data-action="pick-map-survivor" data-id="${s.id}">
        ${UI.avatar(s)}<span class="pr-main"><b>${esc(s.name)}</b><small>${esc(S.roleName(s))} · LV ${s.level} · ${esc(S.role(s).trait)}</small></span>
        <span class="pr-status ${c.cls}">${c.key === 'ready' ? 'STEADY' : c.label.toUpperCase()}<small>${Math.ceil(s.health)} / ${s.maxHealth} HEALTH</small></span>
        <span class="radio">${active ? UI.icon('check') : ''}</span></button>`;
    }).join('');
    UI.openModal(`${modalHead('Who goes?', 'Choose a survivor', 'users')}
      <p class="modal-sub">Health carries over. Injured survivors still travel, but they cannot take many hits.</p>
      <div class="modal-list">${rows}</div>
      <div class="modal-actions"><button type="button" class="btn-secondary" data-action="modal-close">CANCEL</button></div>`, 'survivors');
  };

  UI.openRoster = function () {
    const S = HF.State, st = S.state; if (!st) return;
    const tf = (mins) => S.clock(mins);
    const alive = st.survivors.map((s) => {
      const c = conditionFor(s), active = s.id === st.activeId;
      return `<button type="button" class="pick-row ${active ? 'selected' : ''}" data-action="roster-pick" data-id="${s.id}">
        ${UI.avatar(s)}<span class="pr-main"><b>${esc(s.name)}</b><small>${esc(S.roleName(s))} · LV ${s.level} · ${s.assignment ? 'WORKS ' + HF.FACILITIES[s.assignment].name.toUpperCase() : 'NO POST'} · ${s.kills} KILLS · ${s.runs} RUNS</small></span>
        <span class="pr-status ${c.cls}">${c.label.toUpperCase()}<small>${Math.ceil(s.health)} / ${s.maxHealth} HP</small></span>
        <span class="radio">${active ? UI.icon('check') : ''}</span></button>`;
    }).join('');
    const dead = st.dead.length ? st.dead.map((d) => `<div class="dead-row"><span class="avatar dead-av">${esc(d.initials)}</span><span class="pr-main"><b>${esc(d.name)}</b><small>${esc(d.roleName || S.roleName(d))} · DIED DAY ${d.diedDay}${d.siteName ? ' AT ' + esc(d.siteName.toUpperCase()) : ''}${esc(d.facilityAtDeath ? ' · LOST ' + d.facilityAtDeath.toUpperCase() + ' BONUS' : '')}</small></span><span class="pr-status red">GONE<small>${d.daysSurvived} DAYS · ${d.kills} KILLS</small></span></div>`).join('') : '<div class="muted-line">No one lost yet. Keep it that way.</div>';
    UI.openModal(`${modalHead('Community', 'Survivors', 'users')}
      <p class="modal-sub">Tap a living survivor to make them your active survivor for the next run.</p>
      <div class="modal-list">${alive}</div>
      <div class="section-label dead-label">In memoriam <span>${st.dead.length} lost</span></div>
      <div class="modal-list">${dead}</div>
      <div class="modal-actions"><button type="button" class="btn-secondary" data-action="modal-close">DONE</button></div>`, 'survivors');
  };

  UI.openLog = function () {
    const st = HF.State.state; if (!st) return;
    const rows = st.log.length ? st.log.map((l) => `<div class="log-row ${l.kind || 'info'}"><span class="log-time">D${pad(l.day)} · ${HF.State.clock(l.minutes)}</span><span>${esc(l.text)}</span></div>`).join('') : '<div class="muted-line">The field log is empty.</div>';
    UI.openModal(`${modalHead('Field log', 'What happened', 'clock')}
      <p class="modal-sub">Newest first. The log keeps the last 80 entries.</p>
      <div class="log-list">${rows}</div>
      <div class="modal-actions"><button type="button" class="btn-secondary" data-action="modal-close">DONE</button></div>`, 'log');
  };

  UI.openWorkerModal = function (fid) {
    const S = HF.State, st = S.state; if (!st) return;
    const fac = S.facility(fid), def = HF.FACILITIES[fid]; if (!fac || !def) return;
    const cap = fac.level >= 2 ? 2 : 1, workers = S.aliveWorkers(fac);
    const full = workers.length >= cap;
    const rows = st.survivors.map((s) => {
      const here = workers.includes(s.id), c = conditionFor(s);
      const other = s.assignment && s.assignment !== fid;
      const disabled = full && !here;
      const label = here ? 'WORKING HERE' : other ? 'ON ' + HF.FACILITIES[s.assignment].name.toUpperCase() : 'UNASSIGNED';
      return `<button type="button" class="pick-row ${here ? 'selected' : ''} ${disabled ? 'is-disabled' : ''}" data-action="worker-pick" data-fac="${fid}" data-id="${s.id}">
        ${UI.avatar(s)}<span class="pr-main"><b>${esc(s.name)}</b><small>${esc(S.roleName(s))} · ${esc(S.role(s).trait)}${s.role === 'builder' ? ' HERE' : ''}</small></span>
        <span class="pr-status ${c.cls}">${label}<small>${c.label.toUpperCase()} · ${Math.ceil(s.health)} HP</small></span>
        <span class="radio">${here ? UI.icon('check') : ''}</span></button>`;
    }).join('');
    UI.openModal(`${modalHead(`Assign · ${def.name}`, `${workers.length} of ${cap} working`, 'users')}
      <p class="modal-sub">${esc(S.facilityEffect(fid, fac))}. Tap a name to assign or remove. One survivor can hold one post. ${full ? 'This post is full: remove someone before adding another.' : ''}</p>
      <div class="modal-list">${rows}</div>
      <div class="modal-actions"><button type="button" class="btn-secondary" data-action="modal-close">DONE</button></div>`, 'workers');
  };

  UI.openRelocateModal = function () {
    const S = HF.State, st = S.state; if (!st) return;
    const targetId = S.baseDef().relocateTo; if (!targetId) return;
    const target = HF.BASES[targetId], cost = S.relocateCost(), afford = S.canAfford(cost);
    const chips = Object.keys(cost).map((k) => { const have = st.resources[k] || 0, need = cost[k], bad = have < need; return `<div class="cost-chip ${bad ? 'bad' : ''}">${UI.icon(ICON[k])}<div><b>${have} / ${need}</b><span>${HF.ITEMS[k].short}${bad ? ' · SHORT' : ''}</span></div></div>`; }).join('');
    UI.openModal(`${modalHead('Relocate · bigger base', target.name, 'arrow')}
      <p class="modal-sub">A larger compound with ${target.beds} beds and ${target.facilityOrder.length} facility lots. Your current facility levels move with you. <b>Garage</b> and <b>Kitchen</b> start as empty lots you can build. The Holden Motel is left behind for good.</p>
      <div class="section-label">Moving cost</div>
      <div class="cost-row">${chips}</div>
      <div class="reloc-list"><span>${UI.icon('check')} Beds: 6 → ${target.beds}</span><span>${UI.icon('check')} Facility lots: 4 → ${target.facilityOrder.length}</span><span>${UI.icon('check')} All stock and survivors move with you</span><span>${UI.icon('check')} Morale +4 on move day</span></div>
      <div class="modal-actions"><button type="button" class="btn-secondary" data-action="modal-close">NOT YET</button><button type="button" class="btn-primary ${afford ? '' : 'is-disabled'}" data-action="confirm-relocate">MOVE TO VALLEY FARM<span>${afford ? 'ONE WAY · COST PAID NOW' : 'NOT ENOUGH SUPPLIES'}</span></button></div>`, 'relocate');
  };

  UI.showReport = function (report) {
    if (!report) return;
    const lines = (report.lines || []).map((l) => `<div class="report-line ${l.kind || 'info'}"><i></i><span>${esc(l.text)}</span></div>`).join('');
    const chips = Object.keys(report.changes || {}).map((k) => { const v = report.changes[k]; return `<span class="res-chip ${v > 0 ? 'up' : 'down'}">${UI.icon(ICON[k])}${v > 0 ? '+' : ''}${v} ${HF.ITEMS[k].short}</span>`; }).join('');
    const note = report.title === 'Back at base' ? 'The run is saved. Loot is in the stockpile.' : 'The run is saved. The truck is back at base.';
    UI.openModal(`${modalHead(report.kicker || 'Report', report.title || 'Report', report.title === 'Back at base' ? 'check' : 'warn')}
      <div class="report-lines">${lines}</div>
      ${chips ? `<div class="report-chips">${chips}</div>` : ''}
      <p class="modal-sub">${esc(note)}</p>
      <div class="modal-actions"><button type="button" class="btn-primary" data-action="modal-close">CONTINUE<span>BACK TO BASE</span></button></div>`, 'report');
  };

  /* ---------- permanent death ---------- */
  UI.renderMemorial = function () {
    const S = HF.State, st = S.state, p = st && st.pendingMemorial; if (!p || !st) return;
    UI.refreshTopbars();
    const alive = st.survivors;
    $('memKicker').textContent = `In memoriam · Day ${p.day}`;
    $('memName').textContent = p.name;
    $('memMeta').textContent = `${p.roleName} · Age ${p.age} · ${p.daysSurvived} day${p.daysSurvived === 1 ? '' : 's'} with the community`;
    $('memQuote').textContent = p.quote;
    $('memStats').innerHTML = `<div class="stat"><b>${p.daysSurvived}</b><span>Days survived</span></div><div class="stat"><b>${p.kills}</b><span>Infected killed</span></div><div class="stat"><b>${p.runs}</b><span>Runs completed</span></div>`;
    $('memRuleText').textContent = `${p.name} is gone for good. Their gear lies in a pack, not destroyed. ${p.bonusDesc}`;
    if (alive.length) {
      let pick = HF.game.successorId;
      if (!pick || !alive.some((s) => s.id === pick)) pick = alive[0].id;
      HF.game.successorId = pick;
      const selected = alive.find((s) => s.id === pick);
      $('memPicks').innerHTML = alive.map((s) => {
        const c = conditionFor(s);
        return `<button type="button" class="pick ${s.id === pick ? 'selected' : ''}" data-action="memorial-pick" data-id="${s.id}">
          ${UI.avatar(s)}<span class="pbody"><span class="pname">${esc(s.name)}</span><span class="prole">${esc(S.roleName(s))} · LV ${s.level} · ${esc(S.role(s).trait)}</span></span>
          <span class="pstatus ${c.cls}">${c.label}<small>${Math.ceil(s.health)} / ${s.maxHealth} health${s.assignment ? ' · ' + HF.FACILITIES[s.assignment].name : ''}</small></span><span class="radio">${s.id === pick ? UI.icon('check') : ''}</span></button>`;
      }).join('');
      $('memAction').innerHTML = `<button type="button" class="btn-primary take" data-action="choose-successor">TAKE CONTROL AS ${esc(selected.name.split(' ')[0].toUpperCase())}<span>${esc(selected.name.toUpperCase())} BECOMES YOUR SURVIVOR</span></button>
        <span class="take-note">${esc(selected.name.split(' ')[0])} leads the next run.<br>Gear and facility bonus stay lost until a survivor recovers the pack.</span>`;
    } else {
      $('memPicks').innerHTML = `<div class="gameover-msg"><b>The community is gone.</b><span>No one is left to step up. The valley keeps what remains.</span></div>`;
      $('memAction').innerHTML = `<button type="button" class="btn-primary take" data-action="new-game-go">START A NEW COMMUNITY<span>BEGIN AGAIN ON DAY 1</span></button>`;
    }
    const effects = [
      `<div class="effect"><i class="ic-wrap">${UI.icon(p.facilityName ? 'wrench' : 'users')}</i><div><b>${esc(p.facilityName ? p.facilityName + ' loses ' + p.name.split(' ')[0] + '’s ' + p.roleName + ' bonus' : 'No facility post to fill')}</b><span>${p.facilityName ? 'The facility keeps working if someone else is assigned' : 'No output bonus was lost'}</span></div></div>`,
      `<div class="effect empty"><i class="ic-wrap">${UI.icon('bed')}</i><div><b>One bed is empty</b><span>${esc(p.name.split(' ')[0])}’s bunk stays made for now</span></div></div>`,
      `<div class="effect"><i class="ic-wrap">${UI.icon('bag')}</i><div><b>Pack marked at ${esc(p.siteName)}</b><span>${UI.icon('bag')} Find it on the field map and minimap</span></div></div>`
    ].join('');
    $('memAftermath').innerHTML = `<div class="panel-kicker">Community aftermath</div>
      <div class="after-row"><div class="alive"><b>${alive.length}</b><span>alive</span></div><div class="lost"><span>−1 today</span><b>${esc(p.name)}</b></div></div>
      <div class="divider"></div>
      <div class="mour-head"><span>MORALE</span><b class="red">${S.moraleLabel(st.morale)}</b></div>
      <div class="segbar">${moraleSegsHTML(st.morale)}</div>
      ${effects}
      <p class="after-quote">${esc(p.quote)}</p>`;
    const pickBox = $('memorialPickBox'); if (pickBox) pickBox.style.display = '';
    const stepsHead = document.querySelector('#screen-memorial .steps-head'); if (stepsHead) stepsHead.style.display = alive.length ? '' : 'none';
  };

  /* ---------- clicks ---------- */
  UI.handleNav = function (view) {
    if (view === 'map') HF.Main.openMap();
    else if (view === 'home') HF.Main.openHome();
    else if (view === 'survivors') UI.openRoster();
    else if (view === 'log') UI.openLog();
  };

  UI.initEvents = function () {
    document.addEventListener('click', (ev) => {
      const el = ev.target.closest('[data-action]'); if (!el) return;
      const action = el.dataset.action;
      const S = HF.State, st = S.state;
      HF.Audio.unlock();
      const clickSfx = () => HF.Audio.play('ui');
      switch (action) {
        case 'nav': clickSfx(); UI.handleNav(el.dataset.view); break;
        case 'pause': HF.Main.pause(); break;
        case 'resume': clickSfx(); UI.closeModal(); break;
        case 'help': clickSfx(); UI.openHelp(true); break;
        case 'help-back': clickSfx(); UI.openPause(); break;
        case 'title-help': clickSfx(); UI.openHelp(false); break;
        case 'toggle-sound': {
          if (!st) break;
          st.settings.sound = !(st.settings.sound !== false);
          HF.Audio.setEnabled(st.settings.sound);
          if (!HF.game.run) S.save();
          clickSfx();
          if (st.settings.sound) HF.Audio.play('pickup');
          if (HF.game.modalKind === 'help') UI.openHelpRender(); else UI.openPause();
          UI.toast(st.settings.sound ? 'Sound on.' : 'Sound off.', 'info');
          break;
        }
        case 'exit-title': HF.Main.exitToTitle(); break;
        case 'modal-close': clickSfx(); UI.closeModal(); break;
        case 'new-community': clickSfx(); HF.Main.requestNewGame(); break;
        case 'confirm-new': HF.Main.newGameDirect(true); break;
        case 'new-game-go': HF.Main.newGameDirect(false); break;
        case 'continue': clickSfx(); HF.Main.continueGame(); break;
        case 'select-fac':
          clickSfx(); HF.game.selectedFacility = el.dataset.fac; UI.renderBase(); break;
        case 'assign': clickSfx(); UI.openWorkerModal(el.dataset.fac); break;
        case 'worker-pick': {
          const fid = el.dataset.fac, res = S.assignWorker(fid, el.dataset.id);
          HF.Audio.play(res.ok ? 'select' : 'ui'); UI.toast(res.msg, res.ok ? 'good' : 'warn');
          UI.renderBase(); UI.openWorkerModal(fid);
          break;
        }
        case 'upgrade': {
          const res = S.startUpgrade(el.dataset.fac);
          HF.Audio.play(res.ok ? 'pickupBig' : 'ui'); UI.toast(res.msg, res.ok ? 'good' : 'warn');
          UI.renderBase(); break;
        }
        case 'end-day': clickSfx(); HF.Main.endDay(); break;
        case 'relocate': clickSfx(); UI.openRelocateModal(); break;
        case 'confirm-relocate': {
          const res = S.relocate();
          if (res.ok) { HF.Audio.play('complete'); UI.closeModal(); HF.game.selectedFacility = 'workshop'; UI.renderBase(); UI.toast(res.msg, 'good'); }
          else { HF.Audio.play('ui'); UI.toast(res.msg, 'warn'); }
          break;
        }
        case 'site-tab': {
          const sid = el.dataset.site;
          if (HF.game.mapSite !== sid) { HF.game.mapSite = sid; HF.Audio.play('select'); }
          else clickSfx();
          UI.renderMapPrep(); UI.renderMapSites(); break;
        }
        case 'change-survivor': clickSfx(); UI.openMapSurvivorPicker(); break;
        case 'pick-map-survivor': {
          if (!st) break;
          st.activeId = el.dataset.id; HF.game.mapPrep = { extraBandage: false, rifle: false }; S.save();
          HF.Audio.play('select'); UI.closeModal(); UI.renderMapPrep(); UI.renderMapSites();
          UI.toast(`${S.active().name} will make the run.`, 'info'); break;
        }
        case 'toggle-prep': {
          const opt = el.dataset.opt === 'rifle' ? 'rifle' : 'extraBandage';
          HF.game.mapPrep[opt] = !HF.game.mapPrep[opt]; clickSfx(); UI.renderMapPrep(); break;
        }
        case 'refuel': {
          const res = S.refuelTruck(); HF.Audio.play(res.ok ? 'pickup' : 'ui'); UI.toast(res.msg, res.ok ? 'good' : 'warn'); UI.renderMapPrep(); break;
        }
        case 'repair': {
          const res = S.repairTruck(); HF.Audio.play(res.ok ? 'pickup' : 'ui'); UI.toast(res.msg, res.ok ? 'good' : 'warn'); UI.renderMapPrep(); break;
        }
        case 'depart': clickSfx(); HF.Main.startRun(HF.game.mapSite); break;
        case 'roster-pick': {
          if (!st) break;
          st.activeId = el.dataset.id; S.save(); HF.Audio.play('select'); UI.openRoster();
          if (HF.game.screen === 'base') UI.renderBase(); else if (HF.game.screen === 'map') { UI.renderMapPrep(); UI.renderMapSites(); }
          UI.toast(`${S.active().name} is now your active survivor.`, 'info'); break;
        }
        case 'memorial-pick':
          HF.game.successorId = el.dataset.id; HF.Audio.play('select'); UI.renderMemorial(); break;
        case 'choose-successor': HF.Main.resolveMemorial(); break;
        default: break;
      }
    });
    // Stop double-tap zoom and long-press menus on game controls.
    document.addEventListener('contextmenu', (e) => { if (e.target.closest('#app')) e.preventDefault(); });
    document.addEventListener('gesturestart', (e) => e.preventDefault());
  };
})();
