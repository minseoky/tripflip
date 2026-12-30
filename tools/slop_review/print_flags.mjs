#!/usr/bin/env node
// metrics.json 의 행을 지표 코드별로 출력. node tools/slop_review/print_flags.mjs [--code M-B] [--tier 1] [--any] [--lint]
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/corpus.mjs';

const args = process.argv.slice(2);
const opt = {};
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) { const v = args[i + 1]; opt[args[i].slice(2)] = v && !v.startsWith('--') ? v : true; }
const m = JSON.parse(fs.readFileSync(path.join(ROOT, opt.in || 'out/slop2/metrics.json'), 'utf8'));
for (const r of m.items) {
  if (opt.tier && String(r.tier) !== String(opt.tier)) continue;
  const codes = r.flags.map((f) => f.code);
  if (opt.code && !codes.includes(opt.code)) continue;
  if (opt.any === true && !(r.flags.length || r.lint.length || r.queue.length)) continue;
  if (opt.lint === true && !(r.lint.length || r.queue.length)) continue;
  const fl = opt.code ? r.flags.filter((f) => f.code === opt.code) : r.flags.filter((f) => f.code !== 'M-A' || opt.code === 'M-A');
  console.log(`${r.uid}\t${r.kind}\t${r.key}${r.name ? `(${r.name})` : ''}\t${r.text.replace(/\s+/gu, ' ')}\n\t→ ${fl.map((f) => `${f.code}[${f.evidence}]`).join(' ')} ${r.lint.join(',')} ${r.queue.length ? `큐:${r.queue.join(',')}` : ''}`);
}
