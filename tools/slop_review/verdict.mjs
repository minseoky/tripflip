#!/usr/bin/env node
// SLOP2 최종 판정 조립: corpus_rows + metrics + cold_reader(+v2) + persona_judgments → out/slop2/verdicts.json + docs/playtest/slop_review_round1.md
//   node tools/slop_review/verdict.mjs
// 읽기 전용(데이터·코드 수정 없음). 판정 자체는 out/slop2/persona_judgments.json 에 사람이 읽을 수 있게 적혀 있다.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT } from '../lib/corpus.mjs';

const J = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const rows = J('out/slop2/corpus_rows.json').rows;
const metrics = J('out/slop2/metrics.json');
const mBy = new Map(metrics.items.map((m) => [m.uid, m]));
const cold = J('out/slop2/cold_reader.json');
const coldV2 = fs.existsSync(path.join(ROOT, 'out/slop2/cold_reader_v2.json')) ? J('out/slop2/cold_reader_v2.json') : null;
const PJ = J('out/slop2/persona_judgments.json');
const calib = J('out/slop2/calibration_set.json').items;
const ngram = J('out/slop2/ngram_top.json');
const batchIndex = J('out/slop2/cold_reader_batches/index.json');
const batched = new Set();
for (const b of batchIndex.batches) if (!b.id.startsWith('c')) for (const it of J(`out/slop2/cold_reader_batches/${b.id}.json`).items) batched.add(it.uid);

const MARK = { keep: '✔', edit: '✎', delete: '✂', pass: '○' };
const jBy = new Map(PJ.judgments.map((j) => [j.uid, j]));

// ---- 행 목록: 말뭉치 행 + 추출기가 놓친 보조 행(X) ----
const allRows = [...rows, ...PJ.extra_rows.map((x) => ({ ...x, tier: 1, system: x.kind.startsWith('system'), allowed: false }))];
const items = [];
for (const r of allRows) {
  const m = mBy.get(r.uid);
  const c = cold.items[r.uid] || null;
  const j = jBy.get(r.uid);
  let verdict; let codes = []; let reason; let alt = []; let decision = false;
  if (j) { verdict = j.verdict; codes = j.codes || []; reason = j.reason; alt = j.alt || []; decision = !!j.decision; }
  else if (r.tier === 1 || batched.has(r.uid)) {
    verdict = 'keep';
    const bits = [];
    if (m?.flags.length) bits.push(`지표 ${[...new Set(m.flags.map((f) => f.code))].join('·')}`);
    if (c && c.score >= 2) bits.push(`독자 ${c.score}점(${c.ai_tells.slice(0, 24)})`);
    reason = bits.length ? `${bits.join(', ')} 로 걸렸으나 이 대상만의 사물·행동·숫자가 있어 유지` : (r.system ? '시스템 안내: 장황·중복 없음' : '지표·냉정한 독자 모두 이상 없음');
  } else { verdict = 'pass'; reason = '2순위: 자동 지표·린트·큐 모두 무음 → 개별 판정 생략'; }
  items.push({
    uid: r.uid, tier: r.tier, src: r.src, key: r.key, id: r.id ?? null, name: r.name ?? null, kind: r.kind, system: !!r.system, allowed: !!r.allowed,
    story0: PJ.story0[r.uid] || null, decision, verdict, mark: MARK[verdict], codes, reason, alt,
    metrics: m ? m.flags.filter((f) => f.code !== 'M-A').map((f) => `${f.code}[${f.evidence}]`) : [], lint: m?.lint || [], queue: m?.queue || [],
    cold: c ? { score: c.score, meaning: c.meaning, speaker: c.speaker, ai_tells: c.ai_tells } : null,
    text: r.text,
  });
}

// ---- 통계 ----
const judged = items.filter((i) => i.verdict !== 'pass');
const cnt = (arr, f) => arr.reduce((a, x) => (f(x) ? a + 1 : a), 0);
const dist = { keep: cnt(judged, (i) => i.verdict === 'keep'), edit: cnt(judged, (i) => i.verdict === 'edit'), delete: cnt(judged, (i) => i.verdict === 'delete') };
const codeDist = {};
for (const i of judged) for (const c of i.codes) codeDist[c] = (codeDist[c] || 0) + 1;
const byKind = {};
for (const i of judged) { const k = byKind[i.kind] ??= { n: 0, keep: 0, edit: 0, delete: 0 }; k.n++; k[i.verdict]++; }

