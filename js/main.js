import * as THREE from 'three';
import { SOURCES, RIVER_LONLAT, TRIBUTARIES, XINDIAN_LONLAT, STATIONS, QUIZ, TRASH_TYPES } from './data.js';
import { WHO, INTRO, AFTER, CLEANED, ending } from './story.js';
import { buildBird, Baker, trs } from './bird.js';
import { trashGeo, dropGeo } from './props.js';
import { settings, saveSettings, unlockAudio, setSound, suspendAudio, resumeAudio, setAmbient, sfx, buzz, Particles, easeOutBack } from './juice.js';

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
const qualityRatio = () => settings.quality === 'low' ? 1 : settings.quality === 'high' ? Math.min(dpr, 2) : Math.min(dpr, isTouch ? 1.5 : 2);
let pixelRatio = qualityRatio();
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
const waterMat = new THREE.MeshPhongMaterial({ color: '#3d93b5', shininess: 90, specular: '#6f97a8', transparent: true, opacity: 0.88 });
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
  const T = (p, s) => trs(THREE, p, s);
  const treeGeo = Baker()
    .add(new THREE.CylinderGeometry(0.35, 0.45, 2, 4, 1, true), T([0, 1, 0]), 0x8a5a3a)
    .add(new THREE.ConeGeometry(2.3, 4.4, 6, 1, true), T([0, 3.6, 0]), 0xb9d9a8)
    .add(new THREE.ConeGeometry(1.7, 3.8, 6, 1, true), T([0, 5.9, 0]), 0xe4f7cf).build();
  const treeMat = new THREE.MeshLambertMaterial({ vertexColors: true });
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
    trees.setColorAt(n, col.setHSL(0.26 + Math.random() * 0.1, 0.5, 0.3 + Math.random() * 0.14));
    n++;
  }
  trees.count = n;
  scene.add(trees);

  // 房屋：臺北市區（木柵、景美）較密，深坑、石碇老街附近少量
  const roof = new THREE.ConeGeometry(0.78, 0.3, 4, 1).rotateY(Math.PI / 4);
  const houseGeo = Baker()
    .add(new THREE.BoxGeometry(1, 1, 1), T([0, 0.5, 0]), 0xffffff)
    .add(roof, T([0, 1.14, 0]), 0xc8705a).build();
  const houseMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const towerGeo = Baker() // 大樓：平頂加水塔
    .add(new THREE.BoxGeometry(1, 1, 1), T([0, 0.5, 0]), 0xffffff)
    .add(new THREE.BoxGeometry(0.4, 0.08, 0.4), T([0.15, 1.04, 0.1]), 0x9fb4bc).build();
  const taken = new Set(); // 每格只蓋一棟，房屋才不會疊在一起
  const maxHouses = isTouch ? 700 : 1100;
  const houses = new THREE.InstancedMesh(houseGeo, houseMat, maxHouses);
  const towers = new THREE.InstancedMesh(towerGeo, houseMat, maxHouses);
  let nt = 0;
  const towns = [
    { c: toXZ([121.545, 24.9925]), r: 70, k: 1 },   // 景美
    { c: toXZ([121.566, 24.9870]), r: 60, k: 1 },   // 木柵
    { c: toXZ([121.578, 24.9880]), r: 25, k: 0.6 }, // 政大
    { c: toXZ([121.515, 25.0050]), r: 70, k: 1 },   // 永和（新店溪對岸）
    { c: toXZ([121.616, 25.0055]), r: 22, k: 0.7 }, // 深坑老街
    { c: toXZ([121.659, 24.9875]), r: 12, k: 0.6 }, // 石碇老街
  ];
  n = 0; tries = 0;
  while (n + nt < maxHouses && tries < maxHouses * 20) {
    tries++;
    const t = towns[Math.floor(Math.random() * towns.length)];
    const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * t.r;
    const big = t.r > 40, cell = big ? 8 : 4.5;
    const x = Math.round((t.c.x + Math.cos(a) * r) / cell) * cell, z = Math.round((t.c.y + Math.sin(a) * r) / cell) * cell;
    const h = groundAt(x, z), d = distAt(x, z);
    if (d < 7 || h > 9) continue;
    const slope = Math.abs(groundAt(x + 3, z) - groundAt(x - 3, z)) + Math.abs(groundAt(x, z + 3) - groundAt(x, z - 3));
    if (slope > 2.5) continue;
    const lot = `${cell}:${x}:${z}`;
    if (taken.has(lot)) continue;
    taken.add(lot);
    const sx = big ? 3 + Math.random() * 4 : 2 + Math.random() * 1.8, sz = big ? 3 + Math.random() * 4 : 2 + Math.random() * 1.8;
    // 離溪越遠樓越高，溪邊只有矮房子，才不會擋住飛行視線
    const sy = big ? 2.5 + Math.random() * clamp(d / 6, 2, 11) : 2 + Math.random() * 2.5;
    p.set(x, h - 0.4, z); s.set(sx, sy, sz);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.3 + Math.random() * 0.25);
    m.compose(p, q, s);
    const tall = sy > 6.5, set = tall ? towers : houses, at = tall ? nt++ : n++;
    set.setMatrixAt(at, m);
    set.setColorAt(at, col.setHSL(0.08 + Math.random() * 0.1, 0.15, 0.66 + Math.random() * 0.24));
  }
  houses.count = n; towers.count = nt;
  scene.add(houses, towers);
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
  const sp = makeLabel(L.t, L.water ? { bg: 'rgba(27,143,199,0.85)', fg: '#ffffff', size: 40, scale: 0.13 } : { size: 48, scale: 0.12 });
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
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#222222' });
  const main = waterways[0];
  const count = 24;
  for (let i = 0; i < count; i++) {
    const t = 0.04 + (i / count) * 0.93 + Math.random() * 0.02;
    const p = main.curve.getPointAt(t);
    const tan = main.curve.getTangentAt(t);
    const hw = main.w0 + (main.w1 - main.w0) * t;
    const off = (Math.random() - 0.5) * hw * 1.2;
    const mesh = new THREE.Mesh(trashGeo(TRASH_TYPES[i % TRASH_TYPES.length].id), mat);
    mesh.position.set(p.x - tan.z * off, WATER_Y + 0.3, p.z + tan.x * off);
    mesh.rotation.y = Math.random() * 6.28;
    mesh.scale.setScalar(2.6);
    scene.add(mesh);
    trash.push({ mesh, type: TRASH_TYPES[i % TRASH_TYPES.length], phase: Math.random() * 6.28, got: false });
  }
}

