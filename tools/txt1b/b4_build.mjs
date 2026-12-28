// TXT1b4 빌드: b4_entries.mjs + TXT1a(data/text_diet.json 의 src/ 항목) → data/text_diet_new_TXT1b4_code_strings.json
//  - before 를 현재 말뭉치(src/client·src/shared 전체, v1 포함)와 대조(원문 일치 여부 기록)
//  - 모든 after 를 tools/slop_lint.mjs 엔진으로 검사(kind 지정) → error 0 확인, 남는 warn/error 는 사유와 함께 기록
//  - 규칙별 위반 건수 전/후(src/ 범위, out/slop_lint.json 기준 + after 재검사). 전→후 판정은 (파일, 줄) 커버리지로 센다.
// 사용: node tools/txt1b/b4_build.mjs   (읽기 전용 — 코드·데이터는 건드리지 않는다)
import fs from 'node:fs';
import path from 'node:path';
import { extractCorpus, ROOT } from '../lib/corpus.mjs';
import { buildContext, lintRows } from '../lib/slop_engine.mjs';
import { loadRules } from '../slop_lint.mjs';
import { OVERRIDES, ENTRIES, KEEPS, LINT_NOTES, UI_NEEDS } from './b4_entries.mjs';

const rules = loadRules();
const corpus = extractCorpus();
const srcRows = corpus.rows.filter((r) => r.src.startsWith('src/'));
const norm = (s) => String(s).replace(/\\n/g, '\n');
const texts = new Set(srcRows.map((r) => norm(r.text)));
const ctx = buildContext(rules, corpus.rows);

const diet = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/text_diet.json'), 'utf8'));
const txt1a = Object.fromEntries(Object.entries(diet).filter(([k]) => k.startsWith('src/')));

/** 키 → { src, lines:Set<number> }. `#L91`, `#L91-95`, `#L94,138,219`, `#L196,236-238`. L 이 없으면 lines 비움. */
function keyLines(key) {
  const [src, rest = ''] = key.split('#');
  const m = rest.match(/^L([\d,\-]+)/u);
  const lines = new Set();
  if (m) for (const part of m[1].split(',')) { const [a, b] = part.split('-').map(Number); for (let i = a; i <= (b ?? a); i++) lines.add(i); }
  return { src, lines };
}

/** 문자열 묶음을 린트해 {i, rule, severity, sentence} 목록으로. */
function lint(items) {
  const rows = items.map((it, i) => ({ src: '(strings)', key: `#${i}`, id: null, name: null, kind: it.kind, screen: `#${i}`, scope: 'v2', text: it.text }));
  const res = lintRows(rows, rules, { ctx });
  return res.violations.filter((v) => !v.corpus).map((v) => ({ i: Number(v.key.slice(1)), rule: v.rule, severity: v.severity, sentence: v.sentence || null }));
}

const out = {};
const kindOf = (k) => (k.includes('/battle/') || k.includes('tosscinema') ? 'ui:battle' : k.includes('/explain/') ? 'ui:explain' : k.includes('/tutorial/') ? 'ui:tutorial' : k.includes('boot.js') ? 'flavor:screen' : 'ui:scene');
const put = (key, e, source) => {
  const entry = { source, action: e.action, before: e.before, after: e.after ?? null, pattern: e.pattern || [], reason: e.reason };
  for (const k of ['kind', 'rule', 'manual', 'override', 'status', 'baseline', 'falsePositive', 'tests', 'also', 'count', 'txt1aKey', 'afterIsSpec', 'scope', 'txt1a']) if (e[k] !== undefined) entry[k] = e[k];
  if (!entry.kind) entry.kind = kindOf(key);
  const b = typeof e.before === 'string' ? norm(e.before) : null;
  entry.verified = b && texts.has(b) ? 'exact' : b && srcRows.some((r) => norm(r.text).includes(b.slice(0, 20)) || b.includes(norm(r.text))) ? 'partial' : 'unverified';
  out[key] = entry;
};

for (const [k, v] of Object.entries(txt1a)) put(k, v, 'TXT1a');
for (const o of OVERRIDES) {
  const prev = out[o.key];
  if (!prev) throw new Error(`override 대상이 TXT1a 에 없다: ${o.key}`);
  put(o.key, { ...o, txt1a: { action: prev.action, after: prev.after } }, 'TXT1a→TXT1b4');
}
for (const e of ENTRIES) { if (out[e.key]) throw new Error(`중복 키: ${e.key}`); put(e.key, e, 'TXT1b4'); }