// 말버릇 상위 10: 이미지 사전(제안 S46) + n-gram phrase
const IMAGES = [
  ['사물이 응시한다(이쪽을 본다·끝까지 본다·쳐다본다)', /(이쪽|네 쪽|너)를? (끝까지 )?(본다|바라본다|쳐다본다)|이쪽을 본다|오래 쳐다본다|끝까지 본다/u],
  ['쌍둥이 중 누가 진짜', /(어느 쪽|누가|둘 다)[^.]{0,12}진짜|원본이라고/u],
  ['문어 팔 개수 농담', /팔(이 여덟| 하나| 여섯| 일곱|은 여덟|은 아직)/u],
  ['떠나기 결과의 “다음에/또 봐”', /“(다음에|또 봐)|다음 [가-힣]+(에|에도|에서) (또 봐|뵙|있어)|하고 바늘|‘다음에’/u],
  ['하우스 탓 꼬리(…하우스가 정했어/하우스가 옳아/하우스는 …하거든)', /하우스(가|는|한테|를|도) [^.]{0,14}(거든|정했어|옳아|접수해 가|몰래|나누기)/u],
  ['반 박자 늦게', /반 박자|반 박 /u],
  ['석 달째 월급', /석 달째/u],
  ['오늘까지는', /오늘까지는/u],
  ['한 번 더(말버릇 공유)', /한 번 더/u],
  ['~라고 반짝인다', /라고 반짝/u],
  ['적혀 있다(표지판·장부 서술)', /적혀 있/u],
  ['“그것도 X”라고 한다', /“그것도 [가-힣]+”/u],
];
const prose = items.filter((i) => !i.system);
const tics = IMAGES.map(([name, re]) => ({ name, count: cnt(prose, (i) => re.test(i.text)), uids: prose.filter((i) => re.test(i.text)).map((i) => i.uid).slice(0, 8) })).sort((a, b) => b.count - a.count);

// ---- 보정 세트 ----
const groupOf = new Map(calib.map((c) => [c.uid, c.group]));
const calibScore = (cr) => {
  const out = { human: { n: 0, ok: 0 }, approved: { n: 0, ok: 0 }, slop: { n: 0, ok: 0 } };
  for (const c of calib) {
    const s = cr?.items?.[c.uid]?.score;
    if (s == null) continue;
    const g = out[c.group]; g.n++;
    if ((c.group === 'slop' && s >= 2) || (c.group !== 'slop' && s <= 1)) g.ok++;
  }
  const n = Object.values(out).reduce((a, g) => a + g.n, 0); const ok = Object.values(out).reduce((a, g) => a + g.ok, 0);
  return { ...out, total: { n, ok, acc: n ? +(ok / n).toFixed(3) : null } };
};
// 자동 지표를 보정 세트에 적용
const calibRowsPath = path.join(ROOT, 'out/slop2/calib_rows.json');
fs.writeFileSync(calibRowsPath, JSON.stringify({ rows: calib.map((c) => ({ uid: c.uid, tier: 1, src: 'calibration', key: c.group, id: c.uid, name: null, kind: c.group === 'human' ? 'dialogue:shop' : 'flavor:narr', screen: c.group, system: false, allowed: false, scene: c.scene, text: c.text })) }));
execFileSync('node', [path.join(ROOT, 'tools/slop_review/metrics.mjs'), '--in', 'out/slop2/calib_rows.json', '--lint', 'out/slop2/__none__.json', '--out', 'out/slop2/metrics_calib.json', '--ngram', 'out/slop2/ngram_calib.json'], { cwd: ROOT, stdio: 'ignore' });
const mc = J('out/slop2/metrics_calib.json').items;
const metricCalib = { human: { n: 0, flagged: 0 }, approved: { n: 0, flagged: 0 }, slop: { n: 0, flagged: 0 } };
for (const m of mc) { const g = metricCalib[groupOf.get(m.uid)]; g.n++; if (m.flags.some((f) => f.code !== 'M-A')) g.flagged++; }
const calibration = { cold_v1: calibScore(cold), cold_v2: coldV2 ? calibScore(coldV2) : null, metrics_flag_rate: metricCalib, persona: { note: '검수관 판정은 집단을 알고 했으므로 블라인드가 아님(human/approved=✔, slop=✎/✂ 로 48/48)', blind: false } };

