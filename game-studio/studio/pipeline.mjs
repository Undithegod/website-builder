// The production line: every desk makes one game after another, and learns from each.
import fs from 'node:fs';
import path from 'node:path';
import { HOME, config, tools, engineChoice, scaffold, check, shots, renderAssets, exportBuilds, webBuild } from './engines.mjs';
import { FLOORS, DESKS, STAGES, STAGE_ORDER } from './roster.mjs';
import { runAgent } from './agent.mjs';

const W = path.join(HOME, 'workshop'); const STATE = path.join(W, 'state.json');
const GAMES = path.join(W, 'games'); const BOOK = path.join(W, 'playbook');
for (const d of [GAMES, BOOK, 'check', 'approved', 'rejected'].map((x) => path.resolve(HOME, x))) fs.mkdirSync(d, { recursive: true });

export const state = { games: {}, desks: {}, paused: false, spend: {}, limitUntil: 0, count: 0, last: {}, off: [0, 1, 2, 3] }; // off: floors that start no new games
if (fs.existsSync(STATE)) Object.assign(state, JSON.parse(fs.readFileSync(STATE, 'utf8')));
for (const d of DESKS) state.desks[d.id] = { notes: [], ...state.desks[d.id], activity: '', busy: false };
// The team: when it has members, exactly these desks work, all at the same time.
// It starts as three shooter desks (the ones with a game under way first), ice hockey and baseball.
if (!state.team) {
  const fps = DESKS.filter((d) => FLOORS[d.floor].id === 'fps'); const going = (d) => Object.values(state.games).some((g) => g.desk === d.id && g.status === 'making');
  state.team = [...fps.sort((a, b) => going(b) - going(a) || a.id - b.id).slice(0, 3), ...DESKS.filter((d) => ['Ice hockey', 'Baseball and home runs'].includes(d.lane))].map((d) => d.id);
}
for (const g of Object.values(state.games)) if (g.running) g.running = false; // the studio was restarted mid-job

export function save() {
  fs.writeFileSync(`${STATE}.tmp`, JSON.stringify(state, null, 1)); fs.renameSync(`${STATE}.tmp`, STATE);
}
export const gameDir = (id) => path.join(GAMES, id);
const today = () => new Date().toISOString().slice(0, 10);
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const budget = () => config.dailyBudgetUsd ?? (process.env.ANTHROPIC_API_KEY ? 20 : null); // pay-per-use keys get a safety cap

// ---------- learning ----------
const book = (name) => path.join(BOOK, `${name}.json`);
export function learn(name, kind, lines) {
  const b = readJson(book(name)) || { boss: [], lessons: [] };
  for (const l of lines) { const s = String(l).replace(/\s+/g, ' ').trim().slice(0, 300); if (s && !b[kind].includes(s)) b[kind].push(s); }
  b.boss = b.boss.slice(-40); b.lessons = b.lessons.slice(-40);
  fs.writeFileSync(book(name), JSON.stringify(b, null, 1));
}
function playbook(floor) {
  const a = readJson(book('studio')) || { boss: [], lessons: [] }; const b = readJson(book(FLOORS[floor].id)) || { boss: [], lessons: [] };
  const list = (t, x) => (x.length ? `${t}\n${x.map((l) => `- ${l}`).join('\n')}\n` : '');
  return list('Notes from the boss (these come first):', [...a.boss, ...b.boss]) + list('Lessons from this floor:', b.lessons) + list('Lessons from the whole studio:', a.lessons.slice(-20));
}
function takeLessons(g) {
  const f = path.join(gameDir(g.id), 'lessons.json'); const l = readJson(f);
  if (Array.isArray(l)) { learn(FLOORS[g.floor].id, 'lessons', l.slice(0, 3)); learn('studio', 'lessons', l.slice(0, 1)); }
  fs.rmSync(f, { force: true });
}

