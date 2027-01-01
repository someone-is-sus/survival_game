/* HOLDFAST — on-foot 3D view: renderer, procedural textures, humanoids. */
(function () {
  'use strict';
  const HF = window.HF;
  if (!HF) return;
  const T = () => window.THREE;
\n  const S3D = (HF.Scavenge3D = {
    active: false, ready: false, renderer: null, scene: null, camera: null, container: null,
    staticGroup: null, dynGroup: null, w: 0, h: 0, lastT: 0, camX: 0, camZ: 0, camInit: false,
    sun: null, hemi: null, fill: null, warmLights: [], wallSegs: [], panes: [], mist: [], sky: null,
    player: null, zombies: new Map(), packs: null, packCount: -1, containers: [], fires: [], tracers: null,
    muzzle: null, searchRing: null, d: null
  });
\n  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const CAM_FOV = 48, CAM_DIST = 54, CAM_H = 22, CAM_LOOK_H = 17, CAM_LOOK_AHEAD = 26;
  const HERO_SCALE = 0.56;
\n  /* ---------- procedural textures ---------- */
  function canvasTex(w, h, draw, rx, ry) {
    const THREE = T();
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    draw(ctx, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx || 1, ry || 1);
    tex.anisotropy = 4;
    return tex;
  }\n  function noiseFill(ctx, w, h, base, specks, n, rmax) {
    ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
    const rm = rmax || 4;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = specks[(Math.random() * specks.length) | 0];
      const r = 0.7 + Math.random() * rm;
      ctx.beginPath(); ctx.arc(Math.random() * w, Math.random() * h, r, 0, 6.283); ctx.fill();
    }
  }\n  function groundTex(rx, ry) {
    return canvasTex(512, 512, (ctx, w, h) => {
      noiseFill(ctx, w, h, '#36453a', ['rgba(20,30,22,.4)', 'rgba(82,98,64,.3)', 'rgba(96,82,58,.26)', 'rgba(42,58,44,.42)'], 800);
      for (let i = 0; i < 30; i++) {
        ctx.fillStyle = Math.random() < 0.5 ? 'rgba(70,60,46,.3)' : 'rgba(20,30,24,.34)';
        ctx.beginPath(); ctx.ellipse(Math.random() * w, Math.random() * h, 20 + Math.random() * 60, 12 + Math.random() * 30, Math.random() * 3, 0, 6.283); ctx.fill();
      }
      for (let i = 0; i < 90; i++) {
        ctx.strokeStyle = 'rgba(62,80,50,.34)'; ctx.lineWidth = 1.2;
        const x = Math.random() * w, y = Math.random() * h;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (Math.random() - 0.5) * 10, y - 4 - Math.random() * 8); ctx.stroke();
      }
    }, rx, ry);
  }\n  function asphaltTex(rx, ry, tone) {
    return canvasTex(256, 256, (ctx, w, h) => {
      noiseFill(ctx, w, h, tone || '#333937', ['rgba(20,24,23,.3)', 'rgba(72,78,75,.16)', 'rgba(44,50,48,.34)'], 420, 1.8);
      ctx.strokeStyle = 'rgba(18,20,19,.5)'; ctx.lineWidth = 1.4;
      for (let i = 0; i < 7; i++) {
        let x = Math.random() * w, y = Math.random() * h;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 46; y += (Math.random() - 0.5) * 46; ctx.lineTo(x, y); }
        ctx.stroke();
      }
    }, rx, ry);
  }\n  function concreteTex(rx, ry) {
    return canvasTex(256, 256, (ctx, w, h) => {
      noiseFill(ctx, w, h, '#8b8676', ['rgba(50,48,40,.2)', 'rgba(160,154,136,.18)', 'rgba(108,102,88,.3)'], 420, 2.2);
      ctx.strokeStyle = 'rgba(26,26,22,.35)'; ctx.lineWidth = 1.5;
      for (let x = 0; x <= w; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 0; y <= h; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    }, rx, ry);
  }\n  function woodTex(rx, ry, tone) {
    return canvasTex(256, 256, (ctx, w, h) => {
      noiseFill(ctx, w, h, tone || '#6c5438', ['rgba(30,22,12,.35)', 'rgba(150,120,80,.22)', 'rgba(92,70,44,.45)'], 260);
      ctx.strokeStyle = 'rgba(34,24,14,.4)'; ctx.lineWidth = 2;
      for (let y = 10; y < h; y += 26) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    }, rx, ry);
  }\n  function sidingTex(rx, ry, tone) {
    return canvasTex(256, 256, (ctx, w, h) => {
      noiseFill(ctx, w, h, tone || '#7f978c', ['rgba(30,40,36,.18)', 'rgba(170,184,172,.12)', 'rgba(58,72,64,.2)'], 260, 2.4);
      for (let y = 0; y < h; y += 32) {
        ctx.fillStyle = 'rgba(16,22,20,.3)'; ctx.fillRect(0, y + 29, w, 3);
        ctx.fillStyle = 'rgba(214,224,214,.05)'; ctx.fillRect(0, y + 2, w, 2);
      }
      for (let i = 0; i < 9; i++) {
        const x = Math.random() * w; const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(24,30,26,.16)'); g.addColorStop(1, 'rgba(24,30,26,0)');
        ctx.fillStyle = g; ctx.fillRect(x, 0, 4 + Math.random() * 8, h);
      }
    }, rx, ry);
  }\n  function barkTex(rx, ry) {
    return canvasTex(128, 256, (ctx, w, h) => {
      noiseFill(ctx, w, h, '#4a3b2c', ['rgba(20,14,10,.4)', 'rgba(110,92,70,.22)', 'rgba(60,48,36,.5)'], 120, 3);
      ctx.strokeStyle = 'rgba(18,12,8,.45)'; ctx.lineWidth = 2;
      for (let x = 6; x < w; x += 11) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + (Math.random() - 0.5) * 8, h); ctx.stroke(); }
    }, rx, ry);
  }\n  function paintTex(base, rust, rx, ry) {
    return canvasTex(256, 256, (ctx, w, h) => {
      noiseFill(ctx, w, h, base, ['rgba(18,24,22,.14)', 'rgba(208,216,210,.08)'], 220, 3);
      for (let i = 0; i < 26; i++) {
        const x = Math.random() * w, y = Math.random() * h, r = 5 + Math.random() * 24;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStart(0, rust); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = 0.3 + Math.random() * 0.45; ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(24,28,24,.28)';
      for (let y = 120; y < h; y += 34) ctx.fillRect(0, y, w, 2);
    }, rx || 1, ry || 1);
  }\n\n  const M = (opts) => {
    const THREE = T();
    return new THREE.MeshStandardMaterial(opts);
  };\n\n  /* ---------- CC0 PBR texture sets (Poly Haven) ---------- */\n  const TEX_BASE = 'art/tex/', TEX_NAMES = ['ground', 'asphalt', 'concrete', 'siding', 'wood', 'bark', 'rust'];
  const TEX = {};
  function loadTex() {
    const THREE = T();\n    const maxAn = S3D.renderer ? Math.min(8, S3D.renderer.capabilities.getMaxAnisotropy()) : 4;\n\n[truncated]