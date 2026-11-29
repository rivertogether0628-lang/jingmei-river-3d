import * as THREE from 'three';
import { SOURCES, RIVER_LONLAT, TRIBUTARIES, XINDIAN_LONLAT, STATIONS, QUIZ } from './data.js';

// ---------------------------------------------------------------
// 座標換算：經緯度 → 遊戲座標（1 單位 ≈ 20 公尺，示意用）
// ---------------------------------------------------------------
const LON0 = 121.6, LAT0 = 24.995;
const toXZ = ([lon, lat]) => new THREE.Vector2((lon - LON0) * 5045, -(lat - LAT0) * 5540);

const WORLD = { minX: -470, maxX: 520, minZ: -270, maxZ: 270 };
const WATER_Y = 1.0;

// ---------------------------------------------------------------
// 小工具
// ---------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const isTouch = matchMedia('(pointer: coarse)').matches;

function hash(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z) {
  let f = 0, amp = 0.5, freq = 1 / 90;
  for (let i = 0; i < 4; i++) { f += amp * vnoise(x * freq, z * freq); amp *= 0.5; freq *= 2.1; }
  return f / 0.9375;
}

// ---------------------------------------------------------------
// 河道曲線
// ---------------------------------------------------------------
function makeCurve(lonlat) {
  const pts = lonlat.map((p) => { const v = toXZ(p); return new THREE.Vector3(v.x, 0, v.y); });
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}
const waterways = [
  { name: '景美溪', curve: makeCurve(RIVER_LONLAT), w0: 3.2, w1: 6.5, main: true },
  ...TRIBUTARIES.map((t) => ({ name: t.name, curve: makeCurve(t.lonlat), w0: 2, w1: 2.6 })),
  { name: '新店溪', curve: makeCurve(XINDIAN_LONLAT), w0: 13, w1: 15 },
];
// 取樣點（供距離計算）
for (const w of waterways) {
  const n = Math.max(40, Math.round(w.curve.getLength() / 3));
  w.samples = w.curve.getSpacedPoints(n).map((p, i) => ({ x: p.x, z: p.z, hw: w.w0 + (w.w1 - w.w0) * (i / n) }));
}

function waterDistance(x, z) {
  let best = Infinity;
  for (const w of waterways) {
    for (const s of w.samples) {
      const dx = x - s.x, dz = z - s.z;
      const d = Math.sqrt(dx * dx + dz * dz) - s.hw;
      if (d < best) best = d;
    }
  }
  return best;
}

// 地形高度：上游（東）山高谷窄，下游（西，臺北盆地邊緣的木柵、景美）谷地較寬
function mountainInfo(x, z) {
  const up = smooth(-260, 380, x);
  const peak = 18 + up * 95;
  const floorW = 70 - up * 58;
  return { peak, floorW };
}
function terrainHeightRaw(x, z, d) {
  if (d < 0) return -1.6 + clamp(d + 2, 0, 2) * 0.05;
  const { peak, floorW } = mountainInfo(x, z);
  const bank = 0.7 + Math.min(d, 6) / 6 * 1.6;
  const n = fbm(x + 1000, z - 500);
  const m = peak * (0.45 + 0.75 * n) * smooth(floorW, floorW + 90, d);
  return bank + m;
}

// ---------------------------------------------------------------
// 渲染器與場景
// ---------------------------------------------------------------
const canvas = $('scene');
const dpr = window.devicePixelRatio || 1;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: dpr < 2, powerPreference: 'high-performance' });
let pixelRatio = Math.min(dpr, isTouch ? 1.5 : 2);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const SKY = new THREE.Color('#9fd3e6');
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, 140, isTouch ? 420 : 560);

const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.5, 1200);

scene.add(new THREE.HemisphereLight('#e8f6ff', '#5c7a3a', 1.6));
const sun = new THREE.DirectionalLight('#fff3dc', 1.8);
sun.position.set(-200, 300, 150);
scene.add(sun);

