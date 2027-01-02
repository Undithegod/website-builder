import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Batch, M, cubicle, chair, plant } from '/furniture.js';
import { person, animate, walk } from '/people.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const api = async (url, body) => { const r = await fetch(url, body ? { method: 'POST', body: JSON.stringify(body) } : {}); const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; };
let S = await api('/api/state');
let floor = Math.min(S.floors.length - 1, Math.max(0, Number(new URLSearchParams(location.search).get('floor') || 1) - 1));

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#c4dbea'); scene.fog = new THREE.Fog('#c4dbea', 60, 260);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.5;
const camera = new THREE.PerspectiveCamera(68, 1, 0.04, 400); camera.rotation.order = 'YXZ'; scene.add(camera);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const ao = new GTAOPass(scene, camera, 4, 4); ao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.4, thickness: 0.6, scale: 1.1 }); composer.addPass(ao); composer.addPass(new OutputPass());
let ratio = Math.min(devicePixelRatio, 1.75);
function resize() { renderer.setPixelRatio(ratio); composer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

const key = new THREE.DirectionalLight('#fff6e8', 1.35); key.position.set(-5, 11, 6); key.target.position.set(0, 0, -1); key.castShadow = true; key.shadow.mapSize.set(4096, 4096); key.shadow.radius = 5;
Object.assign(key.shadow.camera, { left: -14, right: 14, top: 11, bottom: -11, near: 1, far: 26 }); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.02; scene.add(key, key.target);
scene.add(new THREE.HemisphereLight('#eef6ff', '#8b8f98', 0.55));

// ---------- the floor plan ----------
const X0 = -12; const X1 = 12; const Z0 = -8; const Z1 = 8; const H = 3; const walls = [];
const solid = (x0, z0, x1, z1) => walls.push([x0, z0, x1, z1]);
const DESK = Array.from({ length: S.perFloor }, (_, i) => ({ x: -9.2 + (i % 4) * 3.3, z: i < 4 ? -6.6 : -0.9 }));
const MEET = { x: 8.4, z: -4.6 }; const CHECK = { x: 8.4, z: 7.92 };
const b = new Batch();
b.box(M.carpet, X1 - X0, 0.1, Z1 - Z0, 0, -0.05, 0, 0); b.box(M.vinyl, 7, 0.012, Z1 - Z0, 8.5, 0.002, 0, 0); b.box(M.accentCarpet, X1 - X0 - 7, 0.012, 1.5, -3.5, 0.002, 4.1, 0);
b.box(M.ceil, X1 - X0, 0.1, Z1 - Z0, 0, H + 0.05, 0, 0);
for (let x = -10; x <= 10.1; x += 3.33) for (const z of [-5.4, -1.8, 1.8, 5.4]) { b.box(M.trim, 1.24, 0.02, 0.64, x, H - 0.004, z, 0); b.box(M.lamp, 1.16, 0.02, 0.56, x, H - 0.012, z, 0); }
// outer walls: windows to the north, a lift to the west
b.box(M.wall, X1 - X0, 0.75, 0.2, 0, 0.375, Z0 - 0.1, 0); b.box(M.wall, X1 - X0, 0.3, 0.2, 0, H - 0.15, Z0 - 0.1, 0); for (let x = X0; x <= X1 + 0.1; x += 2.4) b.box(M.frame, 0.09, 2, 0.16, x, 1.72, Z0 - 0.08, 0.006); b.box(M.white, X1 - X0, 0.04, 0.3, 0, 0.77, Z0 + 0.03, 0.01); b.box(M.glass, X1 - X0, 1.95, 0.01, 0, 1.72, Z0 - 0.1, 0);
b.box(M.wall, X1 - X0, H, 0.2, 0, H / 2, Z1 + 0.1, 0); b.box(M.wall, 0.2, H, 12.2, X1 + 0.1, H / 2, -1.9, 0); b.box(M.wall, 0.2, H, 1.8, X1 + 0.1, H / 2, 7.1, 0); b.box(M.wall, 0.2, H - 2.4, 2, X1 + 0.1, H - 0.3, 5.2, 0); b.box(M.wall, 0.2, H, 10.9, X0 - 0.1, H / 2, -2.55, 0); b.box(M.wall, 0.2, H, 2.9, X0 - 0.1, H / 2, 6.55, 0); b.box(M.wall, 0.2, H - 2.3, 2.3, X0 - 0.1, H - 0.35, 4.0, 0);
for (const [w, d, x, z] of [[X1 - X0, 0.03, 0, Z1 - 0.015], [0.03, 12.2, X1 - 0.015, -1.9], [0.03, 1.8, X1 - 0.015, 7.1], [0.03, 10.9, X0 + 0.015, -2.55], [0.03, 2.9, X0 + 0.015, 6.55]]) b.box(M.trim, w, 0.11, d, x, 0.055, z, 0);
solid(X0 - 1, Z0 - 1, X1 + 1, Z0 + 0.1); solid(X0 - 1, Z1 - 0.1, X1 + 1, Z1 + 1); solid(X1 - 0.1, Z0, X1 + 0.3, 4.2); solid(X1 - 0.1, 6.2, X1 + 0.3, Z1); solid(X0 - 1, Z0, X0 + 0.1, Z1);
// lift
b.box(M.steel, 0.05, 2.28, 1.12, X0 - 0.06, 1.14, 3.43, 0.004); b.box(M.steel, 0.05, 2.28, 1.12, X0 - 0.06, 1.14, 4.57, 0.004); for (const z of [2.82, 5.18]) b.box(M.frame, 0.12, 2.36, 0.08, X0, 1.18, z, 0.006); b.box(M.frame, 0.12, 0.08, 2.44, X0, 2.36, 4, 0.006); b.box(M.black, 0.03, 0.34, 0.14, X0 + 0.02, 1.25, 5.45, 0.006); for (const y of [1.2, 1.31]) b.cyl(M.ring, 0.022, 0.022, 0.012, X0 + 0.04, y, 5.45, 20, 0, 0, Math.PI / 2);
// desks
DESK.forEach((d, i) => { b.at(d.x, 0, d.z); cubicle(b, i); solid(d.x - 1.62, d.z - 0.1, d.x + 1.62, d.z + 0.92); solid(d.x - 1.62, d.z, d.x - 1.48, d.z + 1.56); solid(d.x + 1.48, d.z, d.x + 1.62, d.z + 1.56); solid(d.x - 0.3, d.z + 0.8, d.x + 0.3, d.z + 1.42); });
b.at(0, 0, 0);
// meeting room behind glass
b.box(M.glass, 0.02, H, 4.6, 4.95, H / 2, -5.7, 0); b.box(M.glass, 7, H, 0.02, 8.5, H / 2, -1.3, 0); for (const [x, z] of [[4.95, -7.9], [4.95, -5.6], [4.95, -3.4], [4.95, -1.3], [7.3, -1.3], [9.6, -1.3], [11.95, -1.3]]) b.box(M.frame, 0.06, H, 0.06, x, H / 2, z, 0.004); b.box(M.frame, 0.06, 0.06, 6.7, 4.95, H - 0.03, -4.6, 0); b.box(M.frame, 7, 0.06, 0.06, 8.5, H - 0.03, -1.3, 0); b.box(M.frame, 7, 0.08, 0.06, 8.5, 0.04, -1.3, 0); b.box(M.frame, 0.06, 0.08, 4.6, 4.95, 0.04, -5.7, 0);
solid(4.85, -8, 5.05, -3.35); solid(4.85, -1.4, 12, -1.2);
b.box(M.wood, 3.6, 0.045, 1.3, MEET.x, 0.715, MEET.z, 0.02); for (const s of [-1, 1]) b.box(M.black, 0.1, 0.7, 0.8, MEET.x + s * 1.2, 0.35, MEET.z, 0.01); solid(MEET.x - 1.9, MEET.z - 1.15, MEET.x + 1.9, MEET.z + 1.15);
const SEAT = []; for (let i = 0; i < 8; i++) { const s = i < 4 ? -1 : 1; const x = MEET.x - 1.35 + (i % 4) * 0.9; SEAT.push({ x, z: MEET.z + s * 0.98, ry: s < 0 ? 0 : Math.PI }); b.at(0, 0, 0); chair(b, 0.47, x, MEET.z + s * 0.98, s < 0 ? Math.PI : 0); }
// check room wall, lounge, plants
b.box(M.wallDark, 6.9, H, 0.04, 8.5, H / 2, Z1 - 0.03, 0); b.box(M.chair, 2.2, 0.42, 0.8, 8.4, 0.21, 2.6, 0.08); b.box(M.chair, 2.2, 0.5, 0.2, 8.4, 0.58, 2.25, 0.08); solid(7.2, 2.1, 9.6, 3.05);
plant(b, 5.6, 0, 7.3, 1.25, true); plant(b, 11.4, 0, 0.0, 1.25, true); plant(b, X0 + 0.6, 0, 6.6, 1.2, true); plant(b, 4.4, 0, -7.4, 1.1, true); solid(5.2, 6.9, 6, 8); solid(11, -0.4, 12, 0.4);
// the test studio: a corridor to a dark room with one wall-sized screen that you step into
const PORTAL = { x: 26.84, y: 2.56, z: 5.2, w: 8.6, h: 4.84 };
{
  const c0 = X1 + 0.2; const r0 = 16.5; const r1 = 27; const z0 = 0.2; const z1 = 10.2; const top = 5.3;
  b.box(M.vinyl, r0 - X1 + 0.1, 0.1, 2.2, (X1 + r0) / 2, -0.05, 5.2, 0); b.box(M.ceil, r0 - c0, 0.1, 2.2, (c0 + r0) / 2, 2.75, 5.2, 0); for (const x of [13.4, 15.3]) b.box(M.lamp, 1.1, 0.02, 0.3, x, 2.695, 5.2, 0);
  for (const z of [4.1, 6.3]) { b.box(M.wall, r0 - c0, 2.8, 0.2, (c0 + r0) / 2, 1.4, z, 0); const s = Math.sign(z - 5.2); b.box(M.trim, r0 - c0, 0.11, 0.03, (c0 + r0) / 2, 0.055, z - s * 0.115, 0); b.box(M.trim, r0 - c0, 0.05, 0.03, (c0 + r0) / 2, 2.5, z - s * 0.115, 0); solid(c0, z - 0.1, r0, z + 0.1); }
  b.box(M.stage, r1 - r0, 0.1, z1 - z0, (r0 + r1) / 2, -0.05, 5.2, 0); b.box(M.stageWall, r1 - r0, 0.1, z1 - z0, (r0 + r1) / 2, top + 0.05, 5.2, 0);
  for (const z of [z0 - 0.1, z1 + 0.1]) { b.box(M.stageWall, r1 - r0, top, 0.2, (r0 + r1) / 2, top / 2, z, 0); solid(r0, z - 0.1, r1, z + 0.1); }
  b.box(M.stageWall, 0.2, top, 4, r0 + 0.1, top / 2, 2.2, 0); b.box(M.stageWall, 0.2, top, 4, r0 + 0.1, top / 2, 8.2, 0); b.box(M.stageWall, 0.2, top - 2.4, 2, r0 + 0.1, top / 2 + 1.2, 5.2, 0); solid(r0, z0, r0 + 0.2, 4.2); solid(r0, 6.2, r0 + 0.2, z1);
  b.box(M.stageWall, 0.2, top, z1 - z0, r1 + 0.1, top / 2, 5.2, 0); solid(r1 - 0.35, z0, r1 + 1, z1);
  // frame, and a speaker tower on each side
  b.box(M.blackGloss, 0.14, 0.07, PORTAL.w + 0.3, PORTAL.x + 0.03, 0.07, 5.2, 0.01); b.box(M.blackGloss, 0.14, 0.1, PORTAL.w + 0.3, PORTAL.x + 0.03, 5.03, 5.2, 0.01);
  for (const s of [-1, 1]) { const z = 5.2 + s * 4.55; b.box(M.black, 0.4, 4.9, 0.46, 26.75, 2.45, z, 0.02); for (const y of [0.7, 1.35, 3.6, 4.25]) { b.cyl(M.rubber, 0.16, 0.16, 0.02, 26.55, y, z, 28, 0, 0, Math.PI / 2); b.add(new THREE.TorusGeometry(0.17, 0.007, 8, 40), M.ring, 26.54, y, z, 0, Math.PI / 2); } }
}
const room = b.build(); scene.add(room);

// ---------- the city outside, lower as you go up ----------
const city = new THREE.Group(); scene.add(city);
{
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#8b9aa8'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { g.fillStyle = Math.random() < 0.14 ? '#ffe9b8' : `hsl(208 24% ${34 + Math.random() * 26}%)`; g.fillRect(x * 16 + 3, y * 16 + 4, 10, 9); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const mats = ['#ffffff', '#dfd3c4', '#b8c6d2'].map((col) => new THREE.MeshLambertMaterial({ map: t, color: col })); const byMat = mats.map(() => []);
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; const { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');
  for (let i = 0; i < 150; i++) { const w = 9 + rnd() * 12; const h = 7 + rnd() ** 3 * 48; const gx = new THREE.BoxGeometry(w, h, w); const uv = gx.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * w / 16, uv.getY(k) * h / 16); gx.translate((rnd() - 0.5) * 320, h / 2, -48 - rnd() * 200); byMat[i % 3].push(gx); }
  byMat.forEach((l, i) => city.add(new THREE.Mesh(mergeGeometries(l), mats[i])));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 500), new THREE.MeshLambertMaterial({ color: '#76818a' })); ground.rotation.x = -Math.PI / 2; city.add(ground);
}