// ---------------------------------------------------------------
// 水晶小藍鳥（原創角色，模型在 bird.js）與同行的小水滴
// ---------------------------------------------------------------
const bird = new THREE.Group();
const model = buildBird((kind, o) => kind === 'gem'
  ? new THREE.MeshPhongMaterial({ color: o.color, emissive: o.color, emissiveIntensity: 0.45, shininess: 120, flatShading: true })
  : kind === 'gloss'
    ? new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 80, specular: '#556677' })
    : new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#0a1a1c' }));
const wings = model.wings;
wings.forEach((w, i) => { w.userData.side = i ? 1 : -1; });
model.root.scale.setScalar(0.95);
model.root.position.y = -1.3;
bird.add(model.root);
bird.scale.setScalar(1.25);

const drop = new THREE.Group();
drop.add(new THREE.Mesh(dropGeo, new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: '#88aabb', emissive: '#0b2a38' })));
drop.scale.setScalar(2);
scene.add(drop);
scene.add(bird);
const particles = new Particles(scene, 180);

// ---------------------------------------------------------------
// 玩家狀態
// ---------------------------------------------------------------
const startXZ = toXZ([121.6655, 24.9900]);
const startTan = waterways[0].curve.getTangentAt(0.01);
const player = {
  x: startXZ.x, z: startXZ.y, y: 22, yaw: Math.atan2(startTan.x, startTan.z), speed: 0, bank: 0, pitch: 0,
};
let autopilot = true;
const PKEY = 'jingmei-river-3d:progress';
function saveProgress() {
  try {
    localStorage.setItem(PKEY, JSON.stringify({
      s: stations.filter((x) => x.collected).map((x) => x.id),
      t: trash.map((x, i) => (x.got ? i : -1)).filter((i) => i >= 0),
      time: flightTime,
      p: [Math.round(player.x), Math.round(player.z), +player.yaw.toFixed(2)],
      told: storyTold,
    }));
  } catch (_) { /* ignore */ }
}
function loadProgress() {
  try { return JSON.parse(localStorage.getItem(PKEY) || 'null'); } catch (_) { return null; }
}
let flightTime = 0, storyTold = false;
const input = { jx: 0, jy: 0, up: false, down: false, keys: new Set() };
let running = false, paused = true;