// ---------------------------------------------------------------
// 地形
// ---------------------------------------------------------------
const SEG_X = isTouch ? 180 : 230, SEG_Z = isTouch ? 100 : 126;
const W = WORLD.maxX - WORLD.minX, D = WORLD.maxZ - WORLD.minZ;
const heights = new Float32Array((SEG_X + 1) * (SEG_Z + 1));
const dists = new Float32Array((SEG_X + 1) * (SEG_Z + 1));
{
  const geo = new THREE.PlaneGeometry(W, D, SEG_X, SEG_Z);
  geo.rotateX(-Math.PI / 2);
  geo.translate(WORLD.minX + W / 2, 0, WORLD.minZ + D / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cSand = new THREE.Color('#bfae86'), cGrass = new THREE.Color('#7fae5a'), cForest = new THREE.Color('#3f7a3c');
  const cHigh = new THREE.Color('#2f5f35'), cUrban = new THREE.Color('#a8b39a');
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const d = waterDistance(x, z);
    const h = terrainHeightRaw(x, z, d);
    heights[i] = h; dists[i] = d;
    pos.setY(i, h);
    if (d < 1.5) c.copy(cSand);
    else if (h < 4) c.copy(x < 40 ? cUrban : cGrass).lerp(cGrass, hash(x, z) * 0.4);
    else if (h < 35) c.copy(cGrass).lerp(cForest, smooth(4, 35, h));
    else c.copy(cForest).lerp(cHigh, smooth(35, 110, h));
    const j = (hash(z, x) - 0.5) * 0.06;
    colors[i * 3] = c.r + j; colors[i * 3 + 1] = c.g + j; colors[i * 3 + 2] = c.b + j;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  scene.add(mesh);
}
function gridSample(arr, x, z) {
  const gx = clamp((x - WORLD.minX) / W * SEG_X, 0, SEG_X - 0.001);
  const gz = clamp((z - WORLD.minZ) / D * SEG_Z, 0, SEG_Z - 0.001);
  const ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz;
  const r = SEG_X + 1;
  const a = arr[iz * r + ix], b = arr[iz * r + ix + 1], c2 = arr[(iz + 1) * r + ix], d2 = arr[(iz + 1) * r + ix + 1];
  return (a * (1 - fx) + b * fx) * (1 - fz) + (c2 * (1 - fx) + d2 * fx) * fz;
}
const groundAt = (x, z) => gridSample(heights, x, z);
const distAt = (x, z) => gridSample(dists, x, z);

// ---------------------------------------------------------------
// 水面
// ---------------------------------------------------------------
const waterMat = new THREE.MeshPhongMaterial({ color: '#3d93b5', shininess: 90, specular: '#cfefff', transparent: true, opacity: 0.88 });
function ribbon(w) {
  const n = w.samples.length;
  const pos = [], idx = [];
  const pts = w.curve.getSpacedPoints(n - 1);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const t = w.curve.getTangentAt(i / (n - 1));
    const nx = -t.z, nz = t.x;
    const hw = w.samples[i].hw + 2.2;
    pos.push(p.x + nx * hw, 0, p.z + nz * hw, p.x - nx * hw, 0, p.z - nz * hw);
    if (i < n - 1) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // 確保法線朝上
  const nrm = g.attributes.normal;
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);
  return g;
}
for (const w of waterways) {
  const m = new THREE.Mesh(ribbon(w), waterMat);
  m.position.y = WATER_Y;
  scene.add(m);
}
// 匯流點水塘（避免交界處縫隙）
for (const w of waterways.slice(1, 4)) {
  const end = w.curve.getPoint(1);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(w.w1 + 2.5, 20).rotateX(-Math.PI / 2), waterMat);
  disc.position.set(end.x, WATER_Y - 0.01, end.z);
  scene.add(disc);
}