// 린트 대상: 바뀐 after 전부(+also). spec 설명(afterIsSpec)·baseline/오탐 keep 은 제외.
const rowsAfter = [];
const rowsBefore = [];
for (const [key, e] of Object.entries(out)) {
  if (typeof e.before === 'string' && e.verified !== 'unverified') rowsBefore.push({ key, kind: e.kind, text: norm(e.before) });
  if (e.afterIsSpec) continue;
  if (typeof e.after === 'string' && ['rewrite', 'trim', 'info-only'].includes(e.action)) rowsAfter.push({ key, kind: e.kind, text: norm(e.after) });
  if (typeof e.after === 'string' && e.action === 'keep' && e.status === 'done-in-tree' && !e.baseline) rowsAfter.push({ key, kind: e.kind, text: e.after });
  if (e.also && typeof e.also.after === 'string') rowsAfter.push({ key: `${key} (also)`, kind: e.kind, text: e.also.after });
}
const vA = lint(rowsAfter);
const vB = lint(rowsBefore);
for (const v of vA) { const k = rowsAfter[v.i].key.replace(/ \(also\)$/u, ''); (out[k].lintAfter ??= []).push({ rule: v.rule, severity: v.severity, sentence: v.sentence, text: rowsAfter[v.i].text }); }

// 규칙별 전/후(src/ 범위): 전 = out/slop_lint.json. 후 = 변경 항목(rewrite/trim/delete/info-only)이 덮는 (파일,줄) 또는 같은 원문의 위반을 빼고, after 재검사 위반을 더한다.
// keep + baseline/오탐 항목이 덮는 위반은 allowed.
const full = JSON.parse(fs.readFileSync(path.join(ROOT, 'out/slop_lint.json'), 'utf8'));
const srcViol = full.violations.filter((v) => !v.corpus && v.src && v.src.startsWith('src/'));
const cover = (pred) => {
  const map = new Map(); // src → Set(lines)
  const tx = new Set();
  for (const [key, e] of Object.entries(out)) {
    if (!pred(e)) continue;
    const { src, lines } = keyLines(key);
    if (!map.has(src)) map.set(src, new Set());
    for (const l of lines) map.get(src).add(l);
    if (typeof e.before === 'string') tx.add(norm(e.before));
    if (e.also) { if (e.also.before) tx.add(e.also.before); if (e.also.where) { const w = keyLines(e.also.where); if (!map.has(w.src)) map.set(w.src, new Set()); for (const l of w.lines) map.get(w.src).add(l); } }
  }
  return (v) => tx.has(norm(v.text)) || (map.get(v.src)?.has(v.line) ?? false);
};
const isChanged = cover((e) => ['rewrite', 'trim', 'delete', 'info-only'].includes(e.action) || (e.status === 'done-in-tree' && !e.baseline));
const isAllowed = cover((e) => e.action === 'keep' && (e.baseline || e.falsePositive));
// --strings 재검사용 묶음(CLI 로 한 번 더 돌려 기록한다)
fs.mkdirSync(path.join(ROOT, 'out/txt1b4'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'out/txt1b4/after_strings.json'), JSON.stringify(rowsAfter.map((r) => ({ id: r.key, kind: r.kind, text: r.text })), null, 1));
const byRuleBefore = {};
for (const v of srcViol) { byRuleBefore[v.rule] ??= { error: 0, warn: 0 }; byRuleBefore[v.rule][v.severity] = (byRuleBefore[v.rule][v.severity] || 0) + 1; }
const byRuleAfter = {};
const bump = (rule, slot) => { byRuleAfter[rule] ??= { error: 0, warn: 0, allowed: 0 }; byRuleAfter[rule][slot] = (byRuleAfter[rule][slot] || 0) + 1; };
const unresolved = [];
for (const v of srcViol) {
  if (isAllowed(v)) { bump(v.rule, 'allowed'); continue; }
  if (isChanged(v)) continue;
  bump(v.rule, v.severity);
  if (v.severity === 'error') unresolved.push({ rule: v.rule, src: v.src, line: v.line, text: v.text.slice(0, 80) });
}
for (const v of vA) bump(v.rule, v.severity);