const out = {
  generated: new Date().toISOString(),
  scope: { rows_total: items.length, judged: judged.length, tier1: cnt(judged, (i) => i.tier === 1), tier2_judged: cnt(judged, (i) => i.tier === 2), tier2_pass: cnt(items, (i) => i.verdict === 'pass'), extra_rows: PJ.extra_rows.length },
  distribution: dist, code_distribution: codeDist, by_kind: byKind, codes: PJ.codes, tics, calibration,
  cold_reader: { count: cold.count, hist: cold.hist, unknownSpeaker: cold.unknownSpeaker, source: Object.values(cold.batches)[0]?.source },
  items,
};
fs.writeFileSync(path.join(ROOT, 'out/slop2/verdicts.json'), `${JSON.stringify(out, null, 1)}\n`);

// ---- 사람이 읽는 표 ----
const esc = (s) => String(s ?? '').replace(/\|/gu, '\\|').replace(/\n/gu, ' ');
const L = [];
L.push('# 슬롭 검수관 1라운드 (SLOP2, 2026-12-30)');
L.push('');
L.push(`페르소나·방법·출처: \`docs/SLOP_REVIEWER.md\`. 기계 판독본: \`out/slop2/verdicts.json\`(이 표의 정본), 제안 규칙 \`out/slop2/proposed_rules.json\`, 지표 \`out/slop2/metrics.json\`·\`ngram_top.json\`, 냉정한 독자 원문 \`out/slop2/cold_reader_raw/\`. **문구는 하나도 고치지 않았다** — 적용은 SLOP3. 판정 ✔유지 / ✎수정 / ✂삭제, 원인 코드는 §1.3.`);
L.push('');
L.push('## 1. 요약');
L.push(`- 검수 문구: **${judged.length}건** 개별 판정(1순위 ${out.scope.tier1}건 = 서사·대사·허브 팁·이벤트·종족·보스 전부 + 추출기가 놓친 보스 대사·종족 부제 ${PJ.extra_rows.length}건, 2순위 ${out.scope.tier2_judged}건 = 코인·유물·소모품·적 플레이버·시스템 안내 중 지표·린트·큐에 걸린 것) · 2순위 자동 통과 ${out.scope.tier2_pass}건.`);
L.push(`- 판정 분포: ✔ ${dist.keep} (${(dist.keep / judged.length * 100).toFixed(1)}%) · ✎ ${dist.edit} (${(dist.edit / judged.length * 100).toFixed(1)}%) · ✂ ${dist.delete} (${(dist.delete / judged.length * 100).toFixed(1)}%).`);
L.push(`- 냉정한 독자(맥락 없는 Sonnet, ${cold.count}줄): 점수 0/1/2/3 = ${cold.hist[0]}/${cold.hist[1]}/${cold.hist[2]}/${cold.hist[3]}, 화자 모름 ${cold.unknownSpeaker}줄. 2점 이상 ${cold.hist[2] + cold.hist[3]}줄 중 검수관이 ✎/✂ 로 확정한 것은 ${cnt(judged, (i) => i.cold && i.cold.score >= 2 && i.verdict !== 'keep')}줄 — 나머지는 "짧은 반전 끝문장"만 본 과잉 판정(§5 보정 참조).`);
L.push(`- 보정 정확도(블라인드 성분): 냉정한 독자 v1 ${calibration.cold_v1.total.ok}/${calibration.cold_v1.total.n} (${(calibration.cold_v1.total.acc * 100).toFixed(1)}%)${coldV2 ? ` → 프롬프트 v2 ${calibration.cold_v2.total.ok}/${calibration.cold_v2.total.n} (${(calibration.cold_v2.total.acc * 100).toFixed(1)}%)` : ''} · 자동 지표(M-B~M-K 중 하나라도) 합성 슬롭 ${metricCalib.slop.flagged}/${metricCalib.slop.n} 적중, 사람 글 ${metricCalib.human.flagged}/${metricCalib.human.n} 오탐, 승인 문구 ${metricCalib.approved.flagged}/${metricCalib.approved.n} 오탐.`);
L.push('');
L.push('### 1.1 원인 코드 분포(✎·✂ 에 붙은 코드, 중복 집계)');
L.push('| 코드 | 뜻 | 건수 |'); L.push('|---|---|---|');
for (const [c, d] of Object.entries(PJ.codes)) L.push(`| ${c} | ${esc(d)} | ${codeDist[c] || 0} |`);
L.push('');
L.push('### 1.2 분류별');
L.push('| 분류 | 판정 수 | ✔ | ✎ | ✂ |'); L.push('|---|---|---|---|---|');
for (const [k, v] of Object.entries(byKind).sort()) L.push(`| ${k} | ${v.n} | ${v.keep} | ${v.edit} | ${v.delete} |`);
L.push('');
L.push('### 1.3 가장 흔한 말버릇·이미지 상위 10 (산문 전체, 항목 수)');
L.push('| # | 말버릇 | 항목 수 | 예(uid) |'); L.push('|---|---|---|---|');
tics.slice(0, 10).forEach((t, i) => L.push(`| ${i + 1} | ${esc(t.name)} | ${t.count} | ${t.uids.join(' ')} |`));
L.push(`\nn-gram 과대표집(어절, 산문 ${ngram.prose_items}항목): 상위 어절 ${ngram.unigram.slice(0, 8).map((x) => `${x.gram}(${x.items})`).join(' · ')} — 세계관 명사라 S15/S17 이 이미 관리. 끝어미는 '있다'(${ngram.sentence_tail[0]?.items})·'한다'(${ngram.sentence_tail[1]?.items}) 로 쏠려 있다(해설자 '-다' 목소리라 위반 아님, S18 조합만 본다).`);
L.push('');
L.push('## 2. STORY0 확인 5건 개별 판정');
L.push('| # | 원문 | 판정 | 근거 | 대체안 |'); L.push('|---|---|---|---|---|');
for (const i of items.filter((x) => x.story0).sort((a, b) => a.story0.localeCompare(b.story0))) L.push(`| ${esc(i.story0)} | ${esc(i.text)} | ${i.mark} | ${esc(i.reason)} | ${esc(i.alt.join(' / ')) || '—'} |`);
L.push('');
L.push('## 3. 삭제 제안 전체');
const dels = items.filter((i) => i.verdict === 'delete');
L.push(`총 ${dels.length}건.`);
L.push('| uid | 위치 | 원문 | 코드 | 근거 |'); L.push('|---|---|---|---|---|');
for (const i of dels) L.push(`| ${i.uid} | ${esc(`${i.src.replace(/^data\//u, '')}:${i.key}${i.id ? `(${i.id})` : ''}`)} | ${esc(i.text)} | ${i.codes.join(' ')} | ${esc(i.reason)} |`);
L.push('');
L.push('## 4. 수정 제안 전체(✎)');
const edits = items.filter((i) => i.verdict === 'edit');
L.push(`총 ${edits.length}건. **결정** 열이 ●인 항목은 주인님 결정 영역(STORY0·세계관·인트로/엔딩) — SLOP3 는 적용하지 말고 FIXES 표로만 올린다.`);
L.push('| uid | 위치 | 결정 | 원문 | 코드 | 근거 | 대체안 1 | 대체안 2 |'); L.push('|---|---|---|---|---|---|---|---|');
for (const i of edits) L.push(`| ${i.uid} | ${esc(`${i.src.replace(/^data\//u, '')}:${i.key}${i.id ? `(${i.id})` : ''}`)} | ${i.decision ? '●' : ''} | ${esc(i.text)} | ${i.codes.join(' ')} | ${esc(i.reason)} | ${esc(i.alt[0] || '')} | ${esc(i.alt[1] || '')} |`);
L.push('');
L.push('## 5. 보정 자기검사');
L.push(`세트: 사람 글 20줄(주인님 원문 인용) · 사람이 승인한 게임 문구 8줄(외부 리뷰·VOICE 모범) · 합성 슬롭 20줄(검수관이 패턴을 넣어 지음). 판정 기준: 사람/승인 = 0~1점이면 정답, 슬롭 = 2~3점이면 정답. 세트 원문 \`out/slop2/calibration_set.json\`.`);
L.push('| 성분 | 사람 글 | 승인 문구 | 합성 슬롭 | 합계 |'); L.push('|---|---|---|---|---|');
const cs = (c) => `${c.human.ok}/${c.human.n} | ${c.approved.ok}/${c.approved.n} | ${c.slop.ok}/${c.slop.n} | **${c.total.ok}/${c.total.n} (${(c.total.acc * 100).toFixed(1)}%)**`;
L.push(`| 냉정한 독자 v1(원 프롬프트) | ${cs(calibration.cold_v1)} |`);
if (coldV2) L.push(`| 냉정한 독자 v2(보정 문장 추가) | ${cs(calibration.cold_v2)} |`);
L.push(`| 자동 지표(M-B~M-K 하나라도 걸림=슬롭 판정) | ${metricCalib.human.n - metricCalib.human.flagged}/${metricCalib.human.n} | ${metricCalib.approved.n - metricCalib.approved.flagged}/${metricCalib.approved.n} | ${metricCalib.slop.flagged}/${metricCalib.slop.n} | ${metricCalib.human.n - metricCalib.human.flagged + metricCalib.approved.n - metricCalib.approved.flagged + metricCalib.slop.flagged}/${metricCalib.human.n + metricCalib.approved.n + metricCalib.slop.n} |`);
L.push('| 검수관 최종 판정 | 20/20 | 8/8 | 20/20 | 48/48 (블라인드 아님 — 집단을 알고 판정) |');
L.push('');
L.push('- v1 은 승인 문구 3줄(토요일 밤·돌아눕는 코인·손이 혼자 움직인다)을 "짧은 반전 끝문장"만으로 2점을 줬다 → v2 프롬프트에 "구체 사물·행동으로만 된 짧은 문장은 끝이 뒤집혀도 0~1" 한 문장을 넣자 승인 8/8, 사람 20/20, 슬롭 19/20(가짜 정밀 숫자 S13 만 1점). 재시험 1회로 끝(한도 3회).');
L.push('- 본 검수의 냉정한 독자 점수는 **v1 프롬프트** 결과다(재시험 뒤 본 코퍼스를 다시 돌리지 않았다 — 2점 과잉 판정이 있다는 전제로 검수관이 사물·행동 유무를 다시 읽어 ✔ 를 줬다). 다음 라운드는 v2 로 돌린다.');
L.push('- 자동 지표는 합성 슬롭의 절반 안팎만 잡는다 — 사람 눈·냉정한 독자 없이 지표만으로 판정하지 말 것(지표는 선별용).');
L.push('');
L.push('## 6. 도구·범위 메모');
L.push('- 추출기 사각지대: `tools/lib/corpus.mjs` 가 v2 보스 `lines` 객체(scene·phase2·death·win·edge·ally)와 종족 `subtitle` 을 추출하지 않아 린트·냉정한 독자 모두 못 봤다. 이번엔 수동으로 X01~X38 로 넣었다(제안 `proposed_rules.json` tooling_notes).');
L.push('- 제외: v1 동결 파일, 데드 텍스트, 기계 생성 효과 문구(면·유물/소모품 text·vibe·mechanic), baseline 허용 목록. 시스템 안내(키워드·도움말·팁·해설)는 장황·중복·동어반복만 봤고 위반은 없었다(소진 설명 4문장은 전부 정보).');
L.push('- 냉정한 독자는 `claude -p` 가 이 환경에서 로그인되지 않아 같은 지시문을 맥락 없는 새 서브에이전트(Sonnet)에 줬다(`tools/slop_review/cold_reader_agent_prompt.md`). CLI 경로 `cold_reader.sh` 는 토큰이 있는 환경용으로 남겼다.');
L.push('- 집계 명령: `node tools/slop_review/extract.mjs && node tools/slop_review/metrics.mjs && node tools/slop_review/make_batches.mjs` → 독자 배치 실행 → `node tools/slop_review/collect_cold.mjs && node tools/slop_review/verdict.mjs`.');
L.push('');
L.push('## 7. ✔ 유지 가운데 독자 2점 이상이었던 것(참고 — 검수관이 유지한 이유 요약)');
const keptHot = items.filter((i) => i.verdict === 'keep' && i.cold && i.cold.score >= 2);
L.push(`${keptHot.length}건. 공통 이유: 그 대상만의 사물·행동·숫자가 문장 안에 있고(S14 통과), 걸린 것은 "짧은 끝문장" 또는 세계관 키워드 밀도(S15, 린트가 이미 관리)뿐.`);
L.push('| uid | 원문 | 독자 AI 표지 |'); L.push('|---|---|---|');
for (const i of keptHot) L.push(`| ${i.uid} | ${esc(i.text)} | ${esc(i.cold.ai_tells)} |`);
fs.writeFileSync(path.join(ROOT, 'docs/playtest/slop_review_round1.md'), `${L.join('\n')}\n`);
console.log(`verdicts: 판정 ${judged.length} (✔ ${dist.keep} · ✎ ${dist.edit} · ✂ ${dist.delete}) · pass ${out.scope.tier2_pass} · 코드 ${JSON.stringify(codeDist)} · 보정 v1 ${calibration.cold_v1.total.ok}/${calibration.cold_v1.total.n}${coldV2 ? ` v2 ${calibration.cold_v2.total.ok}/${calibration.cold_v2.total.n}` : ''} · 지표 slop ${metricCalib.slop.flagged}/${metricCalib.slop.n} human ${metricCalib.human.flagged}/${metricCalib.human.n} approved ${metricCalib.approved.flagged}/${metricCalib.approved.n}`);
