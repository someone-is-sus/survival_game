/* HOLDFAST — on-foot 3D view: scene build, per-frame sync, camera and lights. */
(function () {
  'use strict';
  const HF = window.HF;
  if (!HF || !HF.Scavenge3D || !window.THREE) return;
  const S3D = HF.Scavenge3D;
  if (!S3D.U) return;
  const T = () => window.THREE;
  const { M, groundTex, asphaltTex, concreteTex, wallTex, woodTex, buildHuman, setFlash, poseHuman, buildContainer, buildTruck, buildTreeInstances, disposeGroup, clamp, lerp } = S3D.U;
  const CAM_FOV = 40, CAM_Y = 268, CAM_Z = 190, CAM_LOOK_Y = 2;
  const FLOOR_TOP = 0.4;

  /* ---------- start / stop ---------- */
  S3D.start = function (d) {
    if (!S3D.init()) return false;
    const THREE = T();
    S3D.d = d;
    disposeGroup(S3D.staticGroup); disposeGroup(S3D.dynGroup);
    S3D.zombies.clear(); S3D.packs = null; S3D.packCount = -1; S3D.containers = []; S3D.fires = []; S3D.tracers = null; S3D.muzzle = null; S3D.searchRing = null; S3D.player = null;
    for (const pl of S3D.warmLights) S3D.scene.remove(pl);
    S3D.warmLights = [];
    S3D.active = true; S3D.camInit = false; S3D.lastT = performance.now();

    const def = d.def, W = HF.CONFIG.WORLD_W, H = HF.CONFIG.WORLD_H;
    // ---------- ground ----------
    const groundMat = M({ map: groundTex(W / 210, H / 210), roughness: 0.96, metalness: 0 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, H), groundMat);
    ground.rotation.x = -Math.PI / 2; ground.position.set(W / 2, 0, H / 2); ground.receiveShadow = true;
    S3D.staticGroup.add(ground);

    // road
    const roadH = H - def.roadY;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(W, roadH), M({ map: asphaltTex(W / 120, roadH / 120, '#2b3130'), roughness: 0.9 }));
    road.rotation.x = -Math.PI / 2; road.position.set(W / 2, 0.06, def.roadY + roadH / 2); road.receiveShadow = true;
    S3D.staticGroup.add(road);
    // road edge + lane dashes
    const lineMat = M({ color: 0xb9b49a, roughness: 0.9 });
    const edge = new THREE.Mesh(new THREE.BoxGeometry(W, 0.1, 3), lineMat); edge.position.set(W / 2, 0.12, def.roadY + 9); S3D.staticGroup.add(edge);
    const dashMat = M({ color: 0xd8b45a, roughness: 0.85 }); dashMat.emissive = new THREE.Color(0x3a2c0c);
    for (let x = 20; x < W; x += 84) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(44, 0.12, 5), dashMat);
      dash.position.set(x + 22, 0.13, def.roadY + 108); dash.receiveShadow = true; S3D.staticGroup.add(dash);
    }
    // parking apron
    const apron = new THREE.Mesh(new THREE.BoxGeometry(364, 0.14, def.roadY - 568), M({ map: asphaltTex(3, 1.2, '#363c3a'), roughness: 0.9 }));
    apron.position.set(935 + 182, 0.1, 576 + (def.roadY - 568) / 2); apron.receiveShadow = true; S3D.staticGroup.add(apron);
    const stopLine = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, def.roadY - 590), M({ color: 0xc6bfa4, roughness: 0.9 }));
    stopLine.position.set(972, 0.2, 582 + (def.roadY - 590) / 2); S3D.staticGroup.add(stopLine);

    // puddles
    const puddleMat = M({ color: 0x4b6066, roughness: 0.08, metalness: 0.55 });
    for (const dc of (def.decor || [])) {
      if (dc.kind !== 'puddle') continue;
      const pd = new THREE.Mesh(new THREE.CircleGeometry(1, 20), puddleMat);
      pd.rotation.x = -Math.PI / 2; pd.scale.set(dc.rx, dc.ry, 1); pd.position.set(dc.x, 0.2, dc.y); pd.receiveShadow = true;
      S3D.staticGroup.add(pd);
    }

    // ---------- shared site materials ----------
    const mats = {
      wood: M({ map: woodTex(1, 1, '#6c5438'), roughness: 0.88 }),
      woodDark: M({ color: 0x3d3022, roughness: 0.9 }),
      metal: M({ map: woodTex(1, 1, '#5c6452'), roughness: 0.6, metalness: 0.35 }),
      dark: M({ color: 0x22221f, roughness: 0.7, metalness: 0.35 }),
      pale: M({ color: 0xcfd3c7, roughness: 0.52, metalness: 0.2 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x1e343a, roughness: 0.12, metalness: 0.5, emissive: 0x16303a, emissiveIntensity: 0.7 }),
      amberGlow: new THREE.MeshStandardMaterial({ color: 0xd8863a, roughness: 0.5, emissive: 0x9a4a12, emissiveIntensity: 0.8 }),
      screen: new THREE.MeshStandardMaterial({ color: 0x7be0b8, roughness: 0.3, emissive: 0x1e8f68, emissiveIntensity: 1.1 }),
      red: M({ color: 0x8f3428, roughness: 0.6, metalness: 0.25 })
    };

    // ---------- floors ----------
    for (const f of (def.floors || [])) {
      const mat = M({ map: concreteTex(f.w / 90, f.h / 90), color: new THREE.Color(f.color || '#8a8778'), roughness: 0.92 });
      const slab = new THREE.Mesh(new THREE.BoxGeometry(f.w, FLOOR_TOP, f.h), mat);
      slab.position.set(f.x + f.w / 2, FLOOR_TOP / 2, f.y + f.h / 2); slab.receiveShadow = true; slab.castShadow = false;
      S3D.staticGroup.add(slab);
      const border = new THREE.Mesh(new THREE.BoxGeometry(f.w + 3, FLOOR_TOP - 0.08, f.h + 3), M({ color: 0x35352c, roughness: 0.95 }));
      border.position.set(f.x + f.w / 2, (FLOOR_TOP - 0.08) / 2, f.y + f.h / 2); border.receiveShadow = true;
      S3D.staticGroup.add(border);
    }
    // door mats
    for (const m of (def.mats || [])) {
      const mat = new THREE.Mesh(new THREE.BoxGeometry(m.w, 0.4, m.h), M({ color: 0x6e5a40, roughness: 0.95 }));
      mat.position.set(m.x + m.w / 2, FLOOR_TOP + 0.12, m.y + m.h / 2); mat.receiveShadow = true; S3D.staticGroup.add(mat);
    }

    // ---------- walls ----------
    const wallMat = M({ map: wallTex(1, 1), roughness: 0.93 });
    const capMat = M({ color: 0x6b6250, roughness: 0.9 });
    const paneMat = new THREE.MeshStandardMaterial({ color: 0x89b0b6, roughness: 0.2, metalness: 0.3, emissive: 0x35545c, emissiveIntensity: 0.9 });
    const WALL_H = 24;
    for (const wl of (def.walls || [])) {
      const geo = new THREE.BoxGeometry(wl.w, WALL_H, wl.h);
      const mat = wallMat.clone(); mat.map = wallTex(Math.max(0.5, (wl.w + wl.h) / 110), 1);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(wl.x + wl.w / 2, WALL_H / 2, wl.y + wl.h / 2);
      m.castShadow = true; m.receiveShadow = true;
      S3D.staticGroup.add(m);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(wl.w + 2.4, 1.6, wl.h + 2.4), capMat);
      cap.position.set(wl.x + wl.w / 2, WALL_H + 0.6, wl.y + wl.h / 2); cap.castShadow = true;
      S3D.staticGroup.add(cap);
    }
    // windows
    for (const wd of (def.windowDots || [])) {
      const horiz = wd.w >= wd.h;
      const g = new THREE.BoxGeometry(horiz ? wd.w : 2.2, 9, horiz ? 2.2 : wd.h);
      const pane = new THREE.Mesh(g, paneMat);
      pane.position.set(wd.x + wd.w / 2, 13.4, wd.y + wd.h / 2);
      S3D.staticGroup.add(pane);
    }
    // gas station canopy: tall pillars with amber top bands (no roof, the camera looks down from above)
    if (def.id === 'gas') {
      const bandMat = M({ color: 0xd9a044, roughness: 0.55, metalness: 0.25 });
      for (const pr of (def.props || [])) {
        if (pr.kind !== 'pillar') continue;
        for (const yy of [20.5, 23.5]) {
          const band = new THREE.Mesh(new THREE.BoxGeometry(20, 1.8, 20), bandMat);
          band.position.set(pr.x + pr.w / 2, yy, pr.y + pr.h / 2); band.castShadow = true;
          S3D.staticGroup.add(band);
        }
      }
    }

    // ---------- props ----------
    const propH = { counter: 11, booth: 10, rack: 18, bench: 6, pillar: 26, pallet: 2.6, sign: 7, air: 9, rug: 0.2, shelves: 14, cross: 1 };
    for (const pr of (def.props || [])) {
      if (pr.kind === 'rug') {
        const rug = new THREE.Mesh(new THREE.BoxGeometry(pr.w, 0.22, pr.h), M({ color: pr.color || '#5a4433', roughness: 0.96 }));
        rug.position.set(pr.x + pr.w / 2, FLOOR_TOP + 0.1, pr.y + pr.h / 2); rug.receiveShadow = true; S3D.staticGroup.add(rug);
      } else if (pr.kind === 'puddle') {
        continue;
      } else if (pr.kind === 'barrel') {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 5.4, 13, 12), M({ color: 0x455342, roughness: 0.65, metalness: 0.35 }));
        bar.position.set(pr.x, 6.6, pr.y); bar.castShadow = true; bar.receiveShadow = true; S3D.staticGroup.add(bar);
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.6, 1, 12), M({ color: 0x2a2f29, roughness: 0.6, metalness: 0.4 }));
        lid.position.set(pr.x, 13.4, pr.y); S3D.staticGroup.add(lid);
      } else if (pr.kind === 'canopyStripe') {
        const st = new THREE.Mesh(new THREE.BoxGeometry(pr.w, 0.6, pr.h), M({ color: 0xd9a044, roughness: 0.7 }));
        st.position.set(pr.x + pr.w / 2, 1.1, pr.y + pr.h / 2); S3D.staticGroup.add(st);
      } else if (pr.kind === 'cross') {
        const cm = new THREE.MeshStandardMaterial({ color: 0x7ec4b0, roughness: 0.5, emissive: 0x1f5a48, emissiveIntensity: 1.0 });
        const a = new THREE.Mesh(new THREE.BoxGeometry(pr.w * 0.34, pr.h, 1.6), cm); a.position.set(pr.x + pr.w / 2, 16, pr.y + pr.h / 2);
        const b = new THREE.Mesh(new THREE.BoxGeometry(pr.w, pr.h * 0.34, 1.6), cm); b.position.copy(a.position);
        S3D.staticGroup.add(a); S3D.staticGroup.add(b);
      } else if (pr.kind === 'sign') {
        const sg = new THREE.Mesh(new THREE.BoxGeometry(pr.w, 6, 1.4), new THREE.MeshStandardMaterial({ color: 0x9a7636, roughness: 0.6, emissive: 0x3a2a10, emissiveIntensity: 0.8 }));
        sg.position.set(pr.x + pr.w / 2, 11, pr.y + pr.h / 2); S3D.staticGroup.add(sg);
      } else {
        const hgt = propH[pr.kind] || 10;
        const mat = pr.kind === 'booth' ? M({ color: 0x6a3c30, roughness: 0.85 }) : (pr.kind === 'pillar' ? M({ color: 0x9a978c, roughness: 0.85 }) : (pr.kind === 'rack' || pr.kind === 'shelves' ? mats.metal : mats.woodDark));
        const m = new THREE.Mesh(new THREE.BoxGeometry(pr.w, hgt, pr.h), mat);
        m.position.set(pr.x + pr.w / 2, FLOOR_TOP + hgt / 2, pr.y + pr.h / 2); m.castShadow = true; m.receiveShadow = true;
        S3D.staticGroup.add(m);
        if (pr.kind === 'rack' || pr.kind === 'counter') {
          const top = new THREE.Mesh(new THREE.BoxGeometry(pr.w + 1, 1, pr.h + 1), mats.wood);
          top.position.set(pr.x + pr.w / 2, FLOOR_TOP + hgt + 0.5, pr.y + pr.h / 2); top.castShadow = true; S3D.staticGroup.add(top);
        }
      }
    }

    // ---------- trees ----------
    buildTreeInstances(d.trees || []);

    // ---------- truck (static, the player's own vehicle) ----------
    if (def.truck) {
      const tr = buildTruck();
      tr.position.set(def.truck.x, 0.1, def.truck.y);
      tr.rotation.y = def.truck.facing < 0 ? 0 : Math.PI;
      S3D.staticGroup.add(tr);
    }

    // ---------- containers ----------
    for (const cn of (def.containers || [])) {
      const loot = HF.State.containerLoot(d.site.id, cn.id);
      const c = buildContainer(cn, loot && loot.length > 0, mats);
      c.group.position.set(cn.x, FLOOR_TOP + 0.02, cn.y);
      S3D.staticGroup.add(c.group);
      S3D.containers.push(c);
    }

    // ---------- player ----------
    const surv = d.surv || {};
    const roleCol = (surv.color && /^#/.test(surv.color)) ? new THREE.Color(surv.color).getHex() : 0x66764f;
    S3D.player = buildHuman({
      skin: 0xc79a77, hair: 0x3a2a1c, jacket: roleCol, pants: 0x3b3d33, boots: 0x2a2118,
      backpack: true, weapon: true, scale: 1
    });
    S3D.player.root.position.set(d.player.x, 0, d.player.y);
    S3D.dynGroup.add(S3D.player.root);

    // ---------- warm site lights ----------
    for (const l of (d.lights || []).slice(0, 3)) {
      const pl = new THREE.PointLight(0xffb468, 0.85, l.r * 1.15, 2);
      pl.position.set(l.x, 17, l.y); pl.userData.base = l.a || 0.16;
      S3D.scene.add(pl); S3D.warmLights.push(pl);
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

    // ---------- muzzle flash ----------
    const mMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    S3D.muzzle = new THREE.Mesh(new THREE.SphereGeometry(3.2, 8, 6), mMat);
    S3D.muzzle.visible = false; S3D.dynGroup.add(S3D.muzzle);

    // ---------- fire pool ----------
    for (let i = 0; i < 4; i++) {
      const fg = new THREE.Group();
      const fm = new THREE.MeshBasicMaterial({ color: 0xff8a34, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
      const cones = [];
      for (let k = 0; k < 5; k++) {
        const c = new THREE.Mesh(new THREE.ConeGeometry(3.2, 11, 6), fm);
        c.position.set((k - 2) * 2.6, 5, (k % 2) * 2 - 1); fg.add(c); cones.push(c);
      }
      const fl = new THREE.PointLight(0xff8a3c, 1.1, 130, 2); fl.position.y = 9; fg.add(fl);
      fg.visible = false; fg.userData = { cones, light: fl, mat: fm };
      S3D.dynGroup.add(fg); S3D.fires.push(fg);
    }

    // show 3D, hide the 2D canvas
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

  /* ---------- per-frame sync ---------- */
  function syncPacks(d) {
    const THREE = T();
    if (S3D.packCount !== d.bags.length) {
      if (S3D.packs) { disposeGroup(S3D.packs); S3D.dynGroup.remove(S3D.packs); }
      S3D.packs = new THREE.Group(); S3D.dynGroup.add(S3D.packs);
      S3D.packCount = d.bags.length;
      for (const b of d.bags) {
        const g = new THREE.Group();
        const packMat = M({ color: 0x74603f, roughness: 0.9 });
        const flapMat = M({ color: 0x947c54, roughness: 0.85 });
        const strapMat = M({ color: 0x2c2418, roughness: 0.9 });
        const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
        add(new THREE.BoxGeometry(13, 15, 8), packMat, 0, 9, 0);
        add(new THREE.BoxGeometry(13.6, 6, 8.6), flapMat, 0, 15.5, 0);
        add(new THREE.BoxGeometry(9, 3.6, 3.2), packMat, 0, 21.5, -0.4);
        add(new THREE.BoxGeometry(1.6, 15, 8.4), strapMat, -4, 9.6, 0);
        add(new THREE.BoxGeometry(1.6, 15, 8.4), strapMat, 4, 9.6, 0);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0xffc160, transparent: true, opacity: 0.85 });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(18, 0.9, 6, 32), ringMat);
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.4; g.add(ring);
        const beamMat = new THREE.MeshBasicMaterial({ color: 0xffc160, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(7, 10, 70, 12, 1, true), beamMat);
        beam.position.y = 36; g.add(beam);
        g.position.set(b.x, 0.2, b.y);
        g.userData = { ring, ringMat, beam, beamMat };
        S3D.packs.add(g);
      }
    }
    if (S3D.packs) {
      for (let i = 0; i < S3D.packs.children.length; i++) {
        const g = S3D.packs.children[i], b = d.bags[i];
        if (!b) { g.visible = false; continue; }
        g.position.set(b.x, 0.2, b.y);
        g.rotation.y = d.t * 0.7 + i;
        const pulse = 0.5 + 0.5 * Math.sin(d.t * 4.2);
        g.userData.ring.scale.setScalar(1 + pulse * 0.14);
        g.userData.ringMat.opacity = 0.55 + pulse * 0.35;
        g.userData.beamMat.opacity = 0.08 + pulse * 0.08;
      }
    }
  }

  function zombieLook(type) {
    const zd = (HF.ZOMBIES && HF.ZOMBIES[type]) || {};
    const shirt = zd.shirt || '#4c4b43', skin = zd.color || '#657064';
    if (type === 'runner') return { skin: 0x8e9a84, hair: 0x1f1a15, jacket: 0x6a2f26, pants: 0x2e2f2a, boots: 0x1a1612, zombie: true, type, scale: 0.94 };
    if (type === 'brute') return { skin: 0x7c8a70, hair: 0x241c14, jacket: 0x3d4a3e, pants: 0x2c2c26, boots: 0x1b1712, zombie: true, type, scale: 1.36, bulky: true };
    return { skin: 0x7e8a74, hair: 0x2a2118, jacket: 0x555244, pants: 0x33322b, boots: 0x1b1814, zombie: true, type: 'walker', scale: 1 };
  }

  S3D.render = function (d) {
    if (!S3D.active || !S3D.renderer || !d || !S3D.ready) return;
    const THREE = T();
    const now = performance.now();
    let dt = (now - S3D.lastT) / 1000; S3D.lastT = now;
    if (!(dt > 0) || dt > 0.1) dt = 0.016;
    const t = d.t || 0, p = d.player;

    // ----- player -----
    if (S3D.player) {
      poseHuman(S3D.player, {
        x: p.x, y: p.y, face: p.face, moving: !!p.moving, phase: p.anim || 0,
        crouch: !!d.crouched, swing: d.swing, t
      });
      setFlash(S3D.player, d.hurtFlash > 0.55);
    }

    // ----- zombies -----
    for (const z of (d.zombies || [])) {
      let h = S3D.zombies.get(z.id);
      if (!h) {
        h = buildHuman(zombieLook(z.type));
        S3D.zombies.set(z.id, h); S3D.dynGroup.add(h.root);
      }
      if (z.dead && z.deadT > 2.4) { h.root.visible = false; continue; }
      h.root.visible = true;
      const spd = z.type === 'runner' ? 10.5 : (z.type === 'brute' ? 5.4 : 6.4);
      const moving = z.state === 'chase' || z.state === 'investigate';
      poseHuman(h, {
        x: z.x, y: z.y, face: z.face,
        moving: moving && z.stun <= 0,
        phase: t * spd + z.id * 1.9,
        dead: z.dead, deadT: z.deadT || 0,
        chase: z.state === 'chase', t
      });
      setFlash(h, z.hitFlash > 0);
    }

    // ----- packs -----
    syncPacks(d);

    // ----- containers: rings + search -----
    for (const c of S3D.containers) {
      const col = c.group.position;
      c.group.position.y = FLOOR_TOP + 0.02;
      const loot = HF.State.containerLoot(d.site.id, c.cn.id);
      const has = !!(loot && loot.length);
      c.ringMat.color.setHex(has ? 0xffb24a : 0x4b544a);
      c.ringMat.opacity = has ? (0.55 + 0.3 * Math.sin(t * 3 + c.cn.x * 0.05)) : 0.3;
    }
    if (S3D.searchRing) {
      const s = d.search;
      if (s && s.cont) {
        const prog = clamp(s.t / s.dur, 0, 1);
        const r = Math.max(s.cont.w, s.cont.h) * 0.62 + 9;
        S3D.searchRing.visible = true;
        S3D.searchRing.position.set(s.cont.x, FLOOR_TOP + 0.5, s.cont.y);
        S3D.searchRing.scale.set(r, r, r);
        S3D.searchRing.material.opacity = 0.5 + 0.45 * Math.sin(t * 9);
      } else S3D.searchRing.visible = false;
    }

    // ----- fires -----
    for (let i = 0; i < S3D.fires.length; i++) {
      const fg = S3D.fires[i], f = d.fires[i];
      if (!f) { fg.visible = false; continue; }
      fg.visible = true;
      fg.position.set(f.x, 0.3, f.y);
      const u = fg.userData, life = clamp(f.ttl / 1.2, 0.15, 1);
      fg.scale.setScalar(f.r / 46);
      for (let k = 0; k < u.cones.length; k++) {
        const c = u.cones[k];
        const ph = t * 9 + k * 1.7 + (f.seed || 0);
        c.scale.set(0.8 + 0.3 * Math.sin(ph * 0.8), life * (0.75 + 0.5 * Math.abs(Math.sin(ph))), 0.8 + 0.3 * Math.cos(ph * 0.7));
        c.position.y = 4.5 * c.scale.y;
        c.rotation.y = ph * 0.4;
      }
      u.mat.opacity = 0.55 + 0.3 * Math.sin(t * 13 + i);
      u.light.intensity = (0.8 + 0.35 * Math.sin(t * 11 + i)) * life;
    }

    // ----- tracers & muzzle -----
    if (S3D.tracers) {
      const pos = S3D.tracers.geometry.attributes.position;
      const trs = (d.tracers || []).slice(0, 16);
      for (let i = 0; i < trs.length; i++) {
        const tr = trs[i];
        pos.setXYZ(i * 2, tr.x1, 22, tr.y1);
        pos.setXYZ(i * 2 + 1, tr.x2, 22, tr.y2);
      }
      pos.needsUpdate = true;
      S3D.tracers.geometry.setDrawRange(0, trs.length * 2);
    }
    if (S3D.muzzle) {
      if (d.muzzle > 0 && d.weaponMode === 'rifle') {
        S3D.muzzle.visible = true;
        const a = p.face;
        S3D.muzzle.position.set(p.x + Math.cos(a) * 26, 24, p.y + Math.sin(a) * 26);
        S3D.muzzle.scale.setScalar(0.8 + d.muzzle * 2.2);
        S3D.muzzle.material.opacity = clamp(d.muzzle * 3, 0, 0.9);
      } else S3D.muzzle.visible = false;
    }

    // ----- camera follow (fixed yaw) -----
    if (!S3D.camInit) { S3D.camX = p.x; S3D.camZ = p.y; S3D.camInit = true; }
    const k = 1 - Math.exp(-6.5 * dt);
    S3D.camX += (p.x - S3D.camX) * k;
    S3D.camZ += (p.y - S3D.camZ) * k;
    const shake = (d.shake || 0) * 5;
    S3D.camera.position.set(S3D.camX + (Math.random() - 0.5) * shake, CAM_Y + (Math.random() - 0.5) * shake, S3D.camZ + CAM_Z + (Math.random() - 0.5) * shake);
    S3D.camera.lookAt(S3D.camX, CAM_LOOK_Y, S3D.camZ);

    // ----- lighting by time of day -----
    const night = clamp(HF.State.nightFactor ? HF.State.nightFactor() : 0, 0, 1);
    S3D.sun.intensity = lerp(1.6, 0.45, night);
    S3D.hemi.intensity = lerp(0.78, 0.3, night);
    S3D.fill.intensity = lerp(0.28, 0.12, night);
    S3D.sun.position.set(p.x - 120, 250, p.y + 100);
    S3D.sun.target.position.set(p.x, 0, p.y);
    S3D.sun.target.updateMatrixWorld();
    const dayCol = S3D._dayCol || (S3D._dayCol = new THREE.Color(0x253330));
    const nightCol = S3D._nightCol || (S3D._nightCol = new THREE.Color(0x0a1116));
    S3D.scene.background.copy(dayCol).lerp(nightCol, night);
    S3D.scene.fog.color.copy(S3D.scene.background);
    S3D.scene.fog.near = lerp(280, 210, night);
    S3D.scene.fog.far = lerp(700, 560, night);
    for (const pl of S3D.warmLights) pl.intensity = lerp(0.55, 1.15, night);

    S3D.renderer.render(S3D.scene, S3D.camera);
  };

  // Auto-init on load (renderer is only created when a run starts).
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', S3D.init);
  else S3D.init();
})();
