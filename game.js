// 水晶小藍鳥：遊戲。世界往 +Z 流動，小鳥固定在 z = 0，面向 -Z 飛。
{
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mixN = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const rand = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const L = h => lin(THREE, h), T = (p, s, r) => trs(THREE, p, s, r);

// ---------- 可調參數 ----------
const TUNE = {
  speed0: 13, speedMax: 27, ramp: 0.0075,      // 每公尺增加的速度
  beatTime0: 1.35, beatTime1: 0.92,            // 障礙間隔（秒）
  xMax: 4.4, yMin: 0.9, yMax: 4.9, birdR: 0.42,
  burstTime: 6, comboHold: 4, zoneLen: 420, spawn: 125
};

// ---------- 存檔 ----------
const KEY = "crystal-bird-v1";
const save = Object.assign({ best: 0, bank: 0, owned: ["jade"], skin: "jade", tiers: {}, mute: false, fishEver: 0, burstEver: 0, trashEver: 0, ch: 0, notes: {}, seen: {} },
  (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })());
// 故事換成景美溪之前的進度不沿用；水晶和羽色保留
if (save.river !== "jingmei") Object.assign(save, { river: "jingmei", ch: 0, notes: {} });
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} };

// ---------- 任務 ----------
const QUESTS = {
  dist: { base: 300, step: 250, text: n => `一趟飛 ${n} 公尺` }, gems: { base: 30, step: 25, text: n => `一趟收集 ${n} 顆水晶` },
  trash: { base: 5, step: 4, text: n => `一趟撿 ${n} 件垃圾` }, near: { base: 3, step: 3, text: n => `一趟驚險擦過 ${n} 次` }, bursts: { base: 1, step: 1, text: n => `一趟綻放 ${n} 次` }
};
const tier = k => save.tiers[k] || 0, goal = k => QUESTS[k].base + QUESTS[k].step * tier(k), reward = k => 20 + 15 * tier(k);
const activeQuests = () => Object.keys(QUESTS).sort((a, b) => tier(a) - tier(b)).slice(0, 3);

// ---------- 聲音 ----------
let ac = null, master = null, musicAt = 0, beatNo = 0;
const PENTA = [0, 2, 4, 7, 9], note = n => 261.6 * Math.pow(2, (PENTA[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5)) / 12);
function audioOn() {
  try {
    if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = save.mute ? 0 : 0.5; master.connect(ac.destination); }
    if (ac.state === "suspended") ac.resume().catch(() => {});
  } catch (e) { ac = null; }
}
function tone(f, len, vol, type, to, at) {
  if (!ac || save.mute) return;
  const t = at || ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
  o.type = type || "sine"; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(master); o.start(t); o.stop(t + len + 0.02);
}
let noiseBuf = null;
function noise(len, vol, f0, f1) {
  if (!ac || save.mute) return;
  if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; f.type = "bandpass"; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + len);
}
const sfx = {
  gem: c => { tone(note(5 + c % 10), 0.22, 0.16, "triangle"); tone(note(10 + c % 10), 0.12, 0.05); },
  dive: () => noise(0.35, 0.3, 1800, 400), splash: () => noise(0.4, 0.5, 700, 2600),
  fish: () => [5, 7, 9].forEach((n, i) => tone(note(n), 0.25, 0.18, "triangle", 0, ac && ac.currentTime + i * 0.07)),
  near: () => noise(0.18, 0.35, 900, 3000), hit: () => { tone(190, 0.35, 0.4, "square", 60); noise(0.25, 0.5, 400, 120); },
  ring: () => { tone(note(7), 0.3, 0.15, "triangle", note(12)); },
  burst: () => { for (let i = 0; i < 7; i++) tone(note(5 + i), 0.5, 0.14, "triangle", 0, ac && ac.currentTime + i * 0.05); },
  chirp: () => { tone(1900, 0.09, 0.15, "sine", 2900); tone(2300, 0.12, 0.15, "sine", 3300, ac && ac.currentTime + 0.12); },
  wrong: () => tone(220, 0.25, 0.15, "triangle", 160),
  over: () => [7, 5, 4, 2].forEach((n, i) => tone(note(n), 0.4, 0.16, "triangle", 0, ac && ac.currentTime + i * 0.14))
};
function music() {
  if (!ac || save.mute || ac.state !== "running") return;
  const now = ac.currentTime; if (musicAt < now) musicAt = now + 0.05;
  while (musicAt < now + 0.25) {
    const bar = Math.floor(beatNo / 8) % 4, root = [0, 3, 1, 2][bar], step = beatNo % 8;
    if (step % 4 === 0) tone(note(root) / 2, 0.9, 0.09, "sine", 0, musicAt);
    if ([0, 2, 3, 5, 6].includes(step) && Math.random() < 0.8) tone(note(5 + root + [0, 2, 4, 1, 3, 2, 4, 1][step]), 0.45, 0.045, "triangle", 0, musicAt);
    beatNo++; musicAt += state === "play" ? mixN(0.27, 0.2, smooth(13, 27, run.speed)) : 0.34;
  }
}

// ---------- 渲染：全域彎曲 + 卡通材質 ----------
const bend = { value: new THREE.Vector2(0, 0) };
THREE.ShaderChunk.common += "\nuniform vec2 uBend;\n";
THREE.ShaderChunk.project_vertex = THREE.ShaderChunk.project_vertex.replace(/gl_Position\s*=/, "mvPosition.xy += uBend * mvPosition.z * mvPosition.z;\ngl_Position =");
THREE.Material.prototype.onBeforeCompile = function (s) { s.uniforms.uBend = bend; };

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.outputEncoding = THREE.sRGBEncoding;
let pixel = Math.min(devicePixelRatio || 1, 2); renderer.setPixelRatio(pixel);
$("stage").appendChild(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
scene.fog = new THREE.Fog(0xffffff, 45, 122);
const hemi = new THREE.HemisphereLight(0xffffff, 0x5a7f88, 0.55), sun = new THREE.DirectionalLight(0xffffff, 0.75);
sun.position.set(3, 6, 5); scene.add(hemi, sun);

const ramp = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 185, 185, 185, 255, 235, 235, 235, 255, 255, 255, 255, 255]), 4, 1, THREE.RGBAFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
const toon = o => new THREE.MeshToonMaterial(Object.assign({ vertexColors: true, gradientMap: ramp }, o));
const ink = w => { const m = new THREE.MeshBasicMaterial({ color: L(0x0a2c42), side: THREE.BackSide });
  m.onBeforeCompile = s => { s.uniforms.uBend = bend; s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `vec3 transformed = position + normal * ${w.toFixed(4)};`); };
  m.customProgramCacheKey = () => "ink" + w; return m; };
const inkThin = ink(0.011), inkEye = ink(0.004), inkBold = ink(0.05);
const gemMat = c => new THREE.MeshStandardMaterial({ color: L(c), emissive: L(c), emissiveIntensity: 0.5, roughness: 0.15, flatShading: true });

