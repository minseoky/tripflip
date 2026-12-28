// C2 밸런스 계산기 — 유물·소모품의 기대값을 RULES 수식(coin_ev.js)으로 계산해 마크다운 표로 출력한다.
// 실행: node tools/bot/relic_ev.mjs > /dev/stdout   (의존성 0). 결과는 docs/BALANCE_NOTES_C2.md 에 붙인다.
//
// BAL5 `--causal`: 시뮬레이션 기반 인과 효과(유물 없음 vs 그 유물 1개 시작 보유, 같은 시드·정책·종족) — relic_causal.mjs 에 구현.
//   node tools/bot/relic_ev.mjs --causal [--relics all|REL_a,REL_b] [--policies c|d|c,d] [--seeds 60] [--seed0 1000] [--species SP_..,]
//        [--workers 3] [--label 이름] [--out out/bal5/<이름>.json] [--tuningfile 경로]      (이어 달리기: 같은 --out 을 다시 주면 끝난 조각은 건너뜀)
//   node tools/bot/relic_ev.mjs --causal --report out/bal5/<이름>.json [--sort clear|boss1|boss2|boss3] [--min 12]
//   출력: 유물별 클리어·막1/2/3 격파 Δ(%p) 표. relics.json 에 새 유물(F4·F5/D3)을 넣으면 `--relics all` 이 자동 포함(starter 제외). 상세는 relic_causal.mjs 머리말.
import { coinEv, faceProbs, pBust, pHeads, tripMul, turnEv } from './coin_ev.js';
const CAUSAL = process.argv.includes('--causal');
if (CAUSAL) await import('./relic_causal.mjs');
if (!CAUSAL) {
const f = (n, d = 1) => Number(n).toFixed(d);
const JAB = { heads: 50, H: 6, T: 3 };          // 기준 코인: 네온 잽(기대 4.6)
const BASE_EV = coinEv(JAB);                     // 행운 0, 가장자리 2%

// 턴 기대 피해의 최적 푸시 수(k) — 안전선·모조별
function bestTurn({ safe = 4, mojoTosses = 3, ev = BASE_EV, bustHp = 0 }) {
  let best = null;
  for (let k = 0; k <= 3; k++) {
    const t = turnEv({ ev, mojoTosses, pushes: k, safe });
    // 자해 기대값(버스트 시 테이블 코인 수 = 토스 수, bustDamagePct 반영)을 피해 환산 없이 별도 표기
    const selfHp = (1 - t.survive) * (mojoTosses + k) * bustHp;
    const row = { k, ...t, selfHp };
    if (!best || row.ev > best.ev) best = row;
  }
  return best;
}

console.log('### R1. 안전선·모조 유물 — 최적 푸시 수와 턴 기대 피해(공격 코인 기대 4.6, 1비용 기준)');
console.log('| 유물 | 안전선 | 모조 토스 | 최적 푸시 | 최종 트립 | 생존 | 기대 피해 | 기본(17.5) 대비 | 버스트 자해 기대(hp) |');
console.log('|---|---|---|---|---|---|---|---|---|');
const base = bestTurn({ safe: 4 });
const rows = [
  ['(없음)', 4, 3, 1],
  ['REL_chill_stone 안전선 +1', 5, 3, 1],
  ['REL_greed_engine 안전선 +2(자해 2배)', 6, 3, 2],
  ['REL_mojo_jar 모조 +1·안전선 −1', 3, 4, 1],
  ['REL_house_chip 모조 +1', 4, 4, 1],
  ['REL_infinite_bag 모조 −1·드로우 +2', 4, 2, 1],
  ['도즈 4 안전선 3', 3, 3, 1],
];
for (const [name, safe, mojo, bustMul] of rows) {
  const b = bestTurn({ safe, mojoTosses: mojo, bustHp: bustMul });
  console.log(`| ${name} | ${safe} | ${mojo} | ${b.k} | ${b.trip} | ${f(b.survive * 100)}% | ${f(b.ev)} | ${f((b.ev / base.ev - 1) * 100)}% | ${f(b.selfHp)} |`);
}

console.log('\n### R2. 배수 유물 — 안전 정산(트립 3, 코인 3장 × 4.6 = 13.8 기준)');
console.log('| 유물 | 배수 분자 | 정산 피해 | 증가 | 대가 |');
console.log('|---|---|---|---|---|');
const safePay = (bonus) => tripMul(138, 3 + bonus) / 10;
console.log(`| (없음) | 13 | ${f(safePay(0))} | — | — |`);
console.log(`| REL_hot_sauce +1 | 14 | ${f(safePay(1))} | +${f((safePay(1) / safePay(0) - 1) * 100)}% | 없음 |`);
console.log(`| REL_blood_chips +3 | 16 | ${f(safePay(3))} | +${f((safePay(3) / safePay(0) - 1) * 100)}% | 정산마다 체력 −2(전투 3턴 ≈ −6) |`);
console.log(`| REL_void_pupil 과열 +3(전부 뒷면) | 16 | ${f(safePay(3))} | +${f((safePay(3) / safePay(0) - 1) * 100)}% | 전부 뒷면일 때만(눌 빌드) |`);
console.log(`| ITM_hype_pepper 과열 3 | 16 | ${f(safePay(3))} | +${f((safePay(3) / safePay(0) - 1) * 100)}% | 1회 소모(45골드) |`);
const monks = (3 * (BASE_EV + 3));
console.log(`| REL_monks_calm 트립 0·첫 수치 +3 | 10 | ${f(monks)} | +${f((monks / safePay(0) - 1) * 100)}% | 푸시 불가(배수 없음) — 1회 푸시 EV ${f(base.ev)} 과 비교 |`);

console.log('\n### R3. 럭키 세븐 — 트립 7 정산(모조 3 + 푸시 2) vs 안전 정산');
{
  const t = turnEv({ ev: BASE_EV, mojoTosses: 3, pushes: 2, safe: 4 });
  const pay7 = tripMul(Math.round(BASE_EV * 5 * 10), 7) / 10;          // 과열 없음 17/10
  const pay7h = tripMul(Math.round(BASE_EV * 5 * 10), 7 + 9) / 10;     // 과열 9 → 26/10
  console.log('| 상황 | 생존 | 생존 시 피해 | 기대 피해 |');
  console.log('|---|---|---|---|');
  console.log(`| 안전 정산(트립 3) | 100% | ${f(safePay(0))} | ${f(safePay(0))} |`);
  console.log(`| 트립 7 정산(유물 없음) | ${f(t.survive * 100)}% | ${f(pay7)} | ${f(t.survive * pay7)} |`);
  console.log(`| 트립 7 + REL_lucky_sevens(과열 9) | ${f(t.survive * 100)}% | ${f(pay7h)} | ${f(t.survive * pay7h)} |`);
  const t5 = turnEv({ ev: BASE_EV, mojoTosses: 3, pushes: 2, safe: 5 });
  console.log(`| 트립 7 + 럭키 세븐 + 차가운 돌(safe 5) | ${f(t5.survive * 100)}% | ${f(pay7h)} | ${f(t5.survive * pay7h)} |`);
}

console.log('\n### R4. 행운·뒷면 유물 — 코인 1회 토스 기대 피해');
console.log('| 유물 | 네온 잽 6/3 | 포자 폭탄 11/2(앞 40) | 그림자 칼날 2/8 | 레이저 롤리팝 9/0 | 비고 |');
console.log('|---|---|---|---|---|---|');
const COINS = [JAB, { heads: 40, H: 11, T: 2 }, { heads: 50, H: 2, T: 8 }, { heads: 50, H: 9, T: 0 }];
const withTails = (c, bonus) => ({ ...c, T: c.T > 0 ? c.T + bonus : c.T }); // 뒷면 payout 첫 수치 +n(뒷면 효과가 있을 때)
const line = (name, opts, edgeBonus = 0, tailsBonus = 0, note = '') =>
  console.log(`| ${name} | ${COINS.map((c) => f(coinEv(withTails(c, tailsBonus), opts, edgeBonus))).join(' | ')} | ${note} |`);
line('(없음)', {});
line('REL_weighted_coin 행운 +5', { luck: 5 });
line('REL_loaded_pouch 행운 +15', { luck: 15 }, 0, 0, '드로우 −1(손 4장 → 토스 4회 상한)');
line('REL_tails_charm 행운 −5·뒷면 +1', { luck: -5 }, 0, 1);
line('REL_void_dial 행운 −15·뒷면 +3', { luck: -15 }, 0, 3, '뒷면 빌드 전용 — 롤리팝은 폐기');
line('REL_moth_wings 축복 4(첫 턴)', { blessed: 4 }, 0, 0, '턴마다 −1: +20 → +15 → +10 → +5');
line('REL_edge_grinder 가장자리 7%', {}, 5);
line('REL_edge_lord 가장자리 17%·앞면 −10', { luck: -10 }, 15, 0, '양면 동시 발동이 17%');
line('REL_merge_glue 가장자리 5%', {}, 3);

console.log('\n### R5. 콜 유물 — 손익분기(기본 ×1.5 vs 더블 오어 낫싱 ×2, 빗나가면 자해 3)');
console.log('| 앞면 확률 p | 콜 없음 | 콜 ×1.5 | 콜 ×2 | ×2 빗나감 자해 기대(hp) |');
console.log('|---|---|---|---|---|');
for (const p of [50, 55, 60, 67, 75, 85]) console.log(`| ${p}% | 1.00 | ${f((p / 100) * 1.5, 2)} | ${f((p / 100) * 2, 2)} | ${f((1 - p / 100) * 3, 2)} |`);

console.log('\n### R6. 토스당 소량 피해·방어 유물(턴 4토스, 앞면 50%)');
console.log('| 유물 | 턴 기대 | 전투 3턴 기대 | 비고 |');
console.log('|---|---|---|---|');
const pH = faceProbs(50).heads + faceProbs(50).edge; // 앞면 또는 E
console.log(`| REL_laser_pointer 앞면마다 1 | ${f(4 * pH)} 피해 | ${f(12 * pH)} | 비공격(약화 무시), 방어는 적용 |`);
console.log(`| REL_tail_lamp 뒷면마다 방어 1 | ${f(4 * (1 - pH))} 방어 | ${f(12 * (1 - pH))} | |`);
// 스트릭 ≥2 기대 횟수: 토스 i(i≥2)가 직전과 같은 면일 확률 ≈ 0.5(E 와일드로 약간 ↑)
const pSame = 0.5 + faceProbs(50).edge;
console.log(`| REL_eel_coil 공명 ≥2 마다 2 | ${f(3 * pSame * 2)} 피해 | ${f(9 * pSame * 2)} | 공격 피해(힘·표적 적용) |`);
console.log(`| REL_pair_pin 공명 보너스 +1 | ${f(3 * pSame * 1 * 1.3)} 피해 | ${f(9 * pSame * 1.3)} | 트립 배수(1.3) 포함, 방어 코인이면 배수 없음 |`);
console.log(`| REL_shadow_dice 뒷면 ≥3 이면 8 | ${f(8 * 0.3125)} 피해 | ${f(24 * 0.3125)} | 4토스 중 뒷면 ≥3 = 31% (뒷면 빌드 70% 면 65%) |`);

console.log('\n### R7. 소모품 — 골드당 가치(상점가 기준, 1막 적 HP 24 / 플레이어 체력 70)');
console.log('| 소모품 | 가격 | 효과 환산 | 1골드당 | 비고 |');
console.log('|---|---|---|---|---|');
console.log(`| ITM_firecracker | 55 | 모든 적 10(2마리 20) | ${f(20 / 55, 2)} 피해 | 비공격 — 배수·약화 무시, 방어 적용 |`);
console.log(`| ITM_heal_jelly | 50 | 회복 15 | ${f(15 / 50, 2)} hp | 휴식 회복(30% = 21)의 70% |`);
console.log(`| ITM_bubble_wrap | 40 | 방어 12 | ${f(12 / 40, 2)} 방어 | 껍질 방패 2.7장 분량 |`);
console.log(`| ITM_hype_pepper | 45 | 안전 정산 13.8 → ${f(safePay(3))} | ${f((safePay(3) - safePay(0)) / 45, 2)} 피해 | 테이블이 클수록 이득(5장 23 → 36.8) |`);
console.log(`| ITM_luck_drop | 45 | 잽 4.6 → ${f(coinEv(JAB, { luck: 20 }))} ×4토스 | ${f((coinEv(JAB, { luck: 20 }) - BASE_EV) * 4 / 45, 2)} 피해 | 콜 손익분기(67%) 즉시 도달 |`);
console.log(`| ITM_trip_candy | 40 | 트립 −3 = 푸시 1.5회분 안전 | — | 트립 7(60%) → 4(0%) |`);
console.log(`| ITM_mojo_soda | 50 | 모조 +2 = 토스 2회(9.2 피해) | ${f(9.2 / 50, 2)} 피해 | 트립 +2 동반 |`);
}