const acts = {};
for (const e of Object.values(out)) acts[e.action] = (acts[e.action] || 0) + 1;
const result = {
  _meta: {
    brief: 'TXT1b4(코드 속 하드코딩 문구) — src/client/**·src/shared/** 한글 문구 판정. 스키마는 data/text_diet.json 과 같다(키 = <파일>#L<줄> <식별자>, action keep|trim|rewrite|delete|info-only, after=null 은 삭제). source: TXT1a(그대로 병합) · TXT1a→TXT1b4(덮어쓰기, txt1a 에 원판정) · TXT1b4(신규). kind 는 린트 종류. verified: before 가 현재 작업 트리 원문과 일치하는지(exact/partial/unverified — unverified 는 묶음·요약 키). afterIsSpec: after 가 문자열이 아니라 구현 지시.',
    date: '2026-12-28',
    tree: 'FX25·FX26 가 같은 트리를 고치는 중(미커밋). 줄 번호는 참고용 — 적용 때는 원문(before)으로 찾는다. director.js 「안전」·emphasis.js 조건은 이미 트리에 들어와 있어 status=done-in-tree.',
    howToApply: '1) rewrite/trim: before 가 코드에 있을 때만 after 로 치환(${…} 템플릿은 그대로 코드 표현식). 2) delete: 문자열을 지우고 호출부를 정리(uiNeeds). 3) keep+baseline: data/slop_baseline.json 에 {rule, src, text, reason=baseline} 으로 올린다. 4) 적용 뒤 node tools/slop_lint.mjs --summary 에서 src/ error 가 baseline 밖 0 인지, npm test(c1_ui·explain·tutorial_v2·s1_display) 확인.',
    counts: { entries: Object.keys(out).length, bySource: { TXT1a: Object.values(out).filter((e) => e.source === 'TXT1a').length, overrides: OVERRIDES.length, new: ENTRIES.length }, byAction: acts, verified: { exact: Object.values(out).filter((e) => e.verified === 'exact').length, partial: Object.values(out).filter((e) => e.verified === 'partial').length, unverified: Object.values(out).filter((e) => e.verified === 'unverified').length } },
    lint: { afterChecked: rowsAfter.length, afterErrors: vA.filter((v) => v.severity === 'error').length, afterWarns: vA.filter((v) => v.severity === 'warn').length, beforeChecked: rowsBefore.length, beforeErrors: vB.filter((v) => v.severity === 'error').length, beforeWarns: vB.filter((v) => v.severity === 'warn').length },
    ruleCounts: { scope: 'src/ (v2 범위, out/slop_lint.json 2026-12-28)', before: byRuleBefore, after: byRuleAfter, note: 'after = 변경 항목이 덮는 (파일,줄)·원문의 위반을 빼고 after 재검사 위반을 더한 추정. allowed = keep + baseline/오탐 사유(TXT1c 가 slop_baseline.json 에 올림).' },
    unresolvedErrorsAfter: unresolved,
    voiceDecision: '시스템 안내 = 해요체 한 종류. 린트 S12 가 「-세요」를 합쇼체로 보므로 지시문은 「-아/어요」(골라요·던져요·끝내요)로 통일. TXT1a §3 의 「-하세요 허용」은 철회(결정 필요 항목으로 보고).',
  },
  ...out,
  _keeps: KEEPS.map(([key, why]) => ({ key, why })),
  _lintNotes: LINT_NOTES,
  uiNeeds: UI_NEEDS,
};
fs.writeFileSync(path.join(ROOT, 'data/text_diet_new_TXT1b4_code_strings.json'), JSON.stringify(result, null, 1) + '\n');
console.log(JSON.stringify(result._meta.counts), '\nlint', JSON.stringify(result._meta.lint));
console.log('verified partial/unverified:\n  ' + Object.entries(out).filter(([, e]) => e.verified !== 'exact').map(([k, e]) => `${e.verified}: ${k}`).join('\n  '));
console.log('after violations:\n  ' + (vA.map((v) => `${v.severity} ${v.rule} ${rowsAfter[v.i].key} :: ${rowsAfter[v.i].text.slice(0, 60)} ${v.sentence ? `[${v.sentence}]` : ''}`).join('\n  ') || 'none'));
console.log('rule before→after:\n  ' + Object.keys({ ...byRuleBefore, ...byRuleAfter }).sort().map((r) => `${r} e${byRuleBefore[r]?.error || 0}/w${byRuleBefore[r]?.warn || 0} → e${byRuleAfter[r]?.error || 0}/w${byRuleAfter[r]?.warn || 0}/allowed${byRuleAfter[r]?.allowed || 0}`).join('\n  '));
console.log('unresolved errors after:', unresolved.length, '\n  ' + unresolved.map((u) => `${u.rule} ${u.src}:${u.line} ${u.text}`).join('\n  '));
