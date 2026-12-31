// Finds Blender, Godot and Unreal, and runs them for the agents and for the studio's own checks.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** Where games are written. Tests point this somewhere else. */
export const HOME = path.resolve(process.env.STUDIO_HOME || ROOT);
export const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
if (process.env.STUDIO_MAX) config.maxAgents = Number(process.env.STUDIO_MAX);
const WIN = process.platform === 'win32';
const MAC = process.platform === 'darwin';

const onPath = (names) => {
  for (const dir of (process.env.PATH || '').split(path.delimiter)) for (const n of names) {
    const f = path.join(dir, n);
    if (dir && fs.existsSync(f)) return f;
  }
  return null;
};
/** Newest match for a path whose segments may contain `*`. */
function glob(pattern) {
  const parts = pattern.split(/[\\/]/); let list = [parts[0] + path.sep];
  for (const seg of parts.slice(1)) {
    const re = new RegExp('^' + seg.replace(/[.+()]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i');
    list = list.flatMap((d) => {
      if (!seg.includes('*')) return fs.existsSync(path.join(d, seg)) ? [path.join(d, seg)] : [];
      try { return fs.readdirSync(d).filter((f) => re.test(f)).map((f) => path.join(d, f)); } catch { return []; }
    });
  }
  return list.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0] || null;
}
const first = (...fns) => { for (const f of fns) { const r = f(); if (r) return r; } return null; };

export function findTools() {
  const p = config.paths; const tools = path.join(ROOT, 'tools');
  return {
    claude: process.env.STUDIO_CLAUDE || p.claude || first(() => onPath(WIN ? ['claude.exe', 'claude.cmd'] : ['claude'])),
    blender: p.blender || process.env.STUDIO_BLENDER || first(() => onPath(WIN ? ['blender.exe'] : ['blender']),
      () => WIN && glob('C:/Program Files/Blender Foundation/Blender*/blender.exe'),
      () => MAC && glob('/Applications/Blender.app/Contents/MacOS/Blender')),
    godot: p.godot || process.env.STUDIO_GODOT || first(() => glob(path.join(tools, WIN ? 'Godot*console.exe' : MAC ? 'Godot.app/Contents/MacOS/Godot' : 'Godot*x86_64')),
      () => onPath(WIN ? ['godot.exe'] : ['godot', 'godot4']), () => MAC && glob('/Applications/Godot.app/Contents/MacOS/Godot')),
    unreal: p.unreal || first(() => WIN && glob('C:/Program Files/Epic Games/UE_5*'), () => MAC && glob('/Users/Shared/Epic Games/UE_5*')),
  };
}
export const tools = findTools();
export const engineChoice = () => (config.engine !== 'auto' ? config.engine : tools.unreal ? 'unreal' : 'godot');

export function killTree(child) {
  if (!child?.pid) return;
  if (WIN) spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
  else { try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); } }
}

export function run(cmd, args, { cwd, minutes = 10, env } = {}) {
  return new Promise((resolve) => {
    let out = ''; let late = false;
    const c = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, windowsHide: true, detached: !WIN, shell: WIN && /\.(bat|cmd)$/i.test(cmd) });
    const add = (d) => { out = (out + d).slice(-60000); };
    c.stdout.on('data', add); c.stderr.on('data', add);
    const t = setTimeout(() => { late = true; killTree(c); }, minutes * 60000);
    c.on('error', (e) => { clearTimeout(t); resolve({ code: -1, out: `${out}\n${e.message}` }); });
    c.on('close', (code) => { clearTimeout(t); resolve({ code: late ? -1 : code, out: late ? `${out}\nStopped after ${minutes} minutes.` : out }); });
  });
}

