"""Builds the 48 office workers as compact skinned meshes for the 3D office.

Source data: MakeHuman base mesh, morph targets, skins, hair and clothes.
Usage: python people.py <makehuman-data/package/public/data> <targets.npz> <out dir>
Pass `player` as the last argument to build the standing, walking body of the visitor (player.bin).
Only needed when you want different people; the results are checked in.
"""
import json, os, random, struct, sys
import numpy as np
from PIL import Image, ImageFilter

DATA, NPZ, OUT = sys.argv[1:4]
PLAYER = sys.argv[4:] == ['player']
COUNT = 48
S = 0.1                       # decimetres -> metres
TZ = np.load(NPZ)             # numeric arrays only, pickles stay disabled
TKEYS = {k[:-6] for k in TZ.files if k.endswith('.index')}


def load(path):
    with open(os.path.join(DATA, path)) as f:
        return json.load(f)


def faces_of(d):
    """three.js JSON v3 faces -> [(material, [v..], [uv..])]"""
    f, i, out = d['faces'], 0, []
    while i < len(f):
        t = f[i]; i += 1
        n = 4 if t & 1 else 3
        v = f[i:i + n]; i += n
        m = 0
        if t & 2: m = f[i]; i += 1
        uv = [0] * n
        if t & 8: uv = f[i:i + n]; i += n
        if t & 32: i += n
        out.append((m, v, uv))
    return out


BASE = load('models/human_full_size.json')
V0 = np.array(BASE['vertices']).reshape(-1, 3)
BFACES = [f for f in faces_of(BASE) if BASE['materials'][f[0]]['DbgName'] == 'body']
BUV = np.array(BASE['uvs'][0]).reshape(-1, 2)
SI = np.array(BASE['skinIndices']).reshape(-1, 4)
SW = np.array(BASE['skinWeights']).reshape(-1, 4)
BONES = BASE['bones'][:len(BASE['bones'])]
NAMES = [b['name'] for b in BONES]
PARENT = [b['parent'] for b in BONES]
JOINT = BASE['metadata']['joint_pos_idxs']
if isinstance(JOINT, str): JOINT = json.loads(JOINT)

# ---- the bones the browser animates; every source bone folds into one of these
DYN = ['hips', 'chest', 'head', 'eyeL', 'eyeR',
       'armL', 'foreL', 'handL', 'fingAL', 'fingBL',
       'armR', 'foreR', 'handR', 'fingAR', 'fingBR']
DYN_PARENT = [-1, 0, 1, 2, 2, 1, 5, 6, 7, 7, 1, 10, 11, 12, 12]
DYN_SRC = {'hips': 'root', 'chest': 'spine03', 'head': 'neck03',
           'armL': 'upperarm01.L', 'foreL': 'lowerarm01.L', 'handL': 'wrist.L', 'fingAL': 'finger2-1.L', 'fingBL': 'finger4-1.L',
           'armR': 'upperarm01.R', 'foreR': 'lowerarm01.R', 'handR': 'wrist.R', 'fingAR': 'finger2-1.R', 'fingBR': 'finger4-1.R'}

if PLAYER:                    # the walking body also needs legs
    for s in 'LR':
        k = len(DYN)
        DYN += [f'thigh{s}', f'shin{s}', f'foot{s}']; DYN_PARENT += [0, k, k + 1]
        DYN_SRC |= {f'thigh{s}': f'upperleg01.{s}', f'shin{s}': f'lowerleg01.{s}', f'foot{s}': f'foot.{s}'}


def clean(n): return n.replace('____head', '')


FOLD = []
_rev = {v: DYN.index(k) for k, v in DYN_SRC.items()}
for side in 'LR':
    for f in ('finger3-1', 'finger5-1'):
        _rev[f'{f}.{side}'] = DYN.index(('fingA' if f[6] == '3' else 'fingB') + side)
for i, n in enumerate(NAMES):
    j = i
    while clean(NAMES[j]) not in _rev and PARENT[j] >= 0: j = PARENT[j]
    FOLD.append(_rev.get(clean(NAMES[j]), 0))
FOLD = np.array(FOLD)


def target(v, name, w):
    name = 'targets/' + name
    if w == 0 or name not in TKEYS: return
    v[TZ[name + '.index']] += TZ[name + '.vector'].astype(float) * 1e-3 * w


