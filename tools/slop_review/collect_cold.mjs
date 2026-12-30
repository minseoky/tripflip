#!/usr/bin/env node
// 냉정한 독자 결과 집계: out/slop2/cold_reader_raw/*.json → out/slop2/cold_reader.json (uid → {score, meaning, speaker, ai_tells, batch})
//   node tools/slop_review/collect_cold.mjs [--print 2]   (--print N: score ≥ N 인 행을 문구와 함께 출력)
// 파일 형식 두 가지를 받는다: 에이전트 경로 {batch, result:[...]} / CLI 경로(claude --output-format json) {result:"<json 문자열>"}
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/corpus.mjs';

const args = process.argv.slice(2);
const opt = {};
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[i + 1];
const RAW = path.join(ROOT, opt.raw || 'out/slop2/cold_reader_raw');
const OUT = path.join(ROOT, opt.out || 'out/slop2/cold_reader.json');
const batchesDir = path.join(ROOT, 'out/slop2/cold_reader_batches');
const rows = JSON.parse(fs.readFileSync(path.join(ROOT, 'out/slop2/corpus_rows.json'), 'utf8')).rows;
const textOf = new Map(rows.map((r) => [r.uid, r]));
const calibPath = path.join(ROOT, 'out/slop2/calibration_set.json');
const calib = fs.existsSync(calibPath) ? JSON.parse(fs.readFileSync(calibPath, 'utf8')).items : [];
for (const c of calib) textOf.set(c.uid, { uid: c.uid, text: c.text, kind: `calib:${c.group}`, key: c.group, src: 'calibration' });

const parseResult = (j) => {
  let r = j.result;
  if (typeof r === 'string') {
    const m = r.match(/\[[\s\S]*\]/u);
    r = m ? JSON.parse(m[0]) : [];
  }
  return Array.isArray(r) ? r : [];
};
const out = {};
const batches = {};
const missing = [];
for (const f of fs.readdirSync(RAW).filter((x) => /^[bc]\d+\.json$/u.test(x)).sort()) {
  const j = JSON.parse(fs.readFileSync(path.join(RAW, f), 'utf8'));
  const id = f.replace(/\.json$/u, '');
  const res = parseResult(j);
  const expected = fs.existsSync(path.join(batchesDir, f)) ? JSON.parse(fs.readFileSync(path.join(batchesDir, f), 'utf8')).items.map((i) => i.uid) : [];
  batches[id] = { source: j.source || 'cli', n: res.length, expected: expected.length };
  for (const r of res) {
    if (!r || !r.uid) continue;
    out[r.uid] = { batch: id, score: Number.isFinite(+r.score) ? Math.max(0, Math.min(3, Math.round(+r.score))) : null, meaning: r.meaning || '', speaker: r.speaker || '', ai_tells: r.ai_tells || '' };
  }
  for (const u of expected) if (!out[u]) missing.push(`${id}:${u}`);
}
const hist = { 0: 0, 1: 0, 2: 0, 3: 0, null: 0 };
for (const v of Object.values(out)) hist[v.score ?? 'null']++;
const unknownSpeaker = Object.entries(out).filter(([, v]) => /모름|모르겠|알 수 없/u.test(v.speaker)).length;
const unknownMeaning = Object.entries(out).filter(([, v]) => /^모름|모르겠|알 수 없/u.test(v.meaning)).length;
fs.writeFileSync(OUT, `${JSON.stringify({ generated: new Date().toISOString(), batches, count: Object.keys(out).length, missing, hist, unknownSpeaker, unknownMeaning, items: out }, null, 1)}\n`);
console.log(`cold_reader: ${Object.keys(out).length}건 (배치 ${Object.keys(batches).length}) · 누락 ${missing.length} · score 분포 ${JSON.stringify(hist)} · 화자 모름 ${unknownSpeaker} · 뜻 모름 ${unknownMeaning}`);
if (opt.print !== undefined) {
  const th = Number(opt.print);
  for (const [uid, v] of Object.entries(out).sort()) {
    const t = textOf.get(uid);
    const unk = /모름|모르겠|알 수 없/u.test(v.speaker) || /^모름|모르겠|알 수 없/u.test(v.meaning);
    if ((v.score ?? 0) >= th || (th <= 1 && unk)) console.log(`${uid}\t${t?.kind ?? ''}\t${t?.key ?? ''}\tscore ${v.score}\t${(t?.text ?? '').replace(/\s+/gu, ' ')}\n\t뜻: ${v.meaning}\n\t화자: ${v.speaker}\n\tAI: ${v.ai_tells}`);
  }
}
