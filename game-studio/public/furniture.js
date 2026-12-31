// Everything in the office that is not a person. Pieces are merged per material to keep it fast.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const canvasTex = (w, h, draw, repeat) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
};
const speckle = (g, w, h, n, alpha, dark = 0, light = 255) => { for (let i = 0; i < n; i++) { const v = Math.random() < 0.5 ? dark : light; g.fillStyle = `rgba(${v},${v},${v},${Math.random() * alpha})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); } };
const std = (color, roughness = 0.6, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

const wood = canvasTex(1024, 512, (g, w, h) => {
  g.fillStyle = '#d9b27c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) { const y = Math.random() * h; g.strokeStyle = `rgba(${120 + Math.random() * 40},${78 + Math.random() * 30},38,${0.04 + Math.random() * 0.1})`; g.lineWidth = 0.6 + Math.random() * 2.4; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 64) g.lineTo(x, y + Math.sin(x * 0.006 + i) * 5); g.stroke(); }
});
const carpetTex = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#b9bcc4'; g.fillRect(0, 0, w, h); speckle(g, w, h, 26000, 0.28); g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h); }, [24, 16]);
const vinyl = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#dfe2e2'; g.fillRect(0, 0, w, h); speckle(g, w, h, 900, 0.35, 60, 255); }, [10, 6]);
const ceilTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#eceeee'; g.fillRect(0, 0, w, h); speckle(g, w, h, 1800, 0.12, 90); g.strokeStyle = '#c3c8c8'; g.lineWidth = 6; g.strokeRect(0, 0, w, h); }, [40, 26.6]);
const fabric = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let i = 0; i < h; i += 2) { g.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.09})`; g.fillRect(0, i, w, 1); g.fillRect(i, 0, 1, h); } }, [6, 4]);

export const M = {
  wood: new THREE.MeshStandardMaterial({ map: wood, roughness: 0.48 }),
  carpet: new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 1 }),
  vinyl: new THREE.MeshStandardMaterial({ map: vinyl, roughness: 0.42 }),
  ceil: new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 0.95, emissive: '#ffffff', emissiveMap: ceilTex, emissiveIntensity: 0.22 }),
  wall: std('#e4e8ea', 0.9), wallDark: std('#2c3a40', 0.7), trim: std('#1f282c', 0.6),
  panel: new THREE.MeshStandardMaterial({ map: fabric, color: '#46606b', roughness: 0.95 }), frame: std('#2a3338', 0.4, { metalness: 0.4 }),
  black: std('#17191c', 0.42), blackGloss: std('#101214', 0.18), rubber: std('#24344a', 0.9), metal: std('#9aa3a8', 0.32, { metalness: 0.85 }),
  white: std('#eef0ee', 0.42), whiteKey: std('#e9e6dd', 0.55), key: std('#3c4a57', 0.6), orange: std('#ee6b3b', 0.55), paper: std('#f7f4ec', 0.9), ink: std('#4b5358', 0.9),
  leaf: std('#4f8a45', 0.55, { side: THREE.DoubleSide }), leaf2: std('#86ab4a', 0.55, { side: THREE.DoubleSide }), soil: std('#2f241c', 1), coffee: std('#2a160c', 0.15),
  pencil: std('#d8402c', 0.5), chair: std('#273240', 0.85), glass: new THREE.MeshPhysicalMaterial({ color: '#dff0f0', roughness: 0.04, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }),
  lamp: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff8ec', emissiveIntensity: 2.6 }), ring: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#bfeaff', emissiveIntensity: 1.4 }),
  stage: std('#4d5262', 0.34), stageWall: std('#262c38', 0.85),
  accent: std('#5fd3a2', 0.6), accentCarpet: std('#5fd3a2', 1), steel: std('#b9c0c4', 0.3, { metalness: 0.9 }),
};

