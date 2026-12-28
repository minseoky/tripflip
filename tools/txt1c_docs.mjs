// TXT1c: docs/TEXT_DIET.md 에 §11 적용 결과 + 샤드 문서 부록(A~D)을 쓴다(마커 사이만 교체 — 멱등).
//   node tools/slop_lint.mjs --baseline data/slop_baseline.json  (out/slop_lint.json 갱신) → node tools/txt1c_docs.mjs
import fs from 'fs';
import { execSync } from 'child_process';

const DOC = 'docs/TEXT_DIET.md';
const rd = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const counts = rd('out/txt1c/counts.json');
const before = rd('out/txt1c/lint_before.json');
const after = rd('out/slop_lint.json');
const base = rd('data/slop_baseline.json');
const apply = rd('out/txt1c/apply_data.json');
const code = rd('out/txt1c/apply_code.json');
const verify = fs.existsSync('out/txt1c/verify.md') ? fs.readFileSync('out/txt1c/verify.md', 'utf8') : '(검증 결과는 최종 보고 참조)';

const byRule = (lint) => {
  const m = {};
  for (const v of lint.violations) { if (v.corpus) continue; m[v.rule] ??= { error: 0, warn: 0, info: 0 }; m[v.rule][v.severity]++; }
  return m;
};
const names = Object.fromEntries(rd('data/slop_rules.json').rules.map((r) => [r.id, r.name]));
const B = byRule(before); const A = byRule(after);
const rulesAll = [...new Set([...Object.keys(B), ...Object.keys(A)])].sort();
let lintTable = '| 규칙 | 이름 | 적용 전 error | 적용 전 warn | 적용 후 error(baseline 전) | 적용 후 warn |\n|---|---|---|---|---|---|\n';
const tot = { be: 0, bw: 0, ae: 0, aw: 0 };
for (const r of rulesAll) {
  const b = B[r] || { error: 0, warn: 0 }; const a = A[r] || { error: 0, warn: 0 };
  tot.be += b.error; tot.bw += b.warn; tot.ae += a.error; tot.aw += a.warn;
  lintTable += `| ${r} | ${names[r] || ''} | ${b.error} | ${b.warn} | ${a.error} | ${a.warn} |\n`;
}
lintTable += `| **합계** | | **${tot.be}** | **${tot.bw}** | **${tot.ae}** | **${tot.aw}** |\n`;

const fmt = (n) => n.toLocaleString('en-US');
let cnt = '| 풀 | 문구 수 전→후 | 문장 전→후 | 글자 전→후 | 문구 삭제율 |\n|---|---|---|---|---|\n';
for (const r of counts.rows) {
  const sp = r.before.sentences ? Math.round((1 - r.after.sentences / r.before.sentences) * 100) : 0;
  cnt += `| ${r.pool} | ${r.before.strings}→${r.after.strings} | ${r.before.sentences}→${r.after.sentences} (−${sp}%) | ${fmt(r.before.chars)}→${fmt(r.after.chars)} | ${r.before.strings ? Math.round((1 - r.after.strings / r.before.strings) * 100) : 0}% |\n`;
}
const T = counts.tot;
cnt += `| **합계(${counts.rows.length}풀)** | **${T.b.strings}→${T.a.strings}** | **${T.b.sentences}→${T.a.sentences} (−${Math.round((1 - T.a.sentences / T.b.sentences) * 100)}%)** | ${fmt(T.b.chars)}→${fmt(T.a.chars)} (−${Math.round((1 - T.a.chars / T.b.chars) * 100)}%) | **${Math.round((1 - T.a.strings / T.b.strings) * 100)}%** |\n`;

const groups = {};
for (const a of base.allow) { const k = a.reason.split(':')[0]; (groups[k] ??= []).push(a); }
let bl = '';
for (const [k, list] of Object.entries(groups)) {
  bl += `- **${k}** — ${list.length}건. 사유: ${list[0].reason.replace(/^[^:]*:\s*/, '')}\n`;
  const bySrc = {};
  for (const a of list) bySrc[a.src] = (bySrc[a.src] || 0) + 1;
  bl += `  - 파일: ${Object.entries(bySrc).map(([s, n]) => `\`${s}\` ${n}`).join(' · ')}\n`;
}

const listOf = (arr, f) => arr.map(f).join('\n');
const S = `
<!-- TXT1c:BEGIN -->
## 11. 적용 결과 (TXT1c, 2026-12-28)

