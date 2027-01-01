/* HOLDFAST — on-foot 3D view. Renders the 2D simulation with a fixed follow camera. */
(function () {
  'use strict';
  const HF = window.HF;
  if (!HF) return;
  const T = () => window.THREE;

  const S3D = (HF.Scavenge3D = {
    active: false, ready: false, renderer: null, scene: null, camera: null, container: null,
    staticGroup: null, dynGroup: null, w: 0, h: 0, lastT: 0, camX: 0, camZ: 0, camInit: false,
    sun: null, hemi: null, fill: null, warmLights: [],
    player: null, zombies: new Map(), packs: null, packCount: -1, containers: [], fires: [], tracers: null,
    muzzle: null, searchRing: null, d: null
  });

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const CAM_FOV = 40, CAM_Y = 268, CAM_Z = 190, CAM_LOOK_Y = 2;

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
      noiseFill(ctx, w, h, '#3d4c36', ['rgba(24,34,22,.42)', 'rgba(86,102,64,.32)', 'rgba(104,88,60,.26)', 'rgba(48,64,44,.42)'], 700);
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = Math.random() < 0.5 ? 'rgba(72,62,46,.28)' : 'rgba(24,34,26,.32)';
        ctx.beginPath(); ctx.ellipse(Math.random() * w, Math.random() * h, 20 + Math.random() * 60, 12 + Math.random() * 30, Math.random() * 3, 0, 6.283); ctx.fill();
      }
      for (let i = 0; i < 40; i++) {
        ctx.strokeStyle = 'rgba(58,74,48,.35)'; ctx.lineWidth = 1.2;
        const x = Math.random() * w, y = Math.random() * h;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (Math.random() - 0.5) * 10, y - 4 - Math.random() * 7); ctx.stroke();
      }
    }, rx, ry);
  }
  function asphaltTex(rx, ry, tone) {
    return canvasTex(256, 256, (ctx, w, h) => {
      noiseFill(ctx, w, h, tone || '#333937', ['rgba(20,24,23,.3)', 'rgba(72,78,75,.16)', 'rgba(44,50,48,.34)'], 420, 1.8);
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
  function wallTex(rx, ry) {
    return canvasTex(256, 128, (ctx, w, h) => {
      noiseFill(ctx, w, h, '#3a352c', ['rgba(16,15,12,.35)', 'rgba(88,80,64,.22)', 'rgba(52,48,40,.4)'], 380);
      ctx.fillStyle = 'rgba(18,16,13,.35)';
      for (let y = 14; y < h; y += 26) ctx.fillRect(0, y, w, 2);
      ctx.fillStyle = 'rgba(160,140,104,.14)';
      for (let x = 20; x < w; x += 52) ctx.fillRect(x, 0, 2, h);
    }, rx, ry);
  }
  function woodTex(rx, ry, tone) {
    return canvasTex(256, 256, (ctx, w, h) => {
      noiseFill(ctx, w, h, tone || '#6c5438', ['rgba(30,22,12,.35)', 'rgba(150,120,80,.22)', 'rgba(92,70,44,.45)'], 260);
      ctx.strokeStyle = 'rgba(34,24,14,.4)'; ctx.lineWidth = 2;
      for (let y = 10; y < h; y += 26) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    }, rx, ry);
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
    r.toneMappingExposure = 1.22;
    if ('useLegacyLights' in r) r.useLegacyLights = true;
    S3D.container.innerHTML = '';
    S3D.container.appendChild(r.domElement);
    r.domElement.style.width = '100%'; r.domElement.style.height = '100%'; r.domElement.style.display = 'block';

    const scene = (S3D.scene = new THREE.Scene());
    scene.background = new THREE.Color(0x1b2422);
    scene.fog = new THREE.Fog(0x1b2422, 260, 640);

    S3D.camera = new THREE.PerspectiveCamera(CAM_FOV, window.innerWidth / Math.max(1, window.innerHeight), 1, 1600);

    S3D.hemi = new THREE.HemisphereLight(0xc4d8de, 0x3a3e34, 0.78);
    scene.add(S3D.hemi);
    S3D.sun = new THREE.DirectionalLight(0xffe9c8, 1.6);
    S3D.sun.castShadow = true;
    S3D.sun.shadow.mapSize.set(1024, 1024);
    const sc = S3D.sun.shadow.camera;
    sc.near = 20; sc.far = 700; sc.left = -200; sc.right = 200; sc.top = 200; sc.bottom = -200;
    S3D.sun.shadow.bias = -0.0008;
    scene.add(S3D.sun);
    scene.add(S3D.sun.target);
    S3D.fill = new THREE.DirectionalLight(0x9cb8c4, 0.28);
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
    const mk = (color, rough, metal, emissive) => {
      const m = M({ color, roughness: rough == null ? 0.82 : rough, metalness: metal || 0 });
      if (emissive) m.emissive = new THREE.Color(emissive);
      mats.push(m); return m;
    };
    const skin = mk(o.skin, 0.72), jacket = mk(o.jacket, 0.88), pants = mk(o.pants, 0.92);
    const boots = mk(o.boots || 0x1c1a16, 0.9), hair = mk(o.hair || 0x2a231b, 0.95);
    const shoeGeo = new THREE.BoxGeometry(5.2, 2.8, 7.4);
    const legGeo = new THREE.CapsuleGeometry(2.45, 8, 4, 8);
    const armGeo = new THREE.CapsuleGeometry(2.0, 8, 4, 8);
    const handGeo = new THREE.SphereGeometry(2.15, 8, 6);
    const shadow = (m) => { m.castShadow = true; return m; };

    const legL = new THREE.Group(); legL.position.set(-3.3, 15, 0); body.add(legL);
    let m = shadow(new THREE.Mesh(legGeo, pants)); m.position.y = -6.4; legL.add(m);
    m = shadow(new THREE.Mesh(shoeGeo, boots)); m.position.set(0, -13.2, 0.9); legL.add(m);
    const legR = new THREE.Group(); legR.position.set(3.3, 15, 0); body.add(legR);
    m = shadow(new THREE.Mesh(legGeo, pants)); m.position.y = -6.4; legR.add(m);
    m = shadow(new THREE.Mesh(shoeGeo, boots)); m.position.set(0, -13.2, 0.9); legR.add(m);

    const tor = new THREE.Group(); tor.position.y = 15; body.add(tor);
    m = shadow(new THREE.Mesh(new THREE.BoxGeometry(9.6, 4.6, 7), pants)); m.position.y = 0.8; tor.add(m);
    m = shadow(new THREE.Mesh(new THREE.CapsuleGeometry(5.9, 7.2, 4, 10), jacket)); m.position.y = 6.9; tor.add(m);
    // chest strap / shirt detail
    if (!o.zombie) {
      const strapMat = mk(0x33291d, 0.9);
      m = new THREE.Mesh(new THREE.BoxGeometry(1.8, 12.5, 0.6), strapMat); m.position.set(0, 7.4, 5.9); tor.add(m);
      m = new THREE.Mesh(new THREE.BoxGeometry(11.4, 1.6, 0.6), strapMat); m.position.set(0, 8.6, 5.9); tor.add(m);
    } else {
      // ragged shirt hem
      const hem = mk(o.jacket, 0.95);
      m = new THREE.Mesh(new THREE.BoxGeometry(10.6, 2.4, 7.6), hem); m.position.set(0, 1.4, 0.2); tor.add(m);
    }
    if (o.backpack) {
      const packMat = mk(0x6b5b40, 0.9), strapMat = mk(0x32281b, 0.9);
      m = shadow(new THREE.Mesh(new THREE.BoxGeometry(9.6, 11.6, 4.8), packMat)); m.position.set(0, 7.2, -6.4); tor.add(m);
      m = shadow(new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 9.6, 8), mk(0x7d6c4c, 0.9))); m.rotation.z = Math.PI / 2; m.position.set(0, 13.4, -6.4); tor.add(m);
      m = new THREE.Mesh(new THREE.BoxGeometry(10.4, 1.4, 5.2), strapMat); m.position.set(0, 10.2, -6.4); tor.add(m);
    }

    const armL = new THREE.Group(); armL.position.set(-7.7, 9.2, 0); tor.add(armL);
    m = shadow(new THREE.Mesh(armGeo, jacket)); m.position.y = -5.8; armL.add(m);
    m = shadow(new THREE.Mesh(handGeo, o.zombie ? skin : mk(0x3a3126, 0.8))); m.position.y = -12.2; armL.add(m);
    const armR = new THREE.Group(); armR.position.set(7.7, 9.2, 0); tor.add(armR);
    m = shadow(new THREE.Mesh(armGeo, jacket)); m.position.y = -5.8; armR.add(m);
    m = shadow(new THREE.Mesh(handGeo, o.zombie ? skin : mk(0x3a3126, 0.8))); m.position.y = -12.2; armR.add(m);

    const neck = shadow(new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.3, 2.6, 8), skin)); neck.position.y = 16.2; tor.add(neck);
    const head = new THREE.Group(); head.position.y = 19.6; tor.add(head);
    m = shadow(new THREE.Mesh(new THREE.SphereGeometry(4.15, 12, 10), skin)); head.add(m);
    m = shadow(new THREE.Mesh(new THREE.SphereGeometry(4.4, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), hair)); m.position.y = 0.7; m.rotation.x = -0.12; head.add(m);
    if (o.zombie) {
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0x220808, roughness: 0.4, emissive: 0xff2a20, emissiveIntensity: 2.4 });
      const eyeGeo = new THREE.SphereGeometry(0.72, 6, 6);
      for (const sx of [-1.5, 1.5]) { const e = new THREE.Mesh(eyeGeo, eyeMat); e.position.set(sx, 0.4, 3.7); head.add(e); }
      const mouth = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.7, 0.8), new THREE.MeshStandardMaterial({ color: 0x1a0a0a, roughness: 0.9 }));
      mouth.position.set(0, -1.9, 3.7); head.add(mouth);
    }
    if (o.weapon) {
      const barMat = mk(0x9aa2a2, 0.32, 0.85);
      const bar = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 23, 6), barMat));
      bar.position.set(0, -12.6, 6.4); bar.rotation.x = -1.12; armR.add(bar);
      const hook = shadow(new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.2, 2.2), barMat));
      hook.position.set(0, -12.6 + 6.8, 6.4 + 9.6); hook.rotation.x = -1.12; armR.add(hook);
    }
    root.scale.setScalar(o.scale || 1);
    if (o.bulky) { body.scale.x = 1.16; body.scale.z = 1.16; }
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
      h.armR.rotation.x = -0.16 - Math.sin(ph) * 0.32 * move;
      h.armR.rotation.z = -0.1;
      h.tor.rotation.y = 0; h.tor.rotation.z = 0;
      h.tor.rotation.x = s.crouch ? 0.26 : 0.05;
      h.body.scale.y = s.crouch ? 0.74 : 1;
      h.body.position.y = move ? Math.abs(Math.sin(ph)) * 1.15 : Math.sin((s.t || 0) * 1.7) * 0.28;
      h.head.rotation.x = 0; h.head.rotation.z = 0;
      if (s.swing) {
        const p = clamp(s.swing.t / s.swing.dur, 0, 1);
        const a = Math.sin(p * Math.PI);
        h.armR.rotation.x = -0.3 - a * 2.4;
        h.armR.rotation.z = -0.1 - a * 0.35;
        h.tor.rotation.y = -a * 0.4;
        h.tor.rotation.x = 0.05 + a * 0.18;
      }
    }
  }

  /* ---------- props & containers ---------- */
  function buildContainer(cn, hasLoot, mats) {
    const THREE = T();
    const g = new THREE.Group();
    const add = (geo, mat, x, y, z, rx, ry, rz) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
      if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz;
      m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
    };
    const w = cn.w, h = cn.h, kind = cn.kind;
    const wood = mats.wood, woodDark = mats.woodDark, metal = mats.metal, dark = mats.dark, pale = mats.pale, glass = mats.glass, amber = mats.amberGlow, blue = mats.screen;
    if (kind === 'shelf' || kind === 'cooler') {
      const bodyMat = kind === 'cooler' ? pale : metal;
      add(new THREE.BoxGeometry(w * 0.82, 16, h * 0.86), bodyMat, 0, 8, 0);
      add(new THREE.BoxGeometry(w * 0.86, 1.2, h * 0.92), woodDark, 0, 16.4, 0);
      if (kind === 'shelf') {
        for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(w * 0.7, 0.7, h * 0.9), wood, 0, 4.4 + i * 4.2, 0);
        add(new THREE.BoxGeometry(w * 0.2, 2.2, h * 0.5), amber, w * 0.12, 9.4, 0);
      } else {
        add(new THREE.BoxGeometry(w * 0.66, 10, h * 0.96), glass, 0, 8.4, 0);
      }
    } else if (kind === 'counter' || kind === 'register' || kind === 'desk' || kind === 'cabinet') {
      add(new THREE.BoxGeometry(w * 0.86, 10, h * 0.88), wood, 0, 5, 0);
      add(new THREE.BoxGeometry(w * 0.94, 1.3, h), woodDark, 0, 10.5, 0);
      if (kind === 'register') {
        add(new THREE.BoxGeometry(8, 6, 7), dark, 0, 14, 0);
        add(new THREE.BoxGeometry(5, 3, 0.6), blue, 0, 15.4, 3.7);
      } else if (kind === 'desk' || kind === 'cabinet') {
        add(new THREE.BoxGeometry(w * 0.45, 3.4, h * 0.5), dark, -w * 0.15, 12.6, 0);
        add(new THREE.BoxGeometry(w * 0.4, 2, h * 0.6), metal, w * 0.2, 12, 0);
      } else {
        add(new THREE.BoxGeometry(6, 2, 5), amber, w * 0.2, 12, 0);
      }
    } else if (kind === 'pump') {
      add(new THREE.BoxGeometry(w, 2.4, h + 4), dark, 0, 1.2, 0);
      add(new THREE.BoxGeometry(w * 0.62, 20, h * 0.7), pale, 0, 11, 0);
      add(new THREE.BoxGeometry(w * 0.66, 4.2, h * 0.76), mats.red, 0, 18.6, 0);
      add(new THREE.BoxGeometry(w * 0.4, 4.2, 0.6), blue, 0, 12.6, h * 0.36);
      add(new THREE.CylinderGeometry(0.9, 0.9, 17, 6), dark, w * 0.44, 11, h * 0.3);
      add(new THREE.CylinderGeometry(1.7, 1.7, 3.2, 8), dark, w * 0.44, 12.4, h * 0.3, 0, 0, Math.PI / 2);
    } else if (kind === 'crate') {
      add(new THREE.BoxGeometry(w * 0.84, 12, h * 0.84), wood, 0, 6, 0);
      add(new THREE.BoxGeometry(w * 0.88, 1.2, h * 0.4), woodDark, 0, 12.4, 0);
      add(new THREE.BoxGeometry(w * 0.4, 12.4, h * 0.88), woodDark, 0, 6, 0);
      add(new THREE.BoxGeometry(w * 0.5, 2, h * 0.6), metal, 0, 13, 0);
    } else if (kind === 'pallet') {
      add(new THREE.BoxGeometry(w * 0.92, 2, h * 0.92), woodDark, 0, 1, 0);
      add(new THREE.BoxGeometry(w * 0.62, 8, h * 0.66), wood, -w * 0.08, 6, 0);
      add(new THREE.BoxGeometry(w * 0.44, 5, h * 0.5), metal, w * 0.16, 11.4, 0);
    } else if (kind === 'cage') {
      add(new THREE.BoxGeometry(w * 0.9, 1.6, h * 0.9), dark, 0, 0.8, 0);
      add(new THREE.CylinderGeometry(5.2, 5.2, 13, 10), mats.red, 0, 8, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new THREE.BoxGeometry(1, 15, 1), dark, sx * w * 0.42, 8, sz * h * 0.42);
      add(new THREE.BoxGeometry(w * 0.9, 1, h * 0.9), dark, 0, 15.4, 0);
    } else {
      add(new THREE.BoxGeometry(w * 0.84, 11, h * 0.84), wood, 0, 5.5, 0);
      add(new THREE.BoxGeometry(w * 0.9, 1.2, h * 0.9), woodDark, 0, 11.4, 0);
    }
    // glow ring on the ground: amber while loot remains
    const rad = Math.max(w, h) * 0.62 + 5;
    const ringMat = new THREE.MeshBasicMaterial({ color: hasLoot ? 0xffb24a : 0x4b544a, transparent: true, opacity: hasLoot ? 0.85 : 0.35 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.75, 6, 30), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.35; g.add(ring);
    return { group: g, ring, ringMat, cn };
  }

  function buildTruck() {
    const THREE = T();
    const g = new THREE.Group();
    const paint = M({ color: 0x4b5e46, roughness: 0.46, metalness: 0.35 });
    const paintDark = M({ color: 0x37452f, roughness: 0.55, metalness: 0.3 });
    const chrome = M({ color: 0xb9bfb8, roughness: 0.28, metalness: 0.85 });
    const tire = M({ color: 0x141514, roughness: 0.95 });
    const hub = M({ color: 0x7d827c, roughness: 0.4, metalness: 0.7 });
    const glass = M({ color: 0x16262b, roughness: 0.12, metalness: 0.6 });
    const lightMat = new THREE.MeshStandardMaterial({ color: 0xfff2cc, emissive: 0xffd98a, emissiveIntensity: 1.5, roughness: 0.3 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0x5a0d0d, emissive: 0xd42a1e, emissiveIntensity: 0.9, roughness: 0.4 });
    const add = (geo, mat, x, y, z, rx, ry, rz) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
      if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz;
      m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
    };
    // Frame and body (nose toward -X)
    add(new THREE.BoxGeometry(86, 5, 24), paintDark, 0, 12, 0);
    add(new THREE.BoxGeometry(28, 3.4, 25), paintDark, -31, 15.5, 0);     // hood
    add(new THREE.BoxGeometry(26, 15, 25), paint, -8, 22.5, 0);            // cabin lower
    add(new THREE.BoxGeometry(23, 3, 23), paint, -8, 31.2, 0);             // roof
    add(new THREE.BoxGeometry(2.6, 12, 23.4), glass, -21.2, 26.4, 0, 0, 0, 0.28); // windshield
    add(new THREE.BoxGeometry(13, 9, 25.6), glass, -8, 26.4, 0).scale.set(0.08, 1, 1); // side windows
    add(new THREE.BoxGeometry(14, 3.2, 25.4), paintDark, -9, 20.2, 0);     // belt line
    // bed
    add(new THREE.BoxGeometry(36, 5, 25), paintDark, 24, 17.4, 0);
    add(new THREE.BoxGeometry(36, 8, 2), paint, 24, 21.5, 11.5);
    add(new THREE.BoxGeometry(36, 8, 2), paint, 24, 21.5, -11.5);
    add(new THREE.BoxGeometry(2, 8, 25), paint, 42, 21.5, 0);
    add(new THREE.BoxGeometry(36, 1.2, 21), M({ color: 0x3a3a34, roughness: 0.9 }), 24, 20.1, 0); // bed floor
    // cargo: jerry can and crate
    add(new THREE.BoxGeometry(10, 9, 9), M({ color: 0x6f3a28, roughness: 0.7, metalness: 0.3 }), 20, 25, 4);
    add(new THREE.BoxGeometry(12, 7, 12), M({ color: 0x6c5a3c, roughness: 0.9 }), 34, 24, -3);
    // fenders
    for (const z of [-13.2, 13.2]) {
      for (const x of [-27, 28]) add(new THREE.BoxGeometry(19, 3.4, 4.4), paintDark, x, 12.8, z);
    }
    // wheels
    const wheelGeo = new THREE.CylinderGeometry(7.4, 7.4, 5.2, 16);
    const hubGeo = new THREE.CylinderGeometry(3.6, 3.6, 5.6, 12);
    for (const x of [-27, 28]) for (const z of [-12.8, 12.8]) {
      add(wheelGeo, tire, x, 7.4, z, Math.PI / 2, 0, 0);
      add(hubGeo, hub, x, 7.4, z, Math.PI / 2, 0, 0);
    }
    // bumpers, grille, lights
    add(new THREE.BoxGeometry(3, 4.4, 26), chrome, -45.5, 12.4, 0);
    add(new THREE.BoxGeometry(3, 4.4, 26), chrome, 44.5, 12.4, 0);
    add(new THREE.BoxGeometry(2, 6, 14), M({ color: 0x24261f, roughness: 0.5, metalness: 0.5 }), -44.8, 18.6, 0);
    for (const z of [-9, 9]) {
      add(new THREE.CylinderGeometry(2.4, 2.4, 1.6, 12), lightMat, -45.4, 19.4, z, 0, 0, Math.PI / 2);
      add(new THREE.BoxGeometry(1.5, 3, 4), tailMat, 45.3, 18.2, z);
    }
    // mirrors
    for (const z of [-13.6, 13.6]) add(new THREE.BoxGeometry(2, 3, 1.2), paintDark, -19.5, 26.5, z);
    // roll bar in bed
    add(new THREE.CylinderGeometry(0.9, 0.9, 27, 6), chrome, 6.5, 30, 0, Math.PI / 2, 0, 0);
    for (const z of [-11, 11]) add(new THREE.CylinderGeometry(0.8, 0.8, 13, 6), chrome, 6.5, 25, z);
    return g;
  }

  function buildTreeInstances(trees) {
    const THREE = T();
    const n = trees.length;
    if (!n) return;
    const trunkGeo = new THREE.CylinderGeometry(0.055, 0.085, 1, 6);
    const coneGeo = new THREE.ConeGeometry(1, 1, 8);
    const trunkMat = M({ color: 0x3a2c20, roughness: 0.95 });
    const leafMat = M({ color: 0xffffff, roughness: 0.9 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, n);
    const layers = [new THREE.InstancedMesh(coneGeo, leafMat, n), new THREE.InstancedMesh(coneGeo, leafMat, n), new THREE.InstancedMesh(coneGeo, leafMat, n)];
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const tones = [0x2b4733, 0x35553b, 0x223c2c, 0x3d5a3a];
    for (let i = 0; i < n; i++) {
      const t = trees[i];
      const s = t.size;
      dummy.position.set(t.x, s * 0.22, t.y); dummy.rotation.set(0, t.rot, 0); dummy.scale.set(s, s * 0.46, s);
      dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
      col.setHex(0x3a2c20); trunks.setColorAt(i, col);
      for (let L = 0; L < 3; L++) {
        const rad = s * (0.44 - L * 0.105), hgt = s * 0.42;
        dummy.position.set(t.x, s * (0.55 + L * 0.24), t.y);
        dummy.rotation.set(0, t.rot + L * 0.6, 0);
        dummy.scale.set(rad, hgt, rad);
        dummy.updateMatrix(); layers[L].setMatrixAt(i, dummy.matrix);
        col.setHex(tones[(t.shade + L) % tones.length]); layers[L].setColorAt(i, col);
      }
    }
    for (const im of [trunks].concat(layers)) {
      im.castShadow = true; im.receiveShadow = false; im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.frustumCulled = false;
      S3D.staticGroup.add(im);
    }
  }

  S3D.U = { M, groundTex, asphaltTex, concreteTex, wallTex, woodTex, buildHuman, setFlash, poseHuman, buildContainer, buildTruck, buildTreeInstances, disposeGroup, clamp, lerp };
})();
