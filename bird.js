// 水晶小藍鳥：模型。只依賴傳入的 THREE，網頁遊戲與 GLB 匯出共用。

// 把許多小零件（含頂點顏色）合併成一個幾何體，減少繪製次數
function Baker(THREE) {
  const parts = [];
  return {
    // color: 色碼，或 (局部座標, 轉換後座標) => THREE.Color
    add(geo, matrix, color) { parts.push({ geo, matrix, color }); return this; },
    build() {
      const pos = [], nor = [], col = [], idx = [];
      const p = new THREE.Vector3(), q = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
      for (const { geo, matrix, color } of parts) {
        const base = pos.length / 3, P = geo.attributes.position, N = geo.attributes.normal;
        nm.getNormalMatrix(matrix);
        const flat = typeof color === "function" ? null : lin(THREE, color);
        for (let i = 0; i < P.count; i++) {
          p.fromBufferAttribute(P, i); q.copy(p).applyMatrix4(matrix);
          n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
          const c = flat || color(p, q);
          pos.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b);
        }
        if (geo.index) for (let i = 0; i < geo.index.count; i++) idx.push(base + geo.index.getX(i));
        else for (let i = 0; i < P.count; i++) idx.push(base + i);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      return g;
    }
  };
}
function lin(THREE, hex) { return new THREE.Color(hex).convertSRGBToLinear(); }
function trs(THREE, pos, scale, rot) {
  return new THREE.Matrix4().compose(new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0]))), new THREE.Vector3(...(scale || [1, 1, 1])));
}

const BIRD_SKINS = [
  { id: "jade", name: "翡翠藍", cost: 0, head: 0x1fa9ae, headLight: 0x5fd8d3, body: 0x168f9b, cover: 0x1a9c9c, wing: 0x1c6fc0, tip: 0x1c3f9e, white: 0xf6fbff, shade: 0xb9d9ee, brow: 0x1c5f96, gem: 0x35cdea },
  { id: "sakura", name: "櫻花粉", cost: 150, head: 0xef8fb0, headLight: 0xffd0dc, body: 0xe0759c, cover: 0xf09ab8, wing: 0xc4568f, tip: 0x7d3a86, white: 0xfffafa, shade: 0xf5cfdc, brow: 0x9c3f74, gem: 0xff86c0 },
  { id: "sunset", name: "夕陽橘", cost: 400, head: 0xf08a3c, headLight: 0xffcf7a, body: 0xdb6a34, cover: 0xf0a040, wing: 0xc8412f, tip: 0x7c2440, white: 0xfffaf0, shade: 0xf6d9b6, brow: 0x96321f, gem: 0xffc23d },
  { id: "night", name: "星夜紫", cost: 800, head: 0x6a5fd0, headLight: 0xb9b4ff, body: 0x4b45a8, cover: 0x5e63cf, wing: 0x31388f, tip: 0x191d55, white: 0xf1f0ff, shade: 0xbfc0ee, brow: 0x2a2a78, gem: 0xa98bff }
];