export class Batch {
  constructor() { this.by = new Map(); this.base = new THREE.Matrix4(); }
  at(x, y, z, ry = 0) { this.base.makeRotationY(ry).setPosition(x, y, z); return this; }
  add(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s)).premultiply(this.base));
    if (!this.by.has(mat)) this.by.set(mat, []); this.by.get(mat).push(g); return this;
  }
  box(mat, w, h, d, x, y, z, r = 0.008, ...rot) { return this.add(r ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)) : new THREE.BoxGeometry(w, h, d), mat, x, y, z, ...rot); }
  cyl(mat, r1, r2, h, x, y, z, seg = 24, ...rot) { return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), mat, x, y, z, ...rot); }
  build() {
    const g = new THREE.Group();
    for (const [mat, list] of this.by) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = ![M.ceil, M.glass, M.lamp, M.wall].includes(mat); m.receiveShadow = true; g.add(m); }
    return g;
  }
}
const lathe = (pts, seg = 32) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), seg);
const mug = lathe([[0, 0], [0.036, 0], [0.041, 0.004], [0.042, 0.095], [0.039, 0.095], [0.038, 0.012], [0, 0.012]]);
const pot = lathe([[0, 0], [0.062, 0], [0.074, 0.02], [0.086, 0.15], [0.078, 0.15], [0.072, 0.13], [0, 0.13]]);
function leafGeo(len, width, bend) {
  const g = new THREE.PlaneGeometry(1, 1, 4, 10); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5; const u = p.getX(i) * 2; const w = width * Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.06)) ** 0.8; p.setXYZ(i, u * w / 2, len * t * (1 - bend * 0.35 * t), len * bend * t * t * 0.8 + Math.abs(u) * w * 0.28); }
  g.computeVertexNormals(); return g;
}
export function plant(b, x, y, z, s = 1, big = false) {
  b.add(pot, M.white, x, y, z, 0, 0, 0, s * (big ? 2.2 : 1)); const k = s * (big ? 2.2 : 1);
  b.cyl(M.soil, 0.074 * k, 0.074 * k, 0.01, x, y + 0.128 * k, z);
  for (let i = 0; i < (big ? 26 : 15); i++) b.add(leafGeo((0.2 + (i * 7 % 5) * 0.026) * k * (big ? 1.7 : 1), 0.056 * k * (big ? 1.4 : 1), 0.25 + (i * 3 % 7) * 0.12), i % 3 ? M.leaf : M.leaf2, x, y + 0.12 * k, z, 0, i * 2.4, 0);
}
export function chair(b, seat, x, z, ry) {
  const old = b.base.clone(); b.base.multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z));
  b.box(M.chair, 0.5, 0.08, 0.48, 0, seat - 0.05, 0.0, 0.035);
  // curved back
  const g = new RoundedBoxGeometry(0.46, 0.58, 0.05, 4, 0.024); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - 0.35 * p.getX(i) ** 2 * 1.6 + 0.05 * Math.sin((p.getY(i) + 0.29) * 4));
  g.computeVertexNormals(); b.add(g, M.chair, 0, seat + 0.36, 0.265, 0.1);
  b.box(M.black, 0.06, 0.34, 0.025, 0, seat + 0.08, 0.31, 0.01); b.cyl(M.metal, 0.024, 0.024, seat - 0.16, 0, (seat - 0.16) / 2 + 0.08, 0, 16);
  for (let i = 0; i < 5; i++) { const a = i * Math.PI * 0.4; b.box(M.black, 0.045, 0.03, 0.29, Math.sin(a) * 0.145, 0.085, Math.cos(a) * 0.145, 0.01, 0, a, 0); b.cyl(M.black, 0.027, 0.027, 0.04, Math.sin(a) * 0.28, 0.028, Math.cos(a) * 0.28, 14, 0, a, Math.PI / 2); }
  b.base.copy(old);
}
const keyboard = (() => {
  const keys = []; const accents = []; const base = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 15; c++) {
    if (r === 4 && c > 3 && c < 9) { if (c === 4) { const g = new RoundedBoxGeometry(0.1, 0.012, 0.0165, 1, 0.003); g.translate(0.0006, 0.026, 0.0385); keys.push(g); } continue; }
    const g = new RoundedBoxGeometry(0.0165, 0.012, 0.0165, 1, 0.003); g.translate((c - 7) * 0.0195, 0.026, (r - 2) * 0.0195); (r === 0 && c === 0) || (c === 14 && r === 2) ? accents.push(g) : c === 0 || c > 12 || r === 0 ? base.push(g) : keys.push(g);
  }
  return [[M.whiteKey, mergeGeometries(keys)], [M.key, mergeGeometries(base)], [M.orange, mergeGeometries(accents)]];
})();