// 天空
const skyU = { top: { value: L(0x4fb3d9) }, low: { value: L(0xd9f3ee) }, star: { value: 0 }, sunC: { value: L(0xfff3c4) } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: "varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: `varying vec3 d; uniform vec3 top, low, sunC; uniform float star;
  float h(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.54); }
  void main(){ vec3 n = normalize(d); float y = clamp(n.y * 1.9, 0., 1.); vec3 c = mix(low, top, pow(y, .7));
    float s = dot(n, normalize(vec3(-.32, .2, -1.))); c = mix(c, sunC, smoothstep(.9935, .9945, s)); c += sunC * .12 * smoothstep(.8, 1., s);
    vec2 g = vec2(atan(n.x, -n.z) * 26., n.y * 34.); float r = h(floor(g)); vec2 f = fract(g) - .5;
    c += star * step(.9, r) * smoothstep(.16, .0, length(f)) * smoothstep(.02, .2, n.y);
    gl_FragColor = vec4(c, 1.);
    #include <encodings_fragment>
  }` }));
sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);

// 溪水
const waterU = { t: { value: 0 }, dist: { value: 0 }, deep: { value: L(0x127f98) }, shal: { value: L(0x5fd0c8) }, fogC: { value: L(0xd9f3ee) }, uBend: bend };
const water = new THREE.Mesh(new THREE.PlaneGeometry(30, 175, 20, 90), new THREE.ShaderMaterial({ uniforms: waterU,
  vertexShader: `varying vec2 w; varying float f; uniform vec2 uBend; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xz; vec4 m = viewMatrix * p; f = -m.z; m.xy += uBend * m.z * m.z; gl_Position = projectionMatrix * m; }`,
  fragmentShader: `varying vec2 w; varying float f; uniform float t, dist; uniform vec3 deep, shal, fogC;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i = floor(p), u = fract(p); u = u*u*(3.-2.*u); return mix(mix(h(i), h(i+vec2(1,0)), u.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), u.x), u.y); }
  void main(){ vec2 p = vec2(w.x, mod(w.y - dist, 4096.));
    float wob = n(p * vec2(.5, .22) + vec2(0., -t * .5));
    vec3 c = mix(deep, shal, smoothstep(2.2, 6.6, abs(w.x) + wob * 1.8));
    float a = n(p * vec2(1.5, .32) + vec2(wob * 2., -t * 1.1)), b = n(p * vec2(2.9, .6) + vec2(3. - wob * 2., -t * 1.7));
    float line = smoothstep(.034, .014, abs(a - b)) * smoothstep(90., 20., f);
    c = mix(c, vec3(.93, 1., .98), line * .55);
    c = mix(c, shal, smoothstep(.72, .74, a) * .35);
    gl_FragColor = vec4(mix(c, fogC, smoothstep(45., 122., f)), 1.);
    #include <encodings_fragment>
  }` }));
water.rotation.x = -Math.PI / 2; water.position.z = -70; water.frustumCulled = false; scene.add(water);

// 兩岸：一段 40 公尺、首尾相接，含樹、石頭、蘆葦
const LEN = 40;
function flat(g) { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); return g; }
function bankGeo(seed) {
  let s = seed; const r = () => (s = s * 16807 % 2147483647) / 2147483647, bk = Baker(THREE);
  const wave = z => Math.sin(z / LEN * 2 * Math.PI) * 0.45 + Math.sin(z / LEN * 6 * Math.PI) * 0.3;
  const hgt = (x, z) => x < 0.4 ? -0.6 + x * 1.4 : 0.1 + Math.min(1, x - 0.4) * 0.45 + Math.max(0, x - 4) * (0.42 + 0.1 * Math.sin(z / LEN * 4 * Math.PI)) + Math.sin(x * 1.3 + z / LEN * 4 * Math.PI) * 0.18;
  let g = new THREE.PlaneGeometry(1, 1, 12, 14); const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const u = P.getX(i) + 0.5, z = -P.getY(i) * LEN, x = u * u * 38; P.setXYZ(i, 5.7 + x + wave(z) * (1 - u), hgt(x, z), z); }
  const sand = L(0xe6d5a0), grass = L(0x74bd52), deepG = L(0x3f8f56);
  bk.add(flat(g), T([0, 0, 0]), p => p.y < 0.42 ? sand : grass.clone().lerp(deepG, smooth(0.5, 8, p.y)));
  const blob = flat(new THREE.IcosahedronGeometry(1, 1)), trunk = flat(new THREE.CylinderGeometry(0.12, 0.2, 1, 6)), cone = flat(new THREE.ConeGeometry(1, 1, 7)), blade = flat(new THREE.ConeGeometry(0.05, 1, 4));
  for (let i = 0; i < 15; i++) {
    const z = -LEN / 2 + (i + r()) * LEN / 15, x = 1.9 + r() * r() * 17, X = 5.7 + x, y = hgt(x, z), k = 0.9 + r() * 0.8;
    if (r() < 0.55) {
      const c = [0x4ea653, 0x6dbb4c, 0x2f8d5d][r() * 3 | 0];
      bk.add(trunk, T([X, y + 0.8 * k, z], [k, 1.8 * k, k]), 0x7b5b45);
      bk.add(blob, T([X, y + 2.3 * k, z], [1.15 * k, 1.05 * k, 1.1 * k], [r(), r() * 6, 0]), c);
      bk.add(blob, T([X + 0.65 * k, y + 1.8 * k, z + 0.4], [0.75 * k, 0.65 * k, 0.75 * k], [0, r() * 6, 0]), c);
    } else {
      bk.add(trunk, T([X, y + 0.4 * k, z], [k, k, k]), 0x6b4f42);
      for (let j = 0; j < 3; j++) bk.add(cone, T([X, y + (1.4 + j * 0.85) * k, z], [(1.15 - j * 0.28) * k, 1.4 * k, (1.15 - j * 0.28) * k], [0, r() * 6, 0]), [0x237a63, 0x2b8a68, 0x379a6c][j]);
    }
  }
  for (let i = 0; i < 12; i++) { const z = (r() - 0.5) * LEN, k = 0.2 + r() * 0.5; bk.add(blob, T([5.8 + r() * 0.9 + wave(z), 0.05, z], [k * 1.3, k, k], [r(), r() * 6, r()]), [0x8fa6a5, 0x74908f, 0xa9b9ae][r() * 3 | 0]); }
  for (let i = 0; i < 9; i++) { const z = (r() - 0.5) * LEN, x = 6.1 + wave(z) + r() * 0.4; for (let j = 0; j < 5; j++) bk.add(blade, T([x + (r() - 0.5) * 0.6, 0.6, z + (r() - 0.5) * 0.6], [1, 1.1 + r() * 0.8, 1], [(r() - 0.5) * 0.4, 0, (r() - 0.5) * 0.4]), j % 2 ? 0x8fcf55 : 0xc9b45e); }
  return bk.build();
}
const landMat = toon({ side: THREE.DoubleSide }), banks = [];
{ const geos = [bankGeo(5), bankGeo(77), bankGeo(1234)];
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const m = new THREE.Mesh(geos[(i + (s > 0 ? 1 : 0)) % 3], landMat); m.scale.x = s; m.position.z = 20 - i * LEN; m.frustumCulled = false; scene.add(m); banks.push(m); } }

// ---------- 小鳥 ----------
const holder = new THREE.Group(), tilt = new THREE.Group(); holder.scale.setScalar(0.42); holder.add(tilt); tilt.position.y = 1; scene.add(holder);
let bird = null;
function dress(id) {
  if (bird) { tilt.remove(bird.root); bird.root.traverse(o => { if (o.isMesh && !o.userData.ink) { o.geometry.dispose(); o.material.dispose(); } }); }
  const skin = BIRD_SKINS.find(s => s.id === id) || BIRD_SKINS[0];
  bird = buildBird(THREE, skin, (kind, o) => kind === "gem" ? gemMat(o.color) : toon());
  const ms = []; bird.root.traverse(o => o.isMesh && ms.push(o));
  for (const m of ms) { if (m.name === "BeakAndSpeckles") continue;
    const o = new THREE.Mesh(m.geometry, m.name === "Eye" ? inkEye : inkThin); o.userData.ink = true; m.add(o); }
  bird.root.position.y = -1; tilt.add(bird.root);
}
dress(save.skin);
const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 24), new THREE.MeshBasicMaterial({ color: L(0x04303c), transparent: true, opacity: 0.4, depthWrite: false }));
shadow.rotation.x = -Math.PI / 2; scene.add(shadow);
const aura = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: L(0x8ff4ff), transparent: true, opacity: 0.13, depthWrite: false, blending: THREE.AdditiveBlending }));
aura.visible = false; scene.add(aura);

// ---------- 物件 ----------
const obj = {};
{ // 岩柱：單位高 1、底半徑 1
  const bk = Baker(THREE); let s = 9; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  const g = new THREE.CylinderGeometry(0.42, 1, 1, 9, 6); const P = g.attributes.position, seen = {};
  for (let i = 0; i < P.count; i++) { const k = [P.getX(i).toFixed(2), P.getY(i).toFixed(2), P.getZ(i).toFixed(2)].join(); const j = seen[k] || (seen[k] = 0.86 + r() * 0.26); P.setXYZ(i, P.getX(i) * j, P.getY(i) + 0.5 - 0.04, P.getZ(i) * j); }
  const lo = L(0x6a4a5c), hi = L(0xc98f78), moss = L(0x86b957);
  bk.add(flat(g), T([0, 0, 0]), p => p.y > 0.9 ? moss : lo.clone().lerp(hi, p.y + (Math.floor(p.y * 6) % 2) * 0.16));
  obj.spire = bk.build();
  const f = Baker(THREE); f.add(new THREE.TorusGeometry(1.12, 0.09, 5, 22), T([0, 0.03, 0], [1, 1, 0.5], [Math.PI / 2, 0, 0]), 0xf2fffb); obj.foam = f.build();
  const l = Baker(THREE), trunk = flat(new THREE.CylinderGeometry(0.38, 0.46, 15, 9, 8));
  l.add(trunk, T([0, 0, 0], [1, 1, 1], [0, 0, Math.PI / 2]), p => L(Math.floor(p.y * 0.9 + 20) % 2 ? 0x8a5a3c : 0x9d6b47));
  for (const x of [-5, -2.2, 1.4, 4.4]) l.add(new THREE.SphereGeometry(0.4, 10, 8), T([x, 0.32, 0], [1.7, 0.45, 0.95]), 0x86b957);
  for (const [x, d] of [[-3.4, 1], [3, -1]]) l.add(new THREE.CylinderGeometry(0.06, 0.14, 0.9, 6), T([x, 0.6, 0.1], [1, 1, 1], [0.3, 0, d * 0.5]), 0x7b4f36);
  obj.log = l.build();
  const w = Baker(THREE); w.add(new THREE.CylinderGeometry(0.75, 0.5, 1, 14, 5), T([0, 0.5, 0]), p => L(0x9beaf0).lerp(L(0xffffff), smooth(-0.1, 0.5, p.y)));
  for (let i = 0; i < 9; i++) w.add(new THREE.SphereGeometry(0.3, 9, 7), T([Math.sin(i * 0.7) * 0.62, 0.97, Math.cos(i * 0.7) * 0.62], [1, 0.16, 1]), 0xffffff);
  obj.spout = w.build();
  const q = Baker(THREE); q.add(new THREE.SphereGeometry(1, 14, 10), T([0, 0, 0], [0.2, 0.24, 0.48]), p => p.y < -0.2 ? L(0xfff0d0) : L(0xff8a3c));
  q.add(new THREE.ConeGeometry(0.24, 0.32, 6), T([0, 0, 0.55], [0.35, 1, 1], [-Math.PI / 2, 0, 0]), 0xf26a2e);
  for (const s of [-1, 1]) { q.add(new THREE.SphereGeometry(0.06, 8, 6), T([s * 0.16, 0.06, -0.28]), 0xffffff); q.add(new THREE.SphereGeometry(0.035, 8, 6), T([s * 0.2, 0.06, -0.31]), 0x0a2030); }
  obj.fish = q.build();
  const o = Baker(THREE); for (let i = 0; i < 18; i++) o.add(new THREE.SphereGeometry(1, 8, 6), T([Math.cos(i / 9 * Math.PI) * 1.35, Math.sin(i / 9 * Math.PI) * 1.35, 0], [0.3, 0.1, 0.1], [0, 0, i / 9 * Math.PI + 0.9]), i % 3 ? 0x8bd65c : 0xffffff);
  obj.ring = o.build();
  const hs = new THREE.Shape(); hs.moveTo(0, -0.4); hs.bezierCurveTo(-0.75, 0.1, -0.35, 0.6, 0, 0.22); hs.bezierCurveTo(0.35, 0.6, 0.75, 0.1, 0, -0.4);
  const h = Baker(THREE); h.add(new THREE.ExtrudeGeometry(hs, { depth: 0.14, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 8 }), T([0, 0, 0]), 0xff6f7d); obj.heart = h.build();
}
{ // 垃圾：尺寸約 1 單位，漂在水面
  const cyl = (a, b, h, n) => new THREE.CylinderGeometry(a, b, h, n || 12), box = new THREE.BoxGeometry(1, 1, 1), ball = new THREE.SphereGeometry(1, 12, 9), lay = [0, 0, Math.PI / 2 - 0.25];
  const B = (id, f) => { const b = Baker(THREE); f((g, p, sc, r, c) => b.add(g, T(p, sc, r), c)); obj["trash_" + id] = b.build(); };
  B("bottle", a => { a(cyl(0.2, 0.2, 0.7), [0, 0.12, 0], [1, 1, 1], lay, p => L(Math.abs(p.y) < 0.13 ? 0x2f8fe0 : 0xcdf0fa)); a(cyl(0.08, 0.2, 0.2), [-0.44, 0.23, 0], [1, 1, 1], lay, 0xcdf0fa); a(cyl(0.09, 0.09, 0.1), [-0.58, 0.26, 0], [1, 1, 1], lay, 0xff5a4f); });
  B("bag", a => { a(flat(new THREE.IcosahedronGeometry(1, 1)), [0, 0.2, 0], [0.46, 0.34, 0.4], [0.2, 0.4, 0], 0xfafafa); for (const s of [-1, 1]) a(new THREE.TorusGeometry(0.14, 0.035, 6, 12), [s * 0.16, 0.56, 0], [1, 1.3, 1], [0, 0.3, s * -0.3], 0xff8f9c); a(ball, [0, 0.22, 0.3], [0.2, 0.12, 0.12], [0, 0, 0], 0xff8f9c); });
  B("cup", a => { a(cyl(0.26, 0.18, 0.62), [0, 0.22, 0], [1, 1, 1], [0.2, 0, 0.5], p => L(p.y < 0.1 ? 0xb9783f : 0xf6e6cf)); a(cyl(0.29, 0.29, 0.06), [-0.16, 0.5, 0.05], [1, 1, 1], [0.2, 0, 0.5], 0xffffff); a(cyl(0.035, 0.035, 0.5), [-0.3, 0.74, 0.08], [1, 1, 1], [0.2, 0, 0.35], 0xff5a7d); });
  B("can", a => { a(cyl(0.2, 0.2, 0.58), [0, 0.14, 0], [1, 1, 1], lay, p => L(p.y > 0.05 ? 0xf04c3e : 0xffd65c)); for (const s of [-1, 1]) a(cyl(0.17, 0.17, 0.04), [s * 0.29, 0.14 - s * 0.075, 0], [1, 1, 1], lay, 0xdfe7ea); });
  B("box", a => { a(box, [0, 0.12, 0], [0.72, 0.24, 0.5], [0, 0.3, 0.08], 0xe2b87c); a(box, [-0.08, 0.42, -0.2], [0.72, 0.05, 0.5], [-0.9, 0.3, 0.08], 0xf0cf9a); a(ball, [0.08, 0.26, 0.05], [0.2, 0.08, 0.14], [0, 0, 0], 0xffffff); a(ball, [-0.14, 0.27, 0.05], [0.1, 0.07, 0.1], [0, 0, 0], 0x6fae45); });
  B("battery", a => { a(cyl(0.19, 0.19, 0.6), [0, 0.16, 0], [1, 1, 1], lay, p => L(p.y > 0.12 ? 0xe9b23c : 0x2b3038)); a(cyl(0.08, 0.08, 0.1), [-0.33, 0.25, 0], [1, 1, 1], lay, 0xdfe7ea); });
  B("butt", a => { a(cyl(0.1, 0.1, 0.34), [-0.18, 0.12, 0], [1, 1, 1], lay, 0xe59a4a); a(cyl(0.1, 0.1, 0.34), [0.15, 0.04, 0], [1, 1, 1], lay, 0xffffff); a(cyl(0.09, 0.1, 0.08), [0.35, -0.01, 0], [1, 1, 1], lay, 0x5a5a5a); });
  B("tyre", a => { a(new THREE.TorusGeometry(0.42, 0.18, 9, 22), [0, 0.2, 0], [1, 1, 1], [1.2, 0, 0], 0x333941); for (let i = 0; i < 10; i++) a(box, [Math.cos(i * 0.628) * 0.6, 0.2 + Math.sin(i * 0.628) * 0.6 * 0.36, Math.sin(i * 0.628) * 0.6 * 0.93], [0.08, 0.2, 0.08], [0, 0, 0], 0x4a525c); });
  const d = Baker(THREE), dg = new THREE.SphereGeometry(0.42, 20, 16), P = dg.attributes.position; // 小水滴
  for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y > 0) { const k = 1 - y / 0.42 * 0.55; P.setXYZ(i, P.getX(i) * k, y * 1.75, P.getZ(i) * k); } } dg.computeVertexNormals();
  d.add(dg, T([0, 0, 0]), p => L(0x3fb2ea).lerp(L(0xc4f3ff), smooth(-0.3, 0.7, p.y)));
  for (const s of [-1, 1]) { d.add(ball, T([s * 0.14, 0.02, 0.38], [0.055, 0.08, 0.03]), 0x0a3550); d.add(ball, T([s * 0.24, -0.1, 0.34], [0.06, 0.035, 0.03]), 0xff9db0); }
  d.add(new THREE.TorusGeometry(0.06, 0.016, 6, 10, Math.PI), T([0, -0.08, 0.41], [1, 1, 1], [0, 0, Math.PI]), 0x0a3550); obj.drop = d.build();
  const mud = new THREE.IcosahedronGeometry(1, 3), Q0 = mud.attributes.position; // 醜泥怪
  for (let i = 0; i < Q0.count; i++) { const x = Q0.getX(i), y = Q0.getY(i), z = Q0.getZ(i), k = 1 + 0.09 * Math.sin(x * 6 + 1) * Math.cos(y * 5) + 0.07 * Math.sin(z * 7 + x * 3); Q0.setXYZ(i, x * k * (y < 0 ? 1.18 : 1), y * k, z * k); } mud.computeVertexNormals();
  const m = Baker(THREE); m.add(mud, T([0, 0.75, 0]), p => L(0x4a3622).lerp(L(0x8f6d45), smooth(-0.6, 1, p.y)));
  for (const s of [-1, 1]) { m.add(ball, T([s * 0.34, 1.08, 0.98], [0.25, 0.28, 0.16]), 0xfff3cf); m.add(ball, T([s * 0.31, 1.03, 1.12], [0.1, 0.13, 0.06]), 0x1b120a); m.add(ball, T([s * 0.36, 1.42, 0.98], [0.27, 0.06, 0.1], [0, 0, s * 0.35]), 0x32230f); }
  m.add(new THREE.TorusGeometry(0.24, 0.05, 6, 16, Math.PI), T([0, 0.5, 1.16], [1, 0.7, 1]), 0x1b120a); obj.mud = m.build();
  const t = Baker(THREE); t.add(new THREE.SphereGeometry(1, 26, 20), T([0, 0.75, 0], [1, 0.92, 0.95]), p => L(0xa87a50).lerp(L(0xd9ab7a), smooth(-0.5, 0.9, p.y)));
  for (const s of [-1, 1]) { t.add(ball, T([s * 0.32, 0.88, 0.87], [0.11, 0.15, 0.06]), 0x24160c); t.add(ball, T([s * 0.29, 0.94, 0.93], [0.035, 0.045, 0.02]), 0xffffff); t.add(ball, T([s * 0.55, 0.66, 0.76], [0.13, 0.08, 0.05]), 0xf09a80); t.add(ball, T([s * 0.27, 1.95, 0], [0.32, 0.1, 0.17], [0, 0, s * 0.45]), 0x7ccf57); }
  t.add(cyl(0.05, 0.06, 0.42, 8), T([0, 1.75, 0]), 0x4b9a3a); t.add(new THREE.TorusGeometry(0.12, 0.028, 6, 14, Math.PI), T([0, 0.68, 0.93], [1, 1, 1], [0, 0, Math.PI]), 0x24160c); obj.sprout = t.build();
}
const spoutMat = toon();
const thingMat = toon(), rippleMat = new THREE.MeshBasicMaterial({ color: L(0xffffff), transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
const pools = {};
function make(type, key) {
  const g = new THREE.Group(), m = new THREE.Mesh(obj[key], type === "spout" ? spoutMat : thingMat); g.add(m); g.userData.main = m;
  if (type !== "ring") { const o = new THREE.Mesh(obj[key], type === "log" ? inkBold : inkThin); m.add(o); }
  if (type === "spire" || type === "spout") { const f = new THREE.Mesh(obj.foam, thingMat); g.add(f); g.userData.foam = f; }
  if (type === "trash") m.scale.setScalar(1.25);
  if (type === "fish" || type === "trash") { const r = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 32), rippleMat.clone()); r.rotation.x = -Math.PI / 2; r.position.y = 0.06; g.add(r); g.userData.ring = r; }
  scene.add(g); return g;
}
let things = [];
function spawn(type, x, y, z, o) {
  const key = o && o.id ? type + "_" + o.id : type, list = pools[key] || (pools[key] = []), g = list.pop() || make(type, key);
  g.visible = true; g.position.set(x, y, z); g.rotation.set(0, 0, 0);
  const e = Object.assign({ type, key, g, x, y, z, done: false, ph: Math.random() * 6 }, o); things.push(e);
  if (type === "spire") { g.userData.main.scale.set(e.r, e.h, e.r); g.userData.main.rotation.y = e.ph; g.userData.foam.scale.set(e.r, 1, e.r); }
  return e;
}
function free(e) { e.g.visible = false; pools[e.key].push(e.g); }
function clearAll() { things.forEach(free); things = []; gems.length = 0; }

// 水晶與粒子：實例化
const gems = [], GEMN = 110, gemGeo = new THREE.OctahedronGeometry(0.26, 0); gemGeo.scale(0.72, 1.3, 0.72);
const gemMesh = new THREE.InstancedMesh(gemGeo, gemMat(0x35cdea), GEMN), gemInk = new THREE.InstancedMesh(gemGeo, new THREE.MeshBasicMaterial({ color: L(0x0a4c66), side: THREE.BackSide }), GEMN);
gemMesh.frustumCulled = gemInk.frustumCulled = false; scene.add(gemMesh, gemInk);
const bits = [], BITN = 140, bitMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.1, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), BITN);
bitMesh.frustumCulled = false; for (let i = 0; i < BITN; i++) bitMesh.setColorAt(i, new THREE.Color(1, 1, 1)); scene.add(bitMesh);
const COL = { gem: L(0x8ff4ff), water: L(0xe8fffb), hit: L(0xffc07a), white: L(0xffffff), leaf: L(0xb6f07a), rock: L(0xc98f78) };
function spray(x, y, z, n, c, pow, up) {
  for (let i = 0; i < n && bits.length < BITN; i++) { const a = rand(0, 6.28), b = rand(0.3, 1) * pow; bits.push({ x, y, z, vx: Math.cos(a) * b, vy: rand(0.2, 1) * (up || pow), vz: Math.sin(a) * b, t: 0, life: rand(0.35, 0.8), s: rand(0.6, 1.5), c }); }
}
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3();
function drawInstances(dt, move) {
  gemMesh.count = gemInk.count = Math.min(gems.length, GEMN);
  for (let i = 0; i < gemMesh.count; i++) { const g = gems[i]; Q.setFromEuler(E.set(0, time * 2.4 + g.ph, 0.12));
    P3.set(g.x, g.y + Math.sin(time * 3 + g.ph) * 0.07, g.z); gemMesh.setMatrixAt(i, M4.compose(P3, Q, S3.setScalar(1))); gemInk.setMatrixAt(i, M4.compose(P3, Q, S3.setScalar(1.17))); }
  gemMesh.instanceMatrix.needsUpdate = gemInk.instanceMatrix.needsUpdate = true;
  for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.t += dt; if (b.t > b.life) { bits.splice(i, 1); continue; } b.vy -= 9 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt + move * 0.6; }
  bitMesh.count = bits.length;
  bits.forEach((b, i) => { Q.setFromEuler(E.set(b.t * 8, b.t * 6, 0)); bitMesh.setMatrixAt(i, M4.compose(P3.set(b.x, b.y, b.z), Q, S3.setScalar(b.s * (1 - b.t / b.life)))); bitMesh.setColorAt(i, b.c); });
  bitMesh.instanceMatrix.needsUpdate = true; bitMesh.instanceColor.needsUpdate = true;
}

// 首頁棲木石
const perch = new THREE.Group(); { const bk = Baker(THREE), blob = flat(new THREE.IcosahedronGeometry(1, 2));
  bk.add(blob, T([0, -0.02, 0], [1.15, 0.5, 0.95]), p => p.y > 0.45 ? L(0x86b957) : L(0x7f9a9b)); bk.add(blob, T([0.95, -0.1, 0.35], [0.5, 0.3, 0.45]), 0x94aaa7); bk.add(blob, T([-0.95, -0.12, -0.2], [0.45, 0.32, 0.5]), 0x6f8a8c);
  const m = new THREE.Mesh(bk.build(), thingMat); m.add(new THREE.Mesh(m.geometry, inkThin)); perch.add(m); scene.add(perch); }
const PERCH_Y = 0.455;
// 故事角色：棲木旁的小水滴；醜泥怪身上黏著垃圾，撿一件少一件
const buddy = new THREE.Mesh(obj.drop, thingMat); buddy.add(new THREE.Mesh(obj.drop, inkThin)); buddy.scale.setScalar(0.38); scene.add(buddy);
const boss = new THREE.Group(), mudM = new THREE.Mesh(obj.mud, thingMat), sproutM = new THREE.Mesh(obj.sprout, thingMat), stuck = [];
mudM.add(new THREE.Mesh(obj.mud, inkBold)); sproutM.add(new THREE.Mesh(obj.sprout, inkThin)); boss.add(mudM, sproutM); boss.visible = false; scene.add(boss);
["tyre", "bottle", "bag", "can", "cup", "box", "bottle", "battery"].forEach((id, i) => { const a = i * 0.8 - 2.4, m = new THREE.Mesh(obj["trash_" + id], thingMat); m.position.set(Math.sin(a) * 1.0, 0.45 + (i % 3) * 0.55, Math.cos(a) * 0.95); if (Math.abs(a) < 0.7) m.position.y = 1.7; m.rotation.set(0.5, a, 0.4); m.scale.setScalar(0.62); mudM.add(m); stuck.push(m); });

// ---------- 景區 ----------
const ZONES = [
  { name: "晨光溪谷", top: 0x3fa9dc, low: 0xdcf5ea, sun: 0xfff6cf, deep: 0x127f98, shal: 0x62d4c6, land: 0xffffff, light: 0xffffff, star: 0 },
  { name: "夕照紅岩", top: 0x7a5fb5, low: 0xffbf8a, sun: 0xfff0a8, deep: 0x4a5f9c, shal: 0xf0a48c, land: 0xffc79a, light: 0xffe0c0, star: 0 },
  { name: "星夜水谷", top: 0x0b1546, low: 0x3f6fa8, sun: 0xf4f8ff, deep: 0x0d2f66, shal: 0x2f8fb0, land: 0x7f9fdc, light: 0xc4d6ff, star: 1 },
  { name: "霧起青林", top: 0x74b8b4, low: 0xe4f1dc, sun: 0xffffff, deep: 0x1c7a72, shal: 0x86d3a8, land: 0xcdeccb, light: 0xf4fff4, star: 0 }
].map(z => { for (const k of ["top", "low", "sun", "deep", "shal", "land", "light"]) z[k] = L(z[k]); return z; });
let zoneI = 0;
let clarity = 0.1;
const MURK = { deep: L(0x474628), shal: L(0x8d8450), land: L(0xb3a888), low: L(0xc9c3a4) }, CT = new THREE.Color();
function paint(z, k) {
  const dirt = 1 - clarity, to = (c, a, b, w) => c.lerp(CT.copy(a).lerp(b, w), k);
  skyU.top.value.lerp(z.top, k); to(skyU.low.value, z.low, MURK.low, dirt * 0.4); skyU.sunC.value.lerp(z.sun, k); skyU.star.value += (z.star - skyU.star.value) * k;
  to(waterU.deep.value, z.deep, MURK.deep, dirt * 0.95); to(waterU.shal.value, z.shal, MURK.shal, dirt * 0.95); waterU.fogC.value.copy(skyU.low.value); scene.fog.color.copy(skyU.low.value);
  to(landMat.color, z.land, MURK.land, dirt * 0.55); hemi.color.lerp(z.light, k); sun.color.lerp(z.light, k);
}
paint(ZONES[0], 1);

// ---------- 遊戲狀態 ----------
let state = "menu", time = 0, blend = 0, yaw = -0.35, yawV = 0, hop = -1, blinkAt = 2, blink = -1, shake = 0, freeze = 0, slow = 1;
let scroll = 0, look = { x: 0, y: 1 }, flapPh = 0;
const fly = { x: 0, y: 0.9, tx: 0, ty: 2.4, vx: 0, vy: 0, dive: -1, base: 2.4 };
const route = []; // 最近的安全點，供測試檢查
let run = newRun();
function newRun() {
  return { speed: TUNE.speed0, dist: 0, score: 0, gems: 0, fish: 0, near: 0, bursts: 0, hearts: 3, gauge: 0, combo: 0, comboT: 0, best: 0, safe: 0, burst: 0, next: 45, px: 0, py: 2.4, pd: 20, beat: 0, last: "", heartAt: 160, tipT: 0, told: {}, mode: "free", ch: 0, trash: 0, picked: [], notes: 0, noteOut: false, noteAt: 60, before: "" };
}
const story = () => run.mode === "story", chapter = () => CHAPTERS[run.ch];
const vAt = d => story() ? 11 + run.ch * 0.8 + Math.min(3, d * 0.004) : Math.min(TUNE.speedMax, TUNE.speed0 + d * TUNE.ramp);
const CLEAR = [[0.05, 0.3], [0.3, 0.48], [0.48, 0.68], [0.55, 0.72], [0.25, 1]], STORY_LEN = 380;
const wantClear = () => { if (state === "menu") return Math.max(0.12, save.ch / CHAPTERS.length); if (!story()) return Math.min(1, 0.35 + run.trash * 0.05); const [a, b] = CLEAR[run.ch]; return a + (b - a) * Math.min(1, run.trash / chapter().goal); };
const mult = () => 1 + Math.min(4, Math.floor(run.combo / 10));

// 關卡導演：先決定一條安全路線，再把障礙放在路線之外，所以每一關都過得去
function director() {
  while (run.next < run.dist + TUNE.spawn) {
    const d = run.next, z = -(d - run.dist), n = run.beat++, hard = story() ? 0.08 + run.ch * 0.12 : smooth(0, 1800, d), reach = mixN(2.6, 3.6, hard);
    let nx = clamp(run.px + rand(-reach, reach), -3.7, 3.7), ny = clamp(run.py + rand(-1.4, 1.4), 1.3, 4.3), kind;
    if (n < 2) kind = "none";
    else if (story() && run.notes < 3 && !run.noteOut && d > run.noteAt) { kind = "drop"; run.noteOut = true; }
    else if (run.hearts < 3 && d > run.heartAt) { kind = "fish"; run.heartAt = d + (story() ? 200 : 450); }
    else if (n === 2) kind = "trash";
    else if (run.last === "trash" || run.last === "fish") kind = run.last === "trash" && run.before !== "trash" && Math.random() < 0.6 ? "trash" : "none";
    else {
      let bag = ["spire", "spire", "low", "ring", "trash", "trash"];
      if (story()) { if (run.ch > 0) bag.push("high"); if (run.ch > 2) bag.push("spout", "spout"); if (run.ch > 3) bag.push("gate"); bag.push("trash"); }
      else { if (d > 120) bag.push("high", "spire"); if (d > 420) bag.push("spout", "spout", "high"); if (d > 850) bag.push("gate", "spout"); }
      do kind = pick(bag); while (kind === run.last && kind !== "spire");
    }
    if (kind === "low") { ny = rand(3.1, 4.2); spawn("log", 0, rand(0.7, 1.2), z); }
    if (kind === "high") { ny = rand(1.2, 1.7); spawn("log", 0, rand(3.5, 4), z); }
    if (kind === "gate") { ny = 2.7; spawn("log", 0, 0.75, z); spawn("log", 0, 4.75, z); }
    if (kind === "spire" || kind === "spout") {
      const slots = [-4.7, -2.4, 0, 2.4, 4.7].filter(x => Math.abs(x - nx) > 2).sort(() => Math.random() - 0.5), many = 1 + Math.round(rand(0, 1) + hard * 1.3);
      slots.slice(0, many).forEach(x => { const X = x + rand(-0.2, 0.2), Z = z + rand(-1.5, 1.5);
        if (kind === "spire") spawn("spire", X, 0, Z, { r: rand(0.85, 1.1), h: Math.random() < 0.3 ? rand(2, 2.8) : rand(5, 7) }); else spawn("spout", X, 0, Z, { h: 1 }); });
    }
    if (kind === "ring") spawn("ring", nx, ny, z);
    if (kind === "drop") { ny = clamp(ny, 1.6, 3.4); spawn("drop", nx, ny, z); }
    if (kind === "trash") { nx = clamp(nx, -3.4, 3.4); ny = 1.5; spawn("trash", nx, 0, z, { id: pick(story() ? chapter().trash : TRASH.map(t => t.id)) }); }
    if (kind === "fish") { nx = clamp(nx, -3, 3); ny = 1.9; spawn("fish", nx, 0.1, z); }
    // 沿安全路線擺水晶，順便指路
    if (n % 5 !== 4) { const cnt = kind === "fish" || kind === "trash" ? 3 : 5; for (let i = 0; i < cnt; i++) { const f = 0.3 + 0.6 * i / (cnt - 1), k = smooth(0, 1, f); gems.push({ x: mixN(run.px, nx, k), y: mixN(run.py, ny, k), z: -(mixN(run.pd, d, f) - run.dist), ph: i * 0.5 }); } }
    route.push({ d, x: nx, y: ny, kind }); if (route.length > 30) route.shift();
    run.px = nx; run.py = ny; run.pd = d; run.before = run.last; run.last = kind;
    const v = vAt(d);
    run.next += v * mixN(TUNE.beatTime0, TUNE.beatTime1, hard) + (kind === "fish" ? v * 0.5 : kind === "trash" ? v * 0.2 : 0);
  }
}

// ---------- 計分與回饋 ----------
function pop(text, x, y, z, color) {
  P3.set(x, y, z).project(camera); if (Math.abs(P3.x) > 1.2) return;
  const b = document.createElement("b"); b.textContent = text; b.style.left = (P3.x + 1) * 50 + "%"; b.style.top = (1 - P3.y) * 50 + "%"; b.style.color = color || "#fff";
  $("pops").appendChild(b); setTimeout(() => b.remove(), 800);
}
function points(n) { const p = n * mult() * (run.burst > 0 ? 2 : 1); run.score += p; return p; }
function charge(n) { if (run.burst > 0) return; const was = run.gauge; run.gauge = Math.min(100, run.gauge + n); if (was < 100 && run.gauge === 100) { tone(note(12), 0.4, 0.15, "triangle"); if (!save.burstEver) tip(touch ? "能量滿了！按右下的水晶綻放" : "能量滿了！按 E 或右下的水晶綻放", 6); } }
function chain(n) { run.combo += n; run.comboT = TUNE.comboHold; run.best = Math.max(run.best, run.combo); }
function tip(text, sec) { $("tip").textContent = text; $("tip").hidden = false; run.tipT = sec; }
let touch = matchMedia("(pointer: coarse)").matches;

function hurt(e) {
  if (run.burst > 0) { // 綻放中直接撞碎
    if (!e.smashed) { e.smashed = true; const p = points(50); pop("+" + p, fly.x, fly.y + 0.8, 0, "#ffe08a"); spray(fly.x, fly.y, -0.6, 22, e.type === "spout" ? COL.water : COL.rock, 6); sfx.hit(); shake = 0.25; if (e.type !== "log") e.g.visible = false; else e.fall = 0.01; }
    return;
  }
  if (run.safe > 0) return;
  run.hearts--; run.safe = 1.8; run.combo = 0; shake = 0.6; freeze = 0.09; fly.dive = -1; e.done = true;
  spray(fly.x, fly.y, 0, 18, COL.hit, 5); sfx.hit(); if (touch && navigator.vibrate) try { navigator.vibrate(60); } catch (x) {}
  $("flash").animate([{ opacity: 0.9 }, { opacity: 0 }], 450);
  if (run.hearts <= 0) finish(false);
}
function burst() {
  if (state !== "play" || run.gauge < 100 || run.burst > 0) return;
  run.gauge = 0; run.burst = TUNE.burstTime; run.bursts++; save.burstEver++; $("tip").hidden = true; sfx.burst(); spray(fly.x, fly.y, 0, 40, COL.gem, 7); shake = 0.2;
}
function pickTrash(e) {
  const t = TRASH.find(x => x.id === e.id); e.done = true; e.g.visible = false; run.trash++; run.picked.push(t.id); save.trashEver++; save.seen[t.id] = 1;
  chain(3); charge(15); pop("撿起" + t.name + " +" + points(100), fly.x, 1.5, 0, "#b6f07a"); sfx.fish(); spray(e.x, 0.3, 0, 14, COL.leaf, 4, 6);
  tip(t.name + "：" + t.bin, 2.6);
}
function dive() { if (state !== "play" || fly.dive >= 0 || slow < 0.5) return; fly.dive = 0; fly.base = fly.y; fly.wet = false; sfx.dive(); }

// ---------- 每格更新 ----------
function updatePlay(dt) {
  const v = run.speed * (run.burst > 0 ? 1.25 : 1), move = v * dt;
  run.dist += move; run.score += move * (run.burst > 0 ? 2 : 1); run.speed = vAt(run.dist);
  run.safe = Math.max(0, run.safe - dt);
  if (run.burst > 0) { run.burst -= dt; if (run.burst <= 0) { run.burst = 0; run.safe = 1.2; } }
  if (run.combo && (run.comboT -= dt) <= 0) run.combo = 0;
  if (run.tipT > 0 && (run.tipT -= dt) <= 0) $("tip").hidden = true;
  director();

  // 操控
  const kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), ky = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);
  fly.tx = clamp(fly.tx + kx * 10 * dt, -TUNE.xMax, TUNE.xMax); fly.ty = clamp(fly.ty + ky * 8 * dt, TUNE.yMin, TUNE.yMax);
  const ox = fly.x, oy = fly.y, k = 1 - Math.exp(-8.5 * dt);
  fly.x += (fly.tx - fly.x) * k;
  let depth = 0;
  if (fly.dive >= 0) {
    fly.dive += dt; const t = fly.dive; depth = smooth(0, 0.24, t) * (1 - smooth(0.5, 0.88, t)); fly.base += (fly.ty - fly.base) * k; fly.y = mixN(fly.base, 0.38, depth);
    if (!fly.wet && depth > 0.9) { fly.wet = true; spray(fly.x, 0.1, 0, 20, COL.water, 3.5, 6); sfx.splash(); }
    if (t > 0.95) fly.dive = -1;
  } else fly.y += (fly.ty - fly.y) * k;
  fly.vx = mixN(fly.vx, (fly.x - ox) / Math.max(dt, 1e-3), 0.25); fly.vy = mixN(fly.vy, (fly.y - oy) / Math.max(dt, 1e-3), 0.25);

  // 水晶
  const reach = run.burst > 0 ? 5.5 : 0;
  for (let i = gems.length - 1; i >= 0; i--) {
    const g = gems[i], z0 = g.z; g.z += move;
    let dx = g.x - fly.x, dy = g.y - fly.y;
    if (reach && g.z > -14 && Math.hypot(dx, dy) < reach) { const p = 1 - Math.exp(-12 * dt); g.x -= dx * p; g.y -= dy * p; dx *= 1 - p; dy *= 1 - p; }
    if (z0 < 0.7 && g.z > -0.7 && dx * dx + dy * dy < 0.95) {
      gems.splice(i, 1); run.gems++; chain(1); points(10); charge(4); sfx.gem(run.combo); spray(g.x, g.y, 0, 5, COL.gem, 2.5);
      if (run.combo % 10 === 0 && run.combo <= 40) pop("連擊 ×" + mult(), fly.x, fly.y + 0.9, 0, "#ffe08a");
    } else if (g.z > 6) gems.splice(i, 1);
  }
  // 障礙、魚、花圈
  const R = TUNE.birdR;
  for (let i = things.length - 1; i >= 0; i--) {
    const e = things[i], z0 = e.z; e.z += move; e.g.position.z = e.z;
    const dx = Math.abs(e.x - fly.x), near = z0 <= 0 && e.z > 0; // 剛好越過小鳥
    let gap = 9; // 與障礙表面的距離
    if (e.type === "spire") {
      const rr = fly.y > e.h ? 0 : e.r * (1 - 0.55 * fly.y / e.h), side = fly.y > e.h ? Math.hypot(dx * 0.6, fly.y - e.h) : dx - rr;
      gap = side; if (!e.done && !e.smashed && e.z > -(rr * 0.8 + 0.2) && z0 < rr * 0.8 + 0.2 && gap < R * 0.85) hurt(e);
    } else if (e.type === "log") {
      if (e.fall) { e.fall += dt * 14; e.y -= e.fall * dt; e.g.position.y = e.y; e.g.rotation.z += dt; }
      gap = Math.abs(e.y - fly.y) - 0.42; if (!e.done && !e.smashed && e.z > -0.5 && z0 < 0.5 && gap < R * 0.8) hurt(e);
    } else if (e.type === "spout") {
      const h = 0.5 + 4.6 * smooth(-0.35, 0.6, Math.sin(time * 2.1 + e.ph)); e.h = h; e.g.userData.main.scale.set(1, h, 1); e.g.userData.main.rotation.y = time * 3;
      gap = fly.y > h ? Math.hypot(dx * 0.5, fly.y - h) : dx - 0.68; if (!e.done && !e.smashed && e.z > -0.7 && z0 < 0.7 && gap < R * 0.8) hurt(e);
    } else if (e.type === "fish") {
      const leap = Math.max(0, Math.sin(time * 3 + e.ph)), m = e.g.userData.main, r = e.g.userData.ring; m.position.y = leap * 0.7; m.rotation.x = Math.cos(time * 3 + e.ph) * 0.8;
      const ready = e.z > -(v * 0.5 + 1) && e.z < -v * 0.12 && dx < 1.4; r.scale.setScalar(ready ? 1.35 : 1 + Math.sin(time * 5) * 0.12); r.material.color.copy(ready ? COL.hit : COL.white);
      if (!e.done && e.z > -v * 1.9 && !run.told.fish) { run.told.fish = 1; tip("有小魚！俯衝吃一條，恢復一顆愛心", 3); }
      if (!e.done && depth > 0.6 && e.z > -1.7 && z0 < 1.3 && dx < 1.4) { e.done = true; e.g.visible = false; run.fish++; chain(3); charge(10); run.hearts = Math.min(3, run.hearts + 1); pop("吃飽了，體力恢復", fly.x, 1.4, 0, "#ff9aa5"); sfx.fish(); spray(fly.x, 0.4, 0, 14, COL.hit, 4, 6); }
    } else if (e.type === "ring") {
      e.g.rotation.z = time * 0.7;
      if (near && Math.hypot(dx, e.y - fly.y) < 1.45) { chain(2); charge(12); pop("穿越 +" + points(50), fly.x, fly.y + 0.8, 0, "#b6f07a"); sfx.ring(); spray(fly.x, fly.y, 0, 18, COL.leaf, 5); }
    } else if (e.type === "trash") {
      const m = e.g.userData.main, r = e.g.userData.ring; m.position.y = Math.sin(time * 2.4 + e.ph) * 0.07; m.rotation.set(Math.sin(time * 1.7 + e.ph) * 0.12, e.ph + time * 0.3, Math.sin(time * 2 + e.ph) * 0.12);
      const ready = e.z > -(v * 0.5 + 1) && e.z < -v * 0.12 && dx < 1.5; r.scale.setScalar(ready ? 1.35 : 1 + Math.sin(time * 5) * 0.12); r.material.color.copy(ready ? COL.hit : COL.white);
      if (!e.done && save.trashEver < 2 && e.z > -v * 2.2 && !run.told.trash) { run.told.trash = 1; tip(touch ? "飛到垃圾上方點一下，俯衝把它叼起來" : "飛到垃圾上方，點擊或按空白鍵俯衝叼起來", 3); }
      if (!e.done && e.z > -1.8 && z0 < 1.3 && (((depth > 0.6 || fly.y < 1.25) && dx < 1.5) || (run.burst > 0 && dx < 4))) pickTrash(e);
    } else if (e.type === "drop") {
      e.g.rotation.y = Math.sin(time * 1.5) * 0.5; e.g.position.y = e.y + Math.sin(time * 3) * 0.1;
      if (!e.done && e.z > -1 && z0 < 1 && Math.hypot(dx, e.y - fly.y) < 1.7) { e.done = true; e.g.visible = false; run.noteOut = false; run.noteAt = run.dist + 100; run.notes++; spray(e.x, e.y, 0, 24, COL.gem, 5); openNote(run.ch, run.notes - 1); }
      else if (near && !e.done) { run.noteOut = false; run.noteAt = 0; }
    }
    if (near && !e.done && !e.smashed && run.safe <= 0 && run.burst <= 0 && gap < 1.05 && (e.type === "spire" || e.type === "log" || e.type === "spout")) { run.near++; charge(8); pop("驚險 +" + points(25), fly.x, fly.y + 0.8, 0, "#ffffff"); sfx.near(); }
    if (e.z > 9) { free(e); things.splice(i, 1); }
    if (state !== "play") return move;
  }
  if (story()) { if (run.dist > STORY_LEN && run.notes >= 3 && run.trash >= chapter().goal) chapterDone(); return move; }
  const zi = Math.floor(run.dist / TUNE.zoneLen) % ZONES.length;
  if (zi !== zoneI) { zoneI = zi; announce(ZONES[zi].name); }
  return move;
}
let zoneTimer = 0;
function announce(t) { $("zone").textContent = t; $("zone").classList.add("on"); clearTimeout(zoneTimer); zoneTimer = setTimeout(() => $("zone").classList.remove("on"), 1900); }

function pose(dt) {
  const air = blend, bob = calm ? 0 : 1, wf = run.burst > 0 ? 24 : fly.vy > 0.8 ? 19 : 11;
  flapPh += dt * wf;
  const diving = fly.dive >= 0 ? smooth(0, 0.15, fly.dive) * (1 - smooth(0.45, 0.7, fly.dive)) : 0;
  const pitch = air * (0.62 - clamp(fly.vy, -8, 8) * 0.05 + diving * 0.5), hopY = hop >= 0 ? Math.sin(clamp(hop / 0.55, 0, 1) * Math.PI) : 0;
  if (hop >= 0 && (hop += dt) > 0.55) hop = -1;
  holder.position.set(mixN(0, fly.x, air), mixN(PERCH_Y + hopY * 0.32, fly.y - 0.42 + Math.sin(time * 4) * 0.04 * bob, smooth(0, 0.6, air)), 0);
  holder.rotation.y = mixN(yaw, Math.PI, smooth(0, 1, air));
  tilt.rotation.set(pitch, 0, air * clamp(fly.vx * 0.075, -0.75, 0.75)); // 面向 -Z，所以正 z 旋轉等於往飛行方向右側壓低
  const spread = Math.max(air * (1 - diving * 0.65), hopY * 0.8), beatW = Math.sin(flapPh) * (0.5 * air + hopY * 0.5) * (1 - diving);
  bird.wings.forEach((w, i) => { const s = i ? 1 : -1; w.rotation.set(-pitch * spread, 0, s * (0.2 + Math.sin(time * 2.2) * 0.025 * bob + spread * 1.35 + beatW)); });
  bird.head.rotation.set(-pitch * 0.75 + Math.sin(time * 0.8) * 0.04 * bob, (1 - air) * Math.sin(time * 0.55) * 0.18 * bob, (1 - air) * Math.sin(time * 0.9) * 0.09 * bob);
  bird.body.scale.y = 1 + Math.sin(time * 2.4) * 0.012 * bob; bird.crystal.rotation.y = time * 0.9;
  bird.feet.rotation.x = air * 0.9; bird.feet.position.set(0, air * 0.22, -air * 0.1);
  if ((blinkAt -= dt) < 0) { blink = 0; blinkAt = rand(2, 5); }
  let ey = 1; if (blink >= 0) { blink += dt; ey = 1 - Math.sin(clamp(blink / 0.17, 0, 1) * Math.PI) * 0.92; if (blink > 0.17) blink = -1; }
  bird.eyes.forEach(e => e.scale.y = ey);
  holder.visible = !(state === "play" && run.safe > 0 && run.burst <= 0 && Math.floor(time * 14) % 2);
  shadow.position.set(holder.position.x, 0.05, 0); shadow.scale.setScalar(clamp(1.25 - fly.y * 0.13, 0.5, 1.2)); shadow.visible = air > 0.5;
  aura.visible = run.burst > 0 && state === "play"; if (aura.visible) { aura.position.set(fly.x, fly.y, 0); aura.scale.setScalar(run.burst < 1.5 && Math.floor(time * 10) % 2 ? 0.6 : 0.8 + Math.sin(time * 9) * 0.05); if (Math.random() < 0.6) spray(fly.x + rand(-0.5, 0.5), fly.y, 0.4, 1, COL.gem, 1); }
}
let W = 1, H = 1;
function frameCamera(dt) {
  const a = smooth(0, 1, blend), asp = W / H, tall = asp < 0.8, k = 1 - Math.exp(-7 * dt);
  look.x += (fly.x - look.x) * k; look.y += (fly.y - look.y) * k;
  const fol = tall ? 0.86 : 0.6, back = tall ? 7.4 : 5.9;
  const menuZ = tall ? 4.4 : 3.7, sx = calm ? 0 : shake * rand(-0.3, 0.3), sy = calm ? 0 : shake * rand(-0.3, 0.3);
  camera.position.set(mixN(0, look.x * fol, a) + sx, mixN(1.35, look.y * 0.62 + 2.75, a) + sy, mixN(menuZ, back, a));
  P3.set(mixN(0, look.x * (fol + 0.1), a), mixN(1.12, look.y * 0.66 + 0.75, a), mixN(0, -7, a)); camera.lookAt(P3);
  camera.rotation.z += calm ? 0 : -fly.vx * 0.006 * a;
  const base = tall ? 62 : 54; camera.fov = mixN(tall ? 42 : 38, base + smooth(13, 27, run.speed) * 9 + (run.burst > 0 ? 8 : 0), a);
  const m = 1 - a; camera.setViewOffset(W, H, W > 720 ? -W * 0.17 * m : 0, W > 720 ? 0 : H * 0.235 * m, W, H);
  camera.updateProjectionMatrix(); sky.position.copy(camera.position); shake = Math.max(0, shake - dt * 1.7);
  bend.value.set(calm ? 0 : Math.sin(run.dist * 0.006) * 0.0016 * a, -0.0011 * a);
}

const heartSvg = '<svg width="24" height="24" viewBox="0 0 24 24"><path d="M12 21C3 14 1 10 3 6c2-4 7-3 9 1 2-4 7-5 9-1s0 8-9 15z"/></svg>';
let shown = {};
function put(id, v, fn) { if (shown[id] !== v) { shown[id] = v; fn ? fn(v) : $(id).textContent = v; } }
function hud() {
  put("score", Math.floor(run.score).toLocaleString()); put("meta", story() ? `垃圾 ${Math.min(run.trash, chapter().goal)}/${chapter().goal}・筆記 ${run.notes}/3` : `${Math.floor(run.dist)} 公尺・垃圾 ${run.trash}`); put("clear", Math.round(clarity * 100), p => { $("clear").firstElementChild.style.width = p + "%"; $("clear").setAttribute("aria-label", `河水清澈度 ${p}%`); });
  put("combo", run.combo > 1 ? `連擊 ${run.combo}　×${mult()}` : "");
  put("hearts", run.hearts, n => $("hearts").innerHTML = [0, 1, 2].map(i => i < n ? heartSvg : heartSvg.replace("<svg", '<svg class="off"')).join(""));
  put("burst", Math.round(run.burst > 0 ? run.burst / TUNE.burstTime * 100 : run.gauge), p => { $("burst").style.setProperty("--p", p + "%"); });
  put("full", run.gauge >= 100, f => $("burst").classList.toggle("full", f));
}

function step(dt) {
  time += dt; let move = 0;
  if (freeze > 0) { freeze -= dt; dt *= 0.05; }
  if (slow < 1) slow = Math.min(1, slow + dt * 0.9);
  if (state === "play") { move = updatePlay(dt * slow); hud(); }
  if (state === "pause" || state === "card") return;
  clarity += (wantClear() - clarity) * (1 - Math.exp(-1.5 * dt)); actors(dt);
  blend = clamp(blend + (state === "play" ? dt / 1.1 : -dt / 0.9), 0, 1);
  if (state !== "play") { if (!dragging) yawV *= Math.exp(-3 * dt); yaw += dragging ? 0 : yawV * dt; }
  perch.position.z += state === "play" ? move : 0; if (state === "play" && perch.position.z > 12) perch.visible = false;
  if (state !== "play") { perch.visible = true; perch.position.z = 0; }
  scroll += move; waterU.dist.value = scroll % 4096; waterU.t.value = time;
  for (const b of banks) { b.position.z += move; if (b.position.z > 45) b.position.z -= LEN * 5; }
  paint(ZONES[zoneI], 1 - Math.exp(-1.6 * dt)); pose(dt); frameCamera(dt); drawInstances(dt, move);
}

function actors() {
  const calmV = calm ? 0 : 1; buddy.visible = state !== "play" && blend < 0.3; buddy.position.set(-0.6, 0.82 + Math.sin(time * 2.2) * 0.06 * calmV, 0.25); buddy.rotation.y = 0.35;
  const mudOn = story() && !!chapter().boss && state !== "menu" && state !== "over"; boss.visible = mudOn || (state === "over" && healed); if (!boss.visible) return;
  sproutM.visible = healed; mudM.visible = !healed; const left = 1 - Math.min(1, run.trash / chapter().goal); stuck.forEach((m, i) => m.visible = i < Math.round(left * stuck.length));
  if (state === "play") { boss.position.set(Math.sin(time * 0.6) * 1.6, 1.2 + Math.sin(time * 1.3) * 0.5, -62); boss.scale.setScalar(3 + left * 3.4); boss.rotation.y = Math.sin(time * 0.8) * 0.2; }
  else { const s = healed ? 0.25 : 0.42 + left * 0.12, hopB = healed ? Math.abs(Math.sin(time * 4)) * 0.12 * calmV : 0; boss.position.set(healed ? 0.68 : 0.86, (healed ? 0.38 : 0.12) + hopB, healed ? 0.1 : -0.9); boss.scale.setScalar(s); boss.rotation.y = -0.3; }
}
let healed = false;

// ---------- 介面流程 ----------
const show = id => { for (const s of ["menu", "hud", "pause", "over", "card", "talk", "quiz", "book"]) $(s).hidden = !(s === id || (s === "hud" && (id === "pause" || id === "card"))); $("corner").hidden = !["menu", "over", "talk", "quiz"].includes(id); };
const questHtml = (list, res) => list.map(q => `<li class="${res && q.ok ? "done" : ""}"><span>${q.text}${res ? `（${Math.min(q.val, q.goal)}/${q.goal}）` : ""}</span><b>${res && q.ok ? "完成 " : ""}+${q.pay} 水晶</b></li>`).join("");
const questNow = () => activeQuests().map(k => ({ k, text: QUESTS[k].text(goal(k)), goal: goal(k), pay: reward(k) }));
function menu(msg) {
  state = "menu"; show("menu"); $("say").textContent = msg || "";
  $("bank").textContent = `水晶 ${save.bank}` + (save.best ? `・最高 ${save.best.toLocaleString()} 分` : "");
  const all = save.ch >= CHAPTERS.length; healed = all; $("btn-play").textContent = all ? "重溫故事" : save.ch ? "繼續第 " + (save.ch + 1) + " 章" : "開始故事";
  $("btn-book").textContent = "河川筆記 " + bookCount() + "/" + (CHAPTERS.length * 3 + TRASH.length);
  $("chapters").innerHTML = CHAPTERS.map((c, i) => `<li><button id="ch-${i}" data-ch="${i}" ${i > save.ch ? "disabled" : ""}><b>${i + 1}</b><span>${i > save.ch ? "完成前一章後開放" : c.name}</span><small>${i < save.ch ? "已完成" : ""}</small></button></li>`).join("");
  $("skins").innerHTML = BIRD_SKINS.map(s => { const own = save.owned.includes(s.id), hex = n => "#" + n.toString(16).padStart(6, "0");
    return `<button id="skin-${s.id}" data-skin="${s.id}" aria-pressed="${save.skin === s.id}"><i style="background:linear-gradient(135deg,${hex(s.headLight)},${hex(s.head)} 45%,${hex(s.wing)})"></i>${s.name}<small>${save.skin === s.id ? "使用中" : own ? "已擁有" : s.cost + " 水晶"}</small></button>`; }).join("");
}
$("skins").onclick = e => {
  const b = e.target.closest("[data-skin]"); if (!b) return; audioOn();
  const s = BIRD_SKINS.find(x => x.id === b.dataset.skin); let msg = "";
  if (!save.owned.includes(s.id)) { if (save.bank < s.cost) { menu(`${s.name}還差 ${s.cost - save.bank} 顆水晶`); $("skin-" + s.id).focus(); return; } save.bank -= s.cost; save.owned.push(s.id); msg = `換上${s.name}了`; }
  save.skin = s.id; store(); dress(s.id); hop = 0; sfx.chirp(); menu(msg); $("skin-" + s.id).focus();
};
// 對話：lines 為 [角色, 台詞]
let nextLine = null, skipTalk = null;
function talk(lines, done) {
  state = "talk"; let i = -1; yaw = -0.25; yawV = 0;
  nextLine = () => { if (++i >= lines.length) return done(); const [w, t] = lines[i]; if (w === "sprout" && !healed) { healed = true; sfx.burst(); spray(0.9, 1, 0.2, 40, COL.leaf, 4); }
    show("talk"); $("talk-face").innerHTML = WHO[w].svg; $("talk-name").textContent = WHO[w].name; $("talk-text").textContent = t; $("btn-next").textContent = i === lines.length - 1 ? "好" : "下一句"; if (w === "bird") { hop = 0; sfx.chirp(); } $("btn-next").focus({ preventScroll: true }); };
  skipTalk = () => { if (lines.some(l => l[0] === "sprout")) healed = true; done(); }; nextLine();
}
function openNote(c, i) {
  const n = CHAPTERS[c].notes[i]; save.notes[c + "-" + i] = 1; store(); state = "card"; show("card"); sfx.ring();
  $("card-title").textContent = n.t; $("card-text").textContent = n.b; $("card-src").textContent = n.src ? "資料來源：" + n.src : ""; $("card-no").textContent = `河川筆記 ${i + 1}/3`; $("btn-card").focus();
}
const mixUp = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
const sortQuiz = ids => { const id = pick(ids.length ? ids : TRASH.map(z => z.id)), t = TRASH.find(x => x.id === id); return { q: `撿到的「${t.name}」該怎麼處理？`, a: t.bin, x: t.other, why: t.fact }; };
// 答對才能繼續；第一次就答對多拿水晶
function quiz(list, done) {
  state = "talk"; let i = -1, bonus = 0;
  const ask = () => { if (++i >= list.length) return done(bonus); const z = list[i]; let miss = 0; show("quiz"); $("quiz-no").textContent = list.length > 1 ? `河川問答 ${i + 1}/${list.length}` : "河川問答"; $("quiz-q").textContent = z.q; $("quiz-say").textContent = ""; $("btn-quiz").hidden = true;
    $("quiz-a").replaceChildren(...mixUp([z.a, ...z.x]).map((t, k) => { const b = document.createElement("button"); b.textContent = t; b.id = "ans-" + k; b.onclick = () => {
      if (t !== z.a) { miss++; b.disabled = true; b.className = "no"; $("quiz-say").textContent = "再想一想，飛行時的筆記和提示有線索。"; sfx.wrong(); return; }
      const g = miss ? 10 : 20; bonus += g; b.className = "yes"; for (const o of $("quiz-a").children) o.disabled = true; $("quiz-say").textContent = `答對了，+${g} 水晶。${z.why}`; hop = 0; sfx.fish(); $("btn-quiz").hidden = false; $("btn-quiz").focus({ preventScroll: true }); }; return b; })); };
  $("btn-quiz").onclick = ask; ask();
}
const bookCount = () => Object.keys(save.notes).length + Object.keys(save.seen).length;
function book() {
  const item = (on, t, b, src) => { const d = document.createElement("article"); d.className = on ? "" : "off"; for (const [tag, x] of [["h4", on ? t : "還沒找到"], ["p", on ? b : ""], ["small", on && src ? "資料來源：" + src : ""]]) if (x) { const e = document.createElement(tag); e.textContent = x; d.append(e); } return d; };
  const box = $("book-list"); box.replaceChildren();
  CHAPTERS.forEach((c, i) => { const h = document.createElement("h3"); h.textContent = `第 ${i + 1} 章　${i <= save.ch ? c.name : "未開放"}`; box.append(h, ...c.notes.map((n, k) => item(save.notes[i + "-" + k], n.t, n.b, n.src))); });
  const h = document.createElement("h3"); h.textContent = "垃圾圖鑑"; box.append(h, ...TRASH.map(t => item(save.seen[t.id], t.name, t.bin + "。" + t.fact, t.src))); show("book"); $("btn-shut").focus();
}
function playChapter(i, quick) {
  audioOn(); clearAll(); run = newRun(); run.mode = "story"; run.ch = i; zoneI = CHAPTERS[i].zone; healed = false; state = "talk";
  quick ? start("story", i) : talk(CHAPTERS[i].intro, () => start("story", i));
}
function chapterDone() {
  state = "talk"; run.burst = 0; sfx.burst(); $("tip").hidden = true; show("none"); const c = chapter(), i = run.ch;
  setTimeout(() => { clearAll(); talk(c.outro, () => quiz([c.quiz, sortQuiz(run.picked)], bonus => {
    const last = i === CHAPTERS.length - 1, pay = run.gems + bonus + 30; save.ch = Math.max(save.ch, i + 1); save.bank += pay; store(); state = "over"; show("over"); sfx.fish();
    $("over-title").textContent = last ? "景美溪亮起來了" : `第 ${i + 1} 章完成`; $("over-score").textContent = "";
    stats([["件垃圾", run.trash], ["則筆記", 3], ["水晶", run.gems], ["河水清澈", Math.round(CLEAR[i][1] * 100) + "%"]]); $("over-q").hidden = true;
    $("over-bank").textContent = `帶回 ${pay} 顆水晶，共有 ${save.bank} 顆`; $("over-real").hidden = !last;
    $("btn-again").textContent = last ? "自由飛行" : "下一章"; $("btn-again").onclick = () => last ? start("free") : playChapter(i + 1); $("btn-again").focus({ preventScroll: true });
  })); }, 900);
}
const stats = a => { $("over-stats").innerHTML = a.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(""); };
function start(mode, ch) {
  audioOn(); clearAll(); route.length = 0; run = newRun(); run.mode = mode === "story" ? "story" : "free"; run.ch = ch || 0; run.speed = vAt(0); shown = {}; healed = false; zoneI = story() ? chapter().zone : 0; spoutMat.color.copy(L(story() ? 0x6b5a3c : 0xffffff)); Object.assign(fly, { x: 0, y: 0.9, tx: 0, ty: 2.4, vx: 0, vy: 0, dive: -1 });
  state = "play"; slow = 1; show("hud"); sfx.chirp(); hud(); announce(story() ? chapter().name : ZONES[0].name);
  tip(touch ? "在畫面上拖曳，控制小藍鳥" : "移動滑鼠或用方向鍵，控制小藍鳥", 3); document.activeElement && document.activeElement.blur();
}
function finish(quit) {
  const st = story(), i = run.ch; state = "over"; sfx.over(); run.burst = 0; $("tip").hidden = true; $("over-real").hidden = true; yaw = 0.3; yawV = 0;
  const sc = Math.floor(run.score), rec = !st && sc > save.best, qs = st ? [] : questNow().map(q => { const val = Math.floor(run[q.k]); return Object.assign(q, { val, ok: val >= q.goal }); });
  let pay = run.gems; for (const q of qs) if (q.ok) { pay += q.pay; save.tiers[q.k] = tier(q.k) + 1; }
  save.bank += pay; if (!st) save.best = Math.max(save.best, sc); store();
  const result = bonus => {
    state = "over"; if (bonus) { save.bank += bonus; pay += bonus; store(); } show("over");
    $("over-title").textContent = rec ? "新紀錄！" : quit ? "這趟結束" : "小藍鳥累了"; $("over-score").textContent = st ? "" : sc.toLocaleString();
    stats(st ? [["件垃圾", run.trash + "/" + chapter().goal], ["則筆記", run.notes + "/3"], ["水晶", run.gems]] : [["公尺", Math.floor(run.dist)], ["件垃圾", run.trash], ["水晶", run.gems], ["最長連擊", run.best]]);
    $("over-q").hidden = st; $("over-quests").innerHTML = questHtml(qs, true); $("over-bank").textContent = `帶回 ${pay} 顆水晶，共有 ${save.bank} 顆`;
    $("btn-again").textContent = st ? "再試一次" : "再飛一次"; $("btn-again").onclick = () => st ? playChapter(i, true) : start("free"); $("btn-again").focus({ preventScroll: true });
  };
  setTimeout(() => { if (state !== "over") return; clearAll(); if (st) return result(0);
    const known = CHAPTERS.slice(0, save.ch).map(c => c.quiz); quiz([known.length && Math.random() < 0.5 ? pick(known) : sortQuiz(run.picked)], result); }, quit ? 0 : 650);
}
function pause() { if (state === "play") { state = "pause"; show("pause"); $("btn-resume").focus(); } }
function resume() { if (state !== "pause") return; audioOn(); state = "play"; slow = 0.15; show("hud"); $("btn-resume").blur(); }
function closeCard() { if (state !== "card") return; state = "play"; slow = 0.15; run.safe = Math.max(run.safe, 1); show("hud"); $("btn-card").blur(); }
$("btn-play").onclick = () => playChapter(save.ch >= CHAPTERS.length ? 0 : save.ch); $("btn-free").onclick = () => start("free"); $("btn-book").onclick = book; $("btn-shut").onclick = () => menu(); $("btn-card").onclick = closeCard; $("btn-next").onclick = () => nextLine(); $("btn-skip").onclick = () => skipTalk();
$("chapters").onclick = e => { const b = e.target.closest("[data-ch]"); if (b && !b.disabled) playChapter(+b.dataset.ch); };
$("btn-home").onclick = () => menu(); $("btn-pause").onclick = pause; $("btn-resume").onclick = resume; $("btn-quit").onclick = () => finish(true); $("burst").onclick = e => { burst(); e.currentTarget.blur(); };
function muteUi() { const i = '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M3 9h4l6-5v16l-6-5H3z"/>' + (save.mute ? '<path d="m16 9 6 6m0-6-6 6" stroke="currentColor" stroke-width="2"/>' : '<path d="M16 8c2 2 2 6 0 8m3-11c4 4 4 10 0 14" fill="none" stroke="currentColor" stroke-width="2"/>') + "</svg>"; for (const b of ["btn-mute", "btn-mute0"]) { $(b).innerHTML = i; $(b).setAttribute("aria-label", save.mute ? "開啟聲音" : "關閉聲音"); } }
$("btn-mute").onclick = $("btn-mute0").onclick = e => { save.mute = !save.mute; store(); audioOn(); if (master) master.gain.value = save.mute ? 0 : 0.5; muteUi(); e.currentTarget.blur(); };
muteUi();

// ---------- 輸入 ----------
const keys = {}, MAP = { ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down" };
addEventListener("keydown", e => {
  if (MAP[e.code]) { keys[MAP[e.code]] = true; if (state === "play") e.preventDefault(); }
  if (state === "play") { if (e.code === "Space") { e.preventDefault(); if (!e.repeat) dive(); } if (e.code === "KeyE") burst(); if (e.code === "KeyP" || e.code === "Escape") pause(); }
  else if (state === "pause" && !e.repeat && (e.code === "KeyP" || e.code === "Escape")) resume();
});
addEventListener("keyup", e => { if (MAP[e.code]) keys[MAP[e.code]] = false; });
const cv = renderer.domElement; let dragging = false, dn = null, activeId = null;
cv.addEventListener("pointerdown", e => {
  if (activeId !== null) { if (state === "play") dive(); return; } // 第二指點一下也能俯衝
  touch = e.pointerType !== "mouse"; activeId = e.pointerId; try { cv.setPointerCapture(e.pointerId); } catch (x) {}
  dn = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), far: 0 }; dragging = true; yawV = 0;
  if (state === "play" && !touch) dive();
});
cv.addEventListener("pointermove", e => {
  if (state === "play" && e.pointerType === "mouse") { fly.tx = clamp((e.clientX / W * 2 - 1) * 1.45, -1, 1) * TUNE.xMax; fly.ty = clamp(mixN(TUNE.yMax, TUNE.yMin, (e.clientY / H - 0.18) / 0.62), TUNE.yMin, TUNE.yMax); return; }
  if (!dn || e.pointerId !== activeId) return;
  const dx = e.clientX - dn.lx, dy = e.clientY - dn.ly; dn.lx = e.clientX; dn.ly = e.clientY; dn.far = Math.max(dn.far, Math.hypot(e.clientX - dn.x, e.clientY - dn.y));
  if (state === "play") { const s = 13 / Math.min(W, 560); fly.tx = clamp(fly.tx + dx * s, -TUNE.xMax, TUNE.xMax); fly.ty = clamp(fly.ty - dy * s * 0.8, TUNE.yMin, TUNE.yMax); }
  else { yaw += dx * 0.01; yawV = dx * 0.5; }
});
const up = e => { if (e.pointerId !== activeId) return; const tap = dn && dn.far < 12 && performance.now() - dn.t < 260; activeId = null; dragging = false; dn = null;
  if (e.type === "pointerup" && tap) { if (state === "play" && touch) dive(); else if (state !== "play" && hop < 0) { audioOn(); hop = 0; sfx.chirp(); } } };
cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
addEventListener("blur", () => { for (const k in keys) keys[k] = false; pause(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });

function resize() { W = innerWidth || 1; H = innerHeight || 1; renderer.setSize(W, H, false); camera.aspect = W / H; }
addEventListener("resize", resize); resize();

// ---------- 主迴圈 ----------
let last = 0, slowN = 0, frames = 0;
renderer.setAnimationLoop(now => {
  const raw = (now - last) / 1000; last = now; const dt = clamp(raw, 0, 0.05);
  step(dt); if (state !== "pause") music(); renderer.render(scene, camera);
  if (!document.hidden && raw < 0.2) { frames++; if (raw > 0.024) slowN++; if (frames === 90) { if (slowN > 55 && pixel > 1) { pixel = Math.max(1, pixel - 0.4); renderer.setPixelRatio(pixel); resize(); } frames = slowN = 0; } }
});
menu();
if (location.hostname === "localhost") window.__game = { playChapter, clear: () => clarity, route, step, start, dive, burst, fly, save, things: () => things, gems, run: () => run, state: () => state, render: () => renderer.render(scene, camera), info: () => renderer.info.render, finish, set: (a) => Object.assign(run, a), yaw: v => { yaw = v; } };
}