def joint(v, name):
    return v[np.array(JOINT[name])].mean(0)


def rot_between(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b)
    c = np.cross(a, b); d = a @ b
    if d > 0.999999: return np.eye(3)
    k = np.array([[0, -c[2], c[1]], [c[2], 0, -c[0]], [-c[1], c[0], 0]])
    return np.eye(3) + k + k @ k / (1 + d)


def rot_axis(axis, deg):
    a = np.radians(deg); axis = axis / np.linalg.norm(axis)
    k = np.array([[0, -axis[2], axis[1]], [axis[2], 0, -axis[0]], [-axis[1], axis[0], 0]])
    return np.eye(3) + np.sin(a) * k + (1 - np.cos(a)) * k @ k


def pose(v, lean):
    """Seated, hands on the keyboard. Returns per-source-bone (R, head, head')."""
    H = {}
    for n in NAMES:
        c = clean(n)
        key = c + '____head'
        if key in JOINT: H[c] = joint(v, key)
    idx = {clean(n): i for i, n in enumerate(NAMES) if '____head' not in n}
    order = []
    par = {}
    for n in NAMES:
        c = clean(n)
        if c in par or c not in H: continue
        p = PARENT[NAMES.index(c + '____head')] if c + '____head' in NAMES else PARENT[NAMES.index(c)]
        par[c] = clean(NAMES[p]) if p >= 0 else None
        order.append(c)
    G, P = {}, {}
    aim, roll = {}, {}
    for s, sx in (('L', 1), ('R', -1)):
        for b in ('upperleg01', 'upperleg02'): aim[f'{b}.{s}'] = (f'upperleg01.{s}', f'lowerleg01.{s}', np.array([0.03 * sx, -1, 0.02]) if PLAYER else np.array([0.13 * sx, -0.07, 1]))
        for b in ('lowerleg01', 'lowerleg02'): aim[f'{b}.{s}'] = (f'lowerleg01.{s}', f'foot.{s}', np.array([0.01 * sx, -1, -0.04]) if PLAYER else np.array([0.02 * sx, -1, 0.1]))
    spine = rot_axis(np.array([1., 0, 0]), lean)

    def place(c):
        p = par[c]
        while p is not None and p not in P: p = par.get(p)
        if p is None: P[c] = H[c].copy(); return np.eye(3)
        P[c] = P[p] + G[p] @ (H[c] - H[p]); return G[p]

    hipy = None
    for c in order:
        R = place(c)
        if c == 'spine04': R = spine
        if c == 'neck02': R = rot_axis(np.array([1., 0, 0]), lean * 0.3 + 4)
        if c in aim:
            a, b, d = aim[c]
            R = rot_between(H[b] - H[a], d)
        if c.startswith('foot'): R = np.eye(3)
        for s, sx in (('L', 1), ('R', -1)):
            if c == f'upperarm01.{s}':
                # two-bone IK to the keyboard
                sh = P[c]; hips = P['root']
                feet = P.get(f'foot.{s}')
                tgt = np.array([sx * 0.95, FLOOR(P, v, H) + 7.95, hips[2] + 4.1])
                l1 = np.linalg.norm(H[f'lowerarm01.{s}'] - H[c]); l2 = np.linalg.norm(H[f'wrist.{s}'] - H[f'lowerarm01.{s}'])
                d = tgt - sh; L = min(np.linalg.norm(d), (l1 + l2) * 0.985); d /= np.linalg.norm(d)
                a = (l1 * l1 + L * L - l2 * l2) / (2 * L); h = np.sqrt(max(l1 * l1 - a * a, 0))
                hint = np.array([sx * 0.55, -1, -0.35]); hint -= d * (hint @ d); hint /= np.linalg.norm(hint)
                el = sh + d * a + hint * h; wr = sh + d * L
                pose.arm[s] = (el - sh, wr - el)
                if PLAYER: pose.arm[s] = (np.array([sx * 0.2, -1, -0.08]), np.array([sx * 0.06, -1, 0.22]))
            if c in (f'upperarm01.{s}', f'upperarm02.{s}'):
                R = rot_between(H[f'lowerarm01.{s}'] - H[f'upperarm01.{s}'], pose.arm[s][0])
            if c in (f'lowerarm01.{s}', f'lowerarm02.{s}'):
                up = G[f'upperarm02.{s}']
                r = rot_between(up @ (H[f'wrist.{s}'] - H[f'lowerarm01.{s}']), pose.arm[s][1])
                # turn the forearm over so the palm faces the desk
                full = r @ up
                palm = hand_down(H, s); cur = full @ palm
                ax = pose.arm[s][1] / np.linalg.norm(pose.arm[s][1])
                want = np.array([-sx * 1., 0, 0]) if PLAYER else np.array([0, -1., 0]); want -= ax * (want @ ax); cur = cur - ax * (cur @ ax)
                ang = np.degrees(np.arctan2(np.cross(cur, want) @ ax, cur @ want))
                R = rot_axis(ax, ang * (0.35 if c.startswith('lowerarm01') else 0.8)) @ full
                if c.startswith('lowerarm02'): pose.hand[s] = rot_axis(ax, ang) @ full
            if c == f'wrist.{s}':
                R = pose.hand[s]
                mid = R @ (H[f'finger3-1.{s}'] - H[c])
                R = rot_between(mid, np.array([-sx * 0.05, -1, 0.25]) if PLAYER else np.array([-sx * 0.12, -0.10, 1.])) @ R
            if c.startswith('finger') and c.endswith('.' + s) and not c.startswith('finger1'):
                k = int(c[8])
                R = rot_axis(np.array([0, 0, -sx * 1.]) if PLAYER else np.array([1., 0, 0]), (16, 26, 16)[k - 1]) @ R
        G[c] = R
    out = []
    for n in NAMES:
        c = clean(n)
        while c not in G: c = clean(NAMES[PARENT[NAMES.index(c)]]) if c in NAMES else 'head'
        out.append((G[c], H[c], P[c]))
    return out, G, H, P


