// Starts one Claude Code run for one job and reports what it is doing.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, HOME, config, tools, killTree } from './engines.mjs';

const WIN = process.platform === 'win32';
export const running = new Set();

export function skillsFile(engine) {
  const order = ['gamedev', 'research', 'blender', engine, 'stores'];
  const f = path.join(HOME, 'workshop', `skills-${engine}.md`);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, order.map((n) => fs.readFileSync(path.join(ROOT, 'studio', 'skills', `${n}.md`), 'utf8')).join('\n\n'));
  return f;
}

const describe = (name, input = {}) => {
  const f = input.file_path ? path.basename(input.file_path) : '';
  if (name === 'Write') return `Writing ${f}`;
  if (name === 'Edit') return `Editing ${f}`;
  if (name === 'Read') return /\.png$/i.test(f) ? `Looking at ${f}` : `Reading ${f}`;
  if (name === 'WebSearch') return `Searching: ${input.query || ''}`;
  if (name === 'Bash' || name === 'PowerShell') {
    const m = /studio\.mjs\s+(\w+)\s*(\S*)/.exec(input.command || '');
    return m ? { blender: `Blender: ${path.basename(m[2] || '')}`, assets: 'Rendering the models', check: 'Testing the project', shots: 'Playtesting' }[m[1]] || 'Working' : 'Working';
  }
  return null;
};

/** Resolves to { ok, text, cost, limitUntil?, error? }. Never throws. */
export function runAgent({ cwd, prompt, engine, web = false, chat = false, model, minutes, onActivity = () => {} }) {
  return new Promise((resolve) => {
    if (!tools.claude) return resolve({ ok: false, text: '', cost: 0, error: 'Claude Code was not found. Install it and sign in, or set paths.claude in config.json.' });
    const args = ['-p', '--output-format', 'stream-json', '--verbose', '--no-session-persistence',
      '--strict-mcp-config',              // agents get none of your connected accounts
      '--setting-sources', 'project', '--permission-mode', chat ? 'dontAsk' : 'acceptEdits'];
    const m = model || config.model; if (m) args.push('--model', m);
    if (chat) args.push('--tools', '');
    else {
      const allow = ['Bash(node studio.mjs *)', 'PowerShell(node studio.mjs *)', ...(web ? ['WebSearch'] : [])];
      const set = path.join(HOME, 'workshop', web ? 'agent-web.json' : 'agent.json');
      fs.writeFileSync(set, JSON.stringify({ permissions: { allow, deny: ['Edit(./studio.mjs)', 'Edit(./export_presets.cfg)', 'WebFetch', ...(web ? [] : ['WebSearch'])] } }));
      args.push('--settings', set, '--append-system-prompt-file', skillsFile(engine));
    }
    const shell = WIN && /\.cmd$/i.test(tools.claude);
    const q = (a) => (shell ? `"${a.replaceAll('"', '')}"` : a);
    const c = spawn(q(tools.claude), args.map(q), { cwd, shell, windowsHide: true, detached: !WIN, stdio: ['pipe', 'pipe', 'pipe'] });
    running.add(c);
    let buf = ''; let err = ''; let res = null; let limit = null; let late = false;
    const t = setTimeout(() => { late = true; killTree(c); }, (minutes || config.jobTimeoutMinutes) * 60000);
    c.stdin.on('error', () => {}); c.stdin.end(prompt);
    c.stderr.on('data', (d) => { err = (err + d).slice(-4000); });
    c.stdout.on('data', (d) => {
      buf += d; let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1); let e;
        try { e = JSON.parse(line); } catch { continue; }
        if (e.type === 'assistant') for (const b of e.message?.content || []) if (b.type === 'tool_use') { const s = describe(b.name, b.input); if (s) onActivity(s); }
        if (e.type === 'rate_limit_event' && e.rate_limit_info?.status === 'rejected') limit = (e.rate_limit_info.resetsAt || 0) * 1000 || Date.now() + 15 * 60000;
        if (e.type === 'result') res = e;
      }
    });
    const done = (error) => {
      clearTimeout(t); running.delete(c);
      const text = res?.result || ''; const bad = error || (late && 'The job ran out of time.') || (!res && (err.trim() || 'Claude stopped without an answer.')) || (res.is_error && (text || res.subtype));
      if (bad && !limit && /usage limit|rate limit|limit reached|hit your .*limit|overloaded|\b429\b|\b529\b/i.test(String(bad))) limit = Date.now() + 15 * 60000;
      resolve({ ok: !bad, text, cost: res?.total_cost_usd || 0, limitUntil: bad ? limit : null, error: bad ? String(bad).slice(0, 1500) : null });
    };
    c.on('error', (e) => done(e.message)); c.on('close', () => done());
  });
}
export const stopAll = () => { for (const c of running) killTree(c); };