// ---------- live surfaces: screens, name boards, posters ----------
function surface(w, h, pw, ph, glow) {
  const c = document.createElement('canvas'); c.width = pw; c.height = ph; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const mat = glow ? new THREE.MeshBasicMaterial({ map: t, toneMapped: false }) : new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); scene.add(m); return { m, t, g: c.getContext('2d'), w: pw, h: ph, sig: '' };
}
const font = (px, w = 400) => `${w} ${px}px "Segoe UI", system-ui, sans-serif`;
function wrap(g, text, x, y, max, lh, lines) { const words = String(text || '').split(' '); let line = ''; let n = 0; for (let i = 0; i < words.length; i++) { const next = line ? `${line} ${words[i]}` : words[i]; if (g.measureText(next).width > max && line) { if (++n === lines) { g.fillText(`${line}…`, x, y); return; } g.fillText(line, x, y); y += lh; line = words[i]; } else line = next; } g.fillText(line, x, y); }
const imgs = new Map();
function image(url, then) { let i = imgs.get(url); if (!i) { i = new Image(); i.src = url; imgs.set(url, i); if (imgs.size > 120) imgs.delete(imgs.keys().next().value); } if (i.complete) { if (i.naturalWidth) then(i); } else i.addEventListener('load', () => then(i), { once: true }); }
const cover = (g, i, x, y, w, h) => { const k = Math.max(w / i.width, h / i.height); const sw = w / k; const sh = h / k; g.drawImage(i, (i.width - sw) / 2, (i.height - sh) / 2, sw, sh, x, y, w, h); };