\`tools/text_diet_apply.mjs\`(멱등·\`--dry-run\`·\`--report <json>\`·\`--only data|code\`)가 \`data/text_diet.json\`(TXT1a)과 \`data/text_diet_new_TXT1b{1..4}_*.json\` 4샤드를 키 단위로 병합(같은 키는 샤드가 TXT1a 를 덮음, 샤드 간 충돌 **${apply.conflicts.length}건**)해 \`before\` 가 현재 값과 **정확히 같을 때만** \`after\` 로 바꾼다. 배열 항목은 인덱스가 밀려도 값으로 다시 찾고, 삭제는 모아서 한 번에 지운다(인덱스 밀림 없음). 데이터 파일은 \`JSON.stringify(_, null, 2)\` 와 바이트 단위로 왕복하는 것을 확인했다(불필요한 diff 없음).

### 11.1 적용 건수

| 구분 | 건수 |
|---|---|
| 데이터 키 적용 | ${apply.applied.length} |
| 데이터 \`before\` 불일치(미적용) | **${apply.mismatch.length}** (다른 에이전트가 그새 바꾼 값 없음 — 강제 덮어쓰기 0) |
| 데이터 키 수동 처리 | ${apply.manual.length} |
| 코드 문구 키 자동 치환(리터럴, 1곳 일치) | ${code.applied.length} |
| 코드 문구 키 수동 처리(아래 §11.2) | ${code.mismatch.length + code.manual.length} |
| v1 동결 파일(\`data/bosses.json\`) 키 — 건드리지 않음 | ${apply.frozen.length} |
| keep(원문 보존) | ${apply.keep} |

### 11.2 자동 치환이 못 한 건과 처리(전부 수동 반영)

\`before\` 문자열이 코드에 리터럴로 없거나 한 곳으로 특정되지 않는 건 — 구조 의존이라 사람이 읽고 고쳤다.

| 키 | 처리 |
|---|---|
| \`explain/concepts.js#L91-95 RUN.*\` 5장 | \`RUN = []\`(결정 ⑨ 포함 — 이벤트 카드까지 삭제). \`RUN_KEYS\`·\`COACH_KEYS\`·\`AUTO_COACH_KEYS\` 가 비어 \`startCoach\` 는 null |
| \`concepts.js#L113/L115 titleOf·sentencesOf\` | v2 카드(\`c.v2\`)만 접두 없는 해요체 2~3문장·제목=개념 이름. v1 카드는 기존 계약 그대로(v1 동결) |
| \`concepts_v2.js#L7/L9/L10/L11\` | rule·tip 로 나눠 해요체로(결정 ①). 반말 계약 테스트는 해요체 계약으로 바꿈(c1_ui 주석에 이유) |
| \`scenes/event.js#L252\` | \`앞면 — 성공\` / \`뒷면 — 실패\`(느낌표·말줄임 삭제) |
| \`pending.js#L7/L8\` | 코인 부제 = \`건너뛰면 별빛 조각 +n\`(n = SKIP_GOLD + 유물 보너스, 건너뛸 수 있을 때만), 유물 부제 삭제 |
| \`tosscinema.js#L125\` safe 큐 | v1 과 공유하는 타임라인이라 파일은 두고, **v2 \`DirectorV2.cue\` 가 \`text:safe\`·\`sfx:sfx_safe\` 큐를 무시**(doBustCheck 가 조건·단계로 한 번만 그림 — 이중 렌더·이중 효과음 제거, 테스트 \`txt1c_banner.test.js\`) |
| \`boot.js#L14/L16\` | 로딩 문구 2줄 삭제(L15 는 자동 치환) |
| \`shop.js#L275\` · \`card.js#L153\` | \`물건을 한 번 누르면 설명, 두 번 누르면 사요.\` · 버튼 \`확인\` |
| \`battle/tips.js#L177\`(v1 파일이나 v2 가 기본으로 씀) | 층 툴팁 본문 줄 삭제 |
| \`runmap.js#L216\` | \`HP\` → \`체력\` 3곳(폭 계산 포함) |
| \`tutorial/v2/scenario.js#L43\` | 허수아비 flavor 삭제(quote 는 NPC 대사라 유지) |
| \`gfx/coinfaces.js\` 기호 해설 | \`해 = 앞면, 달 = 뒷면\`(\`gfx/coins.js#L233 heat legend\` 는 FX26 이 이미 같은 문구로 바꿔 둠) |
| \`model.js#L254 modifier fallback\` | spec 의 \`after\` 가 **설계 메모**("MOD_TEXT 에 v2 키 추가: …")여서 그대로 넣으면 문법 오류 → 실제로 \`headsBonus·safeHeat·multBonus(1/100 단위)\` 칩을 구현하고 폴백은 \`능력이 바뀌었어요\` 유지 |
| \`shop.js#L23\`·\`hud.js#L68\` | spec \`after\` 에 \`\${REMOVE_STEP}\` 등 **일반 문자열 안의 템플릿 자리표시자** → 상수값(20·35·90)·\`5 + skipGoldBonus\` 로 풀어 씀 |
| \`data/bosses.json\`(v1) 2키(\`the_house.lines.edge\`·\`moon_moth.lines.scene\`) | v1 동결이라 적용 안 함. 대신 **읽는 쪽**을 v2 로: \`story.bossesOf(ctx)\` → \`DirectorV2.bossSay\`·\`session.js\` 보스 입장·결과 사망 카드(v2 요약일 때) (결정 ④) |
| \`curse_spec.json\`·\`job_spec.json\` 와일드카드 키(\`faces.*.text\`·\`classes.*\`·\`curses[14..17]\` …) | 키로 못 푸는 묶음 → \`tools/txt1c_sync_specs.mjs\` 가 spec 의 코인·유물·이벤트·직업군 문구를 실제 데이터에 맞춤(\`coin_pool_spec\`·\`curse_spec\`·\`job_spec\`; 테스트가 spec↔데이터를 deepEqual 로 비교하고 \`d3/d4_apply_*\` 가 spec 에서 재생성하므로 필수) |

### 11.3 별도 결정 반영

- 결정 ① 해설 카드 해요체 — §11.2. ② 피드백 임계 — \`emphasis.js\`(FX25)가 이미 정본: \`safeBanner\`(15% 미만 무표시·25%↑ 큼)·\`isBigCashout\`(열기 7↑·정예·보스·2마리↑·잭팟)·\`streakShowsText\`(×3부터)를 \`director.js\`·\`fx.js\` 가 호출 중임을 확인했고 이번에 **안전 배너 이중 렌더**만 제거. ③ 미사용 flavor 배열 8개(\`reward.gold/skip/relic/item\`·\`badTrip\`·\`edge\`·\`victory\`·\`defeat\`) 삭제(읽는 코드 0 확인). ④ 보스 대사 읽는 쪽 v2 전환. ⑤ 상점 서비스 — 코드 기능 기준(VOICE §10 문구를 맞춤, \`merge\`·\`reforge\` 대사 보존). ⑥ 코인 풀 추가 삭제는 TXT1b2 안으로 적용(코인 flavor 186→94).
- 추가 결정 ① 규칙집 나쁜 예 4건 교체(샤드 반영) · ② 유물 \`text\` 평서 \`-다\` → 해요체 **33**문장 기계 변환(\`tools/txt1c_relic_haeyo.mjs\`, 숫자·키워드 불변 — \`v2_text_check\` 불일치 0, 테스트 \`text_policy\` 가 평서 \`-다\` 재발을 막음) · ③ 금박 액자: \`rarityDelta\` 는 가중 \`{common:-10, rare:+10}\` 이 \`RARITY_WEIGHTS\`(합 100)에 더해지는 값이라 **\`%p\`** 로 표기 · ④ 종족 pitch·desc·직업 line 해요체 통일(샤드) · ⑤ 후일담 \`lines[1..]\` 삭제 · ⑥ 보스 lore 하우스·달 2회 warn 허용(아래) · ⑦ \`-세요\` → \`-해요\` · ⑧ v1 분기 baseline · ⑨ 이벤트 코치 카드 삭제.

- 추가 결정(17:20, TXT1b1 결정 필요 5건): ① 모래 점쟁이 「운을 미리 당겨 쓴다」 — **데이터 \`nextCombat n\` 1→2**, 라벨 \`축복 2\`·결과문 \`앞면이 두 개\`(샤드가 1 에 맞춰 고쳐 둔 문구를 되돌림; \`manual_resolved\`·마이그레이션에 이 선택지 항목 없음 확인) ② 플리퍼 「코인 한 장을 건다」 — 라벨 \`(코인 제거 1, 50%: 희귀 코인 1택)\`(실제 동작: 성공해도 코인 제거)이 spec 으로 적용됨 ③ \`(변화 없음)\` 라벨 17개 적용 ④ 결과 칩 명사형 통일·\`MOD_TEXT\` 보강: \`보스 정체 확인\`·\`마지막 정예 생략\`·\`기록됨\`·\`전투 시작\`·\`앞면↔뒷면 교환\`·\`시장 열림\`·\`하나만 구입\`·\`능력 변화\`·\`변화 없음\`, 새 칩 \`앞면 확률 ±n%\`·\`터질 확률 열기 n칸 낮아짐/높아짐\`·\`정산 배수 ±0.n\`(\`event_summary.test\` 가 고정) ⑤ 자판기 \`text[2]\` 삭제 적용.

### 11.4 문구 수 전/후(\`tools/txt1c_count.mjs\`, 전 = TXT1c 시작 커밋 f34ace7)

${cnt}
플레이버 핵심 풀(상점·휴식·보상·로어·유물·코인·적·보스·소모품)의 문구 수 삭제율은 위 표, 문장 수 기준 **−${Math.round((1 - T.a.sentences / T.b.sentences) * 100)}%**. 린트 말뭉치 기준 플레이버 행은 645→${after.stats.flavor_rows}(${Math.round(after.stats.flavor_rows / 645 * 100)}%), 문장 1635→${after.stats.flavor_sentences}(${Math.round(after.stats.flavor_sentences / 1635 * 100)}%) — \`text_policy\` 가 60% 이하를 고정한다.

### 11.5 슬롭 린트 전/후(규칙별 건수, baseline 적용 전 원시 값)

${lintTable}
\`node tools/slop_lint.mjs --baseline data/slop_baseline.json --fail-on error\` → **error 0**(baseline ${base.allow.length}건 허용, warn ${after.counts.warn}·info ${after.counts.info}). 이벤트 서술 구조 3연속(S21) 0, 이벤트 묘사 시작 비율 ${after.stats.event_desc_opener_ratio}(전 1.0), 3문장 정형 비율 ${after.stats.three_sentence_share}(전 0.456), 시스템 40자 초과 문장 ${after.stats.system_sentences_over40}(전 50), 감탄 부호 문자열 ${after.stats.exclamation_strings}(전 48).

### 11.6 baseline ${base.allow.length}건(남은 error — 사유 분류표, 임의 허용 아님)

\`data/slop_baseline.json\` 의 항목은 아래 분류 사유 중 하나로만 허용되고 \`text_policy\` 가 분류·개수(≤30)·해소 여부(stale)를 검사한다.

${bl}
남는 **warn ${after.counts.warn}건**은 규칙집이 정한 항목당 상한 안의 것이다: S15(세계관 키워드 2회 — 하우스·확률·달은 세계관 뼈대라 보스 lore·딜러 대사에 불가피, 추가 결정 ⑥), S18(끝문장 형태 3연속 — 짧은 대사 묶음), S24(35자 초과 1문장 — 항목당 1문장 허용), S09/S19(구조 우연 일치), S04(시간·교훈 약한 일치), S13(조건 충족 배너). 위치는 \`node tools/txt1c_warns.mjs\`.

### 11.7 린트 도구·테스트 변경(근거)

- \`tools/lib/corpus.mjs\`: 중첩 템플릿 \`\${a ? \\\`−\${b}\\\` : c}\` 를 자리표시자 하나로 세도록(괄호 깊이) — 템플릿 코드 길이를 문장 길이로 잘못 재던 S24 오탐 2건 해소.
- \`tools/lib/slop_engine.mjs\`: S23 화이트리스트에 \`서로 바뀌\`(깨진 거울: 수치가 없는 것이 맞는 효과, TXT1b2 제안).
- \`test/shared/v2/text_policy.test.js\`: 비율 하한(≤60%)·이벤트 구조 3연속 0·시스템 반말/합쇼체 혼재 0·금지 패턴 회귀 고정·baseline 사유 분류·빈 플레이버 필드 금지·유물 평서 \`-다\` 금지.
- 계약 변경(이유는 각 테스트 주석): \`explain.test\`·\`c1_ui\`(v2 카드 해요체·접두 없음·RUN 5장 삭제)·\`tutorial_spotlight\`·\`fx26\`(코치 카드 0장)·\`story.test\`(사망 문구 풀 축소)·\`strat.test\`(HELP_LINE)·\`merge_preview\`(잭팟)·\`fx18\`(초과 코인 문구)·\`coin_pool\`·\`job_weights\`(flavor·feel 선택 필드)·\`slop_lint.test\`·\`glossary.test\`(spec 파일은 도구 데이터).

### 11.8 UI(빈 플레이버)

\`flavor\` 가 없는 코인·유물·적·종족·이벤트를 화면이 자연스럽게 처리한다. 코인 상세: 태그·전략 줄이 플레이버 자리(10px)를 이어받아 내려앉음 · 도감 적 로어 쪽: 있는 문단(로어·인용·쓰러질 때)만 위에서부터 쌓고 \`기록이 없어요.\` 는 아무것도 없을 때만 · 이벤트 결과: 결과문이 비면 \`…\` 폴백과 \`결과\` 머리글 없이 결과 칩 패널만 · 보상 부제 빈 문자열(코인 부제는 \`건너뛰면 별빛 조각 +n\`) · 유물 카드·상점 상세는 기존 \`if (flavor)\` 가드로 text 만. 캡처: \`out/txt1c/pc_*.png\`(\`tools/smoke_txt1c.py\`).

### 11.9 검증

${verify}
<!-- TXT1c:END -->
`;