// makeMat(kind, {color}) 可換材質；kind: feather | gloss | gem
function buildBird(THREE, skin, makeMat) {
  skin = skin || BIRD_SKINS[0];
  makeMat = makeMat || ((kind, o) => kind === "gem"
    ? new THREE.MeshStandardMaterial({ color: lin(THREE, o.color), emissive: lin(THREE, o.color), emissiveIntensity: 0.45, roughness: 0.1, flatShading: true })
    : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: kind === "gloss" ? 0.2 : 0.75 }));
  const L = h => lin(THREE, h), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const C = {}; for (const k in skin) if (typeof skin[k] === "number") C[k] = L(skin[k]);
  const mix = (a, b, t) => a.clone().lerp(b, Math.max(0, Math.min(1, t)));
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;

  // 單根羽毛：根部在原點，尖端在 -Y，寬、長、厚皆為 1
  const feather = new THREE.SphereGeometry(1, 8, 7);
  { const P = feather.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i), k = y < 0 ? Math.pow(1 + y, 0.75) / Math.max(0.02, Math.sqrt(1 - y * y)) : 1;
      P.setXYZ(i, P.getX(i) * 0.5 * k, (y - 1) / 2, P.getZ(i) * 0.5 * k);
    }
    feather.computeVertexNormals(); }
  // 將羽毛貼到表面：n 法線、dir 羽尖方向、tilt 往外翹
  function lay(bk, at, n, dir, w, len, thick, tilt, c0, c1) {
    const t = dir.clone().addScaledVector(n, -dir.dot(n)).normalize();
    const y = t.multiplyScalar(-Math.cos(tilt)).addScaledVector(n, -Math.sin(tilt)).normalize();
    const x = V(0, 0, 0).crossVectors(y, n).normalize(), z = V(0, 0, 0).crossVectors(x, y);
    const m = new THREE.Matrix4().makeBasis(x, y, z).scale(V(w, len, thick)).setPosition(at);
    bk.add(feather, m, p => mix(c0, c1, Math.pow(-p.y, 1.6)));
  }
  const root = new THREE.Group(); root.name = "CrystalBird";
  const group = (name, parent, x, y, z) => { const g = new THREE.Group(); g.name = name; g.position.set(x, y, z); parent.add(g); return g; };
  function mesh(parent, name, bk, kind) { const m = new THREE.Mesh(bk.build(), makeMat(kind || "feather", {})); m.name = name; parent.add(m); return m; }

  // ---- 身體 ----
  const body = group("Body", root, 0, 0, 0), bb = Baker(THREE);
  const bc = V(0, 0.95, 0), br = V(0.86, 0.95, 0.8);
  const belly = (x, y, z) => Math.abs(Math.atan2(x, z)) < 1.02 + (0.5 - y) * 0.22;
  bb.add(new THREE.SphereGeometry(1, 40, 28), trs(THREE, [0, 0.95, 0], [br.x, br.y, br.z]), (p, q) => belly(p.x, q.y - 0.4, p.z) ? C.white : C.body);
  for (let r = 0; r < 9; r++) {
    const phi = 0.75 + r * 0.235, count = Math.round(2 * Math.PI * Math.sin(phi) * 0.86 / 0.21);
    for (let i = 0; i < count; i++) {
      const a = (i + (r % 2) / 2) / count * Math.PI * 2 + (rnd() - 0.5) * 0.08;
      const u = V(Math.sin(phi) * Math.sin(a), Math.cos(phi), Math.sin(phi) * Math.cos(a));
      const at = u.clone().multiply(br).add(bc), n = u.clone().divide(br).normalize(), w = belly(u.x, at.y - 0.4, u.z);
      lay(bb, at.addScaledVector(n, -0.015), n, V(0, -1, w ? 0 : -0.35), 0.27, 0.33 + rnd() * 0.08, 0.09, w ? 0.13 : 0.17,
        w ? C.white : mix(C.body, C.cover, rnd()), w ? mix(C.white, C.shade, 0.35 + rnd() * 0.4) : mix(C.cover, C.wing, rnd() * 0.5));
    }
  }
  // 尾羽
  for (let i = -2; i <= 2; i++) lay(bb, V(i * 0.1, 0.62, -0.68), V(i * 0.12, 1, -0.2).normalize(), V(i * 0.22, -0.55, -1), 0.24, 0.85 - Math.abs(i) * 0.08, 0.09, 0, C.wing, C.tip);
  mesh(body, "BodyFeathers", bb);

  // ---- 水晶 ----
  const crystal = group("Crystal", body, 0, 0.98, 0.97);
  const gem = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.2, 6), makeMat("gem", { color: skin.gem }));
  { const g = new THREE.OctahedronGeometry(0.19, 0); g.scale(0.72, 1.35, 0.5); gem.geometry = g; }
  gem.name = "Gem"; crystal.add(gem);
  const cord = Baker(THREE);
  cord.add(new THREE.SphereGeometry(0.035, 10, 8), trs(THREE, [0, 0.27, 0]), 0xd9f5fb);
  mesh(crystal, "Bail", cord, "gloss");

  // ---- 頭 ----
  const head = group("Head", root, 0, 1.9, 0.06), hb = Baker(THREE);
  const hr = V(0.94, 0.84, 0.85), beakDir = V(0, -0.2, 1).normalize();
  const isWhite = u => u.y < -0.2 - Math.abs(u.x) * 0.12 && u.z > 0.02;
  hb.add(new THREE.SphereGeometry(1, 72, 48), trs(THREE, [0, 0, 0], [hr.x, hr.y, hr.z]), p => isWhite(p) ? C.white : mix(C.head, C.headLight, p.z > 0 ? (p.y + 0.1) * 0.5 : 0));
  for (let r = 0; r < 9; r++) {
    const phi = 0.2 + r * 0.235, count = Math.max(5, Math.round(2 * Math.PI * Math.sin(phi) * 0.88 / 0.19));
    for (let i = 0; i < count; i++) {
      const a = (i + (r % 2) / 2) / count * Math.PI * 2;
      const u = V(Math.sin(phi) * Math.sin(a), Math.cos(phi), Math.sin(phi) * Math.cos(a));
      const w = isWhite(u);
      if (u.z > 0.42 && u.y < 0.62 && u.y > -0.42) continue; // 臉留白給眼睛
      const at = u.clone().multiply(hr), n = u.clone().divide(hr).normalize();
      const dir = w ? V(u.x * 0.8, -1, 0) : beakDir.clone().multiplyScalar(-1).add(V(0, -0.45, 0));
      lay(hb, at.addScaledVector(n, -0.02), n, dir, 0.24, 0.3 + rnd() * 0.08, 0.08, 0.16,
        w ? C.white : mix(C.head, C.headLight, u.y * 0.5 + rnd() * 0.25), w ? mix(C.white, C.shade, 0.5) : mix(C.head, C.body, rnd()));
    }
  }
  // 臉頰白毛
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const u = V(s * (0.32 + i * 0.17), -0.36 - (3 - i) * 0.07, 0).setZ(0.78 - i * 0.13).normalize();
    lay(hb, u.clone().multiply(hr), u, V(s * 0.8, -1, 0), 0.24, 0.32, 0.09, 0.2, C.white, mix(C.white, C.shade, 0.5));
  }
  // 冠羽與後側翹毛
  [[0.02, 0.76, 0.12, -0.12, 1, -0.35, 0.62], [-0.16, 0.74, 0.02, -0.55, 1, -0.5, 0.5], [0.18, 0.74, 0, 0.45, 1, -0.55, 0.48], [0.0, 0.74, -0.2, 0.1, 0.8, -1, 0.5], [-0.34, 0.66, -0.12, -0.9, 0.7, -0.6, 0.4], [0.36, 0.66, -0.12, 0.9, 0.7, -0.6, 0.38]]
    .forEach(([x, y, z, dx, dy, dz, len]) => lay(hb, V(x, y, z), V(0, 0.35, 1).normalize(), V(dx, dy, dz), 0.25, len, 0.15, 0, C.head, C.headLight));
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++)
    lay(hb, V(s * 0.84, 0.3 - i * 0.2, -0.22), V(s * 0.4, 0, 1).normalize(), V(s, 0.25 - i * 0.3, -0.85), 0.24, 0.42 - i * 0.03, 0.12, 0, C.head, C.wing);
  // 眉毛
  for (const s of [-1, 1]) hb.add(new THREE.SphereGeometry(1, 14, 10), trs(THREE, [s * 0.36, 0.43, 0.7], [0.13, 0.042, 0.05], [-0.5, s * 0.45, s * -0.22]), skin.brow);
  mesh(head, "HeadFeathers", hb);

  // 額頭亮點、嘴、眼睛
  const gl = Baker(THREE), dot = new THREE.SphereGeometry(1, 10, 8);
  for (let i = 0; i < 34; i++) {
    const a = (rnd() - 0.5) * 1.9, y = 0.42 + rnd() * 0.34, k = Math.sqrt(1 - y * y), u = V(Math.sin(a) * k, y, Math.cos(a) * k);
    const s = 0.014 + rnd() * 0.02, p = u.multiply(hr).multiplyScalar(1.004);
    gl.add(dot, trs(THREE, [p.x, p.y, p.z], [s, s * 0.8, s]), skin.headLight);
  }
  gl.add(new THREE.SphereGeometry(1, 20, 14), trs(THREE, [0, -0.17, 0.87], [0.12, 0.075, 0.16], [0.35, 0, 0]), p => mix(L(0xf4a62e), L(0xd9731c), -p.y + 0.2));
  gl.add(new THREE.SphereGeometry(1, 16, 10), trs(THREE, [0, -0.235, 0.84], [0.08, 0.04, 0.1], [0.45, 0, 0]), 0xb9551a);
  mesh(head, "BeakAndSpeckles", gl, "gloss");

  const eyes = [], ball = new THREE.SphereGeometry(1, 28, 20);
  for (const s of [-1, 1]) {
    const u = V(s * 0.39, 0.06, 0); u.z = Math.sqrt(1 - u.x * u.x - u.y * u.y);
    const p = u.clone().multiply(hr), eye = group(s < 0 ? "EyeR" : "EyeL", head, p.x, p.y, p.z);
    eye.quaternion.setFromUnitVectors(V(0, 0, 1), V(s * 0.3, 0.02, 0.95).normalize());
    const e = Baker(THREE), put = (x, y, z, a, b, c, col) => e.add(ball, trs(THREE, [x, y, z], [a, b, c]), col);
    put(0, 0.012, 0.012, 0.232, 0.282, 0.032, 0x0c2230);
    put(s * 0.012, 0, 0.022, 0.205, 0.25, 0.032, 0xeef8f4);
    put(0, -0.012, 0.03, 0.19, 0.232, 0.032, p => mix(L(0x3fc46f), L(0x0b5a35), p.y * 0.75 + 0.45));
    put(0, -0.105, 0.046, 0.12, 0.085, 0.018, 0x86e59a);
    put(0, 0.012, 0.05, 0.103, 0.13, 0.024, 0x04130f);
    put(-0.065, 0.1, 0.066, 0.06, 0.072, 0.016, 0xffffff);
    put(0.07, -0.085, 0.064, 0.026, 0.03, 0.012, 0xffffff);
    mesh(eye, "Eye", e, "gloss"); eyes.push(eye);
  }

  // ---- 翅膀：收合時垂在身側，展開時繞肩膀往外轉 ----
  const wings = [];
  for (const s of [-1, 1]) {
    const w = group(s < 0 ? "WingR" : "WingL", root, s * 0.74, 1.36, 0.16), wb = Baker(THREE), n = V(s, 0, 0);
    wb.add(new THREE.SphereGeometry(1, 18, 14), trs(THREE, [0, -0.42, 0], [0.1, 0.56, 0.2]), skin.cover);
    const row = (cnt, x, len0, len1, a0, a1, width, c0, c1) => { for (let i = 0; i < cnt; i++) {
      const k = i / (cnt - 1), a = a0 + (a1 - a0) * k;
      lay(wb, V(s * x, -0.08 - k * 0.78, -0.02), n, V(0, -Math.sin(a), -Math.cos(a)), width, len0 + (len1 - len0) * k, 0.07, s * 0.02, c0, mix(c1, c0, rnd() * 0.2));
    } };
    row(9, 0.0, 0.62, 1.0, 0.45, 1.5, 0.27, C.wing, C.tip);
    row(8, 0.05, 0.42, 0.62, 0.45, 1.45, 0.25, C.cover, C.wing);
    row(7, 0.1, 0.28, 0.4, 0.4, 1.4, 0.23, C.cover, mix(C.cover, C.wing, 0.35));
    row(6, 0.14, 0.18, 0.26, 0.2, 1.3, 0.2, C.headLight, C.cover);
    mesh(w, "WingFeathers", wb); wings.push(w);
  }

  // ---- 腳 ----
  const feet = group("Feet", root, 0, 0, 0), fb = Baker(THREE);
  for (const s of [-1, 1]) {
    fb.add(new THREE.CylinderGeometry(0.045, 0.05, 0.16, 10), trs(THREE, [s * 0.3, 0.08, 0.3]), 0xc9772c);
    for (let i = -1; i <= 1; i++) fb.add(dot, trs(THREE, [s * 0.3 + i * 0.085, 0.03, 0.42 - Math.abs(i) * 0.03], [0.045, 0.04, 0.14], [0, i * 0.45, 0]), 0xe59338);
  }
  mesh(feet, "Toes", fb, "gloss");
  return { root, body, head, eyes, wings, crystal, gem, feet };
}
if (typeof module !== "undefined") module.exports = { buildBird, BIRD_SKINS, Baker, lin, trs };
