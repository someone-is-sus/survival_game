/* HOLDFAST — on-foot 3D view: per-frame sync, camera, atmosphere. */
(function () {
  'use strict';
  const HF = window.HF;
  if (!HF || !HF.Scavenge3D || !window.THREE) return;
  const S3D = HF.Scavenge3D;
  if (!S3D.U || !S3D.B) return;
  const T = () => window.THREE;
  const U = S3D.U, B = S3D.B;
  const { M, clamp, lerp, buildHuman, setFlash, poseHuman, disposeGroup } = U;
  const CAM_DIST = U.CAM_DIST, CAM_H = U.CAM_H, CAM_LOOK_H = U.CAM_LOOK_H, CAM_LOOK_AHEAD = U.CAM_LOOK_AHEAD, HERO_SCALE = U.HERO_SCALE;
  const FLOOR_TOP = 0.4, WALL_H = 26;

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
        add(new THREE.BoxGeometry(9, 10.5, 5.6), packMat, 0, 6.2, 0);
        add(new THREE.BoxGeometry(9.4, 4.2, 6), flapMat, 0, 10.8, 0);
        add(new THREE.BoxGeometry(6.4, 2.6, 2.4), packMat, 0, 14.8, -0.3);
        add(new THREE.BoxGeometry(1.2, 10.5, 5.9), strapMat, -2.8, 6.5, 0);
        add(new THREE.BoxGeometry(1.2, 10.5, 5.9), strapMat, 2.8, 6.5, 0);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0xffc160, transparent: true, opacity: 0.85 });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(13, 0.6, 6, 32), ringMat);
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.3; g.add(ring);
        const beamMat = new THREE.MeshBasicMaterial({ color: 0xffc160, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(4, 6.5, 60, 12, 1, true), beamMat);
        beam.position.y = 31; g.add(beam);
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
    if (type === 'runner') return { skin: 0x7c8876, hair: 0x1f1a15, jacket: 0x5c3028, pants: 0x2c2d28, boots: 0x1a1612, zombie: true, type, scale: HERO_SCALE * 0.94 };
    if (type === 'brute') return { skin: 0x6c7866, hair: 0x241c14, jacket: 0x36413a, pants: 0x2a2a24, boots: 0x1b1712, zombie: true, type: 'brute', scale: HERO_SCALE * 1.34, bulky: true };
    return { skin: 0x727d6d, hair: 0x2a2118, jacket: 0x4a4a40, pants: 0x2f2f29, boots: 0x1b1814, zombie: true, type: 'walker', scale: HERO_SCALE };
  }

  /* ---------- impact bursts ---------- */
  S3D.burst = function (x, w, kind) {
    if (!S3D.burstList) S3D.burstList = [];
    const bl = S3D.burstList;
    const n = kind === 'fire' ? 0 : (kind === 'melee' ? 14 : 9);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, sp = 14 + Math.random() * (kind === 'melee' ? 78 : 44);
      const melee = kind === 'melee';
      bl.push({
        x, y: 12 + Math.random() * 7, z: w,
        vx: Math.cos(a) * sp, vy: 24 + Math.random() * 58, vz: Math.sin(a) * sp,
        ttl: 0.3 + Math.random() * 0.28, max: 0.58,
        c: melee ? (Math.random() < 0.32 ? 0xffd28a : 0x8a1f18) : 0xb82a1e
      });
    }
    if (bl.length > 48) bl.splice(0, bl.length - 48);
  };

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
        crouch: !!d.crouched, swing: d.swing, shove: d.shock, t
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
        chase: z.state === 'chase', stun: z.stun || 0, t
      });
      setFlash(h, z.hitFlash > 0);
    }

    // ----- packs -----
    syncPacks(d);

    // ----- containers: rings -----
    for (const c of S3D.containers) {
      const loot = HF.State.containerLoot(d.site.id, c.cn.id);
      const has = !!(loot && loot.length);
      c.ringMat.color.setHex(has ? 0xffb24a : 0x4b544a);
      c.ringMat.opacity = has ? (0.5 + 0.28 * Math.sin(t * 3 + c.cn.x * 0.05)) : 0.28;
    }
    if (S3D.searchRing) {
      const s = d.search;
      if (s && s.cont) {
        const r = Math.max(s.cont.w, s.cont.h) * 0.62 + 8;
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
        c.position.y = 3.2 * c.scale.y;
        c.rotation.y = ph * 0.4;
      }
      u.mat.opacity = 0.55 + 0.3 * Math.sin(t * 13 + i);
      u.light.intensity = (0.8 + 0.35 * Math.sin(t * 11 + i)) * life;
    }

    // ----- impact bursts -----
    if (S3D.bursts) {
      const bl = S3D.burstList || (S3D.burstList = []);
      const geo = S3D.bursts.geometry, pos = geo.attributes.position, col = geo.attributes.color;
      for (let i = bl.length - 1; i >= 0; i--) {
        const b = bl[i]; b.ttl -= dt;
        if (b.ttl <= 0) { bl.splice(i, 1); continue; }
        b.vy -= 280 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        if (b.y < 1) { b.y = 1; b.vy *= -0.25; b.vx *= 0.55; b.vz *= 0.55; }
      }
      const c = S3D._burstC || (S3D._burstC = new THREE.Color());
      let n = 0;
      for (const b of bl) {
        if (n >= 48) break;
        pos.setXYZ(n, b.x, b.y, b.z);
        const k = Math.max(0, b.ttl / b.max);
        c.setHex(b.c); col.setXYZ(n, c.r * k, c.g * k, c.b * k);
        n++;
      }
      pos.needsUpdate = true; col.needsUpdate = true;
      geo.setDrawRange(0, n);
    }

    // ----- tracers & muzzle -----
    if (S3D.tracers) {
      const pos = S3D.tracers.geometry.attributes.position;
      const trs = (d.tracers || []).slice(0, 16);
      for (let i = 0; i < trs.length; i++) {
        const tr = trs[i];
        pos.setXYZ(i * 2, tr.x1, 14, tr.y1);
        pos.setXYZ(i * 2 + 1, tr.x2, 14, tr.y2);
      }
      pos.needsUpdate = true;
      S3D.tracers.geometry.setDrawRange(0, trs.length * 2);
    }
    if (S3D.muzzle) {
      if (d.muzzle > 0 && d.weaponMode === 'rifle') {
        S3D.muzzle.visible = true;
        const a = p.face;
        S3D.muzzle.position.set(p.x + Math.cos(a) * 16, 14, p.y + Math.sin(a) * 16);
        S3D.muzzle.scale.setScalar(0.8 + d.muzzle * 2.2);
        S3D.muzzle.material.opacity = clamp(d.muzzle * 3, 0, 0.9);
      } else S3D.muzzle.visible = false;
    }

    // ----- wall cutaway: lower walls that sit between the camera and the hero -----
    for (const w of S3D.wallSegs) {
      const cut = (w.y > p.y - 8 && w.y < p.y + 64 && w.x < p.x + 42 && w.x + w.w > p.x - 42);
      w.k += ((cut ? 0.1 : 1) - w.k) * Math.min(1, dt * 9);
      w.m.scale.y = w.k; w.m.position.y = WALL_H * w.k / 2;
      w.base.visible = w.k > 0.55; w.cap.visible = w.k > 0.55;
      const wv = w.k > 0.5;
      for (const g of w.wins) g.visible = wv;
    }

    // ----- camera follow (fixed heading, behind the hero) -----
    if (!S3D.camInit) { S3D.camX = p.x; S3D.camZ = p.y; S3D.camInit = true; }
    const k = 1 - Math.exp(-6.0 * dt);
    S3D.camX += (p.x - S3D.camX) * k;
    S3D.camZ += (p.y - S3D.camZ) * k;
    const shake = (d.shake || 0) * 3.2;
    S3D.camera.position.set(S3D.camX + (Math.random() - 0.5) * shake, CAM_H + (Math.random() - 0.5) * shake, S3D.camZ + CAM_DIST + (Math.random() - 0.5) * shake);
    S3D.camera.lookAt(S3D.camX, CAM_LOOK_H, S3D.camZ - CAM_LOOK_AHEAD);

    // ----- atmosphere by time of day -----
    const night = clamp(HF.State.nightFactor ? HF.State.nightFactor() : 0, 0, 1);
    S3D.sun.intensity = lerp(1.0, 0.26, night);
    S3D.hemi.intensity = lerp(1.12, 0.62, night);
    S3D.fill.intensity = lerp(0.3, 0.16, night);
    S3D.sun.position.set(p.x - 130, 210, p.y + 90);
    S3D.sun.target.position.set(p.x, 0, p.y);
    S3D.sun.target.updateMatrixWorld();
    const fog = S3D.scene.fog;
    fog.color.copy(S3D._fogD || (S3D._fogD = new THREE.Color(0xaab6b0))).lerp(S3D._fogN || (S3D._fogN = new THREE.Color(0x121b22)), night);
    fog.density = lerp(0.0024, 0.0038, night);
    S3D.scene.background.copy(fog.color);
    S3D.hemi.color.copy(S3D._hemiD || (S3D._hemiD = new THREE.Color(0xccd8da))).lerp(S3D._hemiN || (S3D._hemiN = new THREE.Color(0x33495e)), night);
    S3D.sun.color.copy(S3D._sunD || (S3D._sunD = new THREE.Color(0xe4ecee))).lerp(S3D._sunN || (S3D._sunN = new THREE.Color(0x7f95b8)), night);
    S3D.renderer.toneMappingExposure = lerp(1.12, 1.12, night);
    if (S3D.heroLight) {
      S3D.heroLight.position.set(p.x, 30, p.y + 14);
      S3D.heroLight.intensity = night * 1.1;
    }
    if (S3D.sky) {
      S3D.sky.position.set(S3D.camX, -60, S3D.camZ);
      S3D.sky.material.color.setRGB(lerp(1, 0.14, night), lerp(1, 0.18, night), lerp(1, 0.25, night));
    }
    for (const pm of S3D.panes) pm.emissiveIntensity = lerp(0.3, 1.9, night);
    for (const pl of S3D.warmLights) pl.intensity = lerp(0.45, 1.35, night);
    const mistOp = lerp(1, 0.35, night);
    const mistD = S3D._mistD || (S3D._mistD = new THREE.Color(0xdde6e2)), mistN = S3D._mistN || (S3D._mistN = new THREE.Color(0x1c2830));
    for (const sp of S3D.mist) {
      const u = sp.userData;
      const mx = (((u.ox + t * u.sp) % 1240) + 1240) % 1240 - 620;
      sp.position.set(S3D.camX + mx, u.y, S3D.camZ + u.oz);
      sp.material.opacity = u.base * mistOp * (0.75 + 0.25 * Math.sin(t * 0.35 + u.ph));
      sp.material.color.copy(mistD).lerp(mistN, night);
    }

    S3D.renderer.render(S3D.scene, S3D.camera);
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', S3D.init);
  else S3D.init();
})();