/** One cubicle. Local space: back panel at z = 0, the worker sits at z = 1.1 facing -z. */
export function cubicle(b, i) {
  const r = (n) => { const v = Math.sin(i * 91.7 + n * 47.3) * 9999; return v - Math.floor(v); };
  // partitions
  for (const [w, d, x, z] of [[3.1, 0.06, 0, 0], [0.06, 1.5, -1.55, 0.75], [0.06, 1.5, 1.55, 0.75]]) {
    b.box(M.panel, w, 1.12, d, x, 0.66, z, 0.01); b.box(M.frame, w + 0.03, 0.035, d + 0.03, x, 1.235, z, 0.008); b.box(M.frame, w + 0.01, 0.03, d + 0.014, x, 0.9, z, 0.004); b.box(M.frame, w + 0.02, 0.1, d + 0.02, x, 0.05, z, 0.004);
  }
  for (const [x, z] of [[-1.55, 0], [1.55, 0], [-1.55, 1.5], [1.55, 1.5]]) b.box(M.frame, 0.075, 1.27, 0.075, x, 0.635, z, 0.008);
  b.box(M.orange, 0.08, 0.05, 0.08, 1.55, 0.82, 1.5, 0.004);
  // desk
  b.box(M.wood, 2.5, 0.035, 0.84, 0, 0.717, 0.47, 0.012);
  for (const [x, z] of [[-1.18, 0.12], [-1.18, 0.82], [1.18, 0.12]]) b.box(M.black, 0.045, 0.7, 0.045, x, 0.35, z, 0.006);
  b.box(M.white, 0.42, 0.62, 0.62, 1.0, 0.36, 0.46, 0.012); for (const y of [0.17, 0.37, 0.57]) { b.box(M.white, 0.39, 0.18, 0.02, 1.0, y, 0.775, 0.008); b.box(M.metal, 0.16, 0.012, 0.015, 1.0, y + 0.045, 0.792, 0.004); }
  // screen (its picture is a separate live mesh)
  const y = 0.735;
  b.box(M.black, 0.29, 0.016, 0.21, 0, y + 0.008, 0.27, 0.007); b.box(M.metal, 0.05, 0.24, 0.028, 0, y + 0.12, 0.205, 0.008); b.box(M.blackGloss, 0.8, 0.475, 0.032, 0, y + 0.375, 0.235, 0.01);
  // mat, keyboard, mouse
  b.box(M.rubber, 0.92, 0.005, 0.36, 0.04, y + 0.0025, 0.63, 0.002); b.box(M.black, 0.302, 0.018, 0.108, 0, y + 0.012, 0.63, 0.005);
  for (const [m, g] of keyboard) b.add(g, m, 0, y, 0.63);
  b.add(new THREE.SphereGeometry(0.03, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.95, 0.9, 1.6), M.white, 0.3, y + 0.005, 0.64);
  // speakers
  for (const s of [-1, 1]) { b.box(M.black, 0.12, 0.21, 0.13, s * 0.56, y + 0.105, 0.24, 0.01); b.cyl(M.rubber, 0.04, 0.04, 0.006, s * 0.56, y + 0.07, 0.306, 24, Math.PI / 2); b.cyl(M.rubber, 0.02, 0.02, 0.006, s * 0.56, y + 0.155, 0.306, 20, Math.PI / 2); }
  // tower
  b.box(M.black, 0.21, 0.45, 0.42, 0.98, y + 0.235, 0.29, 0.012);
  for (const h of [0.14, 0.3]) b.add(new THREE.TorusGeometry(0.066, 0.0035, 8, 40), M.ring, 0.98, y + h, 0.502);
  b.cyl(M.ring, 0.011, 0.011, 0.005, 1.03, y + 0.415, 0.5, 18, Math.PI / 2);
  // things
  if (r(1) > 0.15) plant(b, -0.98, y, 0.24, 0.85 + r(2) * 0.3);
  b.cyl(M.black, 0.036, 0.034, 0.1, -0.76, y + 0.05, 0.33, 20); for (let k = 0; k < 5; k++) b.cyl([M.pencil, M.orange, M.metal, M.black, M.wood][k], 0.0036, 0.0036, 0.17, -0.76 + Math.cos(k * 1.3) * 0.017, y + 0.12, 0.33 + Math.sin(k * 1.3) * 0.017, 8, Math.sin(k * 1.3) * 0.17, 0, -Math.cos(k * 1.3) * 0.17);
  const mx = -0.6 + r(3) * 0.08; b.cyl(M.rubber, 0.055, 0.055, 0.005, mx, y + 0.003, 0.72, 28); b.add(mug, r(4) > 0.6 ? M.accent : M.white, mx, y + 0.005, 0.72); b.cyl(M.coffee, 0.0375, 0.0375, 0.002, mx, y + 0.085, 0.72, 24); b.add(new THREE.TorusGeometry(0.026, 0.006, 8, 20, Math.PI), r(4) > 0.6 ? M.accent : M.white, mx - 0.041, y + 0.053, 0.72, 0, 0, Math.PI / 2);
  b.box(M.orange, 0.15, 0.018, 0.21, -0.88, y + 0.009, 0.66, 0.004, 0, 0.3 + r(5) * 0.4, 0); b.box(M.paper, 0.07, 0.001, 0.05, -0.88, y + 0.019, 0.64, 0, 0, 0.3 + r(5) * 0.4, 0);
  // pinned notes
  for (let k = 0; k < 4 + Math.floor(r(6) * 3); k++) { const x = k % 2 ? 0.62 + r(k + 7) * 0.7 : -0.6 - r(k + 7) * 0.75; const w = 0.09 + r(k + 11) * 0.09; const h = 0.98 + r(k + 15) * 0.14; const rz = (r(k + 20) - 0.5) * 0.16; b.box(k % 3 === 1 ? M.orange : M.paper, w, w * 1.25, 0.002, x, h, 0.034, 0, 0, 0, rz); for (let l = 0; l < 3; l++) b.box(M.ink, w * (0.7 - l * 0.12), 0.005, 0.001, x - w * 0.05, h + w * 0.3 - l * 0.026, 0.0358, 0, 0, 0, rz); }
  // name board on two posts
  for (const s of [-1, 1]) b.cyl(M.frame, 0.012, 0.012, 0.6, s * 0.68, 1.53, 0, 12);
  b.box(M.black, 1.62, 0.36, 0.035, 0, 1.98, 0, 0.008);
}