// ---------- jobs ----------
const TASKS = {
  concept: (g, d) => `Come up with this desk's next game and plan it.
Your lane: ${d.lane}. Seven other desks on this floor cover other lanes, so stay in yours.
Research first (see "Game research"), then write \`research.md\` and \`game.json\`.
\`game.json\` needs: "title", "hook" (one sentence), "description", "controls" {"desktop","controller","touch"}, "orientation" ("landscape" or "portrait"), "artDirection", "palette" (5 to 8 hex colours), "assets" (10 to 25 entries of {"file","size","notes"} under assets/models), "scenes", "levels" or "progression", "tuning", "price".
Size it so that one person can finish it to a high standard: 15 to 40 minutes of content with replay value.
Earlier games from this studio, do not repeat them:
${Object.values(state.games).filter((x) => x.id !== g.id && x.title).slice(-60).map((x) => `- ${x.title}: ${x.hook}`).join('\n') || '- none yet'}`,
  art: () => `Make every model in the asset list with Blender: characters, props and the pieces that the world is built from. Then render the contact sheet, look at it, and improve the weakest third. Keep going until nothing looks like a placeholder.`,
  build: () => `Build the playable game: main scene, core loop, camera, controls for keyboard, controller and touch, the hook from game.json with full game feel, win and lose, and autopilot. Use the models from assets/models. Set the project name and orientation. Finish with a passing check and with shots you have looked at.`,
  polish: () => `Turn the playable core into a finished game: all levels or progression, difficulty curve, title screen, pause, settings, win and lose screens, saving, sound effects and music, lighting and particles. Fill the screen well at both desktop and phone shapes. Finish with a passing check and with shots you have looked at.`,
  qa: () => `You are the toughest reviewer in the studio now. Run check and shots, look at every picture, and read the code for bugs, soft locks, unreachable goals, unreadable text, controls that miss an input type, and dull stretches. Fix what you find, worst first. Write \`qa.md\` with a score from 1 to 10 for each of the six points under "What good means here" and what you fixed. If any score is under 7, improve that point before you finish.`,
  store: () => `The game is finished. Prepare both store pages (see "Store pages"), with icon and capsule art.`,
};

async function verify(g, stage) {
  const dir = gameDir(g.id); const has = (f) => fs.existsSync(path.join(dir, f));
  if (stage === 'concept') {
    const j = readJson(path.join(dir, 'game.json'));
    if (!j?.title || !j.hook || !Array.isArray(j.assets) || !j.assets.length) return 'game.json is missing or incomplete: it needs at least title, hook and assets.';
    if (Object.values(state.games).some((x) => x.id !== g.id && x.title?.toLowerCase() === j.title.toLowerCase())) return `The studio already has a game called ${j.title}. Pick another title.`;
    g.title = String(j.title).slice(0, 60); g.hook = String(j.hook).slice(0, 240); g.price = String(j.price ?? '').slice(0, 30); return null;
  }
  if (stage === 'art') {
    const n = fs.existsSync(path.join(dir, 'assets/models')) ? fs.readdirSync(path.join(dir, 'assets/models'), { recursive: true }).filter((f) => f.endsWith('.glb')).length : 0;
    const want = Math.max(3, Math.ceil((readJson(path.join(dir, 'game.json'))?.assets?.length || 5) * 0.8));
    if (n < want) return `Only ${n} models were exported to assets/models, and at least ${want} are needed.`;
    const r = await renderAssets(dir); return r.ok ? null : `The contact sheet failed:\n${r.out}`;
  }
  if (stage === 'store') {
    const miss = ['store/steam.md', 'store/appstore.md', 'store/icon.png', 'store/capsule.png'].filter((f) => !has(f));
    return miss.length ? `Missing: ${miss.join(', ')}` : null;
  }
  const c = await check(dir, g.engine); if (!c.ok) return `check failed:\n${c.out}`;
  const s = await shots(dir, g.engine); if (!s.ok) return `shots failed:\n${s.out}`;
  if (stage === 'qa' && !has('qa.md')) return 'qa.md is missing.';
  return null;
}

// ---------- playable versions for the test studio ----------
export const playDir = (id) => path.join(W, 'play', id);
const building = new Map();
/** Makes the version that opens inside the office. Never fails the job: the normal build can still be played. */
function makeWeb(g) {
  if (g.engine !== 'godot') return Promise.resolve();
  if (!building.has(g.id)) building.set(g.id, webBuild(gameDir(g.id), playDir(g.id)).catch((e) => ({ ok: false, out: e.message })).then((r) => {
    g.web = r.ok ? { at: Date.now() } : { ...g.web, error: String(r.out).slice(-600) }; save();
  }).finally(() => building.delete(g.id)));
  return building.get(g.id);
}
export async function prepare(id) {
  const g = state.games[id]; if (!g) throw new Error('No such game.');
  if (g.engine === 'godot' && !g.web?.at) {
    if (g.running && !building.has(id)) throw new Error('The desk is changing this game right now. Try again when this step is done.');
    await makeWeb(g);
  }
  return { web: g.web?.at || null, error: g.web?.at ? null : g.web?.error || null };
}

