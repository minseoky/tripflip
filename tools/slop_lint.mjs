#!/usr/bin/env node
// TXT2b 슬롭 린트. 사용법·출력 형식: docs/SLOP_RULES.md §9
//   node tools/slop_lint.mjs [--summary] [--all] [--only S01,S09] [--strings file.json]
//        [--baseline data/slop_baseline.json] [--fail-on error|warn] [--out out/slop_lint.json]
//        [--queue out/slop_review_queue.json] [--write-baseline path --reason "사유"]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractCorpus, ROOT } from './lib/corpus.mjs';
import { buildContext, lintRows } from './lib/slop_engine.mjs';

/** 규칙집 + 용어집(TERM1): data/v2/glossary.json 의 forbidden 패턴을 lint 규칙별(S39·S40·S41)로 묶어 lexicons.glossary 에 넣는다. */
export const loadRules = () => {
  const rules = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/slop_rules.json'), 'utf8'));
  rules.lexicons.glossary = glossaryLexicon();
  return rules;
};
export function glossaryLexicon(glossary = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/v2/glossary.json'), 'utf8'))) {
  const out = { S39: [], S40: [], S41: [] };
  for (const t of glossary.terms || []) {
    for (const f of t.forbidden || []) {
      if (!f.pattern || !out[f.lint]) continue;
      out[f.lint].push({ term: t.name, id: t.id, pattern: f.pattern, use: f.use, scope: f.scope || 'system', why: f.why || '' });
    }
  }
  return out;
}

