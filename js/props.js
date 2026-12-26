// 垃圾與小水滴的模型：程式產生，合併成單一幾何體，漂在水面時約 1 單位大
import * as THREE from 'three';
import { Baker, lin, trs } from './bird.js';

const L = (h) => lin(THREE, h), T = (p, s, r) => trs(THREE, p, s, r);
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const flat = (g) => { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); return g; };
const obj = {};
{
  const cyl = (a, b, h, n) => new THREE.CylinderGeometry(a, b, h, n || 12), box = new THREE.BoxGeometry(1, 1, 1), ball = new THREE.SphereGeometry(1, 12, 9), lay = [0, 0, Math.PI / 2 - 0.25];
  const B = (id, f) => { const b = Baker(THREE); f((g, p, sc, r, c) => b.add(g, T(p, sc, r), c)); obj["trash_" + id] = b.build(); };
  B("bottle", a => { a(cyl(0.2, 0.2, 0.7), [0, 0.12, 0], [1, 1, 1], lay, p => L(Math.abs(p.y) < 0.13 ? 0x2f8fe0 : 0xcdf0fa)); a(cyl(0.08, 0.2, 0.2), [-0.44, 0.23, 0], [1, 1, 1], lay, 0xcdf0fa); a(cyl(0.09, 0.09, 0.1), [-0.58, 0.26, 0], [1, 1, 1], lay, 0xff5a4f); });
  B("bag", a => { a(flat(new THREE.IcosahedronGeometry(1, 1)), [0, 0.2, 0], [0.46, 0.34, 0.4], [0.2, 0.4, 0], 0xfafafa); for (const s of [-1, 1]) a(new THREE.TorusGeometry(0.14, 0.035, 6, 12), [s * 0.16, 0.56, 0], [1, 1.3, 1], [0, 0.3, s * -0.3], 0xff8f9c); a(ball, [0, 0.22, 0.3], [0.2, 0.12, 0.12], [0, 0, 0], 0xff8f9c); });
  B("cup", a => { a(cyl(0.26, 0.18, 0.62), [0, 0.22, 0], [1, 1, 1], [0.2, 0, 0.5], p => L(p.y < 0.1 ? 0xb9783f : 0xf6e6cf)); a(cyl(0.29, 0.29, 0.06), [-0.16, 0.5, 0.05], [1, 1, 1], [0.2, 0, 0.5], 0xffffff); a(cyl(0.035, 0.035, 0.5), [-0.3, 0.74, 0.08], [1, 1, 1], [0.2, 0, 0.35], 0xff5a7d); });
  B("can", a => { a(cyl(0.2, 0.2, 0.58), [0, 0.14, 0], [1, 1, 1], lay, p => L(p.y > 0.05 ? 0xf04c3e : 0xffd65c)); for (const s of [-1, 1]) a(cyl(0.17, 0.17, 0.04), [s * 0.29, 0.14 - s * 0.075, 0], [1, 1, 1], lay, 0xdfe7ea); });
  B("box", a => { a(box, [0, 0.12, 0], [0.72, 0.24, 0.5], [0, 0.3, 0.08], 0xe2b87c); a(box, [-0.08, 0.42, -0.2], [0.72, 0.05, 0.5], [-0.9, 0.3, 0.08], 0xf0cf9a); a(ball, [0.08, 0.26, 0.05], [0.2, 0.08, 0.14], [0, 0, 0], 0xffffff); a(ball, [-0.14, 0.27, 0.05], [0.1, 0.07, 0.1], [0, 0, 0], 0x6fae45); });
  B("battery", a => { a(cyl(0.19, 0.19, 0.6), [0, 0.16, 0], [1, 1, 1], lay, p => L(p.y > 0.12 ? 0xe9b23c : 0x2b3038)); a(cyl(0.08, 0.08, 0.1), [-0.33, 0.25, 0], [1, 1, 1], lay, 0xdfe7ea); });
  B("tyre", a => { a(new THREE.TorusGeometry(0.42, 0.18, 9, 22), [0, 0.2, 0], [1, 1, 1], [1.2, 0, 0], 0x333941); for (let i = 0; i < 10; i++) a(box, [Math.cos(i * 0.628) * 0.6, 0.2 + Math.sin(i * 0.628) * 0.6 * 0.36, Math.sin(i * 0.628) * 0.6 * 0.93], [0.08, 0.2, 0.08], [0, 0, 0], 0x4a525c); });
  const d = Baker(THREE), dg = new THREE.SphereGeometry(0.42, 20, 16), P = dg.attributes.position; // 小水滴
  for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y > 0) { const k = 1 - y / 0.42 * 0.55; P.setXYZ(i, P.getX(i) * k, y * 1.75, P.getZ(i) * k); } } dg.computeVertexNormals();
  d.add(dg, T([0, 0, 0]), p => L(0x3fb2ea).lerp(L(0xc4f3ff), smooth(-0.3, 0.7, p.y)));
  for (const s of [-1, 1]) { d.add(ball, T([s * 0.14, 0.02, 0.38], [0.055, 0.08, 0.03]), 0x0a3550); d.add(ball, T([s * 0.24, -0.1, 0.34], [0.06, 0.035, 0.03]), 0xff9db0); }
  d.add(new THREE.TorusGeometry(0.06, 0.016, 6, 10, Math.PI), T([0, -0.08, 0.41], [1, 1, 1], [0, 0, Math.PI]), 0x0a3550); obj.drop = d.build();
}
export const trashGeo = (id) => obj['trash_' + id];
export const dropGeo = obj.drop;