pose.arm, pose.hand = {}, {}


def hand_down(H, s):
    """Palm normal in the rest pose."""
    a = H[f'finger2-1.{s}'] - H[f'wrist.{s}']; b = H[f'finger5-1.{s}'] - H[f'wrist.{s}']
    n = np.cross(a, b) * (1 if s == 'L' else -1)
    n /= np.linalg.norm(n)
    # the thumb hangs towards the palm side
    t = H[f'finger1-3.{s}'] - H[f'finger2-1.{s}']
    return n if n @ t > 0 else -n


def FLOOR(P, v, H):
    foot = P['foot.L'][1] if 'foot.L' in P else None
    sole = v[BODY_V][:, 1].min()
    return foot - (H['foot.L'][1] - sole) - 0.15   # 0.15: shoe sole


BODY_V = np.unique(np.concatenate([np.array(f[1]) for f in BFACES]))


def skin(v, idx, w, B):
    R = np.array([b[0] for b in B]); H = np.array([b[1] for b in B]); P = np.array([b[2] for b in B])
    out = np.zeros_like(v)
    for k in range(4):
        i = idx[:, k]
        out += w[:, k:k + 1] * (np.einsum('nij,nj->ni', R[i], v - H[i]) + P[i])
    return out


def fold(idx, w):
    """163-bone weights -> 4 strongest of the 15 browser bones."""
    acc = np.zeros((len(idx), len(DYN)))
    for k in range(4): np.add.at(acc, (np.arange(len(idx)), FOLD[idx[:, k]]), w[:, k])
    o = np.argsort(-acc, 1)[:, :4]
    ww = np.take_along_axis(acc, o, 1); ww /= ww.sum(1, keepdims=True)
    q = np.round(ww * 255).astype(int); q[:, 0] += 255 - q.sum(1)
    return o.astype(np.uint8), q.astype(np.uint8)


def four(d, key):
    a = np.array(d[key]).reshape(-1, d['influencesPerVertex'])
    return np.pad(a, ((0, 0), (0, 4)))[:, :4]


_cache = {}
def proxy(path):
    if path not in _cache:
        d = load(path); m = d['metadata']
        ref = np.array(d['ref_vIdxs']); w = np.array(d['weights']); off = np.array(d['offsets'])
        dl = m.get('deleteVerts') or []
        if isinstance(dl, str): dl = json.loads(dl)
        _cache[path] = dict(ref=ref, w=w, off=off, faces=faces_of(d), uv=np.array(d['uvs'][0]).reshape(-1, 2),
                            si=four(d, 'skinIndices'), sw=four(d, 'skinWeights'),
                            dele=np.array(dl, dtype=bool) if len(dl) else None)
    return _cache[path]


