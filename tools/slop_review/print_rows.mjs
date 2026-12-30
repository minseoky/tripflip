#!/usr/bin/env node
// 검수 행을 사람이 읽기 좋게 출력한다. node tools/slop_review/print_rows.mjs [--tier 1|2] [--kind dialogue:shop] [--src data/lore.json]
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/corpus.mjs';

const args = process.argv.slice(2);
const opt = {};
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[i + 1];
const { rows } = JSON.parse(fs.readFileSync(path.join(ROOT, opt.in || 'out/slop2/corpus_rows.json'), 'utf8'));
for (const r of rows) {
  if (opt.tier && String(r.tier) !== opt.tier) continue;
  if (opt.kind && r.kind !== opt.kind) continue;
  if (opt.src && r.src !== opt.src) continue;
  console.log(`${r.uid}\t${r.kind}\t${r.src.replace(/^data\//u, '')}:${r.key}${r.name && r.name !== r.id ? `(${r.name})` : ''}${r.allowed ? '\t[allowed]' : ''}\t${r.text.replace(/\s+/gu, ' ')}`);
}
