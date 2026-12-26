// 遊戲手感（game feel）：音效、震動、粒子、設定
// 參考：game-feel skill 的「回饋分級」— 一般事件用小回饋，重要事件才用大回饋；
// 粒子使用物件池、數量有上限；提供減少動態／關閉音效與震動的選項。
import * as THREE from 'three';

// ---------------- 設定（localStorage 只作為個人偏好，讀寫都包 try/catch） ----------------
const KEY = 'jingmei-river-3d:settings';
const reduceDefault = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const settings = { sound: true, haptics: true, reduceMotion: reduceDefault, quality: 'auto' };
try { Object.assign(settings, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (_) { /* ignore */ }
export function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (_) { /* ignore */ }
}

// ---------------- 音效（WebAudio 即時合成，無外部音檔） ----------------
let ctx = null, master = null, ambient = null;
export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = settings.sound ? 0.6 : 0;
    master.connect(ctx.destination);
    startAmbient();
  }
  if (ctx.state === 'suspended') ctx.resume();
}
export function setSound(on) {
  settings.sound = on; saveSettings();
  if (master) master.gain.setTargetAtTime(on ? 0.6 : 0, ctx.currentTime, 0.05);
}
export function suspendAudio() { if (ctx && ctx.state === 'running') ctx.suspend(); }
export function resumeAudio() { if (ctx && ctx.state === 'suspended') ctx.resume(); }

function tone(freq, start, dur, { type = 'sine', vol = 0.3, slideTo = null } = {}) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(master);
  o.start(start); o.stop(start + dur + 0.02);
}
// 溪水環境音：濾波後的粉紅雜訊，音量很小
function startAmbient() {
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527;
    d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.11;
  }
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
  ambient = ctx.createGain(); ambient.gain.value = 0.0;
  src.connect(lp).connect(ambient).connect(master);
  src.start();
}
// 越靠近水面，水聲越明顯
export function setAmbient(level) {
  if (ambient) ambient.gain.setTargetAtTime(0.05 + level * 0.25, ctx.currentTime, 0.3);
}

export const sfx = {
  pop() { if (!ctx) return; const t = ctx.currentTime; tone(520, t, 0.09, { slideTo: 1100, vol: 0.25 }); tone(1400, t + 0.05, 0.06, { vol: 0.08 }); },
  chime() {
    if (!ctx) return; const t = ctx.currentTime;
    [1046.5, 1318.5, 1568, 2093].forEach((f, i) => tone(f, t + i * 0.07, 0.5, { type: 'triangle', vol: 0.18 }));
  },
  near() { if (!ctx) return; tone(880, ctx.currentTime, 0.18, { type: 'sine', vol: 0.08 }); },
  correct() { if (!ctx) return; const t = ctx.currentTime; tone(784, t, 0.12, { type: 'triangle', vol: 0.2 }); tone(1175, t + 0.1, 0.25, { type: 'triangle', vol: 0.2 }); },
  wrong() { if (!ctx) return; tone(220, ctx.currentTime, 0.25, { type: 'square', vol: 0.06, slideTo: 160 }); },
  tap() { if (!ctx) return; tone(1200, ctx.currentTime, 0.03, { vol: 0.06 }); },
  fanfare() {
    if (!ctx) return; const t = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((f, i) => tone(f, t + i * 0.11, i === 5 ? 0.7 : 0.18, { type: 'triangle', vol: 0.2 }));
  },
};

// ---------------- 震動回饋 ----------------
export function buzz(pattern) {
  if (!settings.haptics || !navigator.vibrate) return;
  try { navigator.vibrate(pattern); } catch (_) { /* ignore */ }
}

// ---------------- 粒子（物件池 + 上限） ----------------
export class Particles {
  constructor(scene, max = 160) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.ttl = new Float32Array(max);
    this.next = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    const c = document.createElement('canvas'); c.width = c.height = 32; // 圓形柔邊，不要方塊
    const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.45, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    const m = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 0.8, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    for (let i = 0; i < max; i++) this.pos[i * 3 + 1] = -9999;
    scene.add(this.points);
    this.active = 0;
    this._c = new THREE.Color();
  }
  burst(x, y, z, n, color, speed = 8, up = 6, ttl = 0.8) {
    if (settings.reduceMotion) n = Math.ceil(n / 3);
    this._c.set(color);
    for (let k = 0; k < n; k++) {
      const i = this.next; this.next = (this.next + 1) % this.max;
      const a = Math.random() * Math.PI * 2, e = Math.random() * 0.9;
      const s = speed * (0.4 + Math.random() * 0.6);
      this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
      this.vel[i * 3] = Math.cos(a) * Math.cos(e) * s;
      this.vel[i * 3 + 1] = up * (0.5 + Math.random());
      this.vel[i * 3 + 2] = Math.sin(a) * Math.cos(e) * s;
      this.col[i * 3] = this._c.r; this.col[i * 3 + 1] = this._c.g; this.col[i * 3 + 2] = this._c.b;
      this.life[i] = ttl * (0.7 + Math.random() * 0.5); this.ttl[i] = this.life[i];
    }
    this.active = 1.5;
  }
  update(dt) {
    if (this.active <= 0) return;
    this.active -= dt;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -9999; continue; }
      this.vel[i * 3 + 1] -= 14 * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const f = this.life[i] / this.ttl[i];
      this.col[i * 3] *= 0.98 + f * 0.02; this.col[i * 3 + 1] *= 0.98 + f * 0.02; this.col[i * 3 + 2] *= 0.98 + f * 0.02;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }
}

// 帶回彈的緩動（easeOutBack），用於擠壓伸展後回復
export function easeOutBack(x) {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}
