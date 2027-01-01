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
    const THREE = T();
    S3D.d = d;
    disposeGroup(S3D.staticGroup); disposeGroup(S3D.dynGroup);
    S3D.zombies.clear(); S3D.packs = null; S3D.packCount = -1; S3D.containers = []; S3D.fires = []; S3D.tracers = null; S3D.muzzle = null; S3D.searchRing = null; S3D.player = null; S3D.sky = null;
    S3D.bursts = null; S3D.burstList = [];
    S3D.wallSegs = []; S3D.panes = []; S3D.mist = [];
    for (const pl of S3D.warmLights) S3D.scene.remove(pl);
    S3D.warmLights = [];
    S3D.active = true; S3D.camInit = false; S3D.lastT = performance.now();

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

    // ---------- sky dome ----------
    const sky = new THREE.Mesh(new THREE.SphereGeometry(2200, 24, 16), new THREE.MeshBasicMaterial({ map: U.skyTex(), side: THREE.BackSide, fog: false, depthWrite: false }));
    S3D.staticGroup.add(sky); S3D.sky = sky;

    // ---------- ground ----------
    const gbase = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), M({ color: 0x2a3830, roughness: 1 }));
    gbase.rotation.x = -Math.PI / 2; gbase.position.set(W / 2, -0.6, H / 2); S3D.staticGroup.add(gbase);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, H), pbrMat('ground', W / 170, H / 170, { color: 0x6f7a66 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(W / 2, 0, H / 2); ground.receiveShadow = true;
    S3D.staticGroup.add(ground);

    // ---------- road + apron ----------
    const roadH = H - def.roadY;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(W, roadH), pbrMat('asphalt', W / 130, roadH / 130, { color: 0x8a908e }));
    road.rotation.x = -Math.PI / 2; road.position.set(W / 2, 0.07, def.roadY + roadH / 2); road.receiveShadow = true; S3D.staticGroup.add(road);
    const edgeMat = M({ color: 0xb3ae96, roughness: 0.9 });
    const edge = new THREE.Mesh(new THREE.BoxGeometry(W, 0.1, 2.6), edgeMat); edge.position.set(W / 2, 0.12, def.roadY + 10); S3D.staticGroup.add(edge);
    const dashMat = M({ color: 0xd8b45a, roughness: 0.85 }); dashMat.emissive = new THREE.Color(0x3a2c0c);
    for (let x = 20; x < W; x += 92) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(46, 0.12, 4.6), dashMat);
      dash.position.set(x + 23, 0.13, def.roadY + 112); dash.receiveShadow = true; S3D.staticGroup.add(dash);
    }
    const apron = new THREE.Mesh(new THREE.BoxGeometry(380, 0.14, def.roadY - 556), pbrMat('asphalt', 3, 1.4, { color: 0xa2a8a3 }));
    apron.position.set(940 + 190, 0.1, 556 + (def.roadY - 556) / 2); apron.receiveShadow = true; S3D.staticGroup.add(apron);
    const stopMat = M({ color: 0xc6bfa4, roughness: 0.9 });
    for (let k = 0; k < 5; k++) {
      const bay = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 96), stopMat);
      bay.position.set(980 + k * 76, 0.2, 606); S3D.staticGroup.add(bay);
    }

    // ---------- puddles ----------
    const puddleMat = M({ color: 0x87999c, roughness: 0.06, metalness: 0.72 });
    for (const dc of (def.decor || [])) {
      if (dc.kind !== 'puddle') continue;
      const pd = new THREE.Mesh(new THREE.CircleGeometry(1, 22), puddleMat);
      pd.rotation.x = -Math.PI / 2; pd.scale.set(dc.rx, dc.ry, 1); pd.position.set(dc.x, 0.2, dc.y); pd.receiveShadow = true;
      S3D.staticGroup.add(pd);
    }

    // ---------- floors ----------
    for (const f of (def.floors || [])) {
      const mat = pbrMat('concrete', f.w / 90, f.h / 90, { color: 0xcfcab9 });
      const slab = new THREE.Mesh(new THREE.BoxGeometry(f.w, FLOOR_TOP, f.h), mat);
      slab.position.set(f.x + f.w / 2, FLOOR_TOP / 2, f.y + f.h / 2); slab.receiveShadow = true;
      S3D.staticGroup.add(slab);
      const border = new THREE.Mesh(new THREE.BoxGeometry(f.w + 3, FLOOR_TOP - 0.08, f.h + 3), M({ color: 0x35352c, roughness: 0.95 }));
      border.position.set(f.x + f.w / 2, (FLOOR_TOP - 0.08) / 2, f.y + f.h / 2); border.receiveShadow = true;
      S3D.staticGroup.add(border);
    }
    for (const m of (def.mats || [])) {
      const mat = new THREE.Mesh(new THREE.BoxGeometry(m.w, 0.4, m.h), pbrMat('wood', 1, 1, { color: 0x8f7a5c }));
      mat.position.set(m.x + m.w / 2, FLOOR_TOP + 0.12, m.y + m.h / 2); mat.receiveShadow = true; S3D.staticGroup.add(mat);
    }

    // ---------- walls (with cutaway support) ----------
    const trimMat = M({ color: new THREE.Color(pal.trim), roughness: 0.85 });
    const SEGS = S3D.wallSegs;
    for (const wl of (def.walls || [])) {
      const horiz = wl.w >= wl.h, len = horiz ? wl.w : wl.h;
      const wallCol = new THREE.Color(pal.wall).lerp(new THREE.Color(0xffffff), 0.62);
      const mat = pbrMat('siding', len / 46, WALL_H / 30, { color: wallCol });
      const m = new THREE.Mesh(new THREE.BoxGeometry(wl.w, WALL_H, wl.h), mat);
      m.position.set(wl.x + wl.w / 2, WALL_H / 2, wl.y + wl.h / 2); m.castShadow = true; m.receiveShadow = true;
      S3D.staticGroup.add(m);
      const base = new THREE.Mesh(new THREE.BoxGeometry(wl.w + 1.6, 3, wl.h + 1.6), M({ color: 0x3a403a, roughness: 0.95 }));
      base.position.set(wl.x + wl.w / 2, 1.5, wl.y + wl.h / 2); S3D.staticGroup.add(base);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(wl.w + 2.6, 2.2, wl.h + 2.6), trimMat);
      cap.position.set(wl.x + wl.w / 2, WALL_H + 0.5, wl.y + wl.h / 2); cap.castShadow = true; S3D.staticGroup.add(cap);
      SEGS.push({ m, base, cap, x: wl.x, y: wl.y, w: wl.w, h: wl.h, k: 1, wins: [] });
    }
    function segAt(cx, cz) {
      for (const s of SEGS) if (cx > s.x - 10 && cx < s.x + s.w + 10 && cz > s.y - 10 && cz < s.y + s.h + 10) return s;
      return null;
    }
    function addWindow(wd, lit) {
      const horiz = wd.w >= wd.h, len = horiz ? wd.w : wd.h;
      const cx = wd.x + wd.w / 2, cz = wd.y + wd.h / 2;
      const g = new THREE.Group();
      const paneMat = new THREE.MeshStandardMaterial({ color: 0x1a2a2d, roughness: 0.18, metalness: 0.35, emissive: 0xffb668, emissiveIntensity: 0.3 });
      if (lit) S3D.panes.push(paneMat);
      const gh = 11.5, t = 2.1, dep = 15.8;
      g.add(new THREE.Mesh(new THREE.BoxGeometry(len, gh, 2.6), paneMat));
      const bar = (bw, bh, x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, dep), trimMat); m.position.set(x, y, 0); g.add(m); };
      bar(len + 4.4, t, 0, gh / 2 + t / 2); bar(len + 4.4, t, 0, -gh / 2 - t / 2);
      bar(t, gh, -len / 2 - t / 2, 0); bar(t, gh, len / 2 + t / 2, 0); bar(t * 0.7, gh, 0, 0);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(len + 9, 1.6, dep + 4), trimMat); sill.position.set(0, -gh / 2 - t - 0.5, 0); g.add(sill);
      g.position.set(cx, 14.6, cz);
      if (!horiz) g.rotation.y = Math.PI / 2;
      S3D.staticGroup.add(g);
      const sg = segAt(cx, cz);
      if (sg) sg.wins.push(g);
    }
    const door = (def.mats && def.mats[0]) || null;
    const dots = (def.windowDots || []).slice();
    if (door) {
      const f0 = def.floors[0];
      for (let x = f0.x + 46; x < f0.x + f0.w - 80; x += 132) {
        if (x + 68 > door.x - 22 && x < door.x + door.w + 22) continue;
        if (x + 68 > f0.x + f0.w - 8) continue;
        dots.push({ x, y: door.y + 1, w: 68, h: 5 });
      }
    }
    dots.forEach((wd, i) => addWindow(wd, (i % 2) === 0));

    // ---------- doorway, sign, awning ----------
    if (door) {
      const zc = door.y + 6, dcx = door.x + door.w / 2;
      for (const sx of [door.x - 2.4, door.x + door.w + 2.4]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(4.8, WALL_H, 15.4), trimMat);
        post.position.set(sx, WALL_H / 2, zc); post.castShadow = true; S3D.staticGroup.add(post);
      }
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(door.w * 0.44, WALL_H - 5, 1.8), M({ color: 0x4e6259, roughness: 0.7 }));
      leaf.position.set(door.x - 0.5, (WALL_H - 5) / 2 + 0.4, zc - 10); leaf.rotation.y = 1.05; leaf.castShadow = true;
      S3D.staticGroup.add(leaf);
      // sign board above the door
      const sgn = new THREE.Mesh(new THREE.PlaneGeometry(74, 12), new THREE.MeshBasicMaterial({ map: U.signTex(pal.sign, pal.lit) }));
      sgn.position.set(dcx, WALL_H + 8.4, door.y + 15.6); S3D.staticGroup.add(sgn);
      const back = new THREE.Mesh(new THREE.BoxGeometry(77, 14, 2.2), trimMat);
      back.position.set(dcx, WALL_H + 8.4, door.y + 14.3); back.castShadow = true; S3D.staticGroup.add(back);
      for (const sx of [-30, 30]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3, 2.2), trimMat);
        leg.position.set(dcx + sx, WALL_H + 0.5, door.y + 14.3); S3D.staticGroup.add(leg);
      }
    }
    // gas station pump-canopy pillars
    if (def.id === 'gas') {
      const bandMat = M({ color: 0xd9a044, roughness: 0.55, metalness: 0.25 });
      for (const pr of (def.props || [])) {
        if (pr.kind !== 'pillar') continue;
        const col = new THREE.Mesh(new THREE.BoxGeometry(pr.w, WALL_H, pr.h), M({ color: 0xa9a698, roughness: 0.85 }));
        col.position.set(pr.x + pr.w / 2, WALL_H / 2, pr.y + pr.h / 2); col.castShadow = true; S3D.staticGroup.add(col);
        const band = new THREE.Mesh(new THREE.BoxGeometry(pr.w + 2.4, 2.6, pr.h + 2.4), bandMat);
        band.position.set(pr.x + pr.w / 2, WALL_H, pr.y + pr.h / 2); band.castShadow = true; S3D.staticGroup.add(band);
      }
    }

    // ---------- props ----------
    const propH = { counter: 11, booth: 10, rack: 18, bench: 6, pillar: 26, pallet: 2.6, sign: 7, air: 9, rug: 0.2, shelves: 14, cross: 1 };
    for (const pr of (def.props || [])) {
      if (pr.kind === 'rug') {
        const rug = new THREE.Mesh(new THREE.BoxGeometry(pr.w, 0.22, pr.h), M({ color: pr.color || '#5a4433', roughness: 0.96 }));
        rug.position.set(pr.x + pr.w / 2, FLOOR_TOP + 0.1, pr.y + pr.h / 2); rug.receiveShadow = true; S3D.staticGroup.add(rug);
      } else if (pr.kind === 'puddle' || pr.kind === 'pillar') {
        continue;
      } else if (pr.kind === 'barrel') {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 5.4, 13, 12), M({ color: 0x455342, roughness: 0.65, metalness: 0.35 }));
        bar.position.set(pr.x, 6.6, pr.y); bar.castShadow = true; bar.receiveShadow = true; S3D.staticGroup.add(bar);
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.6, 1, 12), M({ color: 0x2a2f29, roughness: 0.6, metalness: 0.4 }));
        lid.position.set(pr.x, 13.4, pr.y); S3D.staticGroup.add(lid);
      } else if (pr.kind === 'canopyStripe') {
        const st = new THREE.Mesh(new THREE.BoxGeometry(pr.w, 0.7, pr.h), M({ color: 0xd9a044, roughness: 0.7 }));
        st.position.set(pr.x + pr.w / 2, 1.2, pr.y + pr.h / 2); S3D.staticGroup.add(st);
      } else if (pr.kind === 'cross') {
        const cm = new THREE.MeshStandardMaterial({ color: 0x7ec4b0, roughness: 0.5, emissive: 0x1f5a48, emissiveIntensity: 1.0 });
        const a = new THREE.Mesh(new THREE.BoxGeometry(pr.w * 0.34, pr.h, 1.6), cm); a.position.set(pr.x + pr.w / 2, 17, pr.y + pr.h / 2);
        const b = new THREE.Mesh(new THREE.BoxGeometry(pr.w, pr.h * 0.34, 1.6), cm); b.position.copy(a.position);
        S3D.staticGroup.add(a); S3D.staticGroup.add(b);
      } else if (pr.kind === 'sign') {
        const sg = new THREE.Mesh(new THREE.BoxGeometry(pr.w, 6, 1.4), new THREE.MeshStandardMaterial({ color: 0x9a7636, roughness: 0.6, emissive: 0x3a2a10, emissiveIntensity: 0.8 }));
        sg.position.set(pr.x + pr.w / 2, 11, pr.y + pr.h / 2); S3D.staticGroup.add(sg);
      } else if (pr.kind === 'booth') {
        const seat = M({ color: 0x6a3c30, roughness: 0.85 });
        const table = new THREE.Mesh(new THREE.BoxGeometry(pr.w * 0.5, 1, pr.h * 0.7), mats.woodDark);
        table.position.set(pr.x + pr.w / 2, FLOOR_TOP + 8, pr.y + pr.h / 2); table.castShadow = true; S3D.staticGroup.add(table);
        const legT = new THREE.Mesh(new THREE.BoxGeometry(3, 8, 3), mats.dark); legT.position.set(pr.x + pr.w / 2, FLOOR_TOP + 4, pr.y + pr.h / 2); S3D.staticGroup.add(legT);
        for (const z of [0, pr.h]) {
          const back = new THREE.Mesh(new THREE.BoxGeometry(pr.w, 12, 3.4), seat);
          back.position.set(pr.x + pr.w / 2, FLOOR_TOP + 6.4, pr.y + z + (z === 0 ? -1.7 : 1.7)); back.castShadow = true; S3D.staticGroup.add(back);
          const cushion = new THREE.Mesh(new THREE.BoxGeometry(pr.w, 3.4, 12), seat);
          cushion.position.set(pr.x + pr.w / 2, FLOOR_TOP + 1.9, pr.y + z + (z === 0 ? 5 : -5)); cushion.castShadow = true; S3D.staticGroup.add(cushion);
        }
      } else {
        const hgt = propH[pr.kind] || 10;
        const mat = pr.kind === 'pillar' ? M({ color: 0x9a978c, roughness: 0.85 }) : (pr.kind === 'rack' || pr.kind === 'shelves' ? mats.metal : mats.woodDark);
        const m = new THREE.Mesh(new THREE.BoxGeometry(pr.w, hgt, pr.h), mat);
        m.position.set(pr.x + pr.w / 2, FLOOR_TOP + hgt / 2, pr.y + pr.h / 2); m.castShadow = true; m.receiveShadow = true;
        S3D.staticGroup.add(m);
        if (pr.kind === 'rack' || pr.kind === 'counter') {
          const top = new THREE.Mesh(new THREE.BoxGeometry(pr.w + 1, 1, pr.h + 1), mats.wood);
          top.position.set(pr.x + pr.w / 2, FLOOR_TOP + hgt + 0.5, pr.y + pr.h / 2); top.castShadow = true; S3D.staticGroup.add(top);
        }
      }
    }

    // ---------- forest, grass, rocks, poles ----------
    B.buildForest(d.trees || [], S3D.staticGroup, W, H);
    B.buildPoles(def, W, S3D.staticGroup);
    let gs = (def.seed || 1) * 7 + 13;
    const gr = () => { gs = (gs * 1664525 + 1013904223) >>> 0; return gs / 4294967296; };
    const noGrass = (x, y) => {
      for (const f of def.floors) if (x > f.x - 24 && x < f.x + f.w + 24 && y > f.y - 24 && y < f.y + f.h + 24) return true;
      if (y > def.roadY - 14) return true;
      if (Math.hypot(x - def.truck.x, y - def.truck.y) < 70) return true;
      return false;
    };
    const gpts = [], rpts = [];
    for (let i = 0; i < 5200 && gpts.length < 1900; i++) {
      const x = gr() * W, y = gr() * (def.roadY - 12);
      if (noGrass(x, y)) continue;
      gpts.push({ x, y, r: gr() * 6.28, s: 0.65 + gr() * 0.95, c: gr() });
    }
    const f0 = def.floors[0];
    for (let x = f0.x - 10; x < f0.x + f0.w + 12; x += 9 + gr() * 18) gpts.push({ x: x + gr() * 8, y: f0.y + f0.h + 10 + gr() * 12, r: gr() * 6.28, s: 0.6 + gr() * 0.7, c: gr() });
    for (let i = 0; i < 300 && rpts.length < 54; i++) {
      const x = gr() * W, y = gr() * (def.roadY - 20);
      if (noGrass(x, y)) continue;
      if (rpts.some((p) => Math.hypot(p.x - x, p.y - y) < 46)) continue;
      if (Math.abs(x - def.truck.x) < 90 && Math.abs(y - def.truck.y) < 70) continue;
      if (def.trees && def.trees.some((t) => Math.hypot(t.x - x, t.y - y) < 26)) continue;
      rpts.push({ x, y, s: 1.8 + gr() * 2.8, r: gr() * 3, c: gr() });
    }
    B.buildGrass(gpts, S3D.staticGroup);
    B.buildRocks(rpts, S3D.staticGroup);

    // ---------- truck ----------
    if (def.truck) {
      const tr = B.buildTruck();
      tr.position.set(def.truck.x, 0.42, def.truck.y);
      tr.rotation.y = def.truck.facing < 0 ? 0 : Math.PI;
      S3D.staticGroup.add(tr);
    }

    // ---------- containers ----------
    for (const cn of (def.containers || [])) {
      const loot = HF.State.containerLoot(d.site.id, cn.id);
      const c = B.buildContainer(cn, loot && loot.length > 0, mats);
      c.group.position.set(cn.x, FLOOR_TOP + 0.02, cn.y);
      S3D.staticGroup.add(c.group);
      S3D.containers.push(c);
    }

    // ---------- player ----------
    const surv = d.surv || {};
    const roleCol = ((surv.color && /^#/.test(surv.color)) ? new THREE.Color(surv.color) : new THREE.Color(0x66764f)).multiplyScalar(0.82).getHex();
    S3D.player = buildHuman({
      skin: 0xc39a78, hair: 0x3a2c1e, hat: 0x4d4a38, jacket: roleCol, pants: 0x3d423c, boots: 0x2a2118,
      backpack: true, pack: 0x454834, packLight: 0x50533c, weapon: true, scale: HERO_SCALE
    });
    S3D.player.root.position.set(d.player.x, 0, d.player.y);
    S3D.dynGroup.add(S3D.player.root);

    // ---------- soft lantern that only shows at night ----------
    if (!S3D.heroLight) { S3D.heroLight = new THREE.PointLight(0x9fb6c8, 0, 150, 2); S3D.scene.add(S3D.heroLight); }

    // ---------- warm site lights ----------
    for (const l of (d.lights || []).slice(0, 3)) {
      const pl = new THREE.PointLight(0xffb060, 0.7, l.r * 1.3, 2);
      pl.position.set(l.x, 20, l.y);
      S3D.scene.add(pl); S3D.warmLights.push(pl);
    }

    // ---------- drifting mist ----------
    const mistTex = U.fogTex();
    for (let i = 0; i < 11; i++) {
      const mm = new THREE.SpriteMaterial({ map: mistTex, color: 0xdde6e2, transparent: true, opacity: 0, depthWrite: false, fog: false });
      const sp = new THREE.Sprite(mm);
      sp.scale.set(200 + Math.random() * 130, 62 + Math.random() * 46, 1);
      sp.userData = { ox: (Math.random() - 0.5) * 620, oz: -30 - Math.random() * 430, y: 7 + Math.random() * 26, sp: 2.5 + Math.random() * 4.5, ph: Math.random() * 6.28, base: 0.05 + Math.random() * 0.055 };
      S3D.dynGroup.add(sp); S3D.mist.push(sp);
    }

    // ---------- search ring ----------
    const srMat = new THREE.MeshBasicMaterial({ color: 0xffb24a, transparent: true, opacity: 0.9 });
    const searchRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 6, 36), srMat);
    searchRing.rotation.x = -Math.PI / 2; searchRing.visible = false;
    S3D.dynGroup.add(searchRing); S3D.searchRing = searchRing;

    // ---------- tracers ----------
    const tGeo = new THREE.BufferGeometry();
    tGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(32 * 3), 3));
    tGeo.setDrawRange(0, 0);
    S3D.tracers = new THREE.LineSegments(tGeo, new THREE.LineBasicMaterial({ color: 0xffe0aa, transparent: true, opacity: 0.85 }));
    S3D.tracers.frustumCulled = false; S3D.dynGroup.add(S3D.tracers);

    // ---------- impact bursts (blood, sparks) ----------
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(48 * 3), 3));
    bGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(48 * 3), 3));
    bGeo.setDrawRange(0, 0);
    S3D.bursts = new THREE.Points(bGeo, new THREE.PointsMaterial({ size: 3.2, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false }));
    S3D.bursts.frustumCulled = false; S3D.dynGroup.add(S3D.bursts);

    // ---------- muzzle flash ----------
    const mMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    S3D.muzzle = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 6), mMat);
    S3D.muzzle.visible = false; S3D.dynGroup.add(S3D.muzzle);

    // ---------- fire pool ----------
    for (let i = 0; i < 4; i++) {
      const fg = new THREE.Group();
      const fm = new THREE.MeshBasicMaterial({ color: 0xff8a34, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
      const cones = [];
      for (let k = 0; k < 5; k++) {
        const c = new THREE.Mesh(new THREE.ConeGeometry(1.8, 6.5, 6), fm);
        c.position.set((k - 2) * 1.5, 3, (k % 2) * 1.2 - 0.6); fg.add(c); cones.push(c);
      }
      const fl = new THREE.PointLight(0xff8a3c, 1.0, 90, 2); fl.position.y = 5; fg.add(fl);
      fg.visible = false; fg.userData = { cones, light: fl, mat: fm };
      S3D.dynGroup.add(fg); S3D.fires.push(fg);
    }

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