// ---------- Blender ----------
export function blender(cwd, script, args = []) {
  if (!tools.blender) return Promise.resolve({ code: 1, out: 'Blender was not found. Install it or set paths.blender in config.json.' });
  // a Python that has the bpy module works as well as the full application
  const py = /python[\d.]*(\.exe)?$/i.test(tools.blender);
  return run(tools.blender, py ? [script, '--', ...args] : ['--background', '--factory-startup', '--python-exit-code', '1', '--python', script, '--', ...args], { cwd, minutes: 15 });
}
export async function renderAssets(dir) {
  fs.mkdirSync(path.join(dir, 'captures'), { recursive: true });
  const r = await blender(dir, path.join(ROOT, 'studio', 'render_assets.py'), [path.join(dir, 'assets', 'models'), path.join(dir, 'captures', 'assets.png')]);
  return { ok: r.code === 0 && fs.existsSync(path.join(dir, 'captures', 'assets.png')), out: tail(r.out) };
}

// ---------- shared ----------
export const tail = (s, n = 3500) => s.slice(-n);
const godotErrors = (out) => [...new Set(out.split('\n').filter((l) => /SCRIPT ERROR|Parse Error|Compile Error|Failed to load|Failed loading|Cannot open file|res:\/\/.*error/i.test(l) || /^\s+at: .*res:\/\//.test(l)))].slice(0, 25);

export function scaffold(dir, engine, id) {
  for (const d of ['art', 'assets/models', 'captures', 'store']) fs.mkdirSync(path.join(dir, d), { recursive: true });
  const rel = path.relative(dir, path.join(ROOT, 'studio', 'tool.mjs')).split(path.sep).join('/');
  fs.writeFileSync(path.join(dir, 'studio.mjs'), `import './${rel}';\n`);
  const src = path.join(ROOT, 'studio', 'template', engine);
  fs.cpSync(src, dir, { recursive: true });
  for (const f of ['export_presets.cfg', 'project.godot']) {
    const p = path.join(dir, f);
    if (fs.existsSync(p)) fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replaceAll('__ID__', id.replace(/[^a-z0-9]/g, '')));
  }
}

export async function check(dir, engine) {
  if (engine === 'unreal') return unrealCheck(dir);
  if (!tools.godot) return { ok: false, out: 'Godot was not found. Run: npm run setup' };
  if (!fs.existsSync(path.join(dir, 'main.tscn'))) return { ok: false, out: 'main.tscn is missing.' };
  const a = await run(tools.godot, ['--headless', '--path', dir, '--import'], { minutes: 8 });
  const b = await run(tools.godot, ['--headless', '--path', dir, '--quit-after', '400', '--', '--autoplay'], { minutes: 3 });
  const errs = godotErrors(`${a.out}\n${b.out}`);
  if (errs.length || b.code !== 0) return { ok: false, out: errs.join('\n') || tail(b.out) };
  return { ok: true, out: 'The project imports, starts and plays on autopilot without script errors.' };
}

const digest = (f) => crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex');
/** Plays the game on autopilot and keeps six frames per screen shape. */
export async function shots(dir, engine) {
  if (engine === 'unreal') return unrealShots(dir);
  if (!tools.godot) return { ok: false, out: 'Godot was not found. Run: npm run setup' };
  const cap = path.join(dir, 'captures'); fs.mkdirSync(cap, { recursive: true });
  const portrait = /handheld\/orientation=1/.test(fs.readFileSync(path.join(dir, 'project.godot'), 'utf8'));
  const made = []; const problems = [];
  for (const [name, size] of [['desktop', '1280x720'], ['phone', portrait ? '590x1280' : '1280x590']]) {
    const tmp = path.join(dir, '.frames', name); fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
    const args = ['--path', dir, '--write-movie', path.join(tmp, 'f.png'), '--fixed-fps', '10', '--quit-after', '200', '--resolution', size, '--', '--autoplay'];
    const headless = process.platform === 'linux' && !process.env.DISPLAY;
    const r = headless ? await run('xvfb-run', ['-a', tools.godot, '--rendering-method', 'gl_compatibility', ...args], { minutes: 8 }) : await run(tools.godot, args, { minutes: 6 });
    const frames = fs.readdirSync(tmp).filter((f) => f.endsWith('.png')).sort();
    if (frames.length < 20) { problems.push(`${name}: the game did not run long enough.\n${godotErrors(r.out).join('\n') || tail(r.out, 1200)}`); continue; }
    const pick = [0.12, 0.3, 0.45, 0.6, 0.78, 0.95].map((q) => frames[Math.floor(q * (frames.length - 1))]);
    if (new Set(pick.map((f) => digest(path.join(tmp, f)))).size < 3) problems.push(`${name}: the picture barely changes, so autopilot is not playing.`);
    if (pick.every((f) => fs.statSync(path.join(tmp, f)).size < 9000)) problems.push(`${name}: the screen is blank or almost blank.`);
    pick.forEach((f, i) => { const n = `${name}-${i + 1}.png`; fs.copyFileSync(path.join(tmp, f), path.join(cap, n)); made.push(`captures/${n}`); });
    const errs = godotErrors(r.out); if (errs.length) problems.push(errs.join('\n'));
  }
  fs.rmSync(path.join(dir, '.frames'), { recursive: true, force: true });
  return { ok: !problems.length, out: [`Saved: ${made.join(', ') || 'nothing'}`, ...problems].join('\n') };
}

/** Builds what this computer can build. iPhone builds need a Mac. */
export async function exportBuilds(dir, engine, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  if (engine === 'unreal') return unrealBuild(dir, outDir);
  const done = []; const failed = [];
  const targets = [['Windows', 'windows/Game.exe'], ...(process.platform === 'linux' ? [['Linux', 'linux/Game.x86_64']] : []), ...(MAC ? [['iOS', 'ios/Game.xcodeproj'], ['macOS', 'macos/Game.zip']] : [])];
  for (const [preset, file] of targets) {
    const f = path.join(outDir, file); fs.mkdirSync(path.dirname(f), { recursive: true });
    const r = await run(tools.godot, ['--headless', '--path', dir, '--export-release', preset, f], { minutes: 15 });
    if (fs.existsSync(f)) done.push(file); else failed.push(`${preset}: ${tail(r.out, 500)}`);
  }
  return { ok: done.length > 0, done, failed };
}

const WEB_PRESET = 'Studio Web';
/** A version that runs inside the office page, so the boss can step into it. */
export async function webBuild(dir, outDir) {
  if (!tools.godot) return { ok: false, out: 'Godot was not found. Run: npm run setup' };
  const cfg = path.join(dir, 'export_presets.cfg'); const have = fs.existsSync(cfg) ? fs.readFileSync(cfg, 'utf8') : '';
  if (!have.includes(`name="${WEB_PRESET}"`)) {
    const n = Math.max(-1, ...[...have.matchAll(/^\[preset\.(\d+)\]/gm)].map((m) => Number(m[1]))) + 1;
    fs.writeFileSync(cfg, `${have.trimEnd()}\n\n[preset.${n}]\n\nname="${WEB_PRESET}"\nplatform="Web"\nrunnable=false\nexport_filter="all_resources"\ninclude_filter="*.json"\nexclude_filter="captures/*,store/*,art/*,studio.mjs,*.md,lessons.json"\nscript_export_mode=2\n\n[preset.${n}.options]\n\nvariant/thread_support=false\nvram_texture_compression/for_desktop=true\nvram_texture_compression/for_mobile=false\nhtml/canvas_resize_policy=2\nhtml/focus_canvas_on_start=true\nprogressive_web_app/enabled=false\n`);
  }
  // build next to the old version and swap, so a failed build never takes away one that works
  const tmp = `${outDir}.new`; fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  const r = await run(tools.godot, ['--headless', '--path', dir, '--export-release', WEB_PRESET, path.join(tmp, 'index.html')], { minutes: 10 });
  if (!['index.html', 'index.pck', 'index.wasm'].every((f) => fs.existsSync(path.join(tmp, f)))) { fs.rmSync(tmp, { recursive: true, force: true }); return { ok: false, out: tail(r.out, 600) }; }
  fs.rmSync(outDir, { recursive: true, force: true }); fs.renameSync(tmp, outDir); return { ok: true };
}

// ---------- Unreal ----------
const ue = (win, mac) => path.join(tools.unreal || '', 'Engine', ...(WIN ? win : mac).split('/'));
const editor = () => ue('Binaries/Win64/UnrealEditor-Cmd.exe', 'Binaries/Mac/UnrealEditor-Cmd');
const uproject = (dir) => path.join(dir, 'Game.uproject');
async function unrealCheck(dir) {
  if (!tools.unreal) return { ok: false, out: 'Unreal Engine was not found. Set paths.unreal in config.json.' };
  const plat = WIN ? 'Win64' : 'Mac';
  const b = await run(ue('Build/BatchFiles/Build.bat', 'Build/BatchFiles/Mac/Build.sh'), ['GameEditor', plat, 'Development', `-Project=${uproject(dir)}`, '-WaitMutex'], { minutes: 40 });
  if (b.code !== 0) return { ok: false, out: tail(b.out.split('\n').filter((l) => /error/i.test(l)).join('\n') || b.out) };
  const sc = path.join(dir, 'art', 'unreal');
  for (const f of fs.existsSync(sc) ? fs.readdirSync(sc).filter((x) => x.endsWith('.py')).sort() : []) {
    const r = await run(editor(), [uproject(dir), '-run=pythonscript', `-script=${path.join(sc, f)}`, '-unattended', '-nullrhi'], { minutes: 25 });
    const e = r.out.split('\n').filter((l) => /LogPython: Error/.test(l));
    if (e.length) return { ok: false, out: `${f}\n${e.slice(0, 20).join('\n')}` };
  }
  const g = await run(editor(), [uproject(dir), '-game', '-autoplay', '-unattended', '-nullrhi', '-nosound', '-ExecCmds=quit'], { minutes: 8 });
  const e = g.out.split('\n').filter((l) => /Fatal error|Ensure condition failed|Error: /.test(l));
  return e.length ? { ok: false, out: e.slice(0, 20).join('\n') } : { ok: true, out: 'The project compiles, runs its editor scripts and starts.' };
}
async function unrealShots(dir) {
  const saved = path.join(dir, 'Saved', 'Screenshots'); fs.rmSync(saved, { recursive: true, force: true });
  await run(editor(), [uproject(dir), '-game', '-autoplay', '-windowed', '-ResX=1280', '-ResY=720', '-unattended', '-benchmark', '-fps=10', '-deterministic', '-dumpmovie', '-benchmarkseconds=20'], { minutes: 15 });
  const all = fs.existsSync(saved) ? fs.readdirSync(saved, { recursive: true }).filter((f) => /\.(png|bmp)$/i.test(f)).sort() : [];
  if (all.length < 20) return { ok: false, out: 'The game did not run long enough to capture.' };
  [0.12, 0.3, 0.45, 0.6, 0.78, 0.95].forEach((q, i) => fs.copyFileSync(path.join(saved, all[Math.floor(q * (all.length - 1))]), path.join(dir, 'captures', `desktop-${i + 1}.png`)));
  return { ok: true, out: 'Saved captures/desktop-1.png to desktop-6.png' };
}
async function unrealBuild(dir, outDir) {
  const done = []; const failed = [];
  for (const plat of MAC ? ['Mac', 'IOS'] : ['Win64']) {
    const r = await run(ue('Build/BatchFiles/RunUAT.bat', 'Build/BatchFiles/RunUAT.sh'), ['BuildCookRun', `-project=${uproject(dir)}`, `-platform=${plat}`, '-clientconfig=Shipping', '-build', '-cook', '-stage', '-pak', '-archive', `-archivedirectory=${outDir}`, '-unattended', '-noP4'], { minutes: 120 });
    (r.code === 0 ? done : failed).push(r.code === 0 ? plat : `${plat}: ${tail(r.out, 500)}`);
  }
  return { ok: done.length > 0, done, failed };
}