const COVER = { concept: [], art: ['assets.png'], build: ['desktop-3.png'], polish: ['desktop-4.png'], qa: ['desktop-5.png'], store: ['../store/capsule.png'] };
function capture(g, stage) {
  for (const f of COVER[stage]) {
    const src = path.join(gameDir(g.id), 'captures', f);
    if (!fs.existsSync(src)) continue;
    const name = `${stage}-${Date.now()}.png`; const dst = path.join(gameDir(g.id), 'history'); fs.mkdirSync(dst, { recursive: true });
    fs.copyFileSync(src, path.join(dst, name));
    fs.writeFileSync(path.join(dst, '.gdignore'), '');
    g.captures = [...(g.captures || []), { file: `history/${name}`, stage, at: Date.now() }].slice(-40);
  }
}

async function work(g) {
  const d = DESKS[g.desk]; const desk = state.desks[g.desk]; const stage = g.stage; const dir = gameDir(g.id);
  g.running = true; g.startedAt = Date.now(); desk.busy = true; desk.activity = STAGES[stage].label; save();
  const prompt = `You are ${d.name}, floor ${d.floor + 1} (${FLOORS[d.floor].name}) of the studio.
Floor brief: ${FLOORS[d.floor].brief}
Engine: ${g.engine}. Step: ${STAGES[stage].label}.

${TASKS[stage](g, d)}
${g.fix ? `\nThe boss sent this game back. Do exactly this, then recheck everything else:\n${g.fix}\n` : ''}${g.error ? `\nYour last attempt did not pass. Fix this first; earlier work is still in the folder:\n${g.error}\n` : ''}${desk.notes.length ? `\nThe boss told you:\n${desk.notes.slice(-6).map((n) => `- ${n}`).join('\n')}\n` : ''}
${playbook(d.floor)}`;
  let r = await runAgent({ cwd: dir, prompt, engine: g.engine, web: STAGES[stage].web, onActivity: (a) => { desk.activity = a; } });
  state.spend[today()] = (state.spend[today()] || 0) + r.cost; g.cost = (g.cost || 0) + r.cost;
  let problem = r.error;
  if (r.limitUntil) { state.limitUntil = Math.max(state.limitUntil, r.limitUntil); } // not the desk's fault: wait and repeat
  else {
    if (!problem) { desk.activity = 'Studio check'; try { problem = await verify(g, stage); } catch (e) { problem = e.message; } }
    takeLessons(g);
    if (problem) {
      g.error = String(problem).slice(0, 3000); g.attempts = (g.attempts || 0) + 1;
      if (g.attempts >= config.maxAttempts) {
        g.status = 'shelved'; learn(FLOORS[g.floor].id, 'lessons', [`"${g.title || d.lane}" was shelved at "${STAGES[stage].label}": ${g.error.split('\n').slice(0, 2).join(' ')}`]);
      }
    } else {
      if (['build', 'polish', 'qa'].includes(stage)) { desk.activity = 'Making a version to play'; await makeWeb(g); }
      capture(g, stage); g.error = null; g.attempts = 0; g.history = [...(g.history || []), { stage, at: Date.now() }];
      const next = STAGE_ORDER[STAGE_ORDER.indexOf(stage) + 1];
      if (next) g.stage = next; else { desk.activity = 'Making the builds'; await deliver(g); }
    }
  }
  g.running = false; desk.busy = false; desk.activity = ''; state.last[g.floor] = Date.now(); save();
}