// ---------------------------------------------------------------
// 樹木與房屋（Instanced，手機友善）
// ---------------------------------------------------------------
{
  const treeGeo = new THREE.ConeGeometry(2.2, 7, 6); treeGeo.translate(0, 3.5, 0);
  const treeMat = new THREE.MeshLambertMaterial({ color: '#2f6b35' });
  const maxTrees = isTouch ? 1800 : 3200;
  const trees = new THREE.InstancedMesh(treeGeo, treeMat, maxTrees);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const col = new THREE.Color();
  let n = 0, tries = 0;
  while (n < maxTrees && tries < maxTrees * 12) {
    tries++;
    const x = WORLD.minX + Math.random() * W, z = WORLD.minZ + Math.random() * D;
    const h = groundAt(x, z), d = distAt(x, z);
    if (d < 4 || h < 3.2) continue;
    if (h < 6 && Math.random() < 0.7) continue;
    const sc = 0.7 + Math.random() * 0.9;
    p.set(x, h - 0.3, z); s.set(sc, sc * (0.8 + Math.random() * 0.6), sc);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28);
    m.compose(p, q, s);
    trees.setMatrixAt(n, m);
    trees.setColorAt(n, col.setHSL(0.27 + Math.random() * 0.07, 0.45, 0.22 + Math.random() * 0.12));
    n++;
  }
  trees.count = n;
  scene.add(trees);

  // 房屋：臺北市區（木柵、景美）較密，深坑、石碇老街附近少量
  const houseGeo = new THREE.BoxGeometry(1, 1, 1); houseGeo.translate(0, 0.5, 0);
  const houseMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const maxHouses = isTouch ? 700 : 1100;
  const houses = new THREE.InstancedMesh(houseGeo, houseMat, maxHouses);
  const towns = [
    { c: toXZ([121.545, 24.9925]), r: 70, k: 1 },   // 景美
    { c: toXZ([121.566, 24.9870]), r: 60, k: 1 },   // 木柵
    { c: toXZ([121.578, 24.9880]), r: 25, k: 0.6 }, // 政大
    { c: toXZ([121.515, 25.0050]), r: 70, k: 1 },   // 永和（新店溪對岸）
    { c: toXZ([121.616, 25.0055]), r: 22, k: 0.7 }, // 深坑老街
    { c: toXZ([121.659, 24.9875]), r: 12, k: 0.6 }, // 石碇老街
  ];
  n = 0; tries = 0;
  while (n < maxHouses && tries < maxHouses * 20) {
    tries++;
    const t = towns[Math.floor(Math.random() * towns.length)];
    const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * t.r;
    const x = t.c.x + Math.cos(a) * r, z = t.c.y + Math.sin(a) * r;
    const h = groundAt(x, z), d = distAt(x, z);
    if (d < 7 || h > 9) continue;
    const big = t.r > 40;
    const sx = 3 + Math.random() * 4, sz = 3 + Math.random() * 4;
    const sy = big ? 3 + Math.random() * (Math.random() < 0.15 ? 18 : 8) : 2 + Math.random() * 3;
    p.set(x, h - 0.2, z); s.set(sx, sy, sz);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28);
    m.compose(p, q, s);
    houses.setMatrixAt(n, m);
    houses.setColorAt(n, col.setHSL(0.08 + Math.random() * 0.1, 0.15, 0.62 + Math.random() * 0.25));
    n++;
  }
  houses.count = n;
  scene.add(houses);
}

