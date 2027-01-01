/* HOLDFAST — on-foot 3D view: renderer, procedural textures, humanoids. */
(function () {
  'use strict';
  const HF = window.HF;
  if (!HF) return;
  const T = () => window.THREE;

  const S3D = (HF.Scavenge3D = {
    active: false, ready: false, renderer: null, scene: null, camera: null, container: null,
    staticGroup: null, dynGroup: null, w: 0, h: 0, lastT: 0, camX: 0, camZ: 0, camInit: false,
    sun: null, hemi: null, fill: null, warmLights: [], wallSegs: [], panes: [], mist: [], sky: null,
    player: null, zombies: new Map(), packs: null, packCount: -1, containers: [], fires: [], tracers: null,
    muzzle: null, searchRing: null, d: null
  });

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const CAM_FOV = 48, CAM_DIST = 54, CAM_H = 22, CAM_LOOK_H = 17, CAM_LOOK_AHEAD = 26;
  const HERO_SCALE = 0.56;

  /* ---------- procedural textures ---------- */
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
  }
  function noiseFill(ctx, w, h, base, specks, n, rmax) {
    ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
    const rm = rmax || 4;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = specks[(Math.random() * specks.length) | 0];
      const r = 0.7 + Math.random() * rm;
      ctx.beginPath(); ctx.arc(Math.random() * w, Math.random() * h, r, 0, 6.283); ctx.fill();
    }
  }
  function groundTex(rx, ry) {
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
  }
  function asphaltTex(rx, ry, tone) {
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
  }
  function concreteTex(rx, ry) {
    return canvasTex(256, 256, (ctx, w, h) => {
      noiseFill(ctx, w, h, '#8b8676', ['rgba(50,48,40,.2)', 'rgba(160,154,136,.18)', 'rgba(108,102,88,.3)'], 420, 2.2);
      ctx.strokeStyle = 'rgba(26,26,22,.35)'; ctx.lineWidth = 1.5;
      for (let x = 0; x <= w; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 0; y <= h; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    }, rx, ry);
  }
  function woodTex(rx, ry, tone) {
    return canvasTex(256, 256, (ctx, w, h) => {
      noiseFill(ctx, w, h, tone || '#6c5438', ['rgba(30,22,12,.35)', 'rgba(150,120,80,.22)', 'rgba(92,70,44,.45)'], 260);
      ctx.strokeStyle = 'rgba(34,24,14,.4)'; ctx.lineWidth = 2;
      for (let y = 10; y < h; y += 26) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    }, rx, ry);
  }
  function sidingTex(rx, ry, tone) {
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
  }
  function barkTex(rx, ry) {
    return canvasTex(128, 256, (ctx, w, h) => {
      noiseFill(ctx, w, h, '#4a3b2c', ['rgba(20,14,10,.4)', 'rgba(110,92,70,.22)', 'rgba(60,48,36,.5)'], 120, 3);
      ctx.strokeStyle = 'rgba(18,12,8,.45)'; ctx.lineWidth = 2;
      for (let x = 6; x < w; x += 11) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + (Math.random() - 0.5) * 8, h); ctx.stroke(); }
    }, rx, ry);
  }
  function paintTex(base, rust, rx, ry) {
    return canvasTex(256, 256, (ctx, w, h) => {
      noiseFill(ctx, w, h, base, ['rgba(18,24,22,.14)', 'rgba(208,216,210,.08)'], 220, 3);
      for (let i = 0; i < 26; i++) {
        const x = Math.random() * w, y = Math.random() * h, r = 5 + Math.random() * 24;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, rust); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = 0.3 + Math.random() * 0.45; ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(24,28,24,.28)';
      for (let y = 120; y < h; y += 34) ctx.fillRect(0, y, w, 2);
    }, rx || 1, ry || 1);
  }
  function skyTex() {
    return canvasTex(16, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#566a72'); g.addColorStop(0.36, '#7d9196'); g.addColorStop(0.62, '#9fadaa'); g.addColorStop(0.8, '#b3bdb6'); g.addColorStop(1, '#b9c2ba');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }, 1, 1);
  }
  function fogTex() {
    const THREE = T();
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,.85)'); g.addColorStop(0.45, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
  }
  function grassTex() {
    const THREE = T();
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const cols = ['#4b6338', '#3c5630', '#5a7340', '#33492c', '#6b7a48'];
    for (let i = 0; i < 34; i++) {
      const x = 14 + Math.random() * 100, hgt = 34 + Math.random() * 78, lean = (Math.random() - 0.5) * 44;
      ctx.strokeStyle = cols[(Math.random() * cols.length) | 0]; ctx.lineWidth = 2 + Math.random() * 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, 128); ctx.quadraticCurveTo(x + lean * 0.3, 128 - hgt * 0.6, x + lean, 128 - hgt); ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
  }
  function signTex(text, col) {
    return canvasTex(512, 96, (ctx, w, h) => {
      ctx.fillStyle = '#101614'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(236,176,86,.5)'; ctx.lineWidth = 4; ctx.strokeRect(7, 7, w - 14, h - 14);
      ctx.font = 'bold 52px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.shadowColor = col || '#ffb050'; ctx.shadowBlur = 20;
      ctx.fillStyle = col || '#ffc46a';
      ctx.fillText(text, w / 2, h / 2 + 3);
      ctx.shadowBlur = 0; ctx.fillText(text, w / 2, h / 2 + 3);
    }, 1, 1);
  }

  const M = (opts) => {
    const THREE = T();
    return new THREE.MeshStandardMaterial(opts);
  };

  /* ---------- scene init ---------- */
  S3D.init = function () {
    if (S3D.ready) return true;
    const THREE = T();
    if (!THREE) return false;
    S3D.container = document.getElementById('scav3d');
    if (!S3D.container) return false;
    try {
      S3D.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch (e) { return false; }
    const r = S3D.renderer;
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    r.setSize(window.innerWidth, window.innerHeight);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.12;
    if ('useLegacyLights' in r) r.useLegacyLights = true;
    S3D.container.innerHTML = '';
    S3D.container.appendChild(r.domElement);
    r.domElement.style.width = '100%'; r.domElement.style.height = '100%'; r.domElement.style.display = 'block';

    const scene = (S3D.scene = new THREE.Scene());
    scene.background = new THREE.Color(0xaab6b0);
    scene.fog = new THREE.FogExp2(0xaab6b0, 0.0024);

    S3D.camera = new THREE.PerspectiveCamera(CAM_FOV, window.innerWidth / Math.max(1, window.innerHeight), 0.5, 3400);

    S3D.hemi = new THREE.HemisphereLight(0xccd8da, 0x4a5044, 1.1);
    scene.add(S3D.hemi);
    S3D.sun = new THREE.DirectionalLight(0xe4ecee, 1.0);
    S3D.sun.castShadow = true;
    S3D.sun.shadow.mapSize.set(1024, 1024);
    const sc = S3D.sun.shadow.camera;
    sc.near = 20; sc.far = 520; sc.left = -140; sc.right = 140; sc.top = 140; sc.bottom = -140;
    S3D.sun.shadow.bias = -0.0006;
    S3D.sun.shadow.normalBias = 0.5;
    scene.add(S3D.sun);
    scene.add(S3D.sun.target);
    S3D.fill = new THREE.DirectionalLight(0x9cb8c4, 0.3);
    S3D.fill.position.set(140, 120, 220);
    scene.add(S3D.fill);

    S3D.staticGroup = new THREE.Group(); scene.add(S3D.staticGroup);
    S3D.dynGroup = new THREE.Group(); scene.add(S3D.dynGroup);

    S3D.ready = true;
    S3D.w = window.innerWidth; S3D.h = window.innerHeight;
    window.addEventListener('resize', S3D.resize);
    window.addEventListener('orientationchange', () => setTimeout(S3D.resize, 120));
    return true;
  };

  S3D.resize = function () {
    if (!S3D.renderer || !S3D.camera) return;
    const w = window.innerWidth, h = Math.max(1, window.innerHeight);
    S3D.w = w; S3D.h = h;
    S3D.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    S3D.renderer.setSize(w, h);
    S3D.camera.aspect = w / h;
    S3D.camera.updateProjectionMatrix();
  };

  function disposeGroup(g) {
    if (!g) return;
    g.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) { if (m.map) m.map.dispose(); m.dispose(); }
      }
    });
    while (g.children.length) g.remove(g.children[0]);
  }

  /* ---------- humanoids ---------- */
  function buildHuman(o) {
    const THREE = T();
    const root = new THREE.Group();
    const body = new THREE.Group(); root.add(body);
    const mats = [];
    const mk = (color, rough, metal) => {
      const m = M({ color, roughness: rough == null ? 0.85 : rough, metalness: metal || 0 });
      mats.push(m); return m;
    };
    const add = (geo, mat, x, y, z, parent) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0);
      m.castShadow = true; (parent || root).add(m); return m;
    };
    const zom = !!o.zombie;
    const skin = mk(o.skin, 0.66), jacket = mk(o.jacket, 0.94), pants = mk(o.pants, 0.95);
    const boots = mk(o.boots || 0x1d1914, 0.88), hair = mk(o.hair || 0x2a231b, 0.95), glove = mk(zom ? o.skin : 0x3b3327, 0.86);
    const darkTrim = mk(0x1e1c18, 0.9);

    const hipY = 15.6;
    const mkLeg = (sx) => {
      const g = new THREE.Group(); g.position.set(sx * 2.9, hipY, 0); body.add(g);
      add(new THREE.CapsuleGeometry(2.55, 5.4, 4, 8), pants, 0, -4.6, 0, g);
      add(new THREE.CapsuleGeometry(2.05, 5.2, 4, 8), pants, 0, -10.4, 0.4, g);
      add(new THREE.BoxGeometry(4.9, 3.2, 8.8), boots, 0, -14.0, 1.4, g);
      return g;
    };
    const legL = mkLeg(-1), legR = mkLeg(1);

    const tor = new THREE.Group(); tor.position.y = hipY; body.add(tor);
    add(new THREE.BoxGeometry(8.6, 4.8, 6.2), pants, 0, 0.6, 0, tor);
    add(new THREE.CapsuleGeometry(4.9, 6.6, 4, 10), jacket, 0, 7.0, 0, tor);
    add(new THREE.SphereGeometry(2.6, 10, 8), jacket, -5.3, 10.6, 0, tor);
    add(new THREE.SphereGeometry(2.6, 10, 8), jacket, 5.3, 10.6, 0, tor);
    add(new THREE.CylinderGeometry(3.0, 4.0, 2.8, 10), jacket, 0, 12.6, 0, tor);
    if (zom) {
      add(new THREE.BoxGeometry(10.8, 2.6, 7.8), jacket, 0, 1.6, 0.2, tor);
      add(new THREE.BoxGeometry(4.2, 3.6, 0.8), mk(0x2a2620, 0.9), 2.2, 6.4, 5.7, tor);
    } else {
      const strap = mk(0x2f2619, 0.9);
      add(new THREE.BoxGeometry(1.6, 12.6, 0.9), strap, -2.8, 8.0, 4.9, tor);
      add(new THREE.BoxGeometry(1.6, 12.6, 0.9), strap, 2.8, 8.0, 4.9, tor);
      add(new THREE.BoxGeometry(9.4, 1.6, 6.8), darkTrim, 0, 2.2, 0, tor);
      if (o.backpack) {
        const pack = mk(o.pack || 0x59533d, 0.92), packLight = mk(o.packLight || 0x6c6449, 0.9), roll = mk(0x7a6848, 0.9), strap2 = mk(0x2c2418, 0.9);
        add(new THREE.BoxGeometry(8.8, 11.2, 5.0), pack, 0, 7.6, -6.0, tor);
        add(new THREE.BoxGeometry(9.2, 3.8, 5.4), packLight, 0, 11.4, -6.3, tor);
        const bed = add(new THREE.CylinderGeometry(2.5, 2.5, 9.8, 10), roll, 0, 14.2, -6.2, tor); bed.rotation.z = Math.PI / 2;
        add(new THREE.BoxGeometry(2.0, 4.6, 3.8), pack, -5.2, 4.8, -5.8, tor);
        add(new THREE.BoxGeometry(2.0, 4.6, 3.8), pack, 5.2, 4.8, -5.8, tor);
        add(new THREE.BoxGeometry(9.4, 1.4, 5.2), strap2, 0, 2.4, -6.1, tor);
        add(new THREE.BoxGeometry(1.6, 12.2, 0.9), strap2, -2.8, 8.0, -3.7, tor);
        add(new THREE.BoxGeometry(1.6, 12.2, 0.9), strap2, 2.8, 8.0, -3.7, tor);
      }
    }
    const mkArm = (sx) => {
      const g = new THREE.Group(); g.position.set(sx * 6.6, 9.8, 0); tor.add(g);
      add(new THREE.CapsuleGeometry(2.1, 4.8, 4, 8), jacket, 0, -3.4, 0, g);
      const fore = add(new THREE.CapsuleGeometry(1.8, 4.6, 4, 8), jacket, 0, -8.4, 1.9, g); fore.rotation.x = -0.55;
      add(new THREE.SphereGeometry(1.85, 8, 6), glove, 0, -11.4, 3.4, g);
      return g;
    };
    const armL = mkArm(-1), armR = mkArm(1);

    const head = new THREE.Group(); head.position.y = 19.4; tor.add(head);
    add(new THREE.CylinderGeometry(1.7, 2.0, 2.6, 8), skin, 0, -1.4, 0, head);
    add(new THREE.SphereGeometry(3.6, 14, 12), skin, 0, 0.4, 0, head).scale.set(0.94, 1.1, 1);
    if (zom) {
      add(new THREE.SphereGeometry(3.75, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 0.5, -0.3, head).scale.set(0.97, 0.95, 1.02);
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0x2a0909, roughness: 0.4, emissive: 0xff2c1e, emissiveIntensity: 2.6 });
      const eyeGeo = new THREE.SphereGeometry(0.75, 6, 6);
      for (const sx of [-1.4, 1.4]) { const e = new THREE.Mesh(eyeGeo, eyeMat); e.position.set(sx, 0.5, 3.15); head.add(e); }
      const mouth = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 0.9), new THREE.MeshStandardMaterial({ color: 0x1a0a0a, roughness: 0.9 }));
      mouth.position.set(0, -1.7, 3.2); head.add(mouth);
    } else {
      const hatMat = mk(o.hat || 0x4a4a38, 0.95);
      add(new THREE.SphereGeometry(3.75, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), hatMat, 0, 0.9, 0, head);
      add(new THREE.TorusGeometry(3.6, 0.7, 6, 14), hatMat, 0, 1.2, 0, head).rotation.x = Math.PI / 2;
      add(new THREE.BoxGeometry(1.4, 1.5, 1.4), skin, 0, -0.2, 3.55, head);
      const eyeM = mk(0x15120f, 0.5);
      for (const sx of [-1.25, 1.25]) add(new THREE.SphereGeometry(0.4, 6, 6), eyeM, sx, 0.55, 3.25, head);
    }
    if (o.weapon) {
      const barMat = mk(0x8f9898, 0.34, 0.85);
      const bar = add(new THREE.CylinderGeometry(0.62, 0.8, 25, 6), barMat, 0, -8.9, 10.0, armR);
      bar.rotation.x = 1.22;
      const hook = add(new THREE.BoxGeometry(3.4, 1.6, 4.6), barMat, 0, -4.1, 21.6, armR);
      hook.rotation.x = 0.35;
      const grip = add(new THREE.CylinderGeometry(0.95, 0.95, 6, 6), darkTrim, 0, -11.2, 4.1, armR);
      grip.rotation.x = 1.22;
    }
    root.scale.setScalar(o.scale || 1);
    if (o.bulky) { body.scale.x = 1.18; body.scale.z = 1.18; }
    return { root, body, tor, legL, legR, armL, armR, head, mats, def: o };
  }

  function setFlash(h, on) {
    const e = on ? 0x8f1f1f : 0x000000;
    for (const m of h.mats) m.emissive.setHex(e);
  }

  function poseHuman(h, s) {
    const o = h.def;
    h.root.position.x = s.x; h.root.position.z = s.y;
    h.root.rotation.y = Math.PI / 2 - (s.face || 0);
    if (s.dead) {
      const k = clamp(s.deadT / 0.36, 0, 1);
      h.body.rotation.x = k * 1.42;
      h.body.position.y = k * 2.4 - clamp((s.deadT - 1.0) * 8, 0, 8);
      h.legL.rotation.x = 0.25 * k; h.legR.rotation.x = -0.2 * k;
      h.armL.rotation.x = -0.9 * k; h.armR.rotation.x = -0.6 * k;
      return;
    }
    h.body.rotation.x = 0; h.body.position.y = 0;
    const move = s.moving ? 1 : 0;
    const ph = s.phase || 0;
    if (o.zombie) {
      const chase = s.chase;
      const sp = o.type === 'runner' ? 1.25 : (o.type === 'brute' ? 0.72 : 1);
      h.legL.rotation.x = Math.sin(ph) * 0.5 * sp * (0.35 + 0.65 * move);
      h.legR.rotation.x = -Math.sin(ph) * 0.5 * sp * (0.35 + 0.65 * move);
      if (chase) {
        const lunge = 0.5 + 0.5 * Math.sin(ph * 0.5);
        h.armL.rotation.x = -1.2 - lunge * 0.28 + Math.sin(ph + 0.8) * 0.18;
        h.armR.rotation.x = -1.05 - lunge * 0.3 + Math.sin(ph) * 0.18;
        h.armL.rotation.z = 0.16; h.armR.rotation.z = -0.16;
        h.tor.rotation.x = 0.24; h.tor.rotation.z = Math.sin(ph * 0.55) * 0.07;
        h.body.position.y = Math.abs(Math.sin(ph)) * 1.5 * move;
        h.head.rotation.x = -0.12; h.head.rotation.z = Math.sin(ph * 0.7) * 0.14;
      } else {
        h.armL.rotation.x = -0.22 + Math.sin(ph) * 0.22 * move; h.armR.rotation.x = -0.34 - Math.sin(ph) * 0.18 * move;
        h.armL.rotation.z = 0.1; h.armR.rotation.z = -0.1;
        h.tor.rotation.x = 0.13; h.tor.rotation.z = Math.sin(ph * 0.4) * 0.05;
        h.body.position.y = Math.abs(Math.sin(ph)) * 0.7 * move;
        h.head.rotation.x = 0.16; h.head.rotation.z = Math.sin(ph * 0.3) * 0.12;
      }
    } else {
      h.legL.rotation.x = Math.sin(ph) * 0.68 * move;
      h.legR.rotation.x = -Math.sin(ph) * 0.68 * move;
      h.armL.rotation.x = 0.06 + Math.sin(ph) * 0.62 * move;
      h.armL.rotation.z = 0.09;
      h.armR.rotation.x = -0.2 - Math.sin(ph) * 0.3 * move;
      h.armR.rotation.z = -0.1;
      h.tor.rotation.y = 0; h.tor.rotation.z = 0;
      h.tor.rotation.x = s.crouch ? 0.26 : 0.06;
      h.body.scale.y = s.crouch ? 0.74 : 1;
      h.body.position.y = move ? Math.abs(Math.sin(ph)) * 1.15 : Math.sin((s.t || 0) * 1.7) * 0.28;
      h.head.rotation.x = 0; h.head.rotation.z = 0;
      if (s.swing) {
        const p = clamp(s.swing.t / s.swing.dur, 0, 1);
        const a = Math.sin(p * Math.PI);
        h.armR.rotation.x = -0.3 - a * 2.4;
        h.armR.rotation.z = -0.1 - a * 0.35;
        h.tor.rotation.y = -a * 0.4;
        h.tor.rotation.x = 0.06 + a * 0.18;
      }
    }
  }

  S3D.U = {
    M, clamp, lerp, CAM_FOV, CAM_DIST, CAM_H, CAM_LOOK_H, CAM_LOOK_AHEAD, HERO_SCALE,
    groundTex, asphaltTex, concreteTex, woodTex, sidingTex, barkTex, paintTex, skyTex, fogTex, grassTex, signTex,
    buildHuman, setFlash, poseHuman, disposeGroup
  };
})();