// ---------- the check folder ----------
const safe = (s) => s.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 50) || 'Game';
export const shelf = (g, where = g.shelf) => path.join(HOME, where, FLOORS[g.floor].name, `${safe(g.title)} (${g.id})`);
export async function deliver(g) {
  const dir = gameDir(g.id); const out = shelf(g, 'check');
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  const b = await exportBuilds(dir, g.engine, path.join(out, 'build')).catch((e) => ({ ok: false, done: [], failed: [e.message] }));
  g.builds = b.done; g.buildErrors = b.failed;
  fs.cpSync(path.join(dir, 'store'), path.join(out, 'store'), { recursive: true });
  fs.cpSync(path.join(dir, 'captures'), path.join(out, 'screenshots'), { recursive: true });
  for (const f of ['qa.md', 'research.md', 'game.json']) if (fs.existsSync(path.join(dir, f))) fs.copyFileSync(path.join(dir, f), path.join(out, f));
  fs.writeFileSync(path.join(out, 'ABOUT.txt'), `${g.title}\n${g.hook}\n\nMade by ${DESKS[g.desk].name}, floor ${g.floor + 1} (${FLOORS[g.floor].name}).\nBuilds: ${b.done.join(', ') || 'none'}\n${b.failed.length ? `Builds that failed:\n${b.failed.join('\n')}\n` : ''}Project folder: ${dir}\n`);
  g.status = 'check'; g.shelf = 'check'; g.fix = null; g.finishedAt = Date.now();
}
const SHIP = (g) => `# Shipping ${g.title}

Everything below needs you: your accounts, your payment and your signature.

## Before anything else
- [ ] Play it start to finish yourself, on a computer and on a phone.
- [ ] Search the title on Steam and the App Store, and in a trademark register.

## Steam
- [ ] Steamworks partner account, and the 100 USD fee for this app
- [ ] Create the app and paste the text from \`store/steam.md\`
- [ ] Fill in the content survey, including the generative AI section: art, sound and text in this game were made with AI
- [ ] Upload \`build/windows\` with SteamPipe
- [ ] Put up the "Coming soon" page at least two weeks before release, then submit page and build for review

## App Store
- [ ] Apple Developer Program, 99 USD a year
- [ ] On a Mac: open the project folder in ${g.engine === 'unreal' ? 'Unreal' : 'Godot'}, set your team ID and bundle identifier, export for iOS, archive in Xcode and upload
- [ ] Create the app in App Store Connect with \`store/appstore.md\` and iPhone screenshots
- [ ] Test through TestFlight, then submit

Apple rejects near-copies and floods of similar apps (guidelines 4.1 and 4.3), and it can close the account. Send in your best few, not all of them.
`;
export function review(id, verdict, notes = '') {
  const g = state.games[id]; if (!g || g.status !== 'check') throw new Error('That game is not waiting for a check.');
  const where = { approve: 'approved', reject: 'rejected' }[verdict];
  const n = notes.trim().slice(0, 1000);
  if (where) {
    const from = shelf(g); const to = shelf(g, where); fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.rmSync(to, { recursive: true, force: true });
    try { fs.renameSync(from, to); } catch (e) { throw new Error(`Close the game first, then try again. (${e.code})`); }
    if (where === 'approved') fs.writeFileSync(path.join(to, 'SHIP.md'), SHIP(g));
    g.status = where; g.shelf = where;
  } else if (verdict === 'fix') {
    if (!n) throw new Error('Write what should change.');
    g.status = 'making'; g.stage = 'polish'; g.fix = n; g.error = null; g.attempts = 0;
  } else throw new Error('Unknown verdict.');
  learn(FLOORS[g.floor].id, 'boss', [`${{ approve: 'Approved', reject: 'Rejected', fix: 'Sent back' }[verdict]} "${g.title}" (${g.hook})${n ? `: ${n}` : ''}`]);
  g.notes = [...(g.notes || []), { verdict, n, at: Date.now() }]; save();
}