// ---------------------------------------------------------------
// 文字標籤
// ---------------------------------------------------------------
function makeLabel(text, { bg = 'rgba(253,250,243,0.92)', fg = '#0b3d4f', size = 44, scale = 0.12 } = {}) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const font = `700 ${size}px system-ui, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + size;
  const h = Math.ceil(size * 1.6);
  c.width = w; c.height = h;
  ctx.font = font;
  ctx.fillStyle = bg;
  const r = h / 2;
  ctx.beginPath();
  ctx.moveTo(r, 0); ctx.lineTo(w - r, 0); ctx.arc(w - r, r, r, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(r, h); ctx.arc(r, r, r, Math.PI / 2, Math.PI * 1.5); ctx.fill();
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
  sp.scale.set(w * scale, h * scale, 1);
  sp.renderOrder = 5;
  return sp;
}

const PLACE_LABELS = [
  { t: '石碇', ll: [121.664, 24.9845] },
  { t: '深坑', ll: [121.613, 25.0085] },
  { t: '木柵', ll: [121.568, 24.9835] },
  { t: '景美', ll: [121.546, 24.9865] },
  { t: '永和', ll: [121.513, 25.0075] },
  { t: '新店溪', ll: [121.529, 25.0080], water: true },
  { t: '永定溪', ll: [121.6675, 25.0060], water: true },
  { t: '石碇溪', ll: [121.680, 24.9845], water: true },
  { t: '醉夢溪', ll: [121.5795, 24.9810], water: true },
  { t: '景美溪', ll: [121.597, 24.9965], water: true },
];
for (const L of PLACE_LABELS) {
  const v = toXZ(L.ll);
  const sp = makeLabel(L.t, L.water ? { bg: 'rgba(27,143,199,0.85)', fg: '#ffffff', size: 40, scale: 0.13 } : { size: 48, scale: 0.16 });
  sp.position.set(v.x, Math.max(groundAt(v.x, v.y), 0) + (L.water ? 9 : 22), v.y);
  scene.add(sp);
}

// ---------------------------------------------------------------
// 知識光柱
// ---------------------------------------------------------------
const beamGeo = new THREE.CylinderGeometry(4.5, 4.5, 70, 20, 1, true); beamGeo.translate(0, 35, 0);
const ringGeo = new THREE.TorusGeometry(6, 0.5, 6, 28); ringGeo.rotateX(Math.PI / 2);
const stations = STATIONS.map((st, i) => {
  const v = toXZ(st.lonlat);
  const g = new THREE.Group();
  g.position.set(v.x, 0, v.y);
  const beamMat = new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ffd27a' });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 6;
  const label = makeLabel(`${st.icon} ${i + 1}. ${st.name}`, { size: 40, scale: 0.1 });
  label.position.y = 40;
  g.add(beam, ring, label);
  scene.add(g);
  return { ...st, index: i, group: g, beam, ring, beamMat, ringMat, label, x: v.x, z: v.y, collected: false };
});

// ---------------------------------------------------------------
// 漂流垃圾（淨溪任務）
// ---------------------------------------------------------------
const trash = [];
let trashHinted = false;
{
  const bottleGeo = new THREE.CylinderGeometry(0.45, 0.45, 1.8, 8); bottleGeo.rotateZ(Math.PI / 2);
  const bagGeo = new THREE.IcosahedronGeometry(0.9, 0);
  const mats = [
    new THREE.MeshLambertMaterial({ color: '#e8f4f8', emissive: '#334' }),
    new THREE.MeshLambertMaterial({ color: '#ff6f61', emissive: '#311' }),
    new THREE.MeshLambertMaterial({ color: '#f4f1e8', emissive: '#222' }),
  ];
  const main = waterways[0];
  const count = 24;
  for (let i = 0; i < count; i++) {
    const t = 0.04 + (i / count) * 0.93 + Math.random() * 0.02;
    const p = main.curve.getPointAt(t);
    const tan = main.curve.getTangentAt(t);
    const hw = main.w0 + (main.w1 - main.w0) * t;
    const off = (Math.random() - 0.5) * hw * 1.2;
    const mesh = new THREE.Mesh(i % 3 === 1 ? bagGeo : bottleGeo, mats[i % 3]);
    mesh.position.set(p.x - tan.z * off, WATER_Y + 0.3, p.z + tan.x * off);
    mesh.rotation.y = Math.random() * 6.28;
    mesh.scale.setScalar(1.3);
    scene.add(mesh);
    trash.push({ mesh, phase: Math.random() * 6.28, got: false });
  }
}

// ---------------------------------------------------------------
// 翠鳥模型（原創低多邊形造型：藍色背部、橘色腹部、長嘴）
// ---------------------------------------------------------------
const bird = new THREE.Group();
const wings = [];
{
  const blue = new THREE.MeshLambertMaterial({ color: '#1f8fd0', emissive: '#06263a' });
  const teal = new THREE.MeshLambertMaterial({ color: '#25b3c7', emissive: '#052a30' });
  const orange = new THREE.MeshLambertMaterial({ color: '#f08a24', emissive: '#3a1a00' });
  const dark = new THREE.MeshLambertMaterial({ color: '#1b1b1b' });
  const white = new THREE.MeshLambertMaterial({ color: '#ffffff' });

  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), blue);
  body.scale.set(0.75, 0.7, 1.25);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), orange);
  belly.scale.set(0.68, 0.55, 1.05); belly.position.set(0, -0.22, 0.05);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), blue);
  head.position.set(0, 0.32, 1.15);
  const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), orange);
  cheek.position.set(0, 0.12, 1.25); cheek.scale.set(1.15, 0.7, 0.9);
  const throat = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), white);
  throat.position.set(0, -0.05, 1.5);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.3, 6), dark);
  beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.25, 2.25);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), dark); eyeL.position.set(0.42, 0.45, 1.45);
  const eyeR = eyeL.clone(); eyeR.position.x = -0.42;
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.9), teal);
  tail.position.set(0, 0.05, -1.45);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 2.0), teal);
  stripe.position.set(0, 0.62, -0.25);
  bird.add(body, belly, head, cheek, throat, beak, eyeL, eyeR, tail, stripe);
  for (const side of [1, -1]) {
    const pivot = new THREE.Group();
    pivot.position.set(0.55 * side, 0.25, 0.1);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 1.1), blue);
    wing.position.x = 1.1 * side;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.7), teal);
    tip.position.set(2.4 * side, 0, -0.15);
    pivot.add(wing, tip);
    pivot.userData.side = side;
    bird.add(pivot);
    wings.push(pivot);
  }
  bird.scale.setScalar(1.25);
}
scene.add(bird);

// ---------------------------------------------------------------
// 玩家狀態
// ---------------------------------------------------------------
const startXZ = toXZ([121.6655, 24.9900]);
const startTan = waterways[0].curve.getTangentAt(0.01);
const player = {
  x: startXZ.x, z: startXZ.y, y: 22, yaw: Math.atan2(startTan.x, startTan.z), speed: 0, bank: 0, pitch: 0,
};
let autopilot = true;
const input = { jx: 0, jy: 0, up: false, down: false, keys: new Set() };
let running = false, paused = true;

// ---------------------------------------------------------------
// 操作：虛擬搖桿 + 按鈕 + 鍵盤
// ---------------------------------------------------------------
{
  const joy = $('joystick'), stick = $('stick');
  let id = null, cx = 0, cy = 0;
  const R = 50;
  const move = (e) => {
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const l = Math.hypot(dx, dy);
    if (l > R) { dx *= R / l; dy *= R / l; }
    stick.style.transform = `translate(${dx}px, ${dy}px)`;
    input.jx = dx / R; input.jy = dy / R;
  };
  joy.addEventListener('pointerdown', (e) => {
    id = e.pointerId; joy.setPointerCapture(id);
    const r = joy.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    move(e); hideHint();
  });
  joy.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  const end = (e) => { if (e.pointerId !== id) return; id = null; input.jx = input.jy = 0; stick.style.transform = ''; };
  joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end);

  const hold = (el, key) => {
    const on = (e) => { e.preventDefault(); input[key] = true; el.classList.add('active'); hideHint(); };
    const off = () => { input[key] = false; el.classList.remove('active'); };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
  };
  hold($('btn-up'), 'up'); hold($('btn-down'), 'down');

  addEventListener('keydown', (e) => {
    input.keys.add(e.code);
    if (e.code === 'Space') e.preventDefault();
    hideHint();
  });
  addEventListener('keyup', (e) => input.keys.delete(e.code));
  addEventListener('blur', () => input.keys.clear());
  document.addEventListener('contextmenu', (e) => e.preventDefault());
}
let hintHidden = false;
function hideHint() {
  if (hintHidden) return; hintHidden = true;
  setTimeout(() => { $('hint').style.opacity = '0'; }, 1500);
}

// ---------------------------------------------------------------
// UI：知識卡、測驗、資料來源
// ---------------------------------------------------------------
function sourceLinks(keys) {
  return '資料來源：' + keys.map((k) => {
    const s = SOURCES[k];
    return `<a href="${s.url}" target="_blank" rel="noopener">${s.publisher}〈${s.title}〉</a>`;
  }).join('；');
}
function show(id) { $(id).classList.remove('hidden'); }
function hide(id) { $(id).classList.add('hidden'); }

function openCard(st) {
  paused = true;
  $('card-icon').textContent = st.icon;
  $('card-title').textContent = `${st.index + 1}. ${st.name}`;
  $('card-text').textContent = st.text;
  $('card-sources').innerHTML = sourceLinks(st.sources);
  show('card');
}
$('btn-card-close').onclick = () => {
  hide('card'); paused = false;
  if (stations.every((s) => s.collected)) {
    show('btn-quiz');
    toast('🎉 9 則知識全部收集完成！');
  }
};

$('sources-list').innerHTML = Object.values(SOURCES)
  .map((s) => `<li>${s.publisher}〈${s.title}〉<br><a href="${s.url}" target="_blank" rel="noopener">${s.url}</a></li>`)
  .join('');
$('btn-sources').onclick = () => { paused = true; show('sources'); };
$('btn-sources-close').onclick = () => { hide('sources'); paused = false; };

let toastTimer = 0;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 1600);
}

// 測驗
let qi = 0, score = 0, order = [];
function startQuiz() {
  paused = true; qi = 0; score = 0;
  hide('result'); show('quiz'); renderQ();
}
function renderQ() {
  const item = QUIZ[qi];
  $('quiz-progress').textContent = `第 ${qi + 1} / ${QUIZ.length} 題`;
  $('quiz-q').textContent = item.q;
  $('quiz-feedback').textContent = '';
  hide('btn-quiz-next');
  order = item.options.map((_, i) => i).sort(() => Math.random() - 0.5);
  const box = $('quiz-options'); box.innerHTML = '';
  order.forEach((oi) => {
    const b = document.createElement('button');
    b.className = 'opt'; b.textContent = item.options[oi];
    b.onclick = () => answer(oi, b);
    box.appendChild(b);
  });
}
function answer(oi, btn) {
  const item = QUIZ[qi];
  const buttons = [...$('quiz-options').children];
  if (buttons.some((b) => b.disabled)) return;
  buttons.forEach((b, k) => { b.disabled = true; if (order[k] === item.answer) b.classList.add('correct'); });
  if (oi === item.answer) { score++; $('quiz-feedback').textContent = '✅ 答對了！'; }
  else { btn.classList.add('wrong'); $('quiz-feedback').textContent = '❌ 再想想，正確答案已標示'; }
  $('btn-quiz-next').textContent = qi === QUIZ.length - 1 ? '看結果' : '下一題';
  show('btn-quiz-next');
}
$('btn-quiz-next').onclick = () => {
  qi++;
  if (qi < QUIZ.length) { renderQ(); return; }
  hide('quiz');
  const trashGot = trash.filter((t) => t.got).length;
  $('result-title').textContent = score >= 5 ? '景美溪守護翠鳥！' : '再飛一趟景美溪吧！';
  $('result-text').innerHTML =
    `測驗答對 <b>${score} / ${QUIZ.length}</b> 題，撿起 <b>${trashGot} / ${trash.length}</b> 件垃圾。<br>` +
    (trashGot < trash.length ? '溪面上還有垃圾沒撿完，低飛掠過水面就能撿起來喔！' : '溪面乾乾淨淨，翠鳥最喜歡乾淨的河川了！');
  show('result');
};
$('btn-quiz').onclick = startQuiz;
$('btn-result-retry').onclick = startQuiz;
$('btn-result-continue').onclick = () => { hide('result'); paused = false; };

$('btn-start').onclick = () => {
  hide('start'); show('hud'); setupMini();
  running = true; paused = false;
  if (!isTouch) $('hint').textContent = 'WASD／方向鍵：前進與轉彎　空白鍵：上升　Shift：下降';
  updateStats();
};

function updateStats() {
  $('stat-know').textContent = `📖 ${stations.filter((s) => s.collected).length}/${stations.length}`;
  $('stat-trash').textContent = `🧹 ${trash.filter((t) => t.got).length}/${trash.length}`;
}

// ---------------------------------------------------------------
// 小地圖
// ---------------------------------------------------------------
const mini = $('minimap');
const mctx = mini.getContext('2d');
const MM = { minX: -440, maxX: 480, minZ: -120, maxZ: 120 };
function setupMini() {
  const r = Math.min(dpr, 2);
  const cssW = mini.clientWidth || 160, cssH = mini.clientHeight || 110;
  mini.width = cssW * r; mini.height = cssH * r;
  mctx.setTransform(r, 0, 0, r, 0, 0);
  const sc = Math.min((cssW - 12) / (MM.maxX - MM.minX), (cssH - 12) / (MM.maxZ - MM.minZ));
  const ox = cssW / 2 - ((MM.minX + MM.maxX) / 2) * sc, oz = cssH / 2 - ((MM.minZ + MM.maxZ) / 2) * sc;
  MM.cssW = cssW; MM.cssH = cssH;
  MM.map = (x, z) => [ox + x * sc, oz + z * sc];
}
function drawMini() {
  const { cssW, cssH, map } = MM;
  mctx.clearRect(0, 0, cssW, cssH);
  for (const w of waterways) {
    mctx.strokeStyle = '#3d93b5'; mctx.lineWidth = w.name === '新店溪' ? 4 : w.main ? 2.5 : 1.5;
    mctx.lineCap = 'round';
    mctx.beginPath();
    w.samples.forEach((s, i) => { const [a, b] = map(s.x, s.z); i ? mctx.lineTo(a, b) : mctx.moveTo(a, b); });
    mctx.stroke();
  }
  for (const s of stations) {
    const [a, b] = map(s.x, s.z);
    mctx.fillStyle = s.collected ? '#2e9e5b' : '#f08a24';
    mctx.beginPath(); mctx.arc(a, b, 3, 0, 6.28); mctx.fill();
  }
  const [px, pz] = map(player.x, player.z);
  mctx.save(); mctx.translate(px, pz);
  mctx.rotate(Math.atan2(Math.cos(player.yaw), Math.sin(player.yaw)));
  mctx.fillStyle = '#0b3d4f';
  mctx.beginPath(); mctx.moveTo(6, 0); mctx.lineTo(-4, 4); mctx.lineTo(-2, 0); mctx.lineTo(-4, -4); mctx.closePath(); mctx.fill();
  mctx.restore();
}

// ---------------------------------------------------------------
// 主迴圈
// ---------------------------------------------------------------
const clock = new THREE.Clock();
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
let first = true, t = 0;
let fpsFrames = 0, fpsTime = 0, fpsChecked = false;

function nextTarget() { return stations.find((s) => !s.collected); }

function update(dt) {
  // 輸入
  let fwd = -input.jy, turn = input.jx;
  const k = input.keys;
  if (k.has('KeyW') || k.has('ArrowUp')) fwd = 1;
  if (k.has('KeyS') || k.has('ArrowDown')) fwd = -0.4;
  if (k.has('KeyA') || k.has('ArrowLeft')) turn = -1;
  if (k.has('KeyD') || k.has('ArrowRight')) turn = 1;
  const up = input.up || k.has('Space') || k.has('KeyE');
  const down = input.down || k.has('ShiftLeft') || k.has('ShiftRight') || k.has('KeyQ');

  const targetSpeed = Math.max(0, fwd) * 26 + Math.min(0, fwd) * 6;
  player.speed += (targetSpeed - player.speed) * (1 - Math.exp(-3 * dt));
  // 自動導航：沒有轉向輸入時，緩緩轉向下一個知識光柱
  const tgA = autopilot && Math.abs(turn) < 0.15 && player.speed > 1 ? nextTarget() : null;
  if (tgA) {
    const fx0 = Math.sin(player.yaw), fz0 = Math.cos(player.yaw);
    const dx = tgA.x - player.x, dz = tgA.z - player.z;
    const rel = Math.atan2(-dx * fz0 + dz * fx0, dx * fx0 + dz * fz0);
    turn = clamp(rel * 1.4, -0.8, 0.8);
  }
  player.yaw -= turn * 1.7 * dt;
  player.bank += (-turn * 0.6 - player.bank) * (1 - Math.exp(-5 * dt));

  const vy = (up ? 14 : 0) - (down ? 14 : 0);
  player.y += vy * dt;
  player.pitch += ((-vy / 14) * 0.35 - player.pitch) * (1 - Math.exp(-5 * dt));

  player.x += Math.sin(player.yaw) * player.speed * dt;
  player.z += Math.cos(player.yaw) * player.speed * dt;
  player.x = clamp(player.x, WORLD.minX + 10, WORLD.maxX - 10);
  player.z = clamp(player.z, WORLD.minZ + 10, WORLD.maxZ - 10);
  // 高度：陸地上保持離地距離（含前方預判），水面上可以低飛撿垃圾
  const fxl = Math.sin(player.yaw), fzl = Math.cos(player.yaw);
  const gHere = groundAt(player.x, player.z);
  const gAhead = groundAt(player.x + fxl * 14, player.z + fzl * 14);
  const overWater = distAt(player.x, player.z) < 2;
  const minY = overWater ? WATER_Y + 1.6 : Math.max(gHere, gAhead * 0.9, WATER_Y) + 5;
  if (player.y < minY) player.y += (minY - player.y) * (1 - Math.exp(-8 * dt));
  player.y = clamp(player.y, Math.max(gHere, WATER_Y) + 1.6, 150);

  bird.position.set(player.x, player.y + Math.sin(t * 3) * 0.15, player.z);
  bird.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
  bird.rotateZ(player.bank);
  const flap = player.speed > 2 || up ? Math.sin(t * (up ? 22 : 14)) * 0.7 : Math.sin(t * 4) * 0.15 + 0.2;
  for (const w of wings) w.rotation.z = flap * w.userData.side;

  // 相機（第三人稱）
  const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
  const want = new THREE.Vector3(player.x - fx * 17, player.y + 8, player.z - fz * 17);
  const wantG = Math.max(groundAt(want.x, want.z), WATER_Y) + 2.5;
  if (want.y < wantG) want.y = wantG;
  const look = new THREE.Vector3(player.x + fx * 12, player.y - 1, player.z + fz * 12);
  if (first) { camPos.copy(want); camLook.copy(look); first = false; }
  camPos.lerp(want, 1 - Math.exp(-4 * dt));
  camLook.lerp(look, 1 - Math.exp(-6 * dt));
  camera.position.copy(camPos);
  camera.lookAt(camLook);

  // 光柱動畫與觸發
  for (const s of stations) {
    s.ring.rotation.y += dt * 1.5;
    s.ring.position.y = 6 + Math.sin(t * 2 + s.index) * 1.5;
    if (!s.collected) {
      s.beamMat.opacity = 0.26 + Math.sin(t * 3 + s.index) * 0.08;
      const d = Math.hypot(player.x - s.x, player.z - s.z);
      if (d < 9 && player.y < 75) {
        s.collected = true;
        s.beamMat.color.set('#5fd3a0'); s.beamMat.opacity = 0.12; s.ringMat.color.set('#5fd3a0');
        updateStats();
        openCard(s);
        return;
      }
    }
  }

  // 垃圾
  for (const tr of trash) {
    if (tr.got) continue;
    tr.mesh.position.y = WATER_Y + 0.3 + Math.sin(t * 2 + tr.phase) * 0.15;
    tr.mesh.rotation.y += dt * 0.3;
    if (Math.abs(player.x - tr.mesh.position.x) < 5 && Math.abs(player.z - tr.mesh.position.z) < 5 && player.y < WATER_Y + 6.5) {
      tr.got = true; tr.mesh.visible = false;
      const n = trash.filter((x) => x.got).length;
      toast(n === trash.length ? '🧹 溪面垃圾全部清乾淨了！' : `🧹 撿起垃圾 ${n}/${trash.length}`);
      updateStats();
    } else if (Math.hypot(player.x - tr.mesh.position.x, player.z - tr.mesh.position.z) < 14 && player.y > WATER_Y + 6.5 && !trashHinted) {
      trashHinted = true; toast('⬇️ 按 ▼ 貼近水面，就能撿起垃圾');
    }
  }

  // 指南針
  const tg = nextTarget();
  if (tg) {
    const dx = tg.x - player.x, dz = tg.z - player.z;
    const ang = Math.atan2(-dx * fz + dz * fx, dx * fx + dz * fz);
    $('compass-arrow').style.transform = `rotate(${(ang * 180) / Math.PI - 90}deg)`;
    $('compass-label').textContent = `${tg.index + 1}. ${tg.name}・${Math.round(Math.hypot(dx, dz) * 20)} m`;
    $('compass').classList.remove('hidden');
  } else {
    $('compass').classList.add('hidden');
  }
}

const allLabels = [];
scene.traverse((o) => { if (o.isSprite) allLabels.push(o); });
const _wp = new THREE.Vector3();
function cullLabels() {
  for (const l of allLabels) {
    l.getWorldPosition(_wp);
    l.visible = _wp.distanceTo(camera.position) > 45;
  }
}

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  t += dt;
  if (running && !paused) update(dt);
  else if (!running) {
    // 開始畫面：相機緩慢環繞
    const a = t * 0.05;
    camera.position.set(-60 + Math.cos(a) * 260, 140, Math.sin(a) * 200);
    camera.lookAt(0, 0, 0);
  } else {
    for (const s of stations) s.ring.rotation.y += dt * 1.5;
  }
  if (running) { drawMini(); cullLabels(); }
  renderer.render(scene, camera);

  // 自動降低解析度（手機效能）
  if (running && !fpsChecked) {
    fpsFrames++; fpsTime += dt;
    if (fpsTime > 4) {
      fpsChecked = true;
      const fps = fpsFrames / fpsTime;
      if (fps < 40 && pixelRatio > 1) { pixelRatio = 1; renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight); }
    }
  }
  requestAnimationFrame(frame);
}

function onResize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  setupMini();
}
addEventListener('resize', onResize);
setupMini();
hide('loading');
requestAnimationFrame(frame);

$('btn-auto').onclick = () => {
  autopilot = !autopilot;
  $('btn-auto').textContent = autopilot ? '🧭 自動' : '🧭 手動';
  toast(autopilot ? '自動導航：開啟' : '自動導航：關閉，自己掌握方向！');
};