let doc = fs.readFileSync(DOC, 'utf8');
const strip = (s, tag) => s.replace(new RegExp(`\\n?<!-- ${tag}:BEGIN -->[\\s\\S]*?<!-- ${tag}:END -->\\n?`), '\n');
doc = strip(doc, 'TXT1c');
doc = strip(doc, 'TXT1b-APPENDIX');

const shards = [['A', 'docs/text_diet_TXT1b1_events.md'], ['B', 'docs/text_diet_TXT1b2_coins_relics.md'], ['C', 'docs/text_diet_TXT1b3_world.md'], ['D', 'docs/text_diet_TXT1b4_code_strings.md']];
let app = '\n<!-- TXT1b-APPENDIX:BEGIN -->\n## 부록. TXT1b 샤드 요약(TXT1c 가 합침)\n\n판정 정본은 \`data/text_diet_new_TXT1b*.json\` 4개. 아래는 각 샤드의 요약 문서 원문이다(제목 단계만 내림).\n';
for (const [k, f] of shards) {
  const p = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
  const stub = /^# .*\n\n> TXT1c 가 docs\/TEXT_DIET\.md/.test(p);
  if (stub) { app += `\n_(부록 ${k}: 이미 합쳐짐 — 원문은 git 이력)_\n`; continue; }
  app += `\n### 부록 ${k}. ${p.split('\n')[0].replace(/^#\s*/, '')}\n\n${p.split('\n').slice(1).join('\n').replace(/^(#{2,5}) /gm, (m, h) => `${h}## `).trim()}\n`;
}
app += '<!-- TXT1b-APPENDIX:END -->\n';
const keep = fs.existsSync('out/txt1c/appendix.cache') ? fs.readFileSync('out/txt1c/appendix.cache', 'utf8') : null;
fs.mkdirSync('out/txt1c', { recursive: true });
if (!/이미 합쳐짐/.test(app)) fs.writeFileSync('out/txt1c/appendix.cache', app);
doc = doc.trimEnd() + '\n' + S + ((/이미 합쳐짐/.test(app) && keep) ? keep : app);
fs.writeFileSync(DOC, doc);
for (const [k, f] of shards) {
  const title = (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n')[0] : `# ${f}`);
  if (!/^# .*\n\n> TXT1c/.test(fs.readFileSync(f, 'utf8'))) fs.writeFileSync(f, `${title}\n\n> TXT1c 가 docs/TEXT_DIET.md 부록 ${k} 로 합쳤다. 판정 정본은 \`data/text_diet_new_TXT1b*.json\`.\n`);
}
console.log('docs 갱신', DOC);
