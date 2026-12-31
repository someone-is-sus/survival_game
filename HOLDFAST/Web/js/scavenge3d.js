/* HOLDFAST — 3D scavenging view (prototype). Mirrors the 2D simulation state. */
(function () {
  'use strict';
  const HF = window.HF;
  if (!HF) return;
  const T = () => window.THREE;
  const S3D = (HF.Scavenge3D = {
    active: false, renderer: null, scene: null, camera: null, container: null,
    meshes: { player: null, zombies: [], packs: [] },
    staticGroup: null, started: false, w: 0, h: 0
  });

  const WORLD_W = () => HF.CONFIG.WORLD_W;
  const WORLD_H = () => HF.CONFIG.WORLD_H;

  // 2D (x,y) -> 3D (x, 0, y). Scale world down a bit for camera comfort.
  function to3(x, y) { return new (T().Vector3)(x, 0, y); }

  S3D.init = function () {
    if (S3D.started) return;
    const THREE = T();
    if (!THREE) return;
    S3D.container = document.getElementById('scav3d');
    if (!S3D.container) return;
    S3D.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    S3D.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    S3D.renderer.setSize(window.innerWidth, window.innerHeight);
    S3D.renderer.shadowMap.enabled = true;
    S3D.renderer.outputColorSpace = THREE.SRGBColorSpace;
    S3D.container.appendChild(S3D.renderer.domElement);
    S3D.scene = new THREE.Scene();
    S3D.scene.background = new THREE.Color(0x0a0e0c);
    S3D.scene.fog = new THREE.Fog(0x0a0e0c, 60, 420);

    // Lights
    const amb = new THREE.AmbientLight(0xbfd6c8, 0.45);
    S3D.scene.add(amb);
    const sun = new THREE.DirectionalLight(0xfff1d6, 1.1);
    sun.position.set(200, 320, 120);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 10; sun.shadow.camera.far = 900;
    sun.shadow.camera.left = -400; sun.shadow.camera.right = 400;
    sun.shadow.camera.top = 400; sun.shadow.camera.bottom = -400;
    S3D.scene.add(sun);
    const hemi = new THREE.HemisphereLight(0x8fb3a0, 0x2a3328, 0.35);
    S3D.scene.add(hemi);

    S3D.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 1, 1200);
    S3D.camera.position.set(0, 90, 160);

    S3D.staticGroup = new THREE.Group();
    S3D.scene.add(S3D.staticGroup);

    S3D.started = true;
    S3D.w = window.innerWidth; S3D.h = window.innerHeight;
    window.addEventListener('resize', S3D.resize);
  };

  S3D.resize = function () {
    if (!S3D.renderer || !S3D.camera) return;
    const w = window.innerWidth, h = window.innerHeight;
    S3D.w = w; S3D.h = h;
    S3D.renderer.setSize(w, h);
    S3D.camera.aspect = w / h;
    S3D.camera.updateProjectionMatrix();
  };

  S3D.start = function (d) {
    if (!S3D.started) S3D.init();
    if (!S3D.started) return false;
    S3D.active = true;
    S3D.d = d;
    // clear static group
    while (S3D.staticGroup.children.length) S3D.staticGroup.remove(S3D.staticGroup.children[0]);
    S3D.meshes.zombies = [];
    S3D.meshes.packs = [];
    const THREE = T();

    // Ground
    const groundGeo = new THREE.PlaneGeometry(WORLD_W(), WORLD_H());
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x1b2420, roughness: 0.95, metalness: 0 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(WORLD_W() / 2, -0.5, WORLD_H() / 2);
    ground.receiveShadow = true;
    S3D.staticGroup.add(ground);

    // Textured ground using scavenge art (optional, best-effort)
    const loader = new THREE.TextureLoader();
    loader.load('art/scavenge_crop.jpg', (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      ground.material.map = tex;
      ground.material.needsUpdate = true;
    });

    // Floors (buildings)
    const def = d.def;
    for (const f of (def.floors || [])) {
      const geo = new THREE.BoxGeometry(f.w, 6, f.h);
      const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(f.color || '#3a4a3a'), roughness: 0.9 });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(f.x + f.w / 2, 3, f.y + f.h / 2);
      m.receiveShadow = true; m.castShadow = true;
      S3D.staticGroup.add(m);
    }
    // Walls
    for (const wl of (def.walls || [])) {
      const geo = new THREE.BoxGeometry(wl.w, 14, wl.h);
      const mat = new THREE.MeshStandardMaterial({ color: 0x1d1c18, roughness: 0.9 });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(wl.x + wl.w / 2, 7, wl.y + wl.h / 2);
      m.castShadow = true; m.receiveShadow = true;
      S3D.staticGroup.add(m);
    }
    // Containers
    for (const cn of (def.containers || [])) {
      const geo = new THREE.BoxGeometry(cn.w, 10, cn.h);
      const mat = new THREE.MeshStandardMaterial({ color: 0x6a5a3a, roughness: 0.8 });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(cn.x, 5, cn.y);
      m.castShadow = true;
      m.userData = { cid: cn.id };
      S3D.staticGroup.add(m);
    }
    // Truck
    if (def.truck) {
      const tr = def.truck;
      const geo = new THREE.BoxGeometry(60, 14, 30);
      const mat = new THREE.MeshStandardMaterial({ color: 0x3a4a3a, roughness: 0.7 });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(tr.x, 7, tr.y);
      m.castShadow = true;
      S3D.staticGroup.add(m);
    }
    // Trees (simple cylinders)
    for (const t of (d.trees || [])) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(2, 3, 14, 6), new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.9 }));
      trunk.position.set(t.x, 7, t.y);
      trunk.castShadow = true;
      S3D.staticGroup.add(trunk);
      const crown = new THREE.Mesh(new THREE.SphereGeometry(t.size * 0.35, 8, 6), new THREE.MeshStandardMaterial({ color: 0x2a4a2a, roughness: 0.85 }));
      crown.position.set(t.x, 14 + t.size * 0.15, t.y);
      crown.castShadow = true;
      S3D.staticGroup.add(crown);
    }

    // Player (capsule-ish)
    const playerGeo = new THREE.CapsuleGeometry(6, 14, 4, 8);
    const playerMat = new THREE.MeshStandardMaterial({ color: 0xd9c9a8, roughness: 0.6, metalness: 0.1 });
    const player = new THREE.Mesh(playerGeo, playerMat);
    player.castShadow = true;
    player.position.set(d.player.x, 10, d.player.y);
    S3D.scene.add(player);
    S3D.meshes.player = player;

    // Zombies
    for (const z of d.zombies) {
      const geo = new THREE.CapsuleGeometry(5, 12, 4, 8);
      const color = z.type === 'runner' ? 0xaa3333 : (z.type === 'spitter' ? 0x66aa44 : 0x7a3a2a);
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      m.position.set(z.x, 9, z.y);
      m.userData = { zid: z.id };
      S3D.scene.add(m);
      S3D.meshes.zombies.push(m);
    }

    // Packs (lost bags)
    for (const b of d.bags) {
      const geo = new THREE.BoxGeometry(10, 8, 12);
      const mat = new THREE.MeshStandardMaterial({ color: 0xc49a3a, roughness: 0.7, emissive: 0x3a2a0a });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(b.x, 4, b.y);
      m.castShadow = true;
      S3D.scene.add(m);
      S3D.meshes.packs.push(m);
    }

    // Show 3D container, hide 2D canvas
    const canvas = document.getElementById('scavCanvas');
    if (canvas) canvas.style.display = 'none';
    S3D.container.style.display = 'block';
    return true;
  };

  S3D.stop = function () {
    S3D.active = false;
    if (S3D.container) S3D.container.style.display = 'none';
    const canvas = document.getElementById('scavCanvas');
    if (canvas) canvas.style.display = '';
  };

  S3D.render = function (d) {
    if (!S3D.active || !S3D.renderer || !d) return;
    const THREE = T();
    const p = d.player;
    // Update player
    if (S3D.meshes.player) {
      S3D.meshes.player.position.set(p.x, 10, p.y);
      // face: rotate around Y. 2D face angle -> 3D yaw (negate because Z is forward in our mapping)
      S3D.meshes.player.rotation.y = -p.face + Math.PI / 2;
    }
    // Zombies
    const zs = (d.zombies || []).filter((z) => !z.dead || z.deadT < 0.5);
    for (let i = 0; i < S3D.meshes.zombies.length; i++) {
      const m = S3D.meshes.zombies[i];
      const z = d.zombies[i];
      if (!z) { m.visible = false; continue; }
      if (z.dead && z.deadT >= 0.5) { m.visible = false; continue; }
      m.visible = true;
      m.position.set(z.x, 9, z.y);
      m.rotation.y = -z.face + Math.PI / 2;
      // hit flash
      if (z.hitFlash > 0) m.material.emissive = new THREE.Color(0x662222);
      else m.material.emissive = new THREE.Color(0x000000);
    }
    // Packs
    // (positions static; ensure count matches)
    // Camera follow (third-person)
    if (p) {
      const yaw = p.face;
      const camDist = 110, camHeight = 70;
      // camera behind player: opposite of face direction
      const cx = p.x - Math.cos(yaw) * camDist;
      const cz = p.y - Math.sin(yaw) * camDist;
      S3D.camera.position.set(cx, camHeight, cz);
      S3D.camera.lookAt(p.x, 8, p.y);
    }
    S3D.renderer.render(S3D.scene, S3D.camera);
  };

  // Auto-init on load
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', S3D.init);
  else S3D.init();
})();
