import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-'));
process.env.STUDIO_HOME = home; process.env.STUDIO_MAX = '1';
process.env.STUDIO_CLAUDE = path.resolve(import.meta.dirname, 'fake-claude.mjs');
const { state, tick, pick, review, blocked, activeCount, setFloor, setTeam, slots, prepare, playDir } = await import('../studio/pipeline.mjs');
const { tools, config } = await import('../studio/engines.mjs');
const { DESKS, FLOORS } = await import('../studio/roster.mjs');
const until = async (f, s) => { const end = Date.now() + s * 1000; while (!f()) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 200)); } };

test('56 desks, 7 floors, every lane is different', () => {
  assert.equal(DESKS.length, 56); assert.equal(FLOORS.length, 7);
  assert.equal(new Set(DESKS.map((d) => d.lane)).size, 56); assert.equal(new Set(DESKS.map((d) => d.name)).size, 56);
  for (const d of DESKS) assert.ok(fs.existsSync(path.resolve(import.meta.dirname, `../public/people/${String(d.id).padStart(2, '0')}.bin`)), d.name);
});

test('only the team works, all at once, and other games wait unless they were sent back', () => {
  assert.deepEqual(state.team.map((i) => FLOORS[DESKS[i].floor].id), ['fps', 'fps', 'fps', 'sports', 'sports']); assert.equal(slots(), 5);
  state.games.old = { id: 'old', desk: 0, floor: 0, status: 'making', stage: 'qa', createdAt: 0 };
  const got = Array.from({ length: 5 }, () => { const g = pick(); g.running = true; return g; });
  assert.deepEqual(got.map((g) => g.desk).sort((a, b) => a - b), [...state.team].sort((a, b) => a - b)); assert.equal(pick(), null);
  state.games.old.fix = 'Bigger buttons'; assert.equal(pick().id, 'old');
  setTeam(state.team[0], false); assert.equal(slots(), 4); setTeam(null); assert.equal(slots(), config.maxAgents);
  for (const id of Object.keys(state.games)) delete state.games[id];
});

test('only the floors that are on start new games, and all their desks take turns', () => {
  assert.deepEqual(state.off, [0, 1, 2, 3]);
  const got = Array.from({ length: 24 }, () => { const g = pick(); g.running = true; return g; });
  assert.equal(new Set(got.map((g) => g.desk)).size, 24); assert.deepEqual([...new Set(got.map((g) => g.floor))].sort(), [4, 5, 6]); assert.equal(pick(), null);
  setFloor(4, false); setFloor(5, false); assert.throws(() => setFloor(6, false), /has to stay on/); got[0].running = false; assert.equal(pick().id, got[0].id, 'a started game is still finished');
  for (const g of got) delete state.games[g.id]; for (const f of [0, 1, 2, 3, 4, 5]) setFloor(f, true);
});

test('new games spread over the floors, and started games come first', () => {
  const got = Array.from({ length: 6 }, () => { const g = pick(); state.desks[g.desk].busy = true; g.running = true; return g; });
  assert.equal(new Set(got.map((g) => g.floor)).size, 6);
  got[3].running = false; state.desks[got[3].desk].busy = false; got[3].stage = 'qa';
  assert.equal(pick().id, got[3].id);
  for (const g of got) { delete state.games[g.id]; state.desks[g.desk].busy = false; }
});

test('a usage limit pauses the studio and does not count against the game', async () => {
  process.env.FAKE = 'limit'; if (!tools.blender) tools.blender = 'x'; if (!tools.godot) tools.godot = 'x';
  tick(); await until(() => state.limitUntil > Date.now(), 20); await until(() => !Object.values(state.games)[0].running, 20);
  assert.match(blocked(), /usage limit/); const g = Object.values(state.games)[0]; assert.equal(g.attempts || 0, 0); assert.equal(g.stage, 'concept');
  delete process.env.FAKE; state.limitUntil = 0;
});

test('one game goes from idea to the check folder, repairs a broken build and is approved', { skip: tools.blender === 'x' || tools.godot === 'x' ? 'needs Blender and Godot' : false, timeout: 400000 }, async () => {
  tick(); await until(() => Object.values(state.games).some((g) => g.status !== 'making'), 380); state.paused = true;
  const g = Object.values(state.games).find((x) => x.status !== 'making'); assert.equal(g.status, 'check', g.error);
  const log = fs.readFileSync(path.join(home, 'prompts.log'), 'utf8');
  assert.match(log, /did not pass[\s\S]*main\.gd/, 'the script error reaches the second attempt'); assert.match(log, /Start small/, 'lessons reach later jobs');
  const dir = path.join(home, 'check', FLOORS[g.floor].name, `${g.title} (${g.id})`);
  assert.ok(g.web?.at, `a version for the test studio: ${g.web?.error}`); for (const f of ['index.html', 'index.pck', 'index.wasm']) assert.ok(fs.existsSync(path.join(playDir(g.id), f)), f);
  assert.equal((await prepare(g.id)).web, g.web.at);
  for (const f of ['ABOUT.txt', 'store/steam.md', 'screenshots/desktop-1.png', 'screenshots/phone-6.png']) assert.ok(fs.existsSync(path.join(dir, f)), f);
  console.log('builds', g.builds, g.buildErrors);
  review(g.id, 'approve', 'Great feel'); assert.ok(fs.existsSync(path.join(home, 'approved', FLOORS[g.floor].name, `${g.title} (${g.id})`, 'SHIP.md')));
  assert.match(fs.readFileSync(path.join(home, 'workshop/playbook', `${FLOORS[g.floor].id}.json`), 'utf8'), /Great feel/);
});

test.after(async () => {
  state.paused = true; await until(() => !activeCount(), 60); // let the next game's job finish before its folder goes
  fs.rmSync(home, { recursive: true, force: true });
});
