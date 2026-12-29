// FX51: RULES_V2·키워드 문구 갱신(일회성 패치)
import fs from 'node:fs';
function sub(p, a, b) {
  const t = fs.readFileSync(p, 'utf8');
  if (!t.includes(a)) throw new Error(`${p}: ${a}`);
  fs.writeFileSync(p, t.replace(a, b));
}
const p = 'docs/RULES_V2.md';
sub(p, "| `BUST_PCT[열기 0..10]` | 0, 2, 5, 10, 15, 25, 35, 45, 60, 75, 90 |\n| `MULT_PCT[열기 0..10]` | 100, 110, 120, 140, 160, 180, 200, 220, 240, 270, 300 |",
  "| `BUST_PCT[열기 0..10]` | 0, 2, 5, 10, 15, 25, 35, 45, 60, 75, 90 (`constants.js` 기본값 — **실제 게임은 `tuning.json` 이 덮어쓴 0, 2, 5, 10, 16, 26, 38, 52, 66, 82, 95**) |\n| `MULT_PCT[열기 0..10]` | 100, 110, 120, 140, 160, 180, 200, 220, 240, 270, 300 (기본값 — **실제 게임은 `tuning.json` 의 100, 110, 120, 140, 175, 210, 245, 270, 290, 310, 330**, 최대 ×3.3) |");
sub(p, "(**배수는 코인 payout 의 피해에만**, 방어 흡수 → `damageTaken` → 가시 반사). 방어: `n+보너스`, 약화면 ×3/4(배수 없음). 회복: `n+보너스`.",
  "(방어 흡수 → `damageTaken` → 가시 반사). 방어: `floor((n+보너스) × mult/100)` → 약화면 ×3/4 — **FX51(2026-12-29 주인님 결정): 플레이어 코인 payout 의 방어도 피해와 같은 `mult`(열기 배수+`multBonus`)·같은 버림을 받는다**(`blockGain(n, {mult, weak})` 하나가 실제 정산·`cashoutPreview`·예측이 쓰는 산식, 열기 0 은 ×1.0 이라 기존과 같다). 배수가 없는 방어: 적 행동의 방어(예고 포함), 소모품·유물이 주는 방어, `keepBlockPct` 보존. 약화 순서는 피해와 같다(배수 → 약화). 방어 4 이상 면의 열기 +1(`faceHeatRule.blockMin`)은 그대로다. 코인 면 글자(\"방어 6\")는 기준값, 정산 산식은 툴팁·정산 줄에 `면 방어 6 × 배수 1.4 = 방어 8`. 회복: `n+보너스`(배수 없음).");
sub('data/v2/keywords.json', '열기 10에서 ×3이 최대', '열기 10에서 ×3.3이 최대');