/** --strings 입력 → 행. 문자열 | {text,kind?,name?,context?,texts?,id?,key?} | {cases|strings:[...]} 를 받는다. kind 기본값 flavor:screen. key 는 데이터 필드 경로(S38 처럼 키로 거는 규칙용). */
export function rowsFromStrings(input) {
  const list = Array.isArray(input) ? input : input.cases || input.strings || [];
  const rows = [];
  list.forEach((c, i) => {
    const o = typeof c === 'string' ? { text: c } : c;
    const texts = o.texts || [o.text];
    texts.forEach((text, j) => {
      rows.push({ src: '(strings)', key: o.key || (o.id ? `${o.id}${texts.length > 1 ? `#${j}` : ''}` : `#${i}`), id: o.id ?? null, name: o.name ?? null, kind: o.kind || 'flavor:screen', screen: o.id ?? `#${i}`, scope: 'v2', text: text ?? '', ...(o.context !== undefined ? { context: o.context } : {}) });
    });
  });
  return rows;
}

const sameKey = (v) => `${v.rule}\u0001${v.src}\u0001${v.text}`;

/** baseline({allow:[{rule,src,text,reason}]}) 적용: 허용된 위반은 allowed 로 분리. 사유 없는 항목은 오류. */
export function applyBaseline(violations, baseline) {
  const allow = new Map();
  for (const a of baseline?.allow || []) {
    if (!a.reason || !String(a.reason).trim()) throw new Error(`baseline 항목에 사유(reason)가 없다: ${a.rule} ${a.src}`);
    allow.set(sameKey(a), a);
  }
  const used = new Set();
  const active = [];
  const allowed = [];
  for (const v of violations) {
    const k = sameKey(v);
    if (allow.has(k)) { allowed.push(v); used.add(k); } else active.push(v);
  }
  const stale = [...allow.entries()].filter(([k]) => !used.has(k)).map(([, a]) => a);
  return { active, allowed, stale };
}

/** 말뭉치 또는 임의 행을 검사한다. */
export function runLint({ rows, includeV1 = false, only = null, rules = loadRules() } = {}) {
  const corpus = extractCorpus();
  let target = rows;
  if (!target) target = includeV1 ? corpus.rows : corpus.rows.filter((r) => r.scope === 'v2');
  const ctx = buildContext(rules, corpus.rows);
  const res = lintRows(target, rules, { ctx, only });
  return { ...res, rows: target.length, corpus };
}

function summarize(out, { top = 30 } = {}) {
  const lines = [];
  const sevOrder = { error: 0, warn: 1, info: 2 };
  const real = out.violations.filter((v) => !v.corpus);
  const byRule = {};
  for (const v of out.violations) { const k = v.rule; byRule[k] ??= { error: 0, warn: 0, info: 0, name: out.ruleNames[k] }; byRule[k][v.severity]++; }
  lines.push(`검사 문구 ${out.rows}개 · 위반 ${out.violations.length}건(error ${out.counts.error}·warn ${out.counts.warn}·info ${out.counts.info}) · baseline 허용 ${out.allowed}건 · 리뷰 큐 ${out.queue.length}건`);
  lines.push('', '## 규칙별 건수');
  for (const id of Object.keys(byRule).sort()) lines.push(`${id} ${byRule[id].name.padEnd(14, '　')} error ${String(byRule[id].error).padStart(4)}  warn ${String(byRule[id].warn).padStart(4)}  info ${String(byRule[id].info).padStart(3)}`);
  const q = {};
  for (const x of out.queue) q[x.rule] = (q[x.rule] || 0) + 1;
  lines.push('', `## 리뷰 큐(manual) ${Object.entries(q).sort().map(([k, v]) => `${k} ${v}`).join(' · ') || '없음'}`);
  const byFile = {};
  for (const v of real) { byFile[v.src] ??= { error: 0, warn: 0 }; if (v.severity !== 'info') byFile[v.src][v.severity]++; }
  lines.push('', '## 파일별 건수(error·warn, 상위 20)');
  for (const [f, c] of Object.entries(byFile).sort((a, b) => (b[1].error * 1000 + b[1].warn) - (a[1].error * 1000 + a[1].warn)).slice(0, 20)) lines.push(`${String(c.error).padStart(4)} ${String(c.warn).padStart(4)}  ${f}`);
  // TOP 위반 문구: 서로 다른 규칙에 많이 걸린 문구
  const byText = new Map();
  for (const v of real) { const k = `${v.src}\u0001${v.key}`; if (!byText.has(k)) byText.set(k, { v, rules: new Set(), score: 0 }); const e = byText.get(k); e.rules.add(v.rule); e.score += v.severity === 'error' ? 10 : v.severity === 'warn' ? 3 : 1; }
  lines.push('', `## TOP 위반 문구 ${top}`);
  for (const e of [...byText.values()].sort((a, b) => b.score - a.score || sevOrder[a.v.severity] - sevOrder[b.v.severity]).slice(0, top)) lines.push(`[${[...e.rules].sort().join(',')}] ${e.v.src}:${e.v.line ?? e.v.key} — ${e.v.text.replace(/\s+/gu, ' ').slice(0, 80)}`);
  lines.push('', '## 말뭉치 통계(v2 플레이버 기준)');
  for (const [k, v] of Object.entries(out.stats)) if (typeof v !== 'object') lines.push(`${k}: ${v}`);
  if (out.stale?.length) lines.push('', `## baseline 에서 이미 해소된 항목 ${out.stale.length}건(baseline 정리 대상)`);
  return lines.join('\n');
}

function main(argv) {
  const opt = { };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (['--summary', '--all'].includes(a)) opt[a.slice(2)] = true;
    else if (a.startsWith('--')) opt[a.slice(2)] = argv[++i];
  }
  const rules = loadRules();
  let rows;
  if (opt.strings) rows = rowsFromStrings(JSON.parse(fs.readFileSync(opt.strings, 'utf8')));
  const only = opt.only ? opt.only.split(',').map((s) => s.trim()) : null;
  const res = runLint({ rows, includeV1: !!opt.all, only, rules });
  let violations = res.violations;
  let allowed = 0;
  let stale = [];
  if (opt.baseline) {
    const b = applyBaseline(violations, JSON.parse(fs.readFileSync(opt.baseline, 'utf8')));
    violations = b.active; allowed = b.allowed.length; stale = b.stale;
  }
  if (opt['write-baseline']) {
    if (!opt.reason) { console.error('--write-baseline 에는 --reason "사유" 가 필요하다'); return 2; }
    const allow = res.violations.filter((v) => v.severity === 'error' && !v.corpus).map((v) => ({ rule: v.rule, src: v.src, text: v.text, reason: opt.reason }));
    const dedup = [...new Map(allow.map((a) => [sameKey(a), a])).values()];
    fs.writeFileSync(opt['write-baseline'], `${JSON.stringify({ _doc: 'slop_lint 허용(baseline) 목록. 항목은 사유(reason) 필수. TXT1c 가 문구를 고치면 비운다. 형식·정책: docs/SLOP_RULES.md §9', allow: dedup }, null, 1)}\n`);
    console.log(`baseline ${dedup.length}건 → ${opt['write-baseline']}`);
  }
  const counts = { error: 0, warn: 0, info: 0 };
  for (const v of violations) counts[v.severity]++;
  const ruleNames = Object.fromEntries(rules.rules.map((r) => [r.id, r.name]));
  const out = {
    generated: new Date().toISOString(),
    options: { all: !!opt.all, only, strings: opt.strings || null, baseline: opt.baseline || null },
    rows: res.rows, counts, allowed, stale, stats: res.stats, ruleNames, violations, queue: res.queue,
  };
  const outPath = opt.out || path.join(ROOT, 'out/slop_lint.json');
  const queuePath = opt.queue || path.join(ROOT, 'out/slop_review_queue.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.mkdirSync(path.dirname(queuePath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify({ ...out, ruleNames: undefined }, null, 1)}\n`);
  fs.writeFileSync(queuePath, `${JSON.stringify({ generated: out.generated, count: res.queue.length, queue: res.queue }, null, 1)}\n`);
  if (opt.summary) console.log(summarize(out));
  else console.log(`slop_lint: ${res.rows}문구 · error ${counts.error} · warn ${counts.warn} · info ${counts.info} · 허용 ${allowed} · 큐 ${res.queue.length} → ${path.relative(ROOT, outPath)}`);
  const failOn = opt['fail-on'];
  if (failOn) {
    const bad = failOn === 'warn' ? counts.error + counts.warn : counts.error;
    if (bad) { console.error(`FAIL: --fail-on ${failOn} — ${bad}건`); return 1; }
  }
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