const desks = DESK.map((d) => {
  const screen = surface(0.768, 0.443, 1024, 592, true); screen.m.position.set(d.x, 1.11, d.z + 0.2522);
  const board = surface(1.58, 0.33, 1024, 214); board.m.position.set(d.x, 1.98, d.z + 0.0185);
  const back = new THREE.Mesh(board.m.geometry, board.m.material); back.position.set(d.x, 1.98, d.z - 0.0185); back.rotation.y = Math.PI; scene.add(back);
  return { ...d, screen, board };
});
const posters = Array.from({ length: 6 }, (_, i) => { const p = surface(1.72, 0.97, 1024, 577, true); const x = 6.5 + (i % 3) * 1.98; p.m.position.set(x, i < 3 ? 2.12 : 0.98, Z1 - 0.075); p.m.rotation.y = Math.PI; return { ...p, x, game: null }; });
const sign = surface(9, 1.7, 1536, 290); sign.m.position.set(-3.6, 1.75, Z1 - 0.02); sign.m.rotation.y = Math.PI;
const liftSign = surface(0.7, 0.3, 280, 120, true); liftSign.m.position.set(X0 + 0.02, 2.58, 4); liftSign.m.rotation.y = Math.PI / 2;
const checkSign = surface(2.2, 0.26, 880, 104); checkSign.m.position.set(8.4, 2.8, Z1 - 0.07); checkSign.m.rotation.y = Math.PI;

