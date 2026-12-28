// FX44 일회성: 문서에 FX44 절을 덧붙인다(멱등: 이미 있으면 건너뜀).
import fs from 'node:fs';
const add = (file, marker, text) => {
  const s = fs.readFileSync(file, 'utf8');
  if (s.includes(marker)) { console.log('이미', file); return; }
  fs.writeFileSync(file, `${s.replace(/\n*$/, '\n')}${text}`);
  console.log('추가', file);
};

add('docs/COIN_POOL_V2.md', '## FX44 —', `
## FX44 — 잭팟 줄: 앞 / 뒤 / 잭팟 세 줄 구조 (2026-12-29, 위 FX33 3항의 "\`뽑기 1 · 잭팟 ▶ …\`" 예를 대체)
1. 엔진은 그대로다: 잭팟(face \`J\`)이면 앞면 효과 + 뒷면 효과가 둘 다 나오고(즉시 → 정산 순서) 열기는 0 이다(\`battle.js faceLists\`). 뒷면 안의 \`if face==잭팟\` 분기는 이때 then 쪽이 된다.
2. **면 문구(앞/뒤)에는 잭팟 분기를 쓰지 않는다** — 분기는 빼고 일반(else) 결과만 적는다(\`faceText\` 가 \`resolveJackpot(list,false)\`). 그래서 운세 팽이 뒷면 = \`방어 4\`, 혜성 뒷면 = \`뽑기 1\`. \`잭팟 ▶\`·\`잭팟이면\` 는 면 text 에 남지 않는다(가드 테스트).
3. **잭팟 줄**은 \`jackpotLine(coin)\`(순수, \`migrate.js\`)이 만든다: H·T 효과를 엔진 순서(즉시 → 정산)로 합치고 잭팟 분기는 then 을 채택·else 를 버린다, 열기 없음, 반복·스케일 표기는 \`faceText\` 규칙 그대로. 사람이 따로 쓰지 않으므로 엔진과 어긋나지 않는다(\`test/shared/v2/jackpot_line.test.js\` 가 잭팟 면을 강제한 시뮬레이션과 대조). 화면은 \`★ \` 접두 + 금색(yellow_4) — FX33 조건/결과 팔레트(청록·연두·주황·금색 yellow_3 가산항)·열기 배지와 겹치지 않는다.
4. **구현 방식(선택 근거)**: 데이터에 \`jackpotText\` 필드를 두지 않고 \`content.coinView\` 가 \`jackpotText\`(없으면 \`''\`)를 **실행 시 계산**한다. 이유: 강화(up)·면 교환·합성이 이미 \`coinView\` 에 반영돼 있어 강화판 문구가 따로 어긋날 수 없고, 데이터 재생성 도구·검증기 변경이 없다. 면 text(\`faces.T.text\`)만 \`tools/fx33_apply.mjs\` 로 재생성한다.
5. 잭팟 줄을 가지는 코인 = 잭팟 분기(\`cond: {var:'face', op:'==', value:3}\`)가 있는 코인만. 잭팟 확률이 높기만 한 코인(모서리 코인·황금 잭팟·와일드 코인·곁눈질·두 얼굴 동전)과 나머지는 줄이 없다 — 확률 줄 \`앞 N% · 뒤 N% · 잭팟 N%\` 와 키워드 \`잭팟\`(양면 효과가 둘 다 나와요)이 설명한다.

| 코인 | 앞 | 뒤 | 잭팟 줄 | 강화 후 잭팟 줄 |
|---|---|---|---|---|
| 운세 팽이 \`GLM_fortune_top\` | 🔥1 축복 1 · 피해 5 | 방어 4 | ★ 축복 1 · 피해 5 · 모든 적 피해 10 | 축복 2 · 피해 7 · 모든 적 피해 14 |
| 혜성 \`GLM_comet\` | 🔥1 축복 1 · 피해 4 | 뽑기 1 | ★ 축복 1 · 뽑기 1 · 피해 4 · 모든 적 피해 12 | 축복 2 · 뽑기 2 · 피해 6 · 모든 적 피해 16 |

(엔진 순서가 즉시(축복·뽑기) → 정산(피해)이라 혜성의 줄은 \`뽑기\` 가 피해 앞에 온다.) 화면: 툴팁(기본·상세)·도감 상세(E 칸)·보상/상점/주머니 카드는 3줄, 손패 코인은 우상단 \`★\` 배지 + 툴팁. 도감 상세의 E 칸은 이 코인들에서만 자동 문구로 바뀌고 나머지는 "잭팟: 앞·뒤 효과가 둘 다 나와요" 그대로.
`);

