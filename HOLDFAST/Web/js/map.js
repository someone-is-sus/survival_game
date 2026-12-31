/* HOLDFAST — the field map. A hand-drawn valley with live site markers and lost packs. */
(function () {
  'use strict';
  const HF = window.HF;
  const MW = 1000, MH = 620;
  const BASE_POS = { motel: { x: 178, y: 468 }, farm: { x: 302, y: 120 } };
  const M = (HF.MapView = { canvas: null, ctx: null, raf: 0, t0: 0, pins: [], dpr: 1, layout: null });

  M.init = function () {
    M.canvas = document.getElementById('mapCanvas');
    M.ctx = M.canvas.getContext('2d');
  };

  M.start = function () {
    if (!M.canvas) M.init();
    if (M.raf) return;
    M.t0 = performance.now();
    M.resize();
    const loop = (ts) => {
      M.raf = requestAnimationFrame(loop);
      M.draw((ts - M.t0) / 1000);
    };
    M.raf = requestAnimationFrame(loop);
  };
  M.stop = function () {
    if (M.raf) cancelAnimationFrame(M.raf);
    M.raf = 0;
  };
  M.resize = function () {
    const c = M.canvas;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = c.clientWidth, h = c.clientHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    }
    M.dpr = dpr;
  };

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y); ctx.lineTo(x + w - rr, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr); ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr); ctx.quadraticCurveTo(x, y, x + rr, y); ctx.closePath();
  }
  M.roundRect = roundRect;

  function seedRand(seed) {
    let s = seed % 2147483647; if (s <= 0) s += 2147483646;
    return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  }

  M.computeLayout = function () {
    const w = window.innerWidth, h = window.innerHeight;
    const left = document.querySelector('.map-prep');
    const right = document.querySelector('.map-sites');
    let l = left ? left.getBoundingClientRect().right : w * 0.3;
    let r = right ? right.getBoundingClientRect().left : w * 0.8;
    let top = 82;
    const tb = document.querySelector('#screen-map .topbar');
    if (tb) top = tb.getBoundingClientRect().bottom * 0.75 + 46;
    const gapW = Math.max(180, r - l);
    const gapH = Math.max(160, h - top - 24);
    // Leave a small breathing space from the panels.
    const padX = Math.max(12, Math.min(34, gapW * 0.04));
    const availW = gapW - padX * 2, availH = gapH - 20;
    const scale = Math.min(availW / MW, availH / MH);
    const mw = MW * scale, mh = MH * scale;
    const ox = l + padX + (availW - mw) / 2;
    const oy = top + 10 + (availH - mh) / 2;
    return { ox, oy, scale, mw, mh };
  };

  function drawPinGlyph(ctx, kind, x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.strokeStyle = '#f2ecdc'; ctx.fillStyle = '#f2ecdc';
    ctx.lineWidth = Math.max(1.4, s * 0.12); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (kind === 'diner') {
      ctx.strokeRect(-s * 0.42, -s * 0.28, s * 0.62, s * 0.52);
      ctx.beginPath(); ctx.arc(s * 0.28, -s * 0.02, s * 0.21, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
    } else if (kind === 'pharmacy') {
      ctx.fillRect(-s * 0.14, -s * 0.46, s * 0.28, s * 0.92); ctx.fillRect(-s * 0.46, -s * 0.14, s * 0.92, s * 0.28);
    } else if (kind === 'hardware') {
      ctx.beginPath(); ctx.moveTo(-s * 0.4, s * 0.4); ctx.lineTo(s * 0.32, -s * 0.32); ctx.stroke();
      ctx.beginPath(); ctx.arc(s * 0.36, -s * 0.36, s * 0.2, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(-s * 0.4, s * 0.4, s * 0.12, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'gas') {
      ctx.beginPath(); ctx.moveTo(0, -s * 0.48); ctx.bezierCurveTo(s * 0.4, -s * 0.08, s * 0.42, s * 0.4, 0, s * 0.46);
      ctx.bezierCurveTo(-s * 0.42, s * 0.4, -s * 0.4, -s * 0.08, 0, -s * 0.48); ctx.fill();
    } else if (kind === 'farm') {
      ctx.beginPath(); ctx.moveTo(-s * 0.46, 0); ctx.lineTo(0, -s * 0.42); ctx.lineTo(s * 0.46, 0); ctx.stroke();
      ctx.strokeRect(-s * 0.34, 0, s * 0.68, s * 0.4);
    } else if (kind === 'home') {
      ctx.beginPath(); ctx.moveTo(-s * 0.46, 0); ctx.lineTo(0, -s * 0.42); ctx.lineTo(s * 0.46, 0); ctx.stroke();
      ctx.strokeRect(-s * 0.34, 0, s * 0.68, s * 0.42);
      ctx.fillRect(-s * 0.08, s * 0.12, s * 0.16, s * 0.3);
    } else if (kind === 'bag') {
      ctx.beginPath(); ctx.arc(0, s * 0.05, s * 0.36, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -s * 0.28, s * 0.2, Math.PI, 0); ctx.stroke();
    }
    ctx.restore();
  }
  M.drawPinGlyph = drawPinGlyph;

  function mapCoord(mx, my, tr, w, h) { return [tr.ox + mx * tr.scale, tr.oy + my * tr.scale]; }

  M.draw = function (t) {
    const c = M.canvas, ctx = M.ctx;
    if (!c || !ctx) return;
    M.resize();
    const dpr = M.dpr, w = c.clientWidth, h = c.clientHeight;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    // full screen backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0a100f'); bg.addColorStop(1, '#070b0a');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

    const tr = M.computeLayout();
    M.layout = tr;
    const state = HF.State.state;
    if (!state) return;
    const rnd = seedRand(771);

    // Map board
    ctx.save();
    roundRect(ctx, tr.ox, tr.oy, tr.mw, tr.mh, Math.max(2, 10 * tr.scale));
    ctx.clip();
    const g = ctx.createRadialGradient(tr.ox + tr.mw * 0.55, tr.oy + tr.mh * 0.45, 10, tr.ox + tr.mw * 0.5, tr.oy + tr.mh * 0.5, tr.mw * 0.75);
    g.addColorStop(0, '#1e2c27'); g.addColorStop(0.65, '#15211e'); g.addColorStop(1, '#0c1513');
    ctx.fillStyle = g; ctx.fillRect(tr.ox, tr.oy, tr.mw, tr.mh);

    ctx.translate(tr.ox, tr.oy); ctx.scale(tr.scale, tr.scale);
    // Contour lines
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 15; i++) {
      const cx = 40 + rnd() * 920, cy = 20 + rnd() * 580, rx = 55 + rnd() * 150, ry = 30 + rnd() * 95;
      ctx.strokeStyle = 'rgba(163,180,123,' + (0.045 + rnd() * 0.05).toFixed(3) + ')';
      for (let k = 1; k <= 3; k++) {
        ctx.beginPath(); ctx.ellipse(cx, cy, rx * k, ry * k, rnd() * 0.7 - 0.35, 0, Math.PI * 2); ctx.stroke();
      }
    }
    // River
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const river = () => {
      ctx.beginPath(); ctx.moveTo(760, -20); ctx.bezierCurveTo(700, 140, 640, 210, 590, 320);
      ctx.bezierCurveTo(545, 420, 510, 520, 430, 650); ctx.stroke();
    };
    ctx.strokeStyle = 'rgba(36,72,78,.85)'; ctx.lineWidth = 34; river();
    ctx.strokeStyle = 'rgba(55,101,108,.55)'; ctx.lineWidth = 19; river();
    ctx.strokeStyle = 'rgba(138,180,178,.18)'; ctx.lineWidth = 3; river();

    // Forest texture
    for (let i = 0; i < 180; i++) {
      const x = rnd() * 1000, y = rnd() * 620;
      if (x > 250 && x < 830 && y > 150 && y < 540 && rnd() < 0.75) continue;
      const s = 3 + rnd() * 5;
      ctx.fillStyle = 'rgba(74,105,86,' + (0.12 + rnd() * 0.15).toFixed(2) + ')';
      ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.75, y + s * 0.55); ctx.lineTo(x - s * 0.75, y + s * 0.55); ctx.closePath(); ctx.fill();
    }

    // Faint grid ticks
    ctx.strokeStyle = 'rgba(236,231,216,.04)'; ctx.lineWidth = 1;
    for (let x = 100; x < 1000; x += 100) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 620); ctx.stroke(); }
    for (let y = 100; y < 620; y += 100) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1000, y); ctx.stroke(); }

    const home = BASE_POS[state.baseId] || BASE_POS.motel;
    // Routes
    for (const sid of HF.SITE_ORDER) {
      const site = HF.SITES[sid];
      const sx = site.map.x, sy = site.map.y;
      const mx = (home.x + sx) / 2, my = (home.y + sy) / 2;
      const dx = sx - home.x, dy = sy - home.y;
      const bend = sid === 'pharmacy' ? -70 : sid === 'gas' ? 55 : sid === 'hardware' ? 40 : -35;
      const cxp = mx - dy * (bend / 300), cyp = my + dx * (bend / 300);
      const selected = sid === HF.game.mapSite;
      ctx.beginPath(); ctx.moveTo(home.x, home.y); ctx.quadraticCurveTo(cxp, cyp, sx, sy);
      ctx.strokeStyle = 'rgba(5,8,7,.7)'; ctx.lineWidth = selected ? 11 : 8; ctx.stroke();
      ctx.strokeStyle = selected ? 'rgba(240,166,58,.92)' : 'rgba(205,193,165,.46)'; ctx.lineWidth = selected ? 3.2 : 2.2; ctx.stroke();
      if (selected) {
        ctx.setLineDash([10, 12]); ctx.lineDashOffset = -t * 26;
        ctx.strokeStyle = 'rgba(255,224,170,.65)'; ctx.lineWidth = 1.4; ctx.stroke(); ctx.setLineDash([]);
      }
    }
    if (home.x === BASE_POS.motel.x && HF.BASES.farm) {
      // Future home marker
      const fx = BASE_POS.farm.x, fy = BASE_POS.farm.y;
      ctx.setLineDash([4, 8]); ctx.strokeStyle = 'rgba(236,231,216,.25)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(home.x, home.y); ctx.quadraticCurveTo(170, 220, fx, fy); ctx.stroke(); ctx.setLineDash([]);
    }

    // Compass rose
    ctx.save(); ctx.translate(925, 84); ctx.globalAlpha = 0.7;
    ctx.strokeStyle = 'rgba(236,231,216,.5)'; ctx.fillStyle = 'rgba(236,231,216,.75)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -32); ctx.lineTo(5, -6); ctx.lineTo(0, 0); ctx.lineTo(-5, -6); ctx.closePath(); ctx.fillStyle = '#f0a63a'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, 32); ctx.lineTo(5, 6); ctx.lineTo(0, 0); ctx.lineTo(-5, 6); ctx.closePath(); ctx.stroke();
    ctx.font = '600 12px "IBM Plex Mono", monospace'; ctx.textAlign = 'center'; ctx.fillStyle = '#ece7d8'; ctx.fillText('N', 0, -40);
    ctx.restore();

    const pins = [];
    // Home marker
    const [hx, hy] = mapCoord(home.x, home.y, { ox: 0, oy: 0, scale: 1 }, MW, MH);
    drawHome(ctx, home.x, home.y, state.baseId === 'farm' ? 'VALLEY FARM' : 'HOLDEN MOTEL', t);
    pins.push({ kind: 'base', x: hx, y: hy });

    // Farm (future) marker if still at motel
    if (state.baseId === 'motel') {
      drawFuture(ctx, BASE_POS.farm.x, BASE_POS.farm.y);
    }

    // Site pins
    for (const sid of HF.SITE_ORDER) {
      const site = HF.SITES[sid];
      const bags = state.bags.filter((b) => b.siteId === sid);
      const intel = HF.State.siteIntel(sid);
      const empty = Object.values(intel).every((v) => !v);
      const selected = sid === HF.game.mapSite;
      const p = { sid, x: site.map.x, y: site.map.y };
      drawSitePin(ctx, p.x, p.y, site, selected, empty, bags.length > 0, t);
      pins.push({ kind: 'site', sid, x: p.x, y: p.y });
    }
    // Selected site callout line/label done in pin draw
    ctx.restore(); // clip

    // Outer board border and title plate
    roundRect(ctx, tr.ox, tr.oy, tr.mw, tr.mh, Math.max(2, 10 * tr.scale));
    ctx.strokeStyle = 'rgba(236,231,216,.14)'; ctx.lineWidth = 1; ctx.stroke();
    // subtle inner shadow
    const sh = ctx.createLinearGradient(0, tr.oy, 0, tr.oy + tr.mh);
    sh.addColorStop(0, 'rgba(0,0,0,.32)'); sh.addColorStop(0.14, 'rgba(0,0,0,0)'); sh.addColorStop(0.85, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.34)');
    ctx.fillStyle = sh; ctx.fillRect(tr.ox, tr.oy, tr.mw, tr.mh);

    // Screen-space fog and rain across the map area
    ctx.save();
    roundRect(ctx, tr.ox, tr.oy, tr.mw, tr.mh, 8); ctx.clip();
    for (let i = 0; i < 5; i++) {
      const fx = tr.ox + ((i * 0.23 + t * (0.008 + i * 0.002)) % 1.2 - 0.1) * tr.mw;
      const fy = tr.oy + (0.18 + i * 0.17) * tr.mh;
      const rx = tr.mw * (0.3 + i * 0.04), ry = tr.mh * 0.1;
      const fg = ctx.createRadialGradient(fx, fy, 0, fx, fy, rx);
      fg.addColorStop(0, 'rgba(203,214,205,.07)'); fg.addColorStop(1, 'rgba(203,214,205,0)');
      ctx.fillStyle = fg; ctx.beginPath(); ctx.ellipse(fx, fy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (HF.State.weather() === 'Rain' || HF.State.weather() === 'Drizzle') {
      ctx.strokeStyle = 'rgba(205,220,220,.12)'; ctx.lineWidth = 1;
      for (let i = 0; i < 42; i++) {
        const rx = tr.ox + ((i * 97 + t * 190) % tr.mw);
        const ry = tr.oy + ((i * 53 + t * 320) % tr.mh);
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 3, ry + 9); ctx.stroke();
      }
    }
    ctx.restore();

    // store pin screen coords
    M.pins = pins;

    function drawHome(c2, x, y, label, time) {
      c2.save();
      c2.shadowColor = 'rgba(0,0,0,.55)'; c2.shadowBlur = 12;
      c2.fillStyle = '#f0a63a'; c2.beginPath(); c2.arc(x, y, 21, 0, Math.PI * 2); c2.fill();
      c2.shadowBlur = 0;
      c2.strokeStyle = 'rgba(240,166,58,.25)'; c2.lineWidth = 2; c2.beginPath(); c2.arc(x, y, 28 + Math.sin(time * 2) * 2, 0, Math.PI * 2); c2.stroke();
      drawPinGlyph(c2, 'home', x, y - 1, 19);
      c2.fillStyle = '#f4efe2';
      c2.font = '600 12px "IBM Plex Mono", monospace';
      c2.textAlign = 'center';
      c2.fillStyle = 'rgba(8,12,10,.8)';
      const tw = c2.measureText(label).width + 16;
      roundRect(c2, x - tw / 2, y + 31, tw, 21, 2); c2.fill();
      c2.fillStyle = '#ffd28a'; c2.fillText('HOME · ' + label, x, y + 45);
      c2.restore();
    }
    function drawFuture(c2, x, y) {
      c2.save();
      c2.fillStyle = 'rgba(12,18,16,.75)'; c2.strokeStyle = 'rgba(236,231,216,.25)'; c2.lineWidth = 1.5;
      c2.beginPath(); c2.arc(x, y, 16, 0, Math.PI * 2); c2.fill(); c2.stroke();
      c2.globalAlpha = 0.5; drawPinGlyph(c2, 'farm', x, y - 1, 15); c2.globalAlpha = 1;
      c2.fillStyle = 'rgba(236,231,216,.42)'; c2.font = '500 10px "IBM Plex Mono", monospace'; c2.textAlign = 'center';
      c2.fillText('VALLEY FARM · NOT YET HOME', x, y - 25);
      c2.restore();
    }
    function drawSitePin(c2, x, y, site, selected, empty, hasBag, time) {
      const cols = ['#9fb173', '#d8b05e', '#e39a50', '#dd6455'];
      const col = cols[site.danger - 1] || '#f0a63a';
      const R = selected ? 22 : 18;
      c2.save();
      if (selected) {
        c2.strokeStyle = 'rgba(240,166,58,' + (0.15 + 0.22 * (0.5 + 0.5 * Math.sin(time * 4))) + ')';
        c2.lineWidth = 2; c2.beginPath(); c2.arc(x, y, 27 + Math.sin(time * 4) * 1.5, 0, Math.PI * 2); c2.stroke();
      }
      if (hasBag) {
        const pr = 25 + 11 * (0.5 + 0.5 * Math.sin(time * 4.4));
        c2.strokeStyle = 'rgba(221,100,85,' + (0.65 - 0.45 * (0.5 + 0.5 * Math.sin(time * 4.4))) + ')';
        c2.lineWidth = 2.5; c2.beginPath(); c2.arc(x, y, pr, 0, Math.PI * 2); c2.stroke();
      }
      c2.shadowColor = 'rgba(0,0,0,.65)'; c2.shadowBlur = 14; c2.shadowOffsetY = 4;
      c2.fillStyle = 'rgba(9,13,11,.94)'; c2.beginPath(); c2.arc(x, y, R, 0, Math.PI * 2); c2.fill();
      c2.shadowColor = 'transparent'; c2.shadowBlur = 0; c2.shadowOffsetY = 0;
      c2.strokeStyle = selected ? '#f0a63a' : col; c2.lineWidth = selected ? 2.8 : 2; c2.beginPath(); c2.arc(x, y, R, 0, Math.PI * 2); c2.stroke();
      if (empty) c2.globalAlpha = 0.55;
      drawPinGlyph(c2, site.id, x, y - 1, selected ? 21 : 17);
      c2.globalAlpha = 1;

      // name plate
      const sub = site.short + '  ·  ' + site.km.toFixed(1) + ' KM';
      c2.font = '600 12px "IBM Plex Mono", monospace'; c2.textAlign = 'center';
      const tw = Math.max(c2.measureText(sub).width, 74) + 22;
      c2.fillStyle = selected ? 'rgba(240,166,58,.96)' : 'rgba(8,12,10,.86)';
      roundRect(c2, x - tw / 2, y + 28, tw, 34, 2); c2.fill();
      if (!selected) { c2.strokeStyle = 'rgba(236,231,216,.16)'; c2.lineWidth = 1; c2.stroke(); }
      c2.fillStyle = selected ? '#181208' : '#ece7d8';
      c2.font = '600 12px "IBM Plex Mono", monospace';
      c2.fillText(site.short, x, y + 43);
      c2.fillStyle = selected ? 'rgba(24,18,8,.7)' : 'rgba(170,176,160,.9)';
      c2.font = '500 9px "IBM Plex Mono", monospace';
      c2.fillText(site.km.toFixed(1) + ' KM AWAY · ' + (empty ? 'PICKED CLEAN' : site.threat.toUpperCase()), x, y + 55);
      if (hasBag) {
        const by = y - R - 18;
        c2.fillStyle = '#dd6455'; roundRect(c2, x - 34, by - 11, 68, 20, 2); c2.fill();
        c2.fillStyle = '#160b09'; c2.font = '700 10px "IBM Plex Mono", monospace';
        c2.fillText('LOST PACK', x, by + 3);
      }
      c2.restore();
    }
  };

  M.hitTest = function (clientX, clientY) {
    if (!M.layout) return null;
    const rect = M.canvas.getBoundingClientRect();
    const px = clientX - rect.left, py = clientY - rect.top;
    const tr = M.layout;
    let best = null, bd = 40;
    for (const p of M.pins) {
      if (p.kind !== 'site') continue;
      const sx = tr.ox + p.x * tr.scale, sy = tr.oy + p.y * tr.scale;
      const d = Math.hypot(px - sx, py - sy);
      if (d < bd) { bd = d; best = p.sid; }
    }
    return best;
  };

  M.initInput = function () {
    M.canvas.addEventListener('pointerdown', (ev) => {
      const sid = M.hitTest(ev.clientX, ev.clientY);
      if (sid) {
        ev.preventDefault();
        if (HF.game.mapSite !== sid) { HF.game.mapSite = sid; HF.Audio.play('select'); }
        HF.UI.renderMapPrep();
        HF.UI.renderMapSites();
      }
    });
  };

  // Expose for tests and UI backgrounds.
  M.coordsFor = function (sid) { return HF.SITES[sid].map; };
})();