const studioSign = surface(1.7, 0.34, 1020, 204); studioSign.m.position.set(X1 - 0.02, 2.62, 5.2); studioSign.m.rotation.y = -Math.PI / 2;
const wall = surface(1, 1, 1280, 720, true); wall.m.removeFromParent();
const portalMat = new THREE.ShaderMaterial({ uniforms: { map: { value: wall.t }, time: { value: 0 }, amount: { value: 0 }, at: { value: new THREE.Vector2(0.5, 0.3) }, tint: { value: new THREE.Color() } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D map; uniform float time, amount; uniform vec2 at; uniform vec3 tint; varying vec2 vUv;
    void main() {
      vec2 k = vec2(1.777, 1.0); vec2 d = (vUv - at) * k; float r = length(d); vec2 n = r > 0.001 ? d / r : vec2(0.0);
      float ring = sin(r * 34.0 - time * 9.0) * exp(-r * 2.6);
      float edge = min(min(vUv.x, 1.0 - vUv.x) * 1.777, min(vUv.y, 1.0 - vUv.y)); float rim = exp(-edge * 26.0);
      vec2 uv = vUv + n / k * ring * 0.045 * amount + vec2(sin(vUv.y * 24.0 + time * 1.7), cos(vUv.x * 30.0 + time * 1.3)) * (0.0009 + 0.010 * rim);
      vec3 c = texture2D(map, clamp(uv, 0.002, 0.998)).rgb;
      c += tint * (rim * (0.75 + 0.25 * sin(time * 2.0)) + max(ring, 0.0) * 0.55 * amount); gl_FragColor = vec4(c, 1.0);
    }` });
const portalMesh = new THREE.Mesh(new THREE.PlaneGeometry(PORTAL.w, PORTAL.h), portalMat); portalMesh.position.set(PORTAL.x - 0.05, PORTAL.y, PORTAL.z); portalMesh.rotation.y = -Math.PI / 2; scene.add(portalMesh);
const portalLight = new THREE.PointLight('#ffffff', 26, 13, 1.6); portalLight.position.set(PORTAL.x - 1.7, 2.3, PORTAL.z); scene.add(portalLight);

const deskInfo = (i) => S.desks[floor * S.perFloor + i];
const gamesOf = (id) => S.games.filter((g) => g.desk === id);
const currentGame = (id) => { const l = gamesOf(id); return l.filter((g) => g.status === 'making').at(-1) || l.at(-1); };
const lastShot = (id) => { for (const g of gamesOf(id).reverse()) if (g.captures?.length) return { g, c: g.captures.at(-1) }; return null; };
const statusOf = (d, g) => (d.busy ? d.activity || 'Working' : !g ? (S.team.length ? (S.team.includes(d.id) ? 'Starting soon' : 'Not on the team') : S.off.includes(d.floor) ? 'This floor is off' : 'Not started yet') : g.status === 'making' && S.team.length && !S.team.includes(d.id) && !g.fix ? 'Waiting: not on the team' : g.status === 'making' ? (g.error ? 'Will try again' : 'Next step is queued') : { check: 'Waiting for your check', approved: 'Approved', rejected: 'Rejected', shelved: 'Shelved' }[g.status]);

function paint() {
  const f = S.floors[floor]; const color = f.color;
  document.documentElement.style.setProperty('--accent', color);
  M.accent.color.set(color); M.accentCarpet.color.set(color).multiplyScalar(0.62);
  desks.forEach((o, i) => {
    const d = deskInfo(i); const g = currentGame(d.id); const shot = lastShot(d.id); const st = statusOf(d, g);
    const sig = [d.name, st, g?.id, g?.title, g?.stage, shot?.c.file].join('|');
    if (o.screen.sig !== sig) {
      o.screen.sig = sig; const s = o.screen; const x = s.g;
      const draw = (img) => {
        if (s.sig !== sig) return;
        x.fillStyle = '#0d1716'; x.fillRect(0, 0, 1024, 592);
        if (img) cover(x, img, 0, 0, 724, 412); else { x.fillStyle = '#16302b'; x.fillRect(0, 0, 724, 412); x.fillStyle = color; x.font = font(46, 600); x.fillText(g ? S.stages[g.stage].label : 'No game yet', 44, 200); x.fillStyle = '#a9c4bd'; x.font = font(28); x.fillText(g ? 'The first picture comes with the models' : 'Waiting for a free slot', 44, 250); }
        x.fillStyle = '#12211f'; x.fillRect(724, 0, 300, 412); x.fillStyle = color; x.fillRect(724, 0, 300, 66);
        x.fillStyle = '#10201c'; x.font = font(28, 700); wrap(x, (g?.title || f.name).toUpperCase(), 744, 44, 262, 30, 1);
        x.fillStyle = '#fff'; x.font = font(32, 600); wrap(x, g ? S.stages[g.stage].label : d.lane, 744, 116, 262, 38, 2);
        x.fillStyle = '#a9c4bd'; x.font = font(23); wrap(x, d.lane, 744, 212, 262, 30, 2);
        x.fillStyle = color; x.font = font(24, 600); wrap(x, st, 744, 300, 262, 31, 3);
        x.fillStyle = '#f1ead9'; x.fillRect(0, 412, 1024, 180); x.fillStyle = color; x.fillRect(0, 412, 10, 180);
        x.fillStyle = '#1c2624'; x.font = font(36); wrap(x, g?.hook || d.lane, 44, 470, 930, 46, 3); s.t.needsUpdate = true;
      };
      draw(null); if (shot) image(`/game/${shot.g.id}/${shot.c.file}`, draw);
    }
    const bs = d.name + d.lane;
    if (o.board.sig !== bs) { o.board.sig = bs; const x = o.board.g; x.fillStyle = '#17191c'; x.fillRect(0, 0, 1024, 214); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = font(84, 600); x.fillText(d.name, 512, 94); x.font = font(56); x.fillText(d.lane, 512, 172); x.textAlign = 'left'; o.board.t.needsUpdate = true; }
  });
  const waiting = S.games.filter((g) => g.floor === floor && g.status === 'check').slice(0, 6);
  posters.forEach((p, i) => {
    const g = waiting[i]; p.game = g?.id || null; const sig = `${floor}|${g?.id}|${g?.finishedAt}|${g?.title}`; if (p.sig === sig) return; p.sig = sig; const x = p.g;
    const draw = (img) => { if (p.sig !== sig) return; x.fillStyle = '#1d2a2e'; x.fillRect(0, 0, 1024, 577); if (img) cover(x, img, 0, 0, 1024, 577); if (g) { x.fillStyle = '#0d1716d8'; x.fillRect(0, 497, 1024, 80); x.fillStyle = color; x.fillRect(0, 497, 10, 80); x.fillStyle = '#fff'; x.font = font(38, 600); wrap(x, g.title, 34, 550, 950, 40, 1); } else { x.fillStyle = '#5d7178'; x.font = font(36); x.textAlign = 'center'; x.fillText('Empty', 512, 300); x.textAlign = 'left'; } p.t.needsUpdate = true; };
    draw(null); if (g) image(`/game/${g.id}/store/capsule.png?${g.finishedAt}`, draw);
  });
  if (sign.sig !== f.id) {
    sign.sig = f.id; let x = sign.g; x.fillStyle = '#e4e8ea'; x.fillRect(0, 0, 1536, 290); x.fillStyle = color; x.fillRect(0, 0, 290, 290); x.fillStyle = '#10201c'; x.font = font(230, 700); x.textAlign = 'center'; x.fillText(floor + 1, 145, 226); x.textAlign = 'left'; x.fillStyle = '#22302f'; x.font = font(118, 600); x.fillText(f.name, 340, 184); sign.t.needsUpdate = true;
    x = liftSign.g; x.fillStyle = '#0d1716'; x.fillRect(0, 0, 280, 120); x.fillStyle = color; x.textAlign = 'center'; x.font = font(92, 600); x.fillText(floor + 1, 140, 92); liftSign.t.needsUpdate = true;
    x = checkSign.g; x.fillStyle = '#2c3a40'; x.fillRect(0, 0, 880, 104); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = font(56, 600); x.fillText('Ready for your check', 440, 72); checkSign.t.needsUpdate = true;
  }
  if (studioSign.sig !== f.id) { studioSign.sig = f.id; const x = studioSign.g; x.fillStyle = '#17191c'; x.fillRect(0, 0, 1020, 204); x.fillStyle = color; x.fillRect(0, 0, 14, 204); x.fillStyle = '#fff'; x.font = font(92, 600); x.fillText('Test studio  →', 70, 134); studioSign.t.needsUpdate = true; }
  portalMat.uniforms.tint.value.set(color); portalLight.color.set('#cfd4ff').lerp(new THREE.Color(color), 0.35); paintWall();
  $('floorName').textContent = `Floor ${floor + 1}: ${f.name}`;
  const all = S.games.filter((g) => g.status === 'check').length;
  $('status').textContent = [S.blocked || `${S.active} working now`, `${all} to check`, S.spend ? `$${S.spend.toFixed(2)} today` : ''].filter(Boolean).join('  ·  ');
}

// ---------- the test studio screen ----------
let chosen = null; let slide = 0;
const canPlay = (g) => ['check', 'approved', 'rejected'].includes(g.status) || !!g.web?.at;
/** Games to test: this floor first, then the ones waiting for a verdict, newest first. */
const playList = () => S.games.filter(canPlay).sort((a, b) => (b.status === 'check') - (a.status === 'check') || (b.floor === floor) - (a.floor === floor) || (b.finishedAt || b.web?.at || 0) - (a.finishedAt || a.web?.at || 0));
const studioGame = () => { const l = playList(); return l.find((g) => g.id === chosen) || l[0]; };
function paintWall() {
  const g = studioGame(); const sig = `${g?.id}|${g?.finishedAt || g?.web?.at}|${slide}|${g ? '' : floor}`; if (wall.sig === sig) return; wall.sig = sig; const x = wall.g;
  if (!g) { const f = x.createLinearGradient(0, 0, 0, 720); f.addColorStop(0, '#20304a'); f.addColorStop(1, '#0d1420'); x.fillStyle = f; x.fillRect(0, 0, 1280, 720); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = font(56, 600); x.fillText('No game to play yet', 640, 340); x.fillStyle = '#b9c6dc'; x.font = font(30); x.fillText('The first one opens here as soon as it runs', 640, 400); x.textAlign = 'left'; wall.t.needsUpdate = true; return; }
  image(`/game/${g.id}/captures/desktop-${slide % 6 + 1}.png?${g.finishedAt || g.web?.at}`, (img) => { if (wall.sig !== sig) return; cover(x, img, 0, 0, 1280, 720); wall.t.needsUpdate = true; });
}
setInterval(() => { if (pos.x > X1 && !trip) { slide++; paintWall(); } }, 4000);

// ---------- people ----------
const crews = new Map(); let crew = []; const invited = new Set();
async function loadCrew(f) {
  if (!crews.has(f)) crews.set(f, Promise.all(DESK.map(async (d, i) => {
    const p = await person(f * S.perFloor + i); const g = new Batch(); chair(g, p.seat, 0, 0, 0); p.chair = g.build(); p.id = f * S.perFloor + i; return p;
  })));
  return crews.get(f);
}
function seatCrew() {
  let k = 0;
  crew.forEach((p, i) => {
    const d = DESK[i]; p.chair.position.set(d.x, 0, d.z + 1.12); p.chair.rotation.y = 0;
    if (invited.has(p.id) && k < SEAT.length) { const s = SEAT[k++]; p.group.position.set(s.x, 0, s.z); p.group.rotation.y = s.ry; p.where = 'meeting'; }
    else { p.group.position.set(d.x, 0, d.z + 1.12); p.group.rotation.y = Math.PI; p.where = 'desk'; }
    p.group.updateMatrixWorld(true);
  });
}

// ---------- your hands ----------
const hands = new THREE.Group(); camera.add(hands);
person(0).then((p) => {
  const src = p.group.children.find((c) => c.name === 'skin').geometry; const si = src.attributes.skinIndex; const ix = src.index.array;
  const mat = new THREE.MeshStandardMaterial({ color: '#4d6076', roughness: 0.72 });
  for (const [side, ids] of [[1, [7, 8, 9]], [-1, [12, 13, 14]]]) {
    const keep = []; for (let i = 0; i < ix.length; i += 3) if ([0, 1, 2].every((k) => ids.includes(si.getX(ix[i + k])))) keep.push(ix[i], ix[i + 1], ix[i + 2]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', src.attributes.position); g.setAttribute('normal', src.attributes.normal); g.setIndex(keep);
    const n = g.toNonIndexed(); n.computeBoundingBox(); const c = n.boundingBox.getCenter(new THREE.Vector3()); n.translate(-c.x, -c.y, -c.z);
    const m = new THREE.Mesh(n, mat); m.scale.setScalar(1.05); m.rotation.set(-0.95, Math.PI + side * 0.25, side * 0.5, 'YXZ'); const h = new THREE.Group(); h.add(m); h.position.set(-side * 0.3, -0.27, -0.42); h.userData.side = side; hands.add(h);
  }
});

// ---------- moving ----------
const pos = new THREE.Vector3(-9.6, 1.62, 4.1); let yaw = -Math.PI / 2 + 0.35; let pitch = -0.04; const held = new Set(); let bob = 0; let open = null; let riding = false; const vel = new THREE.Vector2();
const locked = () => document.pointerLockElement === renderer.domElement;
const lock = () => { try { renderer.domElement.requestPointerLock()?.catch?.(() => {}); } catch { /* the browser asks for a click first */ } };
document.addEventListener('mousemove', (e) => { if (!locked()) return; yaw -= e.movementX * 0.0021; pitch = THREE.MathUtils.clamp(pitch - e.movementY * 0.0021, -1.35, 1.35); });
renderer.domElement.addEventListener('click', () => { if (!open && started) lock(); });
const hit = (x, z) => walls.some(([a, c, d, e]) => x > a - 0.24 && x < d + 0.24 && z > c - 0.24 && z < e + 0.24);
function move(dt) {
  const f = (held.has('KeyW') || held.has('ArrowUp')) - (held.has('KeyS') || held.has('ArrowDown')); const r = (held.has('KeyD') || held.has('ArrowRight')) - (held.has('KeyA') || held.has('ArrowLeft'));
  const sp = held.has('ShiftLeft') ? 5.4 : 2.9; const l = Math.hypot(f, r) || 1; const on = started && !open && !riding;
  const tx = on ? ((-Math.sin(yaw) * f + Math.cos(yaw) * r) / l) * sp : 0; const tz = on ? ((-Math.cos(yaw) * f - Math.sin(yaw) * r) / l) * sp : 0; const k = 1 - Math.exp(-dt * 11);
  vel.x += (tx - vel.x) * k; vel.y += (tz - vel.y) * k;
  const nx = pos.x + vel.x * dt; if (!hit(nx, pos.z)) pos.x = nx; const nz = pos.z + vel.y * dt; if (!hit(pos.x, nz)) pos.z = nz;
  const v = vel.length(); bob += v * dt * 3.1;
  camera.position.set(pos.x, 1.62 + Math.sin(bob * 2) * 0.012 * Math.min(1, v), pos.z); camera.rotation.set(pitch, yaw, 0);
  hands.position.set(Math.sin(bob) * 0.012 * Math.min(1, v), Math.abs(Math.cos(bob)) * -0.014 * Math.min(1, v) + Math.sin(performance.now() * 0.0013) * 0.003, 0);
}

// ---------- stepping into a game ----------
let trip = null; let body = null; person('player').then((p) => { body = p; p.group.visible = false; p.group.rotation.y = Math.PI / 2; scene.add(p.group); });
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; const ease = (t) => t * t * (3 - 2 * t); const camA = new THREE.Vector3(); const camB = new THREE.Vector3(); const aim = new THREE.Vector3();
const note = (t) => { $('gameNote').textContent = t; };
function stepIn(g) {
  if (trip || !g) return;
  held.clear(); vel.set(0, 0); document.exitPointerLock?.(); hands.visible = false; $('prompt').hidden = true; $('cross').hidden = $('top').hidden = true; wall.sig = ''; paintWall();
  const z = THREE.MathUtils.clamp(pos.z, PORTAL.z - 3.4, PORTAL.z + 3.4);
  trip = { g, t: 0, x: pos.x, z0: pos.z, z, yaw, pitch, walk: Math.max(1.3, Math.min(2.4, (PORTAL.x - pos.x) / 2.6)), fly: 0, ready: false, own: false };
  portalMat.uniforms.at.value.set((z - PORTAL.z) / PORTAL.w + 0.5, 0.24); $('game').hidden = false; $('game').className = ''; note(''); open_(trip);
}
/** Starts loading the game while you walk. */
async function open_(me) {
  const here = () => trip === me;
  try {
    const { web, error } = await api('/api/prepare', { game: me.g.id }); if (!here()) return;
    if (web) {
      const f = document.createElement('iframe'); f.allow = 'autoplay; fullscreen; gamepad'; f.title = me.g.title || 'Game';
      // the other name for this computer: the browser then runs the game in a process of its own
      f.src = `http://${location.hostname === 'localhost' ? '127.0.0.1' : 'localhost'}:${S.gamePort}/${me.g.id}/${web}/index.html`; me.frame = f; $('game').prepend(f); return;
    }
    await api('/api/play', { game: me.g.id }); if (!here()) return; me.own = me.ready = true; me.why = error;
  } catch (e) { if (here()) { me.failed = e.message; note(`${me.g.title || 'This game'} did not open.\n${e.message}`); } }
}
addEventListener('message', (e) => {
  if (!trip?.frame || e.source !== trip.frame.contentWindow) return; const { type, text } = e.data || {};
  if (type === 'ready') trip.ready = true;
  if (type === 'failed') { trip.failed = text; note(`${trip.g.title || 'This game'} did not start.\n${text}`); }
  if (type === 'locked' || type === 'free') $('game').classList.toggle('locked', type === 'locked');
  if (type === 'leave') stepOut();
});
function stepOut() {
  if (!trip) return; const { g, frame: f, inside, failed } = trip; f?.remove(); trip = null; $('game').hidden = true; $('game').className = ''; if (body) body.group.visible = false;
  hands.visible = true; $('cross').hidden = $('top').hidden = false; portalMat.uniforms.amount.value = 0; pos.set(PORTAL.x - 4.2, 1.62, PORTAL.z); yaw = -Math.PI / 2; pitch = 0.08; vel.set(0, 0);
  clock.getDelta(); if (!window.__still) renderer.setAnimationLoop(frame);
  const now = S.games.find((x) => x.id === g.id); if (inside && !failed && now?.status === 'check') checkGame(g.id); else lock();
}
$('leave').onclick = stepOut;
function travel(dt) {
  const me = trip; me.t += dt; const w = calm ? 1 : Math.min(1, me.t / me.walk); const back = ease(Math.min(1, me.t / 0.55)); const u = portalMat.uniforms;
  const x = me.x + (PORTAL.x + 0.5 - me.x) * w; const z = me.z0 + (me.z - me.z0) * ease(w);
  if (body) { body.group.visible = !calm && x < PORTAL.x + 0.42; walk(body, me.t * 7.4); body.group.position.x = x; body.group.position.z = z; }
  if (w >= 1) me.fly = Math.min(me.ready ? 1 : 0.62, me.fly + dt / (me.ready ? 0.75 : 1.1));
  // behind your own shoulders first, then through the surface after yourself
  camA.set(me.x, 1.62, me.z0).lerp(camB.set(Math.max(X1 + 0.6, x - 2.5), 1.95, z + 0.75), back);
  const f = ease(me.fly); camera.position.copy(camA).lerp(camB.set(PORTAL.x - 0.45, PORTAL.y, PORTAL.z), f);
  aim.set(PORTAL.x, 1.62 + 0.1, me.z).lerp(camB.set(PORTAL.x + 6, PORTAL.y, PORTAL.z), f); camera.lookAt(aim);
  u.amount.value += ((x > PORTAL.x - 0.7 ? 1.2 : 0.15) - u.amount.value) * (1 - Math.exp(-dt * 6)); if (me.fly > 0.3) u.at.value.lerp(new THREE.Vector2(0.5, 0.5), 1 - Math.exp(-dt * 3));
  if (me.fly >= 0.62 && !me.ready && !me.failed) note(`Opening ${me.g.title || 'the game'}…`);
  if (me.fly >= 1 && !me.inside) {
    me.inside = true; $('game').classList.add('in');
    if (me.own) note(`${me.g.title} is open in its own window. If you do not see it, press Alt+Tab. Close the game to come back.${me.why ? '\n(It could not open in here, so this is the normal build.)' : ''}`); else { note(''); me.frame.focus(); }
    setTimeout(() => { if (trip === me) renderer.setAnimationLoop(null); }, 900); // the game gets the whole graphics card
  }
}
async function toStudio(id) { if (riding || trip) return; if (id) chosen = id; riding = true; $('fade').classList.add('on'); await wait(380); pos.set(PORTAL.x - 6.2, 1.62, PORTAL.z); yaw = -Math.PI / 2; pitch = 0.1; paintWall(); $('fade').classList.remove('on'); riding = false; }
function changeGame() {
  const l = playList(); const now = studioGame()?.id;
  openSheet(`<h1>Which game?</h1>${l.length ? `<table><tbody>${l.map((g) => `<tr><td><b>${esc(g.title || 'Untitled')}</b><br><span class="dim">${esc(g.hook)}</span></td><td>${esc(S.floors[g.floor].name)}</td><td>${esc({ making: 'Still being made', check: 'Waiting for your check', approved: 'Approved', rejected: 'Rejected', shelved: 'Shelved' }[g.status])}</td><td class="a"><button data-pick="${g.id}" ${g.id === now ? 'disabled' : ''}>${g.id === now ? 'On the screen' : 'Put on the screen'}</button></td></tr>`).join('')}</tbody></table>` : '<p class="dim">No game runs yet. The first one appears here after its "Gameplay code" step.</p>'}<div class="row"><button data-close>Back to the studio</button></div>`);
  card.querySelectorAll('[data-pick]').forEach((x) => { x.onclick = () => { chosen = x.dataset.pick; closeSheet(); paintWall(); }; });
}

