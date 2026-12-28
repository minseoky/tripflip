// TXT1c: 적용 뒤 남은 error 를 사유별로 data/slop_baseline.json 에 기록한다(임의 허용 금지 — 사유 분류표가 아래에 전부 있다).
//   node tools/slop_lint.mjs --summary >/dev/null && node tools/txt1c_baseline.mjs [--write]
import fs from 'fs';
const WRITE = process.argv.includes('--write');
const lint = JSON.parse(fs.readFileSync('out/slop_lint.json', 'utf8'));
const errors = lint.violations.filter((v) => v.severity === 'error' && !v.corpus);
const V1 = 'v1 동결: v1 규칙 전용 분기(isV2Summary·v1 코인·v1 상태 설명). v2 화면에는 나오지 않고 v1 은 수정 금지(TXT1c 결정 ⑧)';
const RULES = [
  [(v) => /^src\/client\/(meta\/model|keywords\/status_tip|tags|scenes\/stats|scenes\/coindetail|runscreens\/model|explain\/concepts)\.js$/.test(v.src), V1],
  [(v) => v.src === 'src/client/battle/v2/fx.js', '조건 충족 배너: 대박!은 emphasis.isBigCashout(배수 ≥ ×2.2·정예·보스·2마리↑·잭팟)을 만족한 정산에만 뜨는 진짜 성과 배너(TXT1b4·FX25)'],
  [(v) => v.src === 'src/client/battle/v2/tips.js', '치환 코드: v1 헬퍼가 만든 문장의 옛 용어를 v2 용어(터짐)로 바꾸는 replace 인자이지 화면 문구가 아니다'],
  [(v) => v.src === 'src/client/scenes/credits.js', '고유 표기: 폰트 라이선스 고지 원문(SIL OFL 표기 의무) — 줄이면 고지가 깨진다'],
  [(v) => v.src === 'src/client/tutorial/v2/scenario.js', '오탐: 튜토리얼 허수아비 적의 대사(NPC quote) — 린트가 tutorial 폴더의 모든 문자열을 시스템 문구로 태그한다'],
];
const allow = []; const unknown = [];
for (const v of errors) {
  const r = RULES.find(([f]) => f(v));
  if (!r) { unknown.push(v); continue; }
  allow.push({ rule: v.rule, src: v.src, text: v.text, reason: r[1] });
}
console.log('error', errors.length, '→ baseline', allow.length, '| 분류 안 된 error', unknown.length);
for (const v of unknown) console.log('  ?', v.rule, v.src, v.line ?? v.key, (v.text || '').slice(0, 60));
if (WRITE && !unknown.length) {
  fs.writeFileSync('data/slop_baseline.json', JSON.stringify({ _doc: 'slop_lint 허용(baseline) 목록. 항목은 사유(reason) 필수. TXT1c 완료 후에는 사유 분류표(docs/TEXT_DIET.md §적용 결과)에 있는 항목만 남긴다. 형식·정책: docs/SLOP_RULES.md §9', allow }, null, 1) + '\n');
  console.log('written');
}
