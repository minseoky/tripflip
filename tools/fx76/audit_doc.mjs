// FX76: docs/JACKPOT_AUDIT.md 생성 — 해설(이 파일의 템플릿) + 전수 표(out/fx76/audit_before.json·audit.json + decisions.mjs).
// 순서: node tools/fx76/apply_edits.mjs → node tools/fx76/jackpot_audit.mjs --strip --json out/fx76/audit_before.json
//       → node tools/fx76/jackpot_audit.mjs → node tools/fx76/audit_doc.mjs
import fs from 'node:fs';
import { readFileSync } from 'node:fs';
import * as V from '../../src/shared/v2/index.js';
import { loadRawV2 } from '../../test/helpers/c1_v2.js';
import { DECISIONS } from './decisions.mjs';
import { WEIGHTS } from './jackpot_sim.mjs';

const before = JSON.parse(fs.readFileSync('out/fx76/audit_before.json', 'utf8'));
const after = new Map(JSON.parse(fs.readFileSync('out/fx76/audit.json', 'utf8')).map((r) => [r.id, r]));
const raw = loadRawV2();
raw.tuning = JSON.parse(readFileSync(new URL('../../data/v2/tuning.json', import.meta.url), 'utf8'));
const C = V.createContent(raw);
const coinOf = new Map(raw.coins.coins.map((c) => [c.id, c]));

const CLS = { ok: '① 정상', conflict: '② 상충', loss: '③ 손해', dup: '④ 중복', na: '해당 없음', error: '오류' };
const count = (rows, k) => rows.filter((r) => r.cls === k).length;
const aft = [...after.values()];
const changed = Object.keys(DECISIONS);
const byRule = {};
for (const id of changed) { const r = DECISIONS[id].edit.rule; byRule[r] = (byRule[r] ?? 0) + 1; }
const upTag = (u) => (u && (u.H || u.T) ? ` 강화${u.H ? '앞' : ''}${u.T ? '뒤' : ''}` : '');
const esc = (s) => String(s).replaceAll('|', '\\|');

const rows = before.map((b) => {
  const a = after.get(b.id);
  const c = coinOf.get(b.id);
  const d = DECISIONS[b.id];
  const line = C.coinView({ id: b.id, up: { H: 0, T: 0 } }).jackpotText;
  const w = b.worst;
  const worst = w ? `${w.key}${upTag(w.up)}: 앞 ${w.H} · 뒤 ${w.T} · 잭팟 ${w.J} (${w.gap >= 0 ? '+' : ''}${w.gap})` : '—';
  const fix = d ? `${d.edit.rule} — ${d.why}` : '';
  const aw = a?.worst ? `${a.worst.gap >= 0 ? '+' : ''}${a.worst.gap}` : '—';
  const flags = (b.flags ?? []).filter((f) => !f.startsWith('cost:')).map((f) => f.replace('conflict:', '')).join(',');
  return `| ${b.id} | ${b.name} | ${(c.strat ?? []).join('·')} | ${CLS[b.cls]}${flags ? ` (${flags})` : ''} | ${esc(worst)} | ${esc(fix)} | ${CLS[a?.cls ?? 'na']} ${aw} | ${esc(line ? `★ 잭팟: ${line}` : '')} |`;
});