def fit(p, v):
    return np.einsum('nk,nkj->nj', p['w'], v[p['ref']]) + p['off']


def normals(v, faces):
    n = np.zeros_like(v)
    for _, f, _ in faces:
        a, b, c = v[f[0]], v[f[1]], v[f[2]]
        k = np.cross(b - a, c - a)
        if len(f) == 4: k = k + np.cross(c - a, v[f[3]] - a)
        for i in f: n[i] += k
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def part(name, v, faces, uv, si, sw, tex, morph=None, **extra):
    nrm = normals(v, faces)
    remap, order, index = {}, [], []
    for _, f, u in faces:
        ids = []
        for a, b in zip(f, u):
            if (a, b) not in remap: remap[(a, b)] = len(order); order.append((a, b))
            ids.append(remap[(a, b)])
        index += [ids[0], ids[1], ids[2]]
        if len(ids) == 4: index += [ids[0], ids[2], ids[3]]
    vi = np.array([o[0] for o in order]); ui = np.array([o[1] for o in order])
    r = dict(name=name, tex=tex, pos=v[vi], nrm=nrm[vi], uv=uv[ui], si=si[vi], sw=sw[vi], index=np.array(index), **extra)
    if morph is not None: r['morph'] = morph[vi]
    return r


OUTFITS_M = ['male_casualsuit01', 'male_casualsuit02', 'male_casualsuit03', 'male_casualsuit04', 'male_casualsuit05', 'male_casualsuit06']
OUTFITS_F = ['female_casualsuit01', 'female_elegantsuit01', 'female_casualsuit01']
HAIR_M = ['short01', 'short02', 'short04', 'short02', 'afro01']
HAIR_F = ['ponytail01', 'long01', 'Braid01', 'ponytail01', 'long01', 'short02', 'afro01']
# chest emblems to cover with plain fabric: box -> patch origin, on a 380px tile
EMBLEMS = {'male_casualsuit02': [((182, 32, 244, 96), (34, 36))], 'male_casualsuit04': [((172, 30, 252, 98), (28, 32))],
           'male_casualsuit06': [((66, 36, 118, 68), (70, 80)), ((160, 38, 244, 82), (164, 86))],
           'female_casualsuit01': [((264, 52, 338, 124), (198, 52))]}
DARK = ['#1a1412', '#2a1c15', '#120f0e']
HAIRCOL = DARK + ['#4a2f1d', '#6b4526', '#8a5a2e', '#a8803f', '#7a3318', '#8d8a86']
EYES = ['brown_eye', 'brown_eye', 'brownlight_eye', 'blue_eye', 'green_eye', 'grey_eye']
NOISE = ['nose/nose-hump', 'nose/nose-width1', 'nose/nose-width2', 'nose/nose-point-width', 'nose/nose-scale-vert', 'nose/nose-scale-horiz',
         'nose/nose-volume', 'chin/chin-width', 'chin/chin-height', 'chin/chin-prominent', 'chin/chin-bones', 'chin/chin-prognathism',
         'mouth/mouth-scale-horiz', 'mouth/mouth-lowerlip-volume', 'mouth/mouth-upperlip-volume', 'mouth/mouth-cupidsbow',
         'head/head-scale-horiz', 'head/head-scale-vert', 'head/head-fat', 'head/forehead-nubian', 'head/forehead-temple',
         'eyebrows/eyebrows-trans', 'neck/neck-scale-horiz']
SIDED = ['cheek/{}-cheek-bones', 'cheek/{}-cheek-volume', 'eyes/{}-eye-scale', 'eyes/{}-eye-bag', 'ears/{}-ear-scale']
ENDS = [('-decr', '-incr'), ('-down', '-up'), ('-deflate', '-inflate')]


def pair(base):
    for a, b in ENDS:
        if 'targets/' + base + a in TKEYS and 'targets/' + base + b in TKEYS: return base + a, base + b


