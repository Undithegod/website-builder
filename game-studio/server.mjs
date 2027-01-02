// The studio: starts the desks and serves the office at http://localhost:4848
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ROOT, config, tools, engineChoice } from './studio/engines.mjs';
import { FLOORS, DESKS, STAGES, STAGE_ORDER, PER_FLOOR } from './studio/roster.mjs';
import { state, save, tick, blocked, activeCount, review, talk, gameDir, shelf, prepare, playDir, setFloor, setTeam, slots } from './studio/pipeline.mjs';
import { stopAll } from './studio/agent.mjs';

const PORT = Number(process.env.STUDIO_PORT || config.port);
const GAME_PORT = PORT + 1;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.bin': 'application/octet-stream' };
const publicGame = ({ id, desk, floor, engine, status, stage, title, hook, price, running, startedAt, createdAt, finishedAt, captures, error, attempts, builds, buildErrors, cost, notes, fix, web }) =>
  ({ id, desk, floor, engine, status, stage, title, hook, price, running, startedAt, createdAt, finishedAt, captures, error, attempts, builds, buildErrors, cost, notes, fix, web });

function view() {
  const day = new Date().toISOString().slice(0, 10);
  return { floors: FLOORS.map(({ id, name, color }) => ({ id, name, color })), perFloor: PER_FLOOR, stages: STAGES, order: STAGE_ORDER,
    desks: DESKS.map((d) => ({ ...d, busy: state.desks[d.id].busy, activity: state.desks[d.id].activity })),
    games: Object.values(state.games).map(publicGame), paused: state.paused, blocked: blocked(), active: activeCount(), max: slots(),
    spend: state.spend[day] || 0, engine: engineChoice(), gamePort: GAME_PORT, playing, off: state.off, team: state.team };
}
const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'content-type': type, 'cache-control': type.startsWith('image') || type.endsWith('octet-stream') ? 'max-age=3600' : 'no-store' }); res.end(type === 'application/json' ? JSON.stringify(body) : body); };
function file(res, base, rel) {
  const f = path.resolve(base, `.${path.sep}${rel}`);
  if (f !== base && !f.startsWith(base + path.sep)) return send(res, 403, { error: 'No' });
  fs.readFile(f, (e, b) => (e ? send(res, 404, { error: 'Not found' }) : send(res, 200, b, TYPES[path.extname(f)] || 'text/plain; charset=utf-8')));
}
let playing = null; // the game that is open in its own window
function play(id) {
  const g = state.games[id]; if (!g) throw new Error('No such game.');
  const base = g.shelf ? path.join(shelf(g), 'build') : ''; const exe = { win32: 'windows/Game.exe', linux: 'linux/Game.x86_64' }[process.platform];
  const f = exe && base && path.join(base, exe);
  const [cmd, args] = f && fs.existsSync(f) ? [f, []] : g.engine === 'godot' && tools.godot ? [tools.godot, ['--path', gameDir(id)]] : [null];
  if (!cmd) throw new Error('There is no build to play on this computer.');
  if (playing) throw new Error('Another game is still open. Close its window first.');
  const c = spawn(cmd, args, { detached: true, stdio: 'ignore' }); playing = id;
  c.on('error', () => { playing = null; }).on('exit', () => { playing = null; }); c.unref();
}
const POST = {
  '/api/talk': async (b) => ({ replies: await talk(b.desks || [], b.text) }),
  '/api/review': async (b) => { review(b.game, b.verdict, b.notes || ''); tick(); return {}; },
  '/api/play': async (b) => { play(b.game); return {}; },
  '/api/prepare': async (b) => prepare(b.game),
  '/api/floor': async (b) => { setFloor(b.floor, !!b.on); tick(); return {}; },
  '/api/team': async (b) => { setTeam(b.desk, !!b.on); tick(); return {}; },
  '/api/pause': async (b) => { state.paused = !!b.paused; save(); tick(); return {}; },
};