// ---------------------------------------------------------------
// 操作：虛擬搖桿 + 按鈕 + 鍵盤
// ---------------------------------------------------------------
{
  // 浮動搖桿：手指按在畫面左半邊任何位置，搖桿就出現在拇指底下（Apple HIG 建議）
  const zone = $('joyzone'), joy = $('joystick'), stick = $('stick');
  let id = null, cx = 0, cy = 0;
  const R = 50;
  const move = (e) => {
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const l = Math.hypot(dx, dy);
    if (l > R) { dx *= R / l; dy *= R / l; }
    stick.style.transform = `translate(${dx}px, ${dy}px)`;
    input.jx = dx / R; input.jy = dy / R;
  };
  zone.addEventListener('pointerdown', (e) => {
    if (id !== null) return;
    id = e.pointerId; zone.setPointerCapture(id);
    unlockAudio();
    const zr = zone.getBoundingClientRect(), h = joy.offsetWidth / 2;
    cx = clamp(e.clientX, zr.left + h, zr.right - h);
    cy = clamp(e.clientY, zr.top + h, zr.bottom - h);
    joy.style.left = `${cx - zr.left - h}px`; joy.style.top = `${cy - zr.top - h}px`;
    joy.style.bottom = 'auto';
    joy.classList.add('active');
    move(e);
  });
  zone.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  const end = (e) => {
    if (e.pointerId !== id) return;
    id = null; input.jx = input.jy = 0; stick.style.transform = '';
    joy.classList.remove('active'); joy.style.left = ''; joy.style.top = ''; joy.style.bottom = '';
  };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);

  const hold = (el, key) => {
    const on = (e) => { e.preventDefault(); unlockAudio(); input[key] = true; el.classList.add('active'); buzz(8); };
    const off = () => { input[key] = false; el.classList.remove('active'); };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
  };
  hold($('btn-up'), 'up'); hold($('btn-down'), 'down');

  addEventListener('keydown', (e) => {
    input.keys.add(e.code);
    if (e.code === 'Space') e.preventDefault();
    unlockAudio();
  });
  addEventListener('keyup', (e) => input.keys.delete(e.code));
  addEventListener('blur', () => input.keys.clear());
  document.addEventListener('contextmenu', (e) => e.preventDefault());
}
// 新手引導：一次只教一件事，做到了才進下一步
const COACH = isTouch
  ? ['👆 手指按住畫面左半邊，往上推就能往前飛', '🧭 跟著左上的橘色箭頭，飛進發光的光柱', '⬇️ 按住右下 ▼ 貼近水面，掠過就能撿起垃圾']
  : ['⌨️ 按住 W 或 ↑ 往前飛，A／D 轉彎', '🧭 跟著左上的橘色箭頭，飛進發光的光柱', '⬇️ 按住 Shift 貼近水面，掠過就能撿起垃圾'];