const md = `# 잭팟 전수 점검 (FX76, 2026-12-31)

주인님 보고: *"두 얼굴 동전 잭팟이 두 효과 모두 발동이면 안 될 거 같은데? 그 이전 코인이 잭팟이었으면 뒤집어져서 앞면이 돼서 손해더라고. … 다른 코인들도 전수검사해서 적절한 방향으로 잭팟 효과 조정해줘. 특히 '잭팟' 태그 있는 애들은 잭팟이 손해이면 안 되지."*

**결론**: 잭팟이 날 수 있는 코인 ${before.length}종(jackpot > 0) 중 조정 전 **정상 ${count(before, 'ok')} · 상충 ${count(before, 'conflict')} · 손해 ${count(before, 'loss')} · 중복 ${count(before, 'dup')} · 해당 없음 ${count(before, 'na')}**(고정형 저주 — 면을 던지지 않음). **${changed.length}종의 잭팟 효과를 데이터(\`jackpotEdit\`)로 명시**해 조정 후 **정상 ${count(aft, 'ok')} · 해당 없음 ${count(aft, 'na')}**(손해·상충 0). 잭팟 확률·앞뒤 수치는 그대로(FX67 잭팟 없음 3종 유지). 엔진 변경: 선택적 데이터 필드 \`jackpotEdit\` 해석과 뒤집기 효과의 \`onlyFace\`(뒷면인 코인만) — 기본 규칙(앞면+뒷면)은 그대로이고 필드가 없는 코인은 예전과 같다. "잭팟 코인은 뒤집히지 않는다" 엔진 가드는 채택하지 않았다(§3.3).

## 1. 실제 해소 경로(코드 기준)
| 단계 | 코드 | 잭팟(J)일 때 |
|---|---|---|
| 면 결정 | \`toss.js rollFace\` · \`battle.js tossChances\` | \`pJ = jackpotChance\`(코인 jackpot 0 이면 항상 0, FX67), r1 < pJ 면 J(난수 1개) |
| 열기 | \`battle.js actToss\` | 면 열기 0(\`heatAdded 0\`) |
| 판에 놓기 | \`actToss\` | 판 끝에 \`{face:'J'}\` — 판 코인은 id·강화·면만 저장, 효과는 매번 데이터에서 읽는다 |
| 즉시 효과 | \`runCoinInstant → faceLists\` | **앞면 즉시 → 뒷면 즉시**(FX76: \`coinView.jackpotFace.instant\` — \`jackpotEdit\` 가 있으면 편집된 목록). 효과 문맥의 \`face\` 변수는 3(잭팟) |
| 트리거 | \`runTossRest\` | tossed → streak(J 는 연속 와일드) → jackpot → 적 playerJackpot. **터짐 판정 없음** |
| 정산 | \`settleTable → faceLists\` | **앞면 정산 → 뒷면 정산**(같은 \`jackpotFace.payout\`). 정산 보너스(\`payoutBonus\`)는 첫 피해·방어·회복 한 번, 앞면/뒷면 전용 보너스(\`headsPayoutBonus\`·\`tailsBonus\`)는 J 에 없음 |
| 대상 \`prev\`·\`last\` | \`coinTargets\` | 효과가 돌 때 판에서 이 코인 자리의 바로 앞(\`prev\`)·자기(\`last\`). 복제본은 판 끝에 붙으므로 같은 잭팟 안에서 복제 뒤에도 \`prev\` 는 그대로 원래 직전 코인 |
| 뒤집기 \`flip\` | \`opFlip → flipCoin\` | H↔T, **J → H**(뒷면 몫·와일드를 잃음), 새 면의 즉시 효과 발동, 열기 재계산 없음. 직전 코인이 잭팟이면 잭팟 → 앞면 = 손해. FX76 \`onlyFace:'T'\` 면 뒷면 코인만(아니면 \`fizzle face\`) |
| 복제 \`clone\` | \`opClone\` | 대상의 **지금 면** 그대로(잭팟 복제 = 잭팟) temp 코인, \`heatAdded 0\`. 같은 잭팟에서 뒤에 오는 뒤집기는 원본만 바꾼다 |
| 고르기 뒤집기 \`choose\` | \`selectCoins\` · \`legalActions\` | 선택 대기 — **건너뛸 수 있다**(\`choose skip\`), 그래서 강제 손해가 아니다 |
| 조건·셈 | \`dsl.js battleVar\` · \`matchPattern\` | \`streakAt\` 은 J 와일드. 패턴(\`TT\`·\`HT\`…)은 J 를 글자 그대로 보아 맞지 않는다. 앞면 수·뒷면 수는 J 를 세지 않는다(그래서 자기 면을 세는 코인은 잭팟에서 1장이 빠진다 → R4) |

## 2. 점검 방법
- 도구: \`tools/fx76/jackpot_sim.mjs\`(엔진 \`dispatch\` 를 그대로 돌림) · \`jackpot_audit.mjs\`(분류, \`--strip\` = 조정 전 데이터) · \`classify.mjs\` · \`audit_doc.mjs\`(이 문서). 속성 테스트 \`test/shared/v2/fx76_jackpot_audit.test.js\` 가 같은 시뮬레이터를 쓴다.
- **효과만 비교**: 잭팟의 규칙상 특성(열기 0·판정 없음)은 빼고 본다 — 열기 배수 고정(×1.0)·터짐 0·코인 면 🔥 0. 적 2명(체력 9999)·플레이어 체력 40/70.
- **상황 28가지**: 직전 코인 {없음(자기 위치 첫째), 네온 잽, 껍질 방패} × 직전 면 {잭팟, 앞면, 뒷면} × 시작 열기 {0, 6} × 손 저주 {없음, 녹슨 자물쇠 2장}. 강화가 있는 코인은 강화 {없음, 앞만, 뒤만, 양면} 4조합 모두. 토스형 저주는 그 코인만 '손에 남으면' 시점으로 바꿔 직접 던진다(면 효과 같음).
- 고르기 선택은 모든 후보 + 건너뛰기를 펼쳐 **최선**(플레이어가 고른다). 창 = 토스 → 정산 → 첫 플레이어 턴 종료 전까지의 이벤트.
- **가치 가중치**(tools/bot 에 v2 면 가치 모델이 없어 단순 가중치): 피해 1 · 방어 1 · 회복 1 · 체력 손실 −1 · 최대 체력 ±${WEIGHTS.maxHp} · 뽑기 ${WEIGHTS.draw} · 칩 ${WEIGHTS.gold} · 열기 ±0(전략마다 다름, 상충은 따로 봄) · 저주 코인 추가 ${WEIGHTS.coinAddedCurse} · 손의 저주 소멸 +${WEIGHTS.vanishCurse} · 손의 보통 코인 소멸 ${WEIGHTS.vanishCoin} · 상태(내): 축복 +${WEIGHTS.player.blessed} · 징크스 ${WEIGHTS.player.jinx} · 힘 +${WEIGHTS.player.strength} · 가시 +${WEIGHTS.player.spikes} · 불씨 ${WEIGHTS.player.ember} · 약화 ${WEIGHTS.player.weak} · 취약 ${WEIGHTS.player.vulnerable} · 상태(적): 취약 +${WEIGHTS.enemy.vulnerable} · 약화 +${WEIGHTS.enemy.weak} · 용해 +${WEIGHTS.enemy.melt}/겹 · 적 회복 −1.
- **분류**: ③ 손해 = 어떤 상황·강화에서든 잭팟 가치 < max(앞면, 뒷면). ② 상충 = 손해는 아니지만 잭팟 안에서 효과끼리 깎음 — 다른 코인을 잭팟/앞면에서 뒤집음(엔진 이벤트로 판정, 고른 뒤집기 제외)·최상위 열기 올림↔식히기·축복↔징크스. ④ 중복 = 같은 뒤집기·제거 두 번이 의미 없음. ① 정상 = 그 밖.
- **잭팟 태그 12종 엄격 규칙**(테스트 강제): 모든 상황·강화에서 잭팟 ≥ max(앞, 뒤) **그리고** 잭팟 결과에 손해 성분 0 — 잭팟/앞면 코인 뒤집기·체력 손실·저주 추가·코인 소멸·자기 징크스/약화/취약/용해·적 회복이 없다.

## 3. 조정
### 3.1 원칙(주인님 "적절한 방향")
| 원칙 | 내용 | 코인 수 |
|---|---|---|
| R1 뒤집기 | 잭팟의 **직전 코인·이 코인 뒤집기는 뒷면인 코인만** 뒤집는다(\`flip:'tails'\`) — 잭팟·앞면 코인을 되돌리지 않고, 뒷면이면 원래처럼 앞면으로 살린다. '앞면 전부 뒤집기'(본그림자)는 뺀다. 고르기 뒤집기는 건너뛸 수 있어 그대로 | ${(byRule.R1 ?? 0) + (byRule['R1+R3'] ?? 0)}(R1+R3 ${byRule['R1+R3'] ?? 0} 포함) |
| R2 식히기 | 앞면의 열기 올림·열기 비례 피해와 부딪히는 **뒷면의 식히기를 뺀다** — 뒷면 즉시 효과(식히기)가 앞면 정산보다 먼저 돌아 열기 비례 피해를 깎던 문제(초신성: 앞면보다 42 나쁨). 잭팟은 원래 열기를 올리지 않으므로 터짐 위험은 늘지 않는다 | ${byRule.R2 ?? 0} |
| R3 대가 | **잭팟은 대가를 치르지 않는다** — 징크스·체력 −·자기 약화/취약·불씨(저주)·저주 추가·손 코인 소멸을 뺀다. 토스형 저주 14종은 잭팟 = 대가 없음(따라쟁이 곰팡이는 복제만 남음, 나머지 13종 '효과 없음') | ${(byRule.R3 ?? 0) + (byRule['R1+R3'] ?? 0)}(R1+R3 포함) |
| R4 셈 보정 | 자기 면을 세는 수치(뒷면 수)가 잭팟에서 1장 빠져 모자라면 잭팟 전용 피해를 더한다(그림자 나방 +피해 3) | ${byRule.R4 ?? 0} |
- 우선순위(브리프): (a) 잭팟 효과를 데이터로 명시 — **채택**: 코인 필드 \`jackpotEdit\` { \`omit\`(뺄 효과: 면·op·status·target), \`flip:'tails'\`, \`add\`(잭팟 전용 추가 효과), \`rule\`(원칙 ID) }. 면 단위로 해석되어 강화·면 교환·면 이식이 자동 반영된다(앞면 4·4 → 강화 6·6). (b)는 omit 으로, (c)는 add 로 표현. 결정 표 정본 \`tools/fx76/decisions.mjs\` → \`apply_edits.mjs\`(멱등, coins.json + coin_pool_spec.json·curse_spec.json 의 같은 코인).
- \`faces.J\` 대신 별도 필드로 한 이유: v2 면 키는 H/T 두 개로 고정돼 있고(로더 \`FACE_KEYS\`·\`v2_content_check\`·migrate 테스트가 "faces 는 H·T 정확히 둘"을 검사), 잭팟을 완전한 목록으로 적으면 강화 조합(앞만·뒤만·양면)마다 따로 적어야 해서 어긋나기 쉽다. 편집(빼기·바꾸기·더하기)은 강화된 면에도 그대로 적용된다.
- **변경 ${changed.length}종(> 40)인 이유**: 토스형 저주 14종이 같은 원칙(R3, 대가만 있는 면)으로 한꺼번에 들어갔고, 뒤집기 코인 ${(byRule.R1 ?? 0) + (byRule['R1+R3'] ?? 0)}종이 같은 원칙(R1)이다. 코인별 수치 손질은 R4 1종뿐이다.

### 3.2 두 얼굴 동전
- 조정 전: 잭팟 = 직전 코인 복제 → **직전 코인 뒤집기** → 피해 4·4. 직전 코인이 잭팟이면 복제본은 잭팟인데 원본은 앞면으로 떨어진다(잽 기준 잭팟 9 → 앞면 6). 가치로는 피해 +4 덕에 앞면보다 겨우 +1 이라 '상충'이었지만 태그 코인 엄격 규칙(잭팟/앞면 코인 뒤집기 금지) 위반.
- 조정 후: **잭팟 = 직전 코인 복제 · 직전 코인이 뒷면이면 뒤집기 · 피해 4 · 피해 4**(강화: 복제 2 · 피해 6·6). 직전이 잭팟/앞면 → 복제만, 뒷면 → 복제(뒷면) 뒤 원본을 앞면으로. 브리프 예시(뒤집기 빼기)보다 뒷면일 때 하나 더 얻는다.

### 3.3 엔진 가드("잭팟 코인은 뒤집히지 않는다") — 채택 안 함
- 필요성 검토: 이번 기준(코인 자신의 잭팟 ≥ 앞·뒷면)은 데이터 조정만으로 179/179 를 만족한다. 가드는 다른 코인의 **보통 면**(예: 두 얼굴 동전 뒷면·흔들 코인 앞면)이 직전 잭팟 코인을 앞면으로 만드는 경우까지 막지만, 그것은 그 면의 원래 설계(직전 코인 뒤집기 = 위험 있는 도박)와 겹치는 규칙 변경이고 고르기 뒤집기·연쇄(점멸 코인 자기 뒤집기로 뽑기 연쇄)의 동작도 바꾼다. → **결정 필요**로 남긴다(§5).

## 4. 표시 — ★ 잭팟 줄
- 잭팟이 앞면+뒷면 그대로가 아닌 코인(= \`jackpotEdit\` 가 효과를 바꾸는 코인 ${changed.length}종 + FX44 잭팟 분기 2종)은 **\`★ 잭팟: …\`**(금색 yellow_4, \`gfx/coins.js jackpotRowText\`)으로 실제로 일어나는 효과를 쓴다 — 툴팁(기본·상세)·코인 상세(E 칸)·상점 하단 패널·보상·도감·강화/합성 미리보기·손패 ★ 배지가 모두 같은 \`coinView.jackpotText\` 를 읽는다. 그대로인 코인은 기존 안내(\`잭팟: 앞·뒤 효과가 둘 다 나와요 (열기 없음)\`) 유지.
- 문구는 엔진이 실행하는 목록에서 자동 생성(\`migrate.js jackpotSegs\`) — 사람이 따로 쓰지 않아 엔진과 어긋나지 않는다. 바로 이웃한 같은 효과(뽑기·식히기·열기 +·같은 상태)는 합쳐 쓴다(실행 결과가 같다, 피해·방어는 타수·내림이 달라 합치지 않음). 뒤집기 \`onlyFace\` 는 "직전 코인이 뒷면이면 뒤집기", 남는 효과가 없으면 "효과 없음". 길면 효과 사이(' · ')에서 줄을 바꾼다(\`wrapDots\`).
- 키워드 \`잭팟\` 설명은 이미 "코인에 잭팟 줄이 있으면 그 줄이 전부예요" 라 바꾸지 않음. 새 개념·새 힌트 없음(HINT_BITS 변화 없음), 면 문구(text)·\`text_resolved.json\` 변화 없음.

## 5. 결정 필요 · 남은 문제
- **엔진 가드**(§3.3): 다른 코인의 보통 면이 직전 잭팟 코인을 앞면으로 되돌리는 경우(두 얼굴 동전 뒷면·흔들 코인·미리보기 눈알·종이학·메아리 종·전류 코인·과부하·그림자 거울·그림자 인형·돌림노래 앞/뒷면 등)는 이번 범위(자기 잭팟) 밖이라 그대로다. 막으려면 규칙 "잭팟이 난 코인은 뒤집히지 않아요"(직전·이 코인 대상) 하나면 된다.
- **뒷면 전략의 징크스**: 눌 코인(역행 코인·검은 고양이·쉿·자정·그림자 외상·그림자 인형)의 징크스는 일반 가치로는 대가지만 뒷면 덱에선 뒷면을 부르는 이득이기도 하다. 가중치(징크스 −2)를 따라 잭팟에서 뺐다(R3).
- 밸런스 시뮬은 돌리지 않음(주인님 지시). 잭팟은 기본 2%(코인별 최대 50%)라 영향은 작다.

## 6. 전수 표(${before.length}종)
최악 상황 = 조정 전, 잭팟 − max(앞, 뒤) 가 가장 작은 상황(가치 단위, 상황 표기: 직전 코인 첫/잽/껍질 + 면, 열기, 손 저주). 조정 후 = 같은 기준의 최악 차이.

| ID | 이름 | 전략 | 분류(조정 전) | 최악 상황(조정 전) | 조치 | 조정 후 | 잭팟 줄 |
|---|---|---|---|---|---|---|---|
${rows.join('\n')}
`;
fs.writeFileSync('docs/JACKPOT_AUDIT.md', md);
console.log('docs/JACKPOT_AUDIT.md', rows.length, '행');
