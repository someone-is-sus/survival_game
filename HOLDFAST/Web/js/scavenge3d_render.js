/* HOLDFAST — on-foot 3D view: scene build, per-frame sync, third-person camera, fog and lights. */
(function () {
  'use strict';
  const HF = window.HF;
  if (!HF || !HF.Scavenge3D || !window.THREE) return;
  const S3D = HF.Scavenge3D;
  if (!S3D.U || !S3D.B) return;
  const T = () => window.THREE;
  const U = S3D.U, B = S3D.B;
  const { M, pbrMat, clamp, lerp, buildHuman, setFlash, poseHuman, disposeGroup } = U;
  const CAM_FOV = U.CAM_FOV, CAM_DIST = U.CAM_DIST, CAM_H = U.CAM_H, CAM_LOOK_H = U.CAM_LOOK_H, CAM_LOOK_AHEAD = U.CAM_LOOK_AHEAD, HERO_SCALE = U.HERO_SCALE;
  const FLOOR_TOP = 0.4, WALL_H = 26;
  const PAL = {
    diner: { wall: '#7a9187', trim: '#323c38', sign: 'RUSTY SPUR DINER', lit: '#ffc46a' },
    pharmacy: { wall: '#a2a396', trim: '#40423d', sign: 'MILLBROOK PHARMACY', lit: '#ffc46a' },
    hardware: { wall: '#8c7b60', trim: '#3f3527', sign: 'MILLER HARDWARE', lit: '#ffc46a' },
    gas: { wall: '#9b9b8c', trim: '#5e3327', sign: 'ROUTE 9 GAS & GO', lit: '#ffc46a' }
  };

  /* ---------- start / stop ---------- */
  S3D.start = function (d) {
    if (!S3D.init()) return false;
    if (S3D.container) S3D.container.style.display = 'block';
    const THREE = T();
    S3D.d = d;
    disposeGroup(S3D.staticGroup); disposeGroup(S3D.dynGroup);
    S3D.zombies.clear(); S3D.packs = null; S3D.packCount = -1; S3D.containers = []; S3D.fires = []; S3D.tracers = null; S3D.muzzle = null; S3D.searchRing = null; S3D.player = null; S3D.sky = null;
    S3D.bursts = null; S3D.burstList = [];
    S3D.wallSegs = []; S3D.panes = []; S3D.mist = [];
    for (const pl of S3D.warmLights) S3D.scene.remove(pl);
    S3D.warmLights = [];
    S3D.active = true; S3D.camInit = false; S3D.lastT = performance.now();
    const scavCanvas = document.getElementById('scavCanvas'); if (scavCanvas) scavCanvas.style.display = 'none';

    const def = d.def, W = HF.CONFIG.WORLD_W, H = HF.CONFIG.WORLD_H;
    const pal = PAL[def.id] || PAL.diner;
    const mats = {
      wood: pbrMat('wood', 1, 1, { color: 0xc7ad88 }),
      woodDark: M({ color: 0x3d3022, roughness: 0.9 }),
      metal: pbrMat('rust', 1, 1, { color: 0x8d948a, metalness: 0.45 }),
      dark: M({ color: 0x22221f, roughness: 0.7, metalness: 0.35 }),
      pale: M({ color: 0xcfd3c7, roughness: 0.52, metalness: 0.2 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x1e343a, roughness: 0.12, metalness: 0.5, emissive: 0x16303a, emissiveIntensity: 0.7 }),
      amberGlow: new THREE.MeshStandardMaterial({ color: 0xd8863a, roughness: 0.5, emissive: 0x9a4a12, emissiveIntensity: 0.8 }),
      screen: new THREE.MeshStandardMaterial({ color: 0x7be0b8, roughness: 0.3, emissive: 0x1e8f68, emissiveIntensity: 1.1 }),
      red: M({ color: 0x8f3428, roughness: 0.6, metalness: 0.25 })
    };

    const sky = new THREE.Mesh(new THREE.SphereGeometry(2200, 24, 16), new THREE.MeshBasicMaterial({ map: U.skyTex(), side: THREE.BackSide, fog: false, depthWrite: false }));
    S3D.staticGroup.add(sky); S3D.sky = sky;

    const gbase = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), M({ color: 0x2a3830, roughness: 1 }));
    gbase.rotation.x = -Math.PI / 2; gbase.position.set(W / 2, -0.6, H / 2); S3D.staticGroup.add(gbase);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, H), pbrMat('ground', W / 170, H / 170, { color: 0x6f7a66 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(W / 2, 0, H / 2); ground.receiveShadow = true;
    S3D.staticGroup.add(ground);

    const roadH = H - def.roadY;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(W, roadH), pbrMat('asphalt', W / 130, roadH / 130, { color: 0x8a908e }));
    road.rotation.x = -Math.PI / 2; road.position.set(W / 2, 0.07, def.roadY + roadH / 2); road.receiveShadow = true; S3D.staticGroup.add(road);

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
    S3D.d = null;
  };
})();