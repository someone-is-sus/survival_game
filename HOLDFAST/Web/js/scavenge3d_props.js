/* HOLDFAST — on-foot 3D props: pine forest, ground cover, utility poles, pickup truck, loot containers. */
(function () {
  'use strict';
  const HF = window.HF;
  const S3D = HF && HF.Scavenge3D;
  if (!S3D || !S3D.U) return;
  const T = () => window.THREE;
  const U = S3D.U, M = U.M;
  const B = (S3D.B = {});

  /* ---------- pine forest: near trees from the sim + far tree line for the horizon ---------- */
  B.buildForest = function (trees, group, W, H) {
    const THREE = T();
    const all = trees.slice();
    let seed = 9917;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const addTree = (x, y, s) => all.push({ x, y, size: s, rot: rnd() * 6.28, shade: Math.floor(rnd() * 4) });
    for (let x = -170; x < W + 170; x += 26 + rnd() * 15) addTree(x + rnd() * 16, -170 + rnd() * 165, 54 + rnd() * 34);
    for (let x = -170; x < W + 170; x += 32 + rnd() * 22) addTree(x + rnd() * 14, -16 + rnd() * 24, 46 + rnd() * 26);
    for (let y = 16; y < H - 10; y += 30 + rnd() * 20) {
      addTree(-150 + rnd() * 130, y, 50 + rnd() * 28);
      addTree(W + 20 + rnd() * 130, y, 50 + rnd() * 28);
    }
    const n = all.length;
    const trunkGeo = new THREE.CylinderGeometry(0.04, 0.075, 1, 6);
    const coneGeo = new THREE.ConeGeometry(1, 1, 8);
    const trunkMat = U.pbrMat('bark', 1, 2, { color: 0xc9c2b2 });
    const leafMat = M({ color: 0xffffff, roughness: 0.92 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, n);
    const layers = [];
    for (let L = 0; L < 5; L++) layers.push(new THREE.InstancedMesh(coneGeo, leafMat, n));
    const dummy = new THREE.Object3D(), col = new THREE.Color();
    const tones = [0x22382e, 0x2a4537, 0x1c3028, 0x314c3b, 0x264034];
    for (let i = 0; i < n; i++) {
      const t = all[i], s = t.size, Ht = s * 1.9;
      dummy.position.set(t.x, Ht * 0.2, t.y); dummy.rotation.set(0, t.rot, 0); dummy.scale.set(s, Ht * 0.42, s);
      dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
      for (let L = 0; L < 5; L++) {
        const k = L / 4;
        const rad = s * (0.42 - 0.1 * L) * (1 - k * 0.1);
        dummy.position.set(t.x, Ht * (0.30 + 0.165 * L), t.y);
        dummy.rotation.set(0, t.rot + L * 0.7, 0);
        dummy.scale.set(rad, Ht * 0.40 * (1 - k * 0.24), rad);
        dummy.updateMatrix(); layers[L].setMatrixAt(i, dummy.matrix);
        col.setHex(tones[(t.shade + L) % tones.length]); layers[L].setColorAt(i, col);
      }
    }
    const list = [trunks].concat(layers);
    for (const im of list) {
      im.castShadow = true; im.receiveShadow = false; im.frustumCulled = false;
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      group.add(im);
    }
  };

  /* ---------- grass tufts (two crossed cards per tuft) ---------- */
  B.buildGrass = function (pts, group) {
    const THREE = T();
    if (!pts.length) return;
    const geo = new THREE.PlaneGeometry(8.6, 6.2);
    geo.translate(0, 3.1, 0);
    const mat = new THREE.MeshStandardMaterial({ map: U.grassTex(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.95 });
    const mesh = new THREE.InstancedMesh(geo, mat, pts.length * 2);
    const dummy = new THREE.Object3D(), col = new THREE.Color();
    const tones = [0x9fb27e, 0x8aa06e, 0xb2b98a, 0x7d9468, 0xa8a778];
    let i = 0;
    for (const p of pts) {
      for (let k = 0; k < 2; k++) {
        dummy.position.set(p.x, 0.04, p.y);
        dummy.rotation.set(0, p.r + k * 1.5708, 0);
        const sc = p.s * 1.25; dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
        col.setHex(tones[Math.floor(p.c * tones.length) % tones.length]); mesh.setColorAt(i, col);
        i++;
      }
    }
    mesh.receiveShadow = true; mesh.frustumCulled = false;
    mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
  };

  B.buildRocks = function (pts, group) {
    const THREE = T();
    if (!pts.length) return;
    const geo = new THREE.DodecahedronGeometry(1, 0);
    const mat = M({ color: 0xffffff, roughness: 0.95 });
    const mesh = new THREE.InstancedMesh(geo, mat, pts.length);
    const dummy = new THREE.Object3D(), col = new THREE.Color();
    const tones = [0x474d47, 0x3f453f, 0x51564e, 0x444a44];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      dummy.position.set(p.x, p.s * 0.28, p.y);
      dummy.rotation.set(p.r, p.r * 1.7, p.r * 0.6);
      dummy.scale.set(p.s * (0.8 + p.c * 0.5), p.s * 0.55, p.s * (0.7 + p.c * 0.4));
      dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      col.setHex(tones[i % tones.length]); mesh.setColorAt(i, col);
    }
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
  };

  /* ---------- utility poles + sagging wires along the road ---------- */
  B.buildPoles = function (def, W, group) {
    const THREE = T();
    const wood = U.pbrMat('wood', 1, 3, { color: 0x7d6c55 });
    const arm = M({ color: 0x2f261d, roughness: 0.95 });
    const insM = M({ color: 0x99a598, roughness: 0.4, metalness: 0.3 });
    const xs = [];
    for (let x = 70; x < W + 60; x += 250) xs.push(x);
    const z = 108;
    for (const x of xs) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.7, 90, 7), wood);
      pole.position.set(x, 45, z); pole.castShadow = true; group.add(pole);
      const a1 = new THREE.Mesh(new THREE.BoxGeometry(24, 2, 2.4), arm); a1.position.set(x, 82, z); a1.castShadow = true; group.add(a1);
      const a2 = new THREE.Mesh(new THREE.BoxGeometry(15, 1.8, 2), arm); a2.position.set(x, 74, z); group.add(a2);
      for (const ox of [-10, 0, 10]) {
        const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 2.8, 6), insM);
        ins.position.set(x + ox, 83.8, z); group.add(ins);
      }
    }
    const pts = [];
    for (let i = 0; i < xs.length - 1; i++) {
      for (const ox of [-10, 0, 10]) {
        const x1 = xs[i] + ox, x2 = xs[i + 1] + ox, y = 84.8, sag = 12, N = 8;
        const prev = new THREE.Vector3();
        for (let k = 0; k <= N; k++) {
          const t = k / N;
          const v = new THREE.Vector3(x1 + (x2 - x1) * t, y - sag * 4 * t * (1 - t), z);
          if (k > 0) pts.push(prev.x, prev.y, prev.z, v.x, v.y, v.z);
          prev.copy(v);
        }
      }
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    group.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x1b211f, transparent: true, opacity: 0.7 })));
  };

  /* ---------- pickup truck (nose toward -X) ---------- */
  B.buildTruck = function () {
    const THREE = T();
    const g = new THREE.Group();
    const paint = M({ map: U.paintTex('#5f7a6c', 'rgba(126,64,30,.95)'), roughness: 0.5, metalness: 0.35 });
    const paintDark = M({ color: 0x3c4c42, roughness: 0.6, metalness: 0.3 });
    const steel = M({ color: 0x9a9e96, roughness: 0.35, metalness: 0.8 });
    const darkM = M({ color: 0x1c1f1c, roughness: 0.8, metalness: 0.2 });
    const tire = M({ color: 0x131413, roughness: 0.96 });
    const hub = M({ color: 0x7f857d, roughness: 0.45, metalness: 0.65 });
    const glass = M({ color: 0x16262b, roughness: 0.1, metalness: 0.6 });
    const lightMat = new THREE.MeshStandardMaterial({ color: 0xfff2cc, emissive: 0xffd98a, emissiveIntensity: 1.2, roughness: 0.3 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0x5a0d0d, emissive: 0xd42a1e, emissiveIntensity: 0.8, roughness: 0.4 });
    const add = (geo, mat, x, y, z, rx, ry, rz) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
      if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz;
      m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
    };
    add(new THREE.BoxGeometry(92, 5, 24), paintDark, 0, 13.5, 0);
    add(new THREE.BoxGeometry(30, 8, 23), paint, -31, 19.5, 0);
    add(new THREE.BoxGeometry(26, 2.6, 21), paint, -32, 24.2, 0);
    add(new THREE.BoxGeometry(17, 5.4, 5), paintDark, -31, 13.6, -13);
    add(new THREE.BoxGeometry(17, 5.4, 5), paintDark, -31, 13.6, 13);
    add(new THREE.BoxGeometry(2.4, 9.6, 19), darkM, -46.2, 20.5, 0);
    for (let k = 0; k < 3; k++) add(new THREE.BoxGeometry(1.2, 0.9, 18), steel, -47.4, 17 + k * 3.2, 0);
    for (const z of [-8.6, 8.6]) add(new THREE.CylinderGeometry(2.9, 2.9, 2.2, 12), lightMat, -46.6, 21.6, z, 0, 0, Math.PI / 2);
    add(new THREE.BoxGeometry(27, 15, 25), paint, -11, 23.2, 0);
    add(new THREE.BoxGeometry(20, 3.2, 24), paint, -13, 32.4, 0);
    add(new THREE.BoxGeometry(3, 13.6, 23.4), glass, -24.4, 27.2, 0, 0, 0, 0.34);
    add(new THREE.BoxGeometry(11, 8.6, 25.7), glass, -11.5, 27.6, 0);
    add(new THREE.BoxGeometry(1.2, 12, 25.5), darkM, -15.5, 23.4, 0);
    for (const z of [-13.1, 13.1]) add(new THREE.BoxGeometry(2, 1.2, 1.2), steel, -23.6, 23.2, z);
    for (const z of [-14.6, 14.6]) add(new THREE.BoxGeometry(1.8, 4.2, 2.4), darkM, -22.8, 26.6, z);
    add(new THREE.BoxGeometry(42, 2.2, 25), paintDark, 27, 16.6, 0);
    add(new THREE.BoxGeometry(43, 10, 2.6), paint, 27, 22.6, -12.2);
    add(new THREE.BoxGeometry(43, 10, 2.6), paint, 27, 22.6, 12.2);
    add(new THREE.BoxGeometry(2.6, 10, 24), paint, 5.6, 22.6, 0);
    add(new THREE.BoxGeometry(2.6, 10, 24), paint, 48, 22.6, 0);
    add(new THREE.BoxGeometry(2, 1.6, 22), steel, 49.4, 22.4, 0);
    add(new THREE.BoxGeometry(13, 6.4, 12), M({ color: 0x6c5a3c, roughness: 0.9 }), 32, 21.2, -4);
    add(new THREE.BoxGeometry(9, 8, 10), M({ color: 0x6f3a28, roughness: 0.7, metalness: 0.3 }), 18, 22, 4);
    add(new THREE.BoxGeometry(19, 5.4, 5), paintDark, 31, 13.6, -13);
    add(new THREE.BoxGeometry(19, 5.4, 5), paintDark, 31, 13.6, 13);
    add(new THREE.BoxGeometry(4, 5.4, 26), steel, -47.6, 13, 0);
    add(new THREE.BoxGeometry(4, 5.4, 26), steel, 50.2, 13, 0);
    for (const z of [-9, 9]) add(new THREE.BoxGeometry(1.6, 4, 5), tailMat, 50.2, 19.8, z);
    const wheelGeo = new THREE.CylinderGeometry(8.4, 8.4, 6, 18);
    const hubGeo = new THREE.CylinderGeometry(4.2, 4.2, 6.6, 12);
    for (const x of [-31, 31]) for (const z of [-12.8, 12.8]) {
      add(wheelGeo, tire, x, 8.4, z, Math.PI / 2, 0, 0);
      add(hubGeo, hub, x, 8.4, z, Math.PI / 2, 0, 0);
    }
    add(new THREE.CylinderGeometry(1, 1, 27, 6), steel, 7.5, 30, 0, Math.PI / 2, 0, 0);
    for (const z of [-12, 12]) add(new THREE.CylinderGeometry(0.9, 0.9, 8, 6), steel, 7.5, 26, z);
    g.scale.setScalar(0.72);
    return g;
  };

  /* ---------- loot containers ---------- */
  B.buildContainer = function (cn, hasLoot, mats) {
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
    const rad = Math.max(w, h) * 0.62 + 4.5;
    const ringMat = new THREE.MeshBasicMaterial({ color: hasLoot ? 0xffb24a : 0x4b544a, transparent: true, opacity: hasLoot ? 0.85 : 0.35 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.55, 6, 30), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.35; g.add(ring);
    return { group: g, ring, ringMat, cn };
  };
})();