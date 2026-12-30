#!/usr/bin/env node
// 냉정한 독자 배치 생성: corpus_rows + metrics → out/slop2/cold_reader_batches/bNN.json (12줄/배치, 서사 우선 순서)
//   node tools/slop_review/make_batches.mjs [--size 12] [--calib out/slop2/calibration_set.json]
// 포함: tier1 전부(이름·화자 라벨 제외) + tier2 산문 중 지표/린트/큐에 걸린 행. 시스템 안내(해요체)는 냉정한 독자 대상이 아니다.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/corpus.mjs';

const args = process.argv.slice(2);
const opt = {};
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[i + 1];
const SIZE = Number(opt.size || 12);
const rows = JSON.parse(fs.readFileSync(path.join(ROOT, 'out/slop2/corpus_rows.json'), 'utf8')).rows;
const metrics = JSON.parse(fs.readFileSync(path.join(ROOT, 'out/slop2/metrics.json'), 'utf8')).items;
const mBy = new Map(metrics.map((m) => [m.uid, m]));

const ORDER = ['intro.', 'actIntro.', 'actBridge', 'ending.', 'speciesVictory', 'deathLines', 'loreTips', 'boss', 'species', 'shop.', 'event', 'enemy', 'lore'];
const rank = (r) => {
  const k = `${r.key} ${r.kind} ${r.screen}`;
  for (let i = 0; i < ORDER.length; i++) if (k.includes(ORDER[i])) return i;
  return ORDER.length;
};
const isLabel = (r) => /\.who$/u.test(r.key) || (r.kind === 'flavor:act' && r.key === 'title') || (r.kind === 'flavor:narr' && /\.title$/u.test(r.key));
const suspicious = (r) => {
  const m = mBy.get(r.uid);
  if (!m) return false;
  return m.flags.some((f) => f.code !== 'M-A') || m.lint.length > 0 || m.queue.length > 0;
};
const pick = rows.filter((r) => !r.system && !isLabel(r) && (r.tier === 1 || suspicious(r)));
pick.sort((a, b) => (a.tier - b.tier) || (rank(a) - rank(b)) || a.uid.localeCompare(b.uid));

const outDir = path.join(ROOT, 'out/slop2/cold_reader_batches');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
const batches = [];
for (let i = 0; i < pick.length; i += SIZE) {
  const id = `b${String(batches.length + 1).padStart(2, '0')}`;
  const items = pick.slice(i, i + SIZE).map((r) => ({ uid: r.uid, scene: r.scene, text: r.text }));
  fs.writeFileSync(path.join(outDir, `${id}.json`), `${JSON.stringify({ batch: id, items }, null, 1)}\n`);
  batches.push({ id, n: items.length, tiers: [...new Set(pick.slice(i, i + SIZE).map((r) => r.tier))] });
}
// 보정 세트(사람 글·합성 슬롭·사람이 승인한 게임 문구)를 섞어 별도 배치로
const calibPath = path.join(ROOT, opt.calib || 'out/slop2/calibration_set.json');
if (fs.existsSync(calibPath)) {
  const calib = JSON.parse(fs.readFileSync(calibPath, 'utf8'));
  const items = calib.items.map((c) => ({ uid: c.uid, scene: c.scene, text: c.text }));
  // 결정적 셔플(uid 해시)
  const h = (s) => [...s].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  items.sort((a, b) => h(a.uid) - h(b.uid));
  for (let i = 0; i < items.length; i += SIZE) {
    const id = `c${String(Math.floor(i / SIZE) + 1).padStart(2, '0')}`;
    fs.writeFileSync(path.join(outDir, `${id}.json`), `${JSON.stringify({ batch: id, items: items.slice(i, i + SIZE) }, null, 1)}\n`);
    batches.push({ id, n: Math.min(SIZE, items.length - i), tiers: ['calib'] });
  }
}
fs.writeFileSync(path.join(outDir, 'index.json'), `${JSON.stringify({ generated: new Date().toISOString(), size: SIZE, rows: pick.length, batches }, null, 1)}\n`);
console.log(`batches ${batches.length} · rows ${pick.length} (tier1 ${pick.filter((r) => r.tier === 1).length} · tier2 ${pick.filter((r) => r.tier === 2).length}) · calib ${batches.filter((b) => b.tiers[0] === 'calib').length}`);