// ---------- what you are looking at ----------
let target = null; const dir = new THREE.Vector3(); const to = new THREE.Vector3();
function look() {
  camera.getWorldDirection(dir); let best = null; let score = 0.74;
  const test = (x, y, z, max, t) => { to.set(x, y, z).sub(camera.position); const d = to.length(); if (d > max) return; const s = to.normalize().dot(dir) - d * 0.035; if (s > score) { score = s; best = t; } };
  crew.forEach((p, i) => { const d = DESK[i]; if (p.where === 'desk') { test(d.x, 1.15, d.z + 1.1, 2.7, { type: 'desk', i }); test(d.x, 1.1, d.z + 0.25, 2.6, { type: 'desk', i }); } });
  if (invited.size) test(MEET.x, 1, MEET.z, 3.6, { type: 'meeting' });
  posters.forEach((p) => p.game && test(p.x, p.m.position.y, Z1, 3.4, { type: 'game', id: p.game })); test(X0, 1.3, 4, 2.6, { type: 'lift' });
  if (pos.x > 17 && dir.x > 0.45) best = { type: 'portal' };
  target = best; const box = $('prompt'); if (!best || open || riding || !started) { box.hidden = true; return; }
  let who; let keys;
  if (best.type === 'desk') { const d = deskInfo(best.i); who = `${d.name} / ${d.lane}  ·  ${statusOf(d, currentGame(d.id))}`; keys = [['E', 'Inspect'], ['F', 'Talk'], ['C', 'Invite to meeting'], ['G', S.team.includes(d.id) ? 'Take off the team' : 'Put on the team']]; }
  if (best.type === 'meeting') { who = `Meeting with ${[...invited].map((i) => S.desks[i].name).join(', ')}`; keys = [['F', 'Talk to everyone'], ['C', 'End the meeting']]; }
  if (best.type === 'game') { const g = S.games.find((x) => x.id === best.id); who = g.title; keys = [['E', 'Check this game']]; }
  if (best.type === 'portal') { const g = studioGame(); who = g ? g.title || 'Untitled' : 'No game to play yet'; keys = g ? [['E', 'Step in and play'], ['L', 'Change game']] : [['L', 'All games']]; }
  if (best.type === 'lift') { who = 'Lift'; keys = [[`1 to ${S.floors.length}`, 'Choose a floor']]; }
  box.hidden = false; if (box.dataset.sig !== who + keys.flat()) { box.dataset.sig = who + keys.flat(); $('who').textContent = who; $('keys').innerHTML = keys.map(([k, t]) => `<kbd>${k}</kbd>${t}`).join(''); }
}

