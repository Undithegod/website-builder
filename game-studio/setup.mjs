// Downloads Godot and its export templates from the official GitHub release, and checks what else is needed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { ROOT, findTools } from './studio/engines.mjs';

const V = '4.5'; const BASE = `https://github.com/godotengine/godot/releases/download/${V}-stable`;
const asset = { win32: `Godot_v${V}-stable_win64.exe.zip`, darwin: `Godot_v${V}-stable_macos.universal.zip`, linux: `Godot_v${V}-stable_linux.x86_64.zip` }[process.platform];
const dir = path.join(ROOT, 'tools'); fs.mkdirSync(dir, { recursive: true });
const templates = path.join({ win32: path.join(process.env.APPDATA || '', 'Godot'), darwin: path.join(os.homedir(), 'Library/Application Support/Godot'), linux: path.join(os.homedir(), '.local/share/godot') }[process.platform], 'export_templates', `${V}.stable`);

let sums;
async function get(name) {
  sums ??= await (await fetch(`${BASE}/SHA512-SUMS.txt`)).text();
  const want = sums.split('\n').find((l) => l.trim().endsWith(name))?.split(/\s+/)[0];
  if (!want) throw new Error(`No checksum is published for ${name}`);
  const f = path.join(dir, name); const r = await fetch(`${BASE}/${name}`); if (!r.ok) throw new Error(`Download failed: ${r.status}`);
  console.log(`Downloading ${name} (${Math.round(r.headers.get('content-length') / 1e6)} MB)`);
  await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(f));
  const h = crypto.createHash('sha512'); await pipeline(fs.createReadStream(f), h);
  if (h.digest('hex') !== want) { fs.rmSync(f); throw new Error(`The checksum of ${name} is wrong. Try again.`); }
  return f;
}
function unzip(f, to) {
  fs.mkdirSync(to, { recursive: true });
  const r = process.platform === 'linux' ? spawnSync('unzip', ['-qo', f, '-d', to]) : spawnSync('tar', ['-xf', f, '-C', to]);
  if (r.status !== 0) throw new Error(`Could not unpack ${f}: ${r.stderr}`);
  fs.rmSync(f);
}
let t = findTools();
if (!t.unreal && !t.godot) unzip(await get(asset), dir);
if (!t.unreal && !fs.existsSync(path.join(templates, 'version.txt'))) {
  const tmp = path.join(dir, 'templates-tmp'); unzip(await get(`Godot_v${V}-stable_export_templates.tpz`), tmp);
  fs.mkdirSync(path.dirname(templates), { recursive: true }); fs.cpSync(path.join(tmp, 'templates'), templates, { recursive: true }); fs.rmSync(tmp, { recursive: true, force: true });
}
t = findTools();
const help = { claude: 'install Claude Code (https://claude.com/claude-code), then run "claude" once to sign in', blender: process.platform === 'win32' ? 'run: winget install BlenderFoundation.Blender' : 'install it from https://www.blender.org/download/' };
let ready = true;
for (const n of ['claude', 'blender']) { if (t[n]) console.log(`Found ${n}: ${t[n]}`); else { ready = false; console.log(`Missing ${n}: ${help[n]}`); } }
console.log(t.unreal ? `Found Unreal: ${t.unreal}. Games will be made in Unreal.` : `Using Godot: ${t.godot}. Install Unreal Engine 5 to switch.`);
process.exit(ready ? 0 : 1);