// ---------- scheduler ----------
function newGame(desk) {
  const id = `g${String(++state.count).padStart(4, '0')}`; const d = DESKS[desk];
  const engine = engineChoice(); fs.mkdirSync(gameDir(id), { recursive: true }); scaffold(gameDir(id), engine, id);
  return (state.games[id] = { id, desk, floor: d.floor, engine, status: 'making', stage: 'concept', createdAt: Date.now() });
}
/** Turns a floor on or off. A floor that is off still finishes the games it has started. */
export function setFloor(floor, on) {
  if (!FLOORS[floor]) throw new Error('No such floor.');
  const off = state.off.filter((f) => f !== floor); if (!on) off.push(floor);
  if (off.length >= FLOORS.length) throw new Error('One floor has to stay on. Pause the studio to stop everything.');
  state.off = off; save();
}
export const slots = () => state.team.length || config.maxAgents;
export function setTeam(desk, on) {
  if (desk === null) state.team = [];
  else { if (!DESKS[desk]) throw new Error('No such desk.'); state.team = state.team.filter((d) => d !== desk); if (on) state.team.push(desk); }
  save();
}
/** Finish started games before new ones; among equals, the floor that has waited longest goes first. */
export function pick() {
  const making = Object.values(state.games).filter((g) => g.status === 'making'); const team = state.team;
  // without a place on the team a game waits, unless the boss sent it back
  const ready = making.filter((g) => (!team.length || team.includes(g.desk) || g.fix) && !g.running && !state.desks[g.desk].busy)
    .sort((a, b) => (!!b.fix - !!a.fix) || STAGE_ORDER.indexOf(b.stage) - STAGE_ORDER.indexOf(a.stage) || a.createdAt - b.createdAt);
  if (ready[0]) return ready[0];
  const taken = new Set(making.map((g) => g.desk)); const all = Object.values(state.games);
  const load = (f) => all.filter((g) => g.floor === f && g.status === 'making').length;
  const made = (k, v) => all.filter((g) => g[k] === v).length;
  const free = DESKS.filter((d) => (team.length ? team.includes(d.id) : !state.off.includes(d.floor)) && !taken.has(d.id) && !state.desks[d.id].busy)
    .sort((a, b) => load(a.floor) - load(b.floor) || made('floor', a.floor) - made('floor', b.floor) || made('desk', a.id) - made('desk', b.id) || a.id - b.id);
  return free[0] ? newGame(free[0].id) : null;
}
export function blocked() {
  if (state.paused) return 'Paused by you';
  if (!tools.claude) return 'Claude Code was not found';
  if (!tools.blender) return 'Blender was not found';
  if (engineChoice() === 'godot' && !tools.godot) return 'Godot was not found: run npm run setup';
  if (state.limitUntil > Date.now()) return `Claude usage limit: back at ${new Date(state.limitUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  const b = budget(); if (b !== null && (state.spend[today()] || 0) >= b) return `Daily budget of $${b} reached`;
  return null;
}
let active = 0;
export function tick() {
  while (active < slots() && !blocked()) {
    const g = pick(); if (!g) break;
    active++;
    work(g).catch((e) => { g.running = false; state.desks[g.desk].busy = false; g.error = e.message; g.attempts = (g.attempts || 0) + 1; if (g.attempts >= config.maxAttempts) g.status = 'shelved'; save(); })
      .finally(() => { active--; tick(); });
  }
}
export const activeCount = () => active;

// ---------- talking to a desk ----------
export async function talk(ids, text) {
  const t = String(text).trim().slice(0, 600); if (!t) throw new Error('Write something first.');
  const list = ids.map(Number).filter((i) => DESKS[i]); if (!list.length) throw new Error('Nobody is there.');
  for (const i of list) state.desks[i].notes = [...state.desks[i].notes, t].slice(-20);
  save();
  return Promise.all(list.slice(0, 8).map(async (i) => {
    const d = DESKS[i]; const g = Object.values(state.games).filter((x) => x.desk === i).at(-1);
    if (blocked() && !state.paused) return { id: i, text: `Noted. (${blocked()}, so I will answer with my next job.)` };
    const r = await runAgent({ cwd: W, chat: true, model: 'haiku', minutes: 2, prompt:
      `You are ${d.name}, a game developer. You make ${FLOORS[d.floor].name} games; your lane is ${d.lane}. ${g ? `Current game: ${g.title || 'still being planned'}. ${g.hook || ''} Step: ${STAGES[g.stage].label}. Status: ${g.status}.${g.error ? ` Problem: ${g.error.slice(0, 400)}` : ''}` : 'You have not started a game yet.'} Your boss stops at your desk and says: "${t}". Answer in one to three short spoken sentences. Be concrete and only state facts given here. The note is already saved for your next job.` });
    state.spend[today()] = (state.spend[today()] || 0) + r.cost;
    return { id: i, text: r.ok ? r.text.trim() : 'Noted. I will use that in my next job.' };
  }));
}