// ---------- the lift ----------
const wait = (ms) => new Promise((f) => setTimeout(f, ms));
M.vinyl.color.set('#d3d8d9');
async function ride(to) {
  if (riding || to === floor || !S.floors[to]) return; riding = true; $('fade').classList.add('on'); const got = loadCrew(to); await wait(380);
  for (let f = floor; f !== to; f += Math.sign(to - f)) { $('lift').textContent = f + 1; await wait(260); }
  $('lift').textContent = to + 1; await show(to, got); pos.set(-10.6, 1.62, 4); yaw = -Math.PI / 2; pitch = 0; await wait(250); $('fade').classList.remove('on'); riding = false; setTimeout(() => { $('lift').textContent = ''; }, 400);
}
async function show(f, got = loadCrew(f)) {
  const next = await got; for (const p of crew) scene.remove(p.group, p.chair); invited.clear(); floor = f; crew = next; for (const p of crew) scene.add(p.group, p.chair);
  city.position.y = -4 - f * 3.6; seatCrew(); paint();
}

// ---------- sheets ----------
const card = $('card'); const sheet = $('sheet'); let onKey = null;
function openSheet(html, keyHandler) { open = true; held.clear(); document.exitPointerLock?.(); card.innerHTML = html; sheet.hidden = false; onKey = keyHandler; card.scrollTop = 0; (card.querySelector('[autofocus]') || card).focus(); }
function closeSheet() { open = null; onKey = null; sheet.hidden = true; card.innerHTML = ''; lock(); }
sheet.addEventListener('click', (e) => { if (e.target === sheet || e.target.closest('[data-close]')) closeSheet(); });
let sayTimer; function say(html, ms = 7000) { const s = $('say'); s.innerHTML = html; s.hidden = false; clearTimeout(sayTimer); sayTimer = setTimeout(() => { s.hidden = true; }, ms); }
const when = (t) => new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
function gallery(list, at, right, foot) {
  const shot = list[at];
  return `<div class="split"><div><div class="shot">${shot ? `<img src="${esc(shot.url)}" alt="${esc(shot.label)}">` : '<p class="dim">No pictures yet. The first one comes with the models.</p>'}</div>
  ${list.length > 1 ? `<div class="strip">${list.map((s, i) => `<button data-go="${i}" aria-current="${i === at}" aria-label="${esc(s.label)}"><img src="${esc(s.url)}" alt=""></button>`).join('')}</div>` : ''}
  <p class="dim" style="margin-top:8px">${shot ? `${esc(shot.label)} (${at + 1} of ${list.length}). A and D browse.` : ''}</p></div><div>${right}</div></div>${foot}`;
}
function browse(list, right, foot, wire, start = list.length - 1) {
  let at = start; const draw = () => { const t = card.querySelector('textarea')?.value; openSheet(gallery(list, at, right, foot), (e) => { if (e.code === 'KeyA' && at > 0) { at--; draw(); } if (e.code === 'KeyD' && at < list.length - 1) { at++; draw(); } if (e.code === 'KeyE') closeSheet(); }); if (t) card.querySelector('textarea').value = t; card.querySelectorAll('[data-go]').forEach((x) => { x.onclick = () => { at = Number(x.dataset.go); draw(); }; }); wire?.(); };
  draw();
}
function inspect(i) {
  const d = deskInfo(i); const g = currentGame(d.id); const done = gamesOf(d.id);
  const list = done.flatMap((x) => (x.captures || []).map((c) => ({ url: `/game/${x.id}/${c.file}`, label: `${x.title || 'Untitled'}, ${S.stages[c.stage].label}, ${when(c.at)}` })));
  const n = g ? S.order.indexOf(g.stage) : -1;
  browse(list, `<h1>${esc(g?.title || 'No title yet')}</h1><p class="dim">${esc(d.name)}, ${esc(d.lane)}</p><p>${esc(g?.hook || 'The idea is still being worked out.')}</p>
  <ul class="steps">${S.order.map((s, k) => `<li class="${g && (g.status !== 'making' || k < n) ? 'done' : g && k === n ? 'now' : ''}">${S.stages[s].label}</li>`).join('')}</ul>
  <p>${esc(statusOf(d, g))}</p>${g?.error ? `<div class="err">${esc(g.error)}</div>` : ''}<p class="dim">${done.length} game${done.length === 1 ? '' : 's'} started at this desk.</p>`, '<div class="row"><button data-close>Back to the office</button></div>');
}
function checkGame(id) {
  const g = S.games.find((x) => x.id === id); if (!g) return; const shots = ['desktop', 'phone'].flatMap((k) => [1, 2, 3, 4, 5, 6].map((n) => ({ url: `/game/${id}/captures/${k}-${n}.png?${g.finishedAt}`, label: `${k === 'phone' ? 'Phone' : 'Desktop'} ${n}` })));
  const act = async (verdict) => { const notes = card.querySelector('textarea').value; card.querySelectorAll('button').forEach((x) => { x.disabled = true; }); try { await api('/api/review', { game: id, verdict, notes }); await refresh(); closeSheet(); say(`<p>${esc({ approve: `${g.title} is in the approved folder, with a shipping checklist.`, reject: `${g.title} is rejected. The floor will learn from your note.`, fix: `${g.title} goes back to ${S.desks[g.desk].name}.` }[verdict])}</p>`); } catch (e) { card.querySelectorAll('button').forEach((x) => { x.disabled = false; }); card.querySelector('#msg').textContent = e.message; } };
  browse(shots, `<h1>${esc(g.title)}</h1><p class="dim">${esc(S.desks[g.desk].name)}, floor ${g.floor + 1}, ${esc(S.floors[g.floor].name)}</p><p>${esc(g.hook)}</p><p class="dim">Builds: ${esc(g.builds?.join(', ') || 'none, it runs from the project')}</p>${g.buildErrors?.length ? `<div class="err">${esc(g.buildErrors.join('\n'))}</div>` : ''}<p><button id="play" class="main">Play it in the test studio</button></p>`,
    `<label for="notes">Your notes. The floor learns from them.</label><textarea id="notes"></textarea><p id="msg" role="alert"></p><div class="row"><button class="main" data-v="approve">Approve</button><button data-v="fix">Send back with notes</button><button data-v="reject">Reject</button><button class="push" data-close>Later</button></div>`,
    () => { card.querySelectorAll('[data-v]').forEach((x) => { x.onclick = () => act(x.dataset.v); }); card.querySelector('#play').onclick = () => { closeSheet(); toStudio(id); }; }, 0);
}
function talkTo(ids) {
  const names = ids.map((i) => S.desks[i].name).join(', ');
  openSheet(`<h1>Talk to ${esc(names)}</h1><p class="dim">They answer now, and use what you say in their next job.</p><label for="msgText" hidden>Message</label><textarea id="msgText" autofocus></textarea><p id="msg" role="alert"></p><div class="row"><button class="main" id="sendIt">Say it</button><button data-close>Never mind</button></div>`);
  const go = async () => { const text = $('msgText').value; if (!text.trim()) return; closeSheet(); say('<p>…</p>', 60000); crew.forEach((p) => { p.talk = ids.includes(p.id); }); try { const { replies } = await api('/api/talk', { desks: ids, text }); say(replies.map((r) => `<p><b>${esc(S.desks[r.id].name)}:</b> ${esc(r.text)}</p>`).join(''), 6000 + replies.length * 4000); } catch (e) { say(`<p>${esc(e.message)}</p>`); } setTimeout(() => crew.forEach((p) => { p.talk = false; }), 3500); };
  $('sendIt').onclick = go; $('msgText').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go(); } };
}
function directory() {
  const c = (f, s) => S.games.filter((g) => g.floor === f && g.status === s).length; const waiting = S.games.filter((g) => g.status === 'check');
  openSheet(`<div class="row"><h1>The building</h1><button class="push" id="pause">${S.paused ? 'Start working again' : 'Pause the studio'}</button></div><p class="dim">${esc(S.blocked || `${S.active} of ${S.max} slots are working`)}. Engine: ${esc(S.engine)}.</p>
  ${S.team.length ? `<div class="row" style="margin-bottom:12px"><p style="margin:0"><b>Team:</b> ${S.team.map((i) => `${esc(S.desks[i].name)} (${esc(S.desks[i].lane)})`).join(', ')}</p><button class="push" id="noTeam">Dissolve the team</button></div><p class="dim">Only the team works. Without a team, the floors that are on take turns.</p>` : ''}
  <table><thead><tr><th>Floor</th><th class="n">In progress</th><th class="n">To check</th><th class="n">Approved</th><th class="n">Rejected</th><th class="n">Shelved</th><th>New games</th><th></th></tr></thead><tbody>${S.floors.map((f, i) => `<tr><td><span class="dot" style="background:${f.color}"></span>${i + 1}. ${esc(f.name)}</td>${['making', 'check', 'approved', 'rejected', 'shelved'].map((s) => `<td class="n">${c(i, s)}</td>`).join('')}<td><button data-floor="${i}" aria-pressed="${!S.off.includes(i)}" aria-label="New games on floor ${i + 1}">${S.off.includes(i) ? 'Off' : 'On'}</button></td><td class="a"><button data-ride="${i}" ${i === floor ? 'disabled' : ''}>${i === floor ? 'You are here' : 'Go'}</button></td></tr>`).join('')}</tbody></table><p id="msg" role="alert"></p>
  <h2>Ready for your check</h2>${waiting.length ? `<table><tbody>${waiting.map((g) => `<tr><td><b>${esc(g.title)}</b><br><span class="dim">${esc(g.hook)}</span></td><td>${esc(S.floors[g.floor].name)}</td><td class="a"><button data-check="${g.id}">Check</button></td></tr>`).join('')}</tbody></table>` : '<p class="dim">Nothing yet. Finished games appear here and on the wall of their floor.</p>'}<div class="row"><button data-close>Back to the office</button></div>`, (e) => { if (e.code === 'Tab') { e.preventDefault(); closeSheet(); } });
  card.querySelectorAll('[data-ride]').forEach((x) => { x.onclick = () => { closeSheet(); ride(Number(x.dataset.ride)); }; }); card.querySelectorAll('[data-check]').forEach((x) => { x.onclick = () => checkGame(x.dataset.check); });
  card.querySelectorAll('[data-floor]').forEach((x) => { x.onclick = async () => { const i = Number(x.dataset.floor); try { await api('/api/floor', { floor: i, on: S.off.includes(i) }); await refresh(); directory(); } catch (e) { $('msg').textContent = e.message; } }; });
  if ($('noTeam')) $('noTeam').onclick = async () => { await api('/api/team', { desk: null }); await refresh(); directory(); };
  $('pause').onclick = async () => { await api('/api/pause', { paused: !S.paused }); await refresh(); directory(); };
}
addEventListener('keydown', (e) => {
  if (!started) return;
  if (trip) { if (e.code === 'F9' || (e.code === 'Escape' && !trip.inside) || (e.code === 'Escape' && trip.own)) { e.preventDefault(); stepOut(); } return; }
  if (open) { if (e.code === 'Escape') return closeSheet(); if (!/TEXTAREA|INPUT/.test(e.target.tagName)) onKey?.(e); return; }
  if (e.code === 'Tab') { e.preventDefault(); return directory(); }
  held.add(e.code); if (e.repeat || riding) return;
  if (/^Digit[1-9]$/.test(e.code)) return void ride(Number(e.code[5]) - 1);
  if (e.code === 'KeyT') return void toStudio();
  if (!target) return; const id = target.type === 'desk' ? floor * S.perFloor + target.i : null;
  if (e.code === 'KeyE') { if (target.type === 'desk') inspect(target.i); if (target.type === 'game') checkGame(target.id); if (target.type === 'portal') stepIn(studioGame()); }
  if (e.code === 'KeyL' && target.type === 'portal') changeGame();
  if (e.code === 'KeyF') { e.preventDefault(); if (target.type === 'desk') talkTo([id]); if (target.type === 'meeting') talkTo([...invited]); }
  if (e.code === 'KeyG' && target.type === 'desk') { const on = !S.team.includes(id); api('/api/team', { desk: id, on }).then(refresh).then(() => say(`<p>${esc(S.desks[id].name)} is ${on ? 'on' : 'off'} the team. ${S.team.length ? `${S.team.length} desk${S.team.length === 1 ? ' works' : 's work'} at the same time.` : 'The team is empty, so the floors that are on take turns.'}</p>`, 5000), (x) => say(`<p>${esc(x.message)}</p>`)); }
  if (e.code === 'KeyC') { if (target.type === 'desk') { invited.add(id); seatCrew(); say(`<p>${esc(S.desks[id].name)} is on the way to the meeting room.</p>`, 3000); } if (target.type === 'meeting') { invited.clear(); seatCrew(); } }
});
addEventListener('keyup', (e) => held.delete(e.code)); addEventListener('blur', () => held.clear());