const server = http.createServer(async (req, res) => {
  // only this computer's own page may talk to the studio
  const host = req.headers.host || '';
  if (![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(host)) return send(res, 403, { error: 'Open http://localhost:' + PORT });
  let url; try { url = decodeURIComponent(new URL(req.url, `http://${host}`).pathname); } catch { return send(res, 400, { error: 'Bad address' }); }
  if (req.method === 'POST') {
    if (req.headers.origin !== `http://${host}` || !POST[url]) return send(res, 403, { error: 'No' });
    let raw = ''; for await (const c of req) { raw += c; if (raw.length > 20000) return send(res, 413, { error: 'Too long' }); }
    try { return send(res, 200, await POST[url](JSON.parse(raw || '{}'))); } catch (e) { return send(res, 400, { error: e.message }); }
  }
  if (url === '/api/state') return send(res, 200, view());
  const m = /^\/game\/(g\d+)\/((?:history|captures|store)\/[^/]+|qa\.md|research\.md)$/.exec(url);
  if (m) return file(res, gameDir(m[1]), m[2]);
  if (url.startsWith('/three/')) return file(res, path.join(ROOT, 'node_modules', 'three'), url.slice(7));
  return file(res, path.join(ROOT, 'public'), url === '/' ? 'index.html' : url.slice(1));
});
// Games run on their own address, so a game's code can never use the studio's controls.
const BRIDGE = `<script>(() => {
  const tell = (type, text) => parent.postMessage({ type, text }, '*');
  // a game that wants the mouse gets it on the next click, also after Escape
  let want = false; const ask = Element.prototype.requestPointerLock; const drop = document.exitPointerLock;
  Element.prototype.requestPointerLock = function (...a) { want = this; const r = ask.apply(this, a); r?.catch?.(() => {}); return r; };
  document.exitPointerLock = function () { want = false; return drop.call(document); };
  addEventListener('pointerdown', () => { if (want && !document.pointerLockElement) ask.call(want)?.catch?.(() => {}); }, true);
  document.addEventListener('pointerlockchange', () => tell(document.pointerLockElement ? 'locked' : 'free'));
  addEventListener('keydown', (e) => { if (e.code === 'F9') { e.preventDefault(); e.stopImmediatePropagation(); tell('leave'); } }, true);
  addEventListener('DOMContentLoaded', () => { const t = setInterval(() => {
    const s = document.getElementById('status'); const n = document.getElementById('status-notice');
    if (!s || getComputedStyle(s).visibility === 'hidden') { clearInterval(t); tell('ready'); } else if (n && n.textContent.trim() && getComputedStyle(n).display !== 'none') { clearInterval(t); tell('failed', n.textContent.trim().slice(0, 400)); }
  }, 50); });
})();</script>`;
const games = http.createServer((req, res) => {
  const host = req.headers.host || ''; const m = /^\/(g\d+)\/\d+\/([\w.-]+)$/.exec((req.url || '').split('?')[0]);
  if (![`localhost:${GAME_PORT}`, `127.0.0.1:${GAME_PORT}`].includes(host) || req.method !== 'GET') return send(res, 403, { error: 'No' });
  if (!m) return send(res, 404, { error: 'Not found' });
  const f = path.join(playDir(m[1]), m[2]); const head = { 'content-type': { '.wasm': 'application/wasm', ...TYPES }[path.extname(f)] || 'application/octet-stream', 'cache-control': 'max-age=31536000, immutable' };
  if (m[2] === 'index.html') return fs.readFile(f, 'utf8', (e, t) => { if (e) return send(res, 404, { error: 'Not found' }); res.writeHead(200, { ...head, 'cache-control': 'no-store', 'content-security-policy': `frame-ancestors http://localhost:${PORT} http://127.0.0.1:${PORT}` }); res.end(t.replace(/<head>/i, () => `<head>${BRIDGE}`)); });
  fs.stat(f, (e, st) => { if (e || !st.isFile()) return send(res, 404, { error: 'Not found' }); res.writeHead(200, { ...head, 'content-length': st.size }); fs.createReadStream(f).on('error', () => res.destroy()).pipe(res); });
});
games.on('error', (e) => console.error(`Games cannot open inside the office: ${e.message}`));
server.on('listening', () => games.listen(GAME_PORT, '127.0.0.1'));
server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `The studio is already running: http://localhost:${PORT}` : e.message); process.exit(e.code === 'EADDRINUSE' ? 3 : 1); });
server.listen(PORT, '127.0.0.1', () => {
  console.log(`Office: http://localhost:${PORT}\nEngine: ${engineChoice()}\nClaude: ${tools.claude || 'NOT FOUND'}\nBlender: ${tools.blender || 'NOT FOUND'}\nGodot: ${tools.godot || 'not found'}\nUnreal: ${tools.unreal || 'not found'}`);
  const b = blocked(); if (b) console.log(`Waiting: ${b}`);
  tick(); setInterval(tick, 15000);
});
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { stopAll(); save(); process.exit(0); });