add('docs/TERMS.md', 'FX44', `
## FX44 — 잭팟 줄
잭팟 분기가 있는 코인은 면을 **앞 / 뒤 / 잭팟** 세 줄로 적는다. 뒷면 문구에는 "잭팟이면"·"잭팟 ▶" 같은 분기를 쓰지 않고, **잭팟 줄**(★ 금색)에 잭팟 때 일어나는 총 결과(앞면 효과 + 뒷면의 잭팟 분기, 열기 없음)를 적는다. 줄 문구는 \`jackpotLine(coin)\` 이 엔진 규칙에서 만든다. 키워드 \`잭팟\`: "양면 효과가 둘 다 나와요 — 코인에 잭팟 줄이 있으면 그 줄이 전부예요".
`);

add('docs/CLIENT_API.md', 'jackpotText', `
### FX44 — 잭팟 줄
\`content.coinView(inst).jackpotText\`(문자열; 잭팟 분기가 없는 코인은 \`''\`) = 엔진 \`jackpotLine({faces})\`(\`migrate.js\`, \`V.jackpotLine\`·\`V.jackpotSegs\`·\`V.hasJackpotBranch\` 로도 노출). 강화·면 교환 반영. 화면: \`gfx/coins.js jackpotRowText(view)\`(\`★ \` 접두)·\`wrapDots\`(효과 사이에서만 줄바꿈)이 툴팁(기본·상세) 행 \`{kind:'face', face:'E', jackpot:true}\` 으로, \`runscreens/cards.js drawFaceLines\` 가 \`faces\` 에 \`'E'\` 가 있을 때 금색 줄로, \`scenes/coindetail.js\` 가 E 칸으로, \`battle/v2/handtable.js\` 가 손패 \`★\` 배지로 그린다. \`coinTooltipModel\` 은 \`jackpotText\` 필드를 낸다(\`BASIC_FIELDS\` 포함).
`);

add('docs/playtest/FIXES.md', '## FX44', `
## FX44
- FX44-1 뒷면 문구의 "잭팟이면"/\`잭팟 ▶ … or …\` 제거, 잭팟 전용 내용을 "★ 잭팟" 줄 하나로 | 고침 | \`src/shared/v2/migrate.js\`(resolveJackpot·jackpotLine·jackpotSegs·hasJackpotBranch)·\`content.js\`(coinView.jackpotText)·\`data/v2/{coins,coin_pool_spec,job_spec}.json\` 면 text 재생성(\`tools/fx33_apply.mjs\`)·\`gfx/coins.js\`·\`runscreens/cards.js\`·\`scenes/coindetail.js\`·\`battle/v2/handtable.js\`·\`coininfo.js\`·키워드 \`잭팟\` 설명 | \`test/shared/v2/jackpot_line.test.js\`(엔진 시뮬레이션 대조·가드), fx33 테스트 17개로 갱신, \`tools/smoke_fx44.py\`·\`smoke_fx44_battle.py\` 캡처 \`out/fx44/\`
- 잭팟 줄을 가지는 코인 2개(운세 팽이·혜성). 데이터 \`jackpotText\` 필드 대신 coinView 가 실행 시 계산(강화·교환 자동 반영). 표: docs/COIN_POOL_V2.md "FX44".
`);