// ---------- run ----------
async function refresh() { try { const was = S.playing; S = await api('/api/state'); paint(); if (trip?.own && was === trip.g.id && !S.playing) stepOut(); } catch { $('status').textContent = 'The studio is not running. Start it again on this computer.'; } }
setInterval(refresh, 2500);
let started = false; let slow = 0; let frames = 0;
const clock = new THREE.Clock();
function frame(_, force) {
  const raw = clock.getDelta(); const dt = force || Math.min(raw, 0.05); const t = clock.elapsedTime; portalMat.uniforms.time.value = t;
  if (trip) travel(dt); else { move(dt); look(); if (started && !open && !riding && pos.x > PORTAL.x - 0.85 && Math.abs(pos.z - PORTAL.z) < PORTAL.w / 2 && held.size) stepIn(studioGame()); }
  crew.forEach((p, i) => animate(p, t, dt, { typing: p.where === 'desk' && deskInfo(i).busy, eye: camera.position, talk: p.talk }));
  composer.render();
  // step the quality down on slower computers
  if (started && !open && document.visibilityState === 'visible' && !window.__fixed) { frames++; if (raw > 0.03) slow++; if (frames === 120) { if (slow > 70) { if (ao.enabled) ao.enabled = false; else if (ratio > 0.8) { ratio = Math.max(0.75, ratio * 0.75); resize(); } } frames = slow = 0; } }
}
await show(floor); renderer.setAnimationLoop(frame);
$('startLine').textContent = S.blocked ? `The desks are not working yet: ${S.blocked}.` : `${S.desks.length} people on ${S.floors.length} floors, making games around the clock.`;
$('enter').disabled = false; $('enter').focus(); $('enter').onclick = () => { $('start').hidden = true; started = true; lock(); };
window.office = { still: (n = 2, dt) => { window.__still = 1; renderer.setAnimationLoop(null); started = true; $('start').hidden = true; for (let i = 0; i < n; i++) frame(0, dt); }, go: (x, z, y, p = 0) => { pos.set(x, 1.62, z); yaw = y; pitch = p; }, inspect, directory, checkGame, invite: (l) => { l.forEach((i) => invited.add(i)); seatCrew(); }, ride, stepIn: () => stepIn(studioGame()), stepOut, changeGame, trip: () => trip };
