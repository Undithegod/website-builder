// The commands an agent may run inside a game folder: node studio.mjs <command>
import fs from 'node:fs';
import path from 'node:path';
import { blender, renderAssets, check, shots, tail } from './engines.mjs';

const dir = process.cwd(); const [cmd, arg, ...rest] = process.argv.slice(2);
const engine = fs.existsSync(path.join(dir, 'Game.uproject')) ? 'unreal' : 'godot';
const finish = (r) => { console.log(r.out); process.exit(r.ok ? 0 : 1); };
if (cmd === 'blender') {
  const f = path.resolve(dir, arg || '');
  if (!arg || path.relative(dir, f).startsWith('..') || !fs.existsSync(f)) finish({ ok: false, out: 'Give a script inside this folder, for example art/props.py' });
  const r = await blender(dir, f, rest); finish({ ok: r.code === 0, out: tail(r.out, 6000) });
} else if (cmd === 'assets') finish(await renderAssets(dir));
else if (cmd === 'check') finish(await check(dir, engine));
else if (cmd === 'shots') finish(await shots(dir, engine));
else finish({ ok: false, out: 'Commands: blender <script.py>, assets, check, shots' });