def build(i):
    r = random.Random(1000 + i * 77)
    female = i % 2 == 1
    g = 'female' if female else 'male'
    race = ['caucasian', 'african', 'asian', 'caucasian', 'african', 'asian', 'caucasian'][(i // 2) % 7]
    age = [0.05, 0.2, 0.1, 0.45, 0.0, 0.75, 0.15, 0.3][(i // 2 + i % 2 * 3) % 8]
    v = V0.copy()
    other = r.choice(['caucasian', 'african', 'asian']); mix = r.uniform(0, 0.3)
    muscle = r.uniform(-0.3, 0.6); weight = r.uniform(-0.6, 0.75)
    for a, aw in (('young', 1 - age), ('old', age)):
        target(v, f'macrodetails/{race}-{g}-{a}', aw * (1 - mix))
        target(v, f'macrodetails/{other}-{g}-{a}', aw * mix)
        ms = [('averagemuscle', 1 - abs(muscle)), ('maxmuscle' if muscle > 0 else 'minmuscle', abs(muscle))]
        ws = [('averageweight', 1 - abs(weight)), ('maxweight' if weight > 0 else 'minweight', abs(weight))]
        for m, mw in ms:
            for w, ww in ws:
                target(v, f'macrodetails/universal-{g}-{a}-{m}-{w}', aw * mw * ww)
                if female: target(v, f'breast/female-{a}-{m}-{w}-averagecup-averagefirmness', aw * mw * ww)
    for n in NOISE:
        p = pair(n)
        if p: x = r.gauss(0, 0.34); target(v, p[x > 0], min(abs(x), 0.75))
    for n in SIDED:
        x = r.gauss(0, 0.32)
        for s in 'lr':
            p = pair(n.format(s))
            if p: target(v, p[x > 0], min(abs(x), 0.6))

    lean = 1 if PLAYER else r.uniform(3, 10)
    B, G, H, P = pose(v, lean)
    sit = skin(v, SI, SW, B)
    blinkv = v.copy()
    for s in ('left', 'right'):
        k = f'targets/expression/units/{race}/eye-{s}-closure'
        blinkv[TZ[k + '.index']] += TZ[k + '.vector'] * 1e-3
    blink = skin(blinkv, SI, SW, B) - sit

    # recentre: x/z on the hips, y on the soles
    org = np.array([P['root'][0], FLOOR(P, v, H), P['root'][2]])
    outfit = (OUTFITS_F if female else OUTFITS_M)[r.randrange(3 if female else 6)]
    shoe = r.choice(['shoes01', 'shoes02', 'shoes04', 'shoes06'])
    if PLAYER: outfit, shoe = 'male_casualsuit05', 'shoes06'
    hair = (HAIR_F if female else HAIR_M)[(i // 2 + r.randrange(2)) % (7 if female else 5)]
    haircol = '#8d8a86' if age > .6 else r.choice(DARK if race != 'caucasian' else HAIRCOL)
    band = 'old' if age > .6 else 'middleage' if age > .28 else 'young'
    skindir = f'skins/{band}_{race}_{g}/textures'
    skintex = skindir + '/' + sorted(f for f in os.listdir(os.path.join(DATA, skindir)) if 'diffuse' in f)[0]

    hide = np.zeros(len(V0), bool)
    parts = []

    def add(name, path, tex, **kw):
        p = proxy(path)
        if p['dele'] is not None: hide[:len(p['dele'])] |= p['dele'][:len(hide)]
        fv = fit(p, v)
        sv = skin(fv, p['si'], p['sw'], B)
        si, sw = fold(p['si'], p['sw'])
        if name == 'eyes':
            si = np.zeros_like(si); si[:, 0] = np.where(fv[:, 0] > 0, 3, 4); sw = np.zeros_like(sw); sw[:, 0] = 255
        m = None
        if name in ('lashes',):
            m = skin(fit(p, blinkv), p['si'], p['sw'], B) - sv
        if name in ('outfit', 'pants'):
            low = lower_half(p, fv, v)
            for nm, sel in (('outfit', [f for f, l in zip(p['faces'], low) if not l]), ('pants', [f for f, l in zip(p['faces'], low) if l])):
                if name == 'pants' and nm == 'outfit' or nm == 'pants' and 'elegant' in path: continue
                k = dict(kw)
                if nm == 'pants': k.pop('hue', 0); k['color'] = r.choice(['#ffffff', '#8f8f8f', '#6a6a6e', '#d8cbb8', '#a9b0b8'])
                if sel: parts.append(part(nm, sv, sel, p['uv'], si, sw, tex, m, **k))
        else: parts.append(part(name, sv, p['faces'], p['uv'], si, sw, tex, m, **kw))
        return sv

    eyes = add('eyes', 'proxies/eyes/HighPolyEyes/HighPolyEyes.json', 'proxies/eyes/HighPolyEyes/textures/' + (r.choice(EYES) if race == 'caucasian' else 'brown_eye') + '.png')
    add('brows', f'proxies/eyebrows/{(b := r.choice(["eyebrow001", "eyebrow002", "eyebrow006", "eyebrow008", "eyebrow010", "eyebrow012"]))}/{b}.json', tex_of(f'proxies/eyebrows/{b}'), color=haircol)
    add('lashes', f'proxies/eyelashes/{(b := "eyelashes02" if female else "eyelashes03")}/{b}.json', tex_of(f'proxies/eyelashes/{b}'))
    add('hair', f'proxies/hair/{hair}/{hair}.json', tex_of(f'proxies/hair/{hair}'), color=haircol)
    add('outfit', f'proxies/clothes/{outfit}/{outfit}.json', f'proxies/clothes/{outfit}/textures/{outfit}_diffuse.png',
        normal=f'proxies/clothes/{outfit}/textures/{outfit}_normal.png', hue=round(r.random(), 3))
    if 'elegant' in outfit:            # the skirt does not survive sitting down: jeans instead
        c = 'female_casualsuit01'
        add('pants', f'proxies/clothes/{c}/{c}.json', f'proxies/clothes/{c}/textures/{c}_diffuse.png', normal=f'proxies/clothes/{c}/textures/{c}_normal.png')
    add('shoes', f'proxies/clothes/{shoe}/{shoe}.json', f'proxies/clothes/{shoe}/textures/{shoe}_diffuse.png')
    if r.random() < 0.3: add('glasses', 'proxies/clothes/glasses/glasses.json', 'proxies/clothes/glasses/textures/glasses.png')
    si, sw = fold(SI, SW)
    vis = [f for f in BFACES if not all(hide[a] for a in f[1])]
    parts.insert(0, part('skin', sit, vis, BUV, si, sw, skintex, blink))

    heads = []
    for n in DYN:
        if n.startswith('eye'):
            side = eyes[:, 0] > 0 if n == 'eyeL' else eyes[:, 0] < 0
            e = eyes[side]; heads.append((e.max(0) + e.min(0)) / 2)
        else: heads.append(P[DYN_SRC[n]])
    write(i, parts, np.array(heads), org, dict(female=female, seat=round(float((P['upperleg01.L'][1] - org[1]) * S) - 0.10, 3)))


def lower_half(p, fv, v):
    """True for faces on the trouser/skirt islands, so only tops get recoloured."""
    if 'isl' not in p:
        root = list(range(len(fv)))
        def find(a):
            while root[a] != a: root[a] = root[root[a]]; a = root[a]
            return a
        for _, f, _ in p['faces']:
            for a in f[1:]: root[find(a)] = find(f[0])
        p['isl'] = np.array([find(a) for a in range(len(fv))])
    waist = joint(v, 'spine04____head')[1]
    mean = {k: fv[p['isl'] == k][:, 1].mean() for k in set(p['isl'])}
    return [mean[p['isl'][f[0]]] < waist for _, f, _ in p['faces']]


def tex_of(d):
    t = os.path.join(DATA, d, 'textures')
    if os.path.isdir(t):
        c = sorted(f for f in os.listdir(t) if 'normal' not in f and 'ao' not in f.split('_'))
        if c: return f'{d}/textures/{c[0]}'
    raise SystemExit('no texture for ' + d)


TEX = {}
def texture(path, kind):
    """Copy each source texture once, resized and recompressed."""
    if path is None: return None
    if path not in TEX:
        name = os.path.splitext(os.path.basename(path))[0].lower() + ('.webp')
        im = Image.open(os.path.join(DATA, path))
        im = im.convert('RGBA' if kind in ('hair', 'brows', 'lashes', 'glasses', 'eyes') and 'A' in im.getbands() else 'RGB')
        size = {'hair': 1024, 'outfit': 1024, 'pants': 1024, 'normal': 1024, 'skin': 1024}.get(kind, 512)
        im.thumbnail((size, size), Image.LANCZOS)
        for (x0, y0, x1, y1), (px, py) in EMBLEMS.get(name[:-13], []) if name.endswith('_diffuse.webp') else []:
            k = im.width / 380; b = [round(q * k) for q in (x0, y0, x1, y1)]; o = (round(px * k), round(py * k))
            w, h = b[2] - b[0], b[3] - b[1]
            mask = Image.new('L', (w, h), 0); mask.paste(255, (6, 6, w - 6, h - 6)); mask = mask.filter(ImageFilter.GaussianBlur(4))
            im.paste(im.crop((*o, o[0] + w, o[1] + h)), b[:2], mask)
        if kind == 'glasses':               # clear lenses
            a = np.array(im); lens = (a[..., 3] > 0) & (a[..., 3] < 250); a[lens] = (225, 235, 240, 28); im = Image.fromarray(a, 'RGBA')
        if kind in ('hair', 'brows'):       # store as brightness so the page can tint it
            a = np.asarray(im.convert('RGBA')).astype(float)
            l = a[..., :3].mean(-1); m = a[..., 3] > 60
            mean = l[m].mean() if m.any() else 128
            l = np.clip(l / max(mean, 1) * 150, 0, 255)
            im = Image.fromarray(np.dstack([l, l, l, a[..., 3]]).astype(np.uint8), 'RGBA')
        im.save(os.path.join(OUT, 'tex', name), quality=88, method=6)
        TEX[path] = name
    return TEX[path]


def write(i, parts, heads, org, meta):
    blob = bytearray(); recs = []

    def put(a):
        while len(blob) % 4: blob.append(0)
        o = len(blob); blob.extend(a.tobytes()); return o

    for p in parts:
        pos = (p['pos'] - org) * S
        lo, hi = pos.min(0), pos.max(0); span = np.maximum(hi - lo, 1e-6)
        n = len(pos)
        q = np.zeros((n, 4), np.uint16); q[:, :3] = np.round((pos - lo) / span * 65535)
        nn = np.zeros((n, 4), np.int8); nn[:, :3] = np.round(p['nrm'] * 127)
        rec = dict(name=p['name'], n=n, lo=[round(float(x), 5) for x in lo], span=[round(float(x), 5) for x in span],
                   pos=put(q), nrm=put(nn), uv=put(np.clip(p['uv'] * 65535, 0, 65535).astype(np.uint16)),
                   si=put(p['si'].astype(np.uint8)), sw=put(p['sw'].astype(np.uint8)),
                   ix=put(p['index'].astype(np.uint16)), ni=len(p['index']),
                   tex=texture(p['tex'], p['name']), normal=texture(p.get('normal'), 'normal'))
        assert n < 65536
        for k in ('color', 'hue'):
            if k in p: rec[k] = p[k]
        if 'morph' in p:
            m = p['morph'] * S; ids = np.nonzero(np.abs(m).max(1) > 1e-5)[0]
            rec['mi'] = put(ids.astype(np.uint16)); rec['mv'] = put(np.round(m[ids] * 1e5).astype(np.int16)); rec['mn'] = len(ids)
        recs.append(rec)
    head = json.dumps(dict(parts=recs, bones=[dict(name=n, parent=p, at=[round(float(x), 5) for x in (h - org) * S])
                                             for n, p, h in zip(DYN, DYN_PARENT, heads)], **meta)).encode()
    head += b' ' * (-len(head) % 4)
    with open(os.path.join(OUT, ('player' if PLAYER else f'{i:02d}') + '.bin'), 'wb') as f:
        f.write(struct.pack('<I', len(head)) + head + bytes(blob))


os.makedirs(os.path.join(OUT, 'tex'), exist_ok=True)
if PLAYER: build(8); sys.exit()
only = [int(x) for x in sys.argv[4:]] or range(COUNT)
for i in only:
    build(i); print(i, os.path.getsize(os.path.join(OUT, f'{i:02d}.bin')) // 1024, 'KB', flush=True)