let coachStep = 0;
function setCoach(step) {
  coachStep = step;
  const h = $('hint');
  if (step >= COACH.length) { h.classList.add('fade'); return; }
  h.textContent = COACH[step]; h.classList.remove('fade');
  h.classList.remove('pulse'); void h.offsetWidth; h.classList.add('pulse');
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

// 對話：開場與結局用面板（自己按下一句），飛行途中用氣泡，不打斷操作
function face(who) { return `<svg viewBox="0 0 64 64" aria-hidden="true">${WHO[who].svg}</svg>`; }
let talkLines = [], talkDone = null, talkLast = '';
function talk(lines, last, done) {
  talkLast = last;
  paused = true; hush(); talkLines = [...lines]; talkDone = done;
  show('talk'); nextLine();
}
function nextLine() {
  const l = talkLines.shift();
  if (!l) { endTalk(); return; }
  $('talk-face').innerHTML = face(l[0]);
  $('talk-name').textContent = WHO[l[0]].name;
  $('talk-text').textContent = l[1];
  $('btn-talk-next').textContent = talkLines.length ? '下一句' : talkLast;
  $('btn-talk-skip').classList.toggle('hidden', !talkLines.length);
}
function endTalk() { talkLines = []; hide('talk'); paused = false; const d = talkDone; talkDone = null; if (d) d(); }
$('btn-talk-next').onclick = () => { sfx.tap(); nextLine(); };
$('btn-talk-skip').onclick = () => { sfx.tap(); endTalk(); };

let sayQueue = [], sayLeft = 0;
function say(lines) { sayQueue.push(...lines); }
function hush() { sayQueue = []; sayLeft = 0; $('say').classList.remove('show'); }
function updateSay(dt) {
  if (sayLeft > 0) { sayLeft -= dt; if (sayLeft <= 0) $('say').classList.remove('show'); return; }
  if (sayLeft > -0.35) { sayLeft -= dt; return; } // 兩句之間留一點空檔
  const l = sayQueue.shift();
  if (!l) return;
  $('say-face').innerHTML = face(l[0]);
  $('say-text').textContent = `${WHO[l[0]].name}：${l[1]}`;
  $('say').classList.add('show');
  sayLeft = 2.2 + l[1].length * 0.13;
}

// 河川筆記：看過的知識卡與撿過的垃圾
function openBook() {
  paused = true; sfx.tap();
  const item = (open, title, text, srcs) => open
    ? `<li><b>${title}</b><p>${text}</p><div class="srcs">${sourceLinks(srcs)}</div></li>`
    : '<li class="locked">還沒找到</li>';
  $('book-know').innerHTML = stations.map((s) => item(s.collected, `${s.icon} ${s.name}`, s.text, s.sources)).join('');
  $('book-trash').innerHTML = TRASH_TYPES.map((k) => item(trash.some((x) => x.got && x.type === k), k.name, k.text, k.sources)).join('');
  show('book');
}
$('stat-know').onclick = openBook; $('stat-trash').onclick = openBook;
$('btn-book-close').onclick = () => { hide('book'); paused = false; sfx.tap(); };

function openCard(st) {
  paused = true; hush(); cardOpen = st;
  sfx.chime();
  $('card-icon').textContent = st.icon;
  $('card-title').textContent = `${st.index + 1}. ${st.name}`;
  $('card-text').textContent = st.text;
  $('card-sources').innerHTML = sourceLinks(st.sources);
  show('card');
}
let cardOpen = null;
function finale() {
  show('btn-quiz');
  sfx.fanfare(); buzz([30, 60, 30, 60, 60]);
  toast('🎉 9 則知識全部收集完成！');
}
$('btn-card-close').onclick = () => {
  hide('card'); paused = false; sfx.tap();
  if (coachStep === 1) setCoach(2);
  if (stations.every((s) => s.collected)) {
    talk(ending(trash.every((x) => x.got)), '我準備好了', finale);
  } else if (cardOpen) say(AFTER[cardOpen.id] || []);
};

$('sources-list').innerHTML = Object.values(SOURCES)
  .map((s) => `<li>${s.publisher}〈${s.title}〉<br><a href="${s.url}" target="_blank" rel="noopener">${s.url}</a></li>`)
  .join('');
$('btn-sources').onclick = () => { paused = true; sfx.tap(); hide('settings'); show('sources'); };
$('btn-sources-close').onclick = () => { hide('sources'); paused = false; };

let toastTimer = 0;
function toast(msg, ms = 1600) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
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
  if (oi === item.answer) { score++; sfx.correct(); buzz(15); $('quiz-feedback').textContent = '✅ 答對了！'; }
  else { btn.classList.add('wrong'); sfx.wrong(); buzz([40, 40, 40]); $('quiz-feedback').textContent = '❌ 再想想，正確答案已標示'; }
  $('btn-quiz-next').textContent = qi === QUIZ.length - 1 ? '看結果' : '下一題';
  show('btn-quiz-next');
}
$('btn-quiz-next').onclick = () => {
  qi++;
  if (qi < QUIZ.length) { renderQ(); return; }
  hide('quiz');
  const trashGot = trash.filter((t) => t.got).length;
  const stars = 1 + (score >= 6 ? 1 : 0) + (score === QUIZ.length && trashGot >= trash.length * 0.8 ? 1 : 0);
  $('result-stars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
  $('result-title').textContent = stars === 3 ? '景美溪守護翠鳥！' : stars === 2 ? '景美溪小專家！' : '再飛一趟景美溪吧！';
  const mm = Math.floor(flightTime / 60), ss = Math.round(flightTime % 60);
  if (stars === 3) { sfx.fanfare(); buzz([30, 60, 30, 60, 80]); }
  $('result-text').innerHTML =
    `測驗答對 <b>${score} / ${QUIZ.length}</b> 題，撿起 <b>${trashGot} / ${trash.length}</b> 件垃圾，飛行 <b>${mm} 分 ${ss} 秒</b>。<br>` +
    (stars < 3 ? '<span class="small">三顆星條件：測驗全對，並撿起八成以上的垃圾。</span><br>' : '') +
    (trashGot < trash.length ? '溪面上還有垃圾沒撿完，低飛掠過水面就能撿起來喔！' : '溪面的垃圾都清掉了，小水滴謝謝你！');
  show('result');
};
$('btn-quiz').onclick = startQuiz;
$('btn-result-retry').onclick = startQuiz;
$('btn-result-continue').onclick = () => { hide('result'); paused = false; };

$('btn-start').onclick = () => {
  unlockAudio(); sfx.tap();
  hide('start'); show('hud'); setupMini();
  drop.scale.setScalar(2);
  running = true; paused = false;
  const done = stations.filter((s) => s.collected).length;
  setCoach(done > 0 ? (trash.some((x) => x.got) ? 3 : 2) : 0);
  if (stations.every((s) => s.collected)) show('btn-quiz');
  updateStats();
  first = true;
  if (!storyTold) talk(INTRO, '出發！', () => { storyTold = true; saveProgress(); });
};
$('btn-restart').onclick = () => {
  try { localStorage.removeItem(PKEY); } catch (_) { /* ignore */ }
  location.reload();
};

function updateStats(bump) {
  $('stat-know').textContent = `📖 ${stations.filter((s) => s.collected).length}/${stations.length}`;
  $('stat-trash').textContent = `🧹 ${trash.filter((t) => t.got).length}/${trash.length}`;
  if (bump) { const el = $(bump); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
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
const _want = new THREE.Vector3(), _look = new THREE.Vector3();
let first = true, t = 0;
let timeScale = 1, hitStop = 0;      // 頓幀（hit-stop）
let squash = 1;                       // 翠鳥擠壓伸展動畫進度（1 = 靜止）
let fovKick = 0;                      // 收集時的視角衝擊
let pendingCard = null, pendingTimer = 0;
let miniTimer = 0, lastCompass = '';
let fpsFrames = 0, fpsTime = 0, fpsChecked = false;

const _drop = new THREE.Vector3();
let clean = 0;
const MURKY = new THREE.Color('#6d7350'), CLEAR = new THREE.Color('#2f9fc6');
function paintWater() { waterMat.color.copy(MURKY).lerp(CLEAR, clean); waterMat.opacity = 0.95 - clean * 0.1; }
// 小藍鳥的姿勢：翅膀張開拍動、身體前傾、腳往後收
function posture(flying, rate) {
  const flap = flying ? Math.sin(t * rate) * 0.55 : Math.sin(t * 5) * 0.3;
  for (const w of wings) w.rotation.z = (1.5 + flap) * w.userData.side;
  model.root.rotation.x = running ? 0.35 : 0;
  model.head.rotation.x = running ? -0.25 : 0;
  model.head.rotation.z = Math.sin(t * 1.3) * 0.05;
  model.feet.rotation.x = 0.8;
  model.crystal.rotation.z = Math.sin(t * 3) * 0.12;
}

function nextTarget() { return stations.find((s) => !s.collected); }

function update(dt) {
  flightTime += dt;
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
  if (coachStep === 0 && player.speed > 8) setCoach(1);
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
  // 擠壓伸展：收集瞬間 (1.3, 0.7)，再以 easeOutBack 回彈
  if (squash < 1) {
    squash = Math.min(1, squash + dt / 0.18);
    const e = easeOutBack(squash);
    const sx = 1.3 + (1 - 1.3) * e, sy = 0.7 + (1 - 0.7) * e;
    bird.scale.set(1.25 * sx, 1.25 * sy, 1.25 * sx);
  }
  setAmbient(clamp(1 - (player.y - WATER_Y) / 25, 0, 1));
  posture(player.speed > 2 || up, up ? 22 : 14);
  updateSay(dt);
  // 小水滴跟在右前方
  const sfx1 = Math.sin(player.yaw), sfz1 = Math.cos(player.yaw);
  _drop.set(player.x + sfx1 * 3 - sfz1 * 5.5, player.y + 0.6 + Math.sin(t * 2.2) * 0.5, player.z + sfz1 * 3 + sfx1 * 5.5);
  drop.position.lerp(_drop, 1 - Math.exp(-7 * dt));
  drop.rotation.set(0, player.yaw + Math.PI - 0.2, Math.sin(t * 2.2) * 0.12);
  // 撿得越多，溪水越清
  clean += (trash.filter((x) => x.got).length / trash.length - clean) * (1 - Math.exp(-1.5 * dt));
  paintWater();

  // 相機（第三人稱）
  const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
  const want = _want.set(player.x - fx * 17, player.y + 8, player.z - fz * 17);
  const wantG = Math.max(groundAt(want.x, want.z), WATER_Y) + 2.5;
  if (want.y < wantG) want.y = wantG;
  const look = _look.set(player.x + fx * 12, player.y - 1, player.z + fz * 12);
  if (first) { camPos.copy(want); camLook.copy(look); first = false; }
  camPos.lerp(want, 1 - Math.exp(-4 * dt));
  camLook.lerp(look, 1 - Math.exp(-6 * dt));
  camera.position.copy(camPos);
  camera.lookAt(camLook);
  // 速度感：越快視角越廣；收集時短暫「衝擊」
  fovKick *= Math.exp(-6 * dt);
  const motion = settings.reduceMotion ? 0.3 : 1;
  const fov = 62 + (player.speed / 26) * 8 * motion + fovKick * motion;
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
  if (!settings.reduceMotion) camera.rotateZ(player.bank * 0.12);

  // 光柱動畫與觸發
  for (const s of stations) {
    s.ring.rotation.y += dt * 1.5;
    s.ring.position.y = 6 + Math.sin(t * 2 + s.index) * 1.5;
    if (!s.collected) {
      const d = Math.hypot(player.x - s.x, player.z - s.z);
      // 預期感：越靠近，光柱越亮、光環越大
      const near = clamp(1 - (d - 9) / 60, 0, 1);
      s.beamMat.opacity = 0.24 + near * 0.25 + Math.sin(t * (3 + near * 5) + s.index) * 0.08;
      s.ring.scale.setScalar(1 + near * 0.5);
      if (near > 0.3 && !s.pinged) { s.pinged = true; sfx.near(); }
      if (d < 9 && player.y < 75 && !pendingCard) {
        s.collected = true;
        s.beamMat.color.set('#5fd3a0'); s.beamMat.opacity = 0.12; s.ringMat.color.set('#5fd3a0'); s.ring.scale.setScalar(1);
        // 大型回饋：粒子爆發 + 頓幀 + 視角衝擊 + 震動 + 音效，約 0.45 秒後才開知識卡
        particles.burst(player.x, player.y + 1, player.z, 40, '#ffd27a', 14, 10, 1.0);
        particles.burst(s.x, 8, s.z, 30, '#ffffff', 10, 16, 1.2);
        hitStop = settings.reduceMotion ? 0 : 0.1;
        fovKick = 10; squash = 0;
        buzz([20, 40, 30]); sfx.pop();
        updateStats('stat-know'); saveProgress();
        pendingCard = s; pendingTimer = 0.45;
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
      // 小型回饋：水花粒子 + 擠壓回彈 + 輕震 + 音效，不打斷飛行
      particles.burst(tr.mesh.position.x, WATER_Y + 0.5, tr.mesh.position.z, 14, '#bfe9ff', 6, 7, 0.6);
      squash = 0; buzz(12); sfx.pop();
      if (n === trash.length) { sfx.fanfare(); buzz([30, 60, 30]); }
      const isNew = trash.filter((x) => x.got && x.type === tr.type).length === 1;
      toast(n === trash.length ? '🧹 溪面垃圾全部清乾淨了！' : `🧹 ${tr.type.name}：${tr.type.how}`, isNew ? 3200 : 1800);
      for (const [f, who, line] of CLEANED) if (n === Math.ceil(trash.length * f)) say([[who, line]]);
      if (coachStep === 2) setCoach(3);
      updateStats('stat-trash'); saveProgress();
    } else if (Math.hypot(player.x - tr.mesh.position.x, player.z - tr.mesh.position.z) < 14 && player.y > WATER_Y + 6.5 && !trashHinted) {
      trashHinted = true; if (coachStep >= 2) toast(isTouch ? '⬇️ 按住 ▼ 貼近水面' : '⬇️ 按住 Shift 貼近水面');
    }
  }

  // 指南針
  const tg = nextTarget();
  if (tg) {
    const dx = tg.x - player.x, dz = tg.z - player.z;
    const ang = Math.atan2(-dx * fz + dz * fx, dx * fx + dz * fz);
    $('compass-arrow').style.transform = `rotate(${(ang * 180) / Math.PI - 90}deg)`;
    const label = `${tg.index + 1}. ${tg.name}・${Math.round(Math.hypot(dx, dz) * 2) * 10} m`;
    if (label !== lastCompass) { $('compass-label').textContent = label; lastCompass = label; }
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
    l.visible = _wp.distanceTo(camera.position) > 60;
  }
}

function frame() {
  const realDt = Math.min(clock.getDelta(), 0.05);
  // 頓幀用真實時間計時，避免被放慢的時間卡住
  if (hitStop > 0) { hitStop -= realDt; timeScale = 0.05; } else timeScale = 1;
  const dt = realDt * timeScale;
  t += dt;
  if (pendingCard) {
    pendingTimer -= realDt;
    if (pendingTimer <= 0) { const c = pendingCard; pendingCard = null; openCard(c); }
  }
  particles.update(dt);
  if (running && !paused) update(dt);
  else if (!running) {
    // 開始畫面：小藍鳥在溪谷上空盤旋，鏡頭在牠前方；面板在左邊（寬）或下方（窄）
    const wide = innerWidth >= 900, sway = Math.sin(t * 0.4) * 0.25;
    const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw), dist = wide ? 11 : 12;
    bird.position.set(player.x, player.y + Math.sin(t * 2) * 0.3, player.z);
    bird.rotation.set(0, player.yaw + sway * 0.6, 0);
    posture(false);
    drop.position.set(player.x + fx * 1.5 - fz * 3.4, player.y - 0.2 + Math.sin(t * 2.2) * 0.3, player.z + fz * 1.5 + fx * 3.4);
    drop.rotation.set(0, player.yaw, Math.sin(t * 2.2) * 0.12);
    drop.scale.setScalar(1.3);
    camera.position.set(player.x + fx * dist, player.y + 1.2, player.z + fz * dist);
    const off = wide ? 3.4 : 0; // 鏡頭往左看，主角就落在右半邊
    camera.lookAt(player.x - fz * off, player.y - (wide ? 0 : 3.2), player.z + fx * off);
    paintWater();
  } else {
    for (const s of stations) s.ring.rotation.y += dt * 1.5;
    posture(!$('talk').classList.contains('hidden'), 9);
  }
  if (running) {
    miniTimer -= realDt;
    if (miniTimer <= 0) { miniTimer = 1 / 15; drawMini(); cullLabels(); }
  }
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
// 切到背景時自動暫停、音效靜音
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { suspendAudio(); if (running && !paused) { paused = true; show('pause'); } }
  else resumeAudio();
});
$('btn-resume').onclick = () => { hide('pause'); paused = false; unlockAudio(); };

// 設定
function syncSettingsUI() {
  $('set-sound').checked = settings.sound;
  $('set-haptics').checked = settings.haptics;
  $('set-motion').checked = settings.reduceMotion;
  $('set-quality').value = settings.quality;
  $('set-haptics-row').classList.toggle('hidden', !navigator.vibrate);
}
$('btn-settings').onclick = () => { paused = true; sfx.tap(); syncSettingsUI(); show('settings'); };
$('btn-settings-close').onclick = () => { hide('settings'); paused = false; };
$('set-sound').onchange = (e) => { unlockAudio(); setSound(e.target.checked); };
$('set-haptics').onchange = (e) => { settings.haptics = e.target.checked; saveSettings(); buzz(20); };
$('set-motion').onchange = (e) => { settings.reduceMotion = e.target.checked; saveSettings(); };
$('set-quality').onchange = (e) => {
  settings.quality = e.target.value; saveSettings();
  pixelRatio = qualityRatio(); fpsChecked = settings.quality !== 'auto';
  renderer.setPixelRatio(pixelRatio); renderer.setSize(innerWidth, innerHeight);
};
$('btn-reset').onclick = () => {
  try { localStorage.removeItem(PKEY); } catch (_) { /* ignore */ }
  location.reload();
};
if (settings.quality !== 'auto') fpsChecked = true;

// 還原進度
{
  const pr = loadProgress();
  if (pr && (pr.s?.length || pr.t?.length)) {
    for (const st of stations) if (pr.s.includes(st.id)) {
      st.collected = true; st.beamMat.color.set('#5fd3a0'); st.beamMat.opacity = 0.12; st.ringMat.color.set('#5fd3a0');
    }
    for (const i of pr.t || []) if (trash[i]) { trash[i].got = true; trash[i].mesh.visible = false; }
    flightTime = pr.time || 0; storyTold = true;
    clean = trash.filter((x) => x.got).length / trash.length;
    if (Array.isArray(pr.p)) { player.x = pr.p[0]; player.z = pr.p[1]; player.yaw = pr.p[2]; player.y = Math.max(groundAt(player.x, player.z), WATER_Y) + 12; }
    $('btn-start').textContent = `繼續飛行（已收集 ${pr.s.length}/${stations.length}）`;
    show('btn-restart');
  }
}

// 靜態場景不必每幀更新矩陣
scene.traverse((o) => {
  if (o.isMesh && !trash.some((tr) => tr.mesh === o) && !stations.some((st) => st.ring === o)) {
    o.updateMatrix(); o.matrixAutoUpdate = false;
  }
});

setupMini();
// 事先編譯著色器，避免第一次看到光柱時卡頓
renderer.compileAsync(scene, camera).catch(() => {}).finally(() => {
  hide('loading');
  requestAnimationFrame(frame);
});

$('btn-auto').onclick = () => {
  autopilot = !autopilot;
  $('btn-auto').textContent = autopilot ? '🧭 自動' : '🧭 手動';
  toast(autopilot ? '自動導航：開啟' : '自動導航：關閉，自己掌握方向！');
};
