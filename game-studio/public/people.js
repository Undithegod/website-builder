// Loads the office workers (built by art/people.py) as skinned three.js meshes.
import * as THREE from 'three';

const texLoader = new THREE.TextureLoader();
const texCache = new Map();
function tex(name, srgb = true) {
  if (!name) return null;
  if (!texCache.has(name)) {
    const t = texLoader.load(`/people/tex/${name}`);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    texCache.set(name, t);
  }
  return texCache.get(name);
}

const matCache = new Map();
function material(p) {
  const key = [p.name, p.tex, p.color, p.hue].join('|');
  if (matCache.has(key)) return matCache.get(key);
  const map = tex(p.tex);
  let m;
  if (p.name === 'skin') {
    m = new THREE.MeshPhysicalMaterial({ map, roughness: 0.56, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ff8f70'), specularIntensity: 0.55 });
    // cheap subsurface: let light wrap red into the shadow edge
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>',
        'outgoingLight += diffuseColor.rgb * vec3(0.10, 0.03, 0.018) * (1.0 - saturate(dot(normal, normalize(vViewPosition))) * 0.6);\n#include <opaque_fragment>');
    };
  } else if (p.name === 'eyes') {
    m = new THREE.MeshPhysicalMaterial({ map, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04, alphaTest: 0.5 });
  } else if (p.name === 'hair' || p.name === 'brows' || p.name === 'lashes') {
    m = new THREE.MeshStandardMaterial({ map, roughness: 0.62, side: THREE.DoubleSide, alphaTest: p.name === 'hair' ? 0.42 : 0.25, alphaToCoverage: true });
    if (p.color) m.color.set(p.color).multiplyScalar(2.6);
    if (p.name === 'lashes') m.color.set('#1a1210');
  } else if (p.name === 'glasses') {
    m = new THREE.MeshPhysicalMaterial({ map, roughness: 0.2, metalness: 0.3, transparent: true, side: THREE.DoubleSide, alphaTest: 0.05 });
  } else {
    m = new THREE.MeshStandardMaterial({ map, normalMap: tex(p.normal, false), roughness: p.name === 'shoes' ? 0.5 : 0.88, side: THREE.DoubleSide });
    if (p.color) m.color.set(p.color);
    if (p.hue !== undefined) {
      const hue = { value: p.hue * Math.PI * 2 };
      m.onBeforeCompile = (s) => {
        s.uniforms.uHue = hue;
        s.fragmentShader = 'uniform float uHue;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          { vec3 k = vec3(0.57735); float c = cos(uHue);
            diffuseColor.rgb = max(vec3(0.0), diffuseColor.rgb * c + cross(k, diffuseColor.rgb) * sin(uHue) + k * dot(k, diffuseColor.rgb) * (1.0 - c));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), 0.38); }`);
      };
      m.customProgramCacheKey = () => 'outfit-hue';
    }
  }
  matCache.set(key, m);
  return m;
}

const files = new Map();
const load = (i) => {
  if (!files.has(i)) files.set(i, fetch(`/people/${String(i).padStart(2, '0')}.bin`).then((r) => r.arrayBuffer()));
  return files.get(i);
};

export async function person(i) {
  const buf = await load(i);
  const n = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  const base = 4 + n;
  const bones = head.bones.map((b) => { const o = new THREE.Bone(); o.name = b.name; return o; });
  head.bones.forEach((b, k) => {
    const p = b.parent < 0 ? [0, 0, 0] : head.bones[b.parent].at;
    bones[k].position.set(b.at[0] - p[0], b.at[1] - p[1], b.at[2] - p[2]);
    if (b.parent >= 0) bones[b.parent].add(bones[k]);
  });
  const group = new THREE.Group();
  group.add(bones[0]);
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  const blinkers = [];
  for (const p of head.parts) {
    const g = new THREE.BufferGeometry();
    const src = new Uint16Array(buf, base + p.pos, p.n * 4);
    const pos = new Float32Array(p.n * 3);
    for (let v = 0; v < p.n; v++) for (let a = 0; a < 3; a++) pos[v * 3 + a] = p.lo[a] + (src[v * 4 + a] / 65535) * p.span[a];
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, base + p.nrm, p.n * 4), 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(buf, base + p.uv, p.n * 2), 2, true));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(buf, base + p.si, p.n * 4), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(buf, base + p.sw, p.n * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, base + p.ix, p.ni), 1));
    if (p.mn) {
      const d = new Float32Array(p.n * 3);
      const ids = new Uint16Array(buf, base + p.mi, p.mn); const mv = new Int16Array(buf, base + p.mv, p.mn * 3);
      for (let k = 0; k < p.mn; k++) for (let a = 0; a < 3; a++) d[ids[k] * 3 + a] = mv[k * 3 + a] / 1e5;
      g.morphAttributes.position = [new THREE.BufferAttribute(d, 3)];
      g.morphTargetsRelative = true;
    }
    const mesh = new THREE.SkinnedMesh(g, material(p));
    mesh.name = p.name;
    mesh.castShadow = !['eyes', 'lashes', 'brows', 'glasses'].includes(p.name);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.bind(skeleton, new THREE.Matrix4());
    if (p.mn) blinkers.push(mesh);
    group.add(mesh);
  }
  const bone = Object.fromEntries(bones.map((b) => [b.name, b]));
  return { group, bone, blinkers, seat: head.seat, female: head.female, look: new THREE.Vector2(), next: Math.random() * 4, phase: Math.random() * 100, nod: 0 };
}

/** Walking, for the body built with legs. `step` is the walk phase, `k` how much of the walk to show. */
export function walk(p, step, k = 1) {
  const b = p.bone; const s = Math.sin(step);
  for (const [side, d] of [['L', 1], ['R', -1]]) {
    b[`thigh${side}`].rotation.x = -0.5 * s * d * k; b[`shin${side}`].rotation.x = (0.12 + 0.85 * Math.max(0, Math.cos(step) * d)) * k; b[`foot${side}`].rotation.x = 0.18 * s * d * k;
    b[`arm${side}`].rotation.x = 0.42 * s * d * k; b[`fore${side}`].rotation.x = (-0.22 - 0.2 * Math.max(0, -s * d)) * k;
  }
  b.chest.rotation.set(0.04 * k, 0.09 * s * k, 0); b.head.rotation.y = -0.07 * s * k; p.group.position.y = -0.022 * Math.abs(s) * k;
}

const v = new THREE.Vector3();
const clamp = THREE.MathUtils.clamp;
/** Typing, breathing, blinking and glancing at whoever walks up. `eye` is the camera position. */
export function animate(p, t, dt, { typing, eye, talk }) {
  const s = t + p.phase; const b = p.bone;
  b.chest.rotation.x = Math.sin(s * 1.5) * 0.008;
  // look at the visitor when they are close, otherwise at the screen
  let yaw = Math.sin(s * 0.31) * 0.07; let pitch = Math.sin(s * 0.23) * 0.04;
  if (eye) {
    v.copy(eye); p.group.worldToLocal(v);
    const h = b.head.getWorldPosition(new THREE.Vector3()); p.group.worldToLocal(h);
    const dx = v.x - h.x; const dz = v.z - h.z; const dist = Math.hypot(dx, dz);
    const ang = Math.atan2(dx, dz);
    if (dist < 2.3 && Math.abs(ang) < 2.4) { yaw = clamp(ang, -1.15, 1.15); pitch = clamp(-(v.y - h.y - 0.1) / Math.max(dist, 0.5), -0.4, 0.4); }
  }
  const k = 1 - Math.exp(-dt * 5);
  p.look.x += (yaw - p.look.x) * k; p.look.y += (pitch - p.look.y) * k;
  b.chest.rotation.y = p.look.x * 0.22;
  b.head.rotation.set(p.look.y * 0.7 + (talk ? Math.sin(s * 6) * 0.025 : 0), p.look.x * 0.72, 0, 'YXZ');
  const saccade = Math.sin(Math.floor(s * 0.9) * 12.9) * 0.06;
  for (const e of [b.eyeL, b.eyeR]) e.rotation.set(p.look.y * 0.25, clamp(p.look.x * 0.12, -0.3, 0.3) + saccade, 0);
  // fingers and wrists on the keys, in bursts
  const burst = typing ? clamp(Math.sin(s * 0.7) * 3 + 1.6, 0, 1) : 0;
  const f = (r, o) => Math.max(0, Math.sin(s * r + o)) * 0.16 * burst;
  b.fingAL.rotation.x = f(13, 0); b.fingBL.rotation.x = f(11, 2); b.fingAR.rotation.x = f(12.3, 4); b.fingBR.rotation.x = f(10.1, 1);
  b.handL.rotation.x = Math.sin(s * 5.3) * 0.03 * burst; b.handR.rotation.x = Math.sin(s * 4.7 + 1) * 0.03 * burst;
  b.foreL.rotation.y = Math.sin(s * 1.9) * 0.03 * burst; b.foreR.rotation.y = Math.sin(s * 1.7 + 2) * 0.03 * burst;
  // blink
  p.next -= dt; let c = 0;
  if (p.next < 0.16) c = Math.sin(clamp((0.16 - p.next) / 0.16, 0, 1) * Math.PI);
  if (p.next < 0) p.next = 2 + Math.random() * 4;
  for (const m of p.blinkers) m.morphTargetInfluences[0] = c;
}
