// TRIPFLIP 밸런스 계산기 — RULES.md §6(확률)·§8(트립) 수식을 그대로 구현해 기대값 표를 만든다.
// 실행: node tools/bot/coin_ev.js   (의존성 0, 결과는 마크다운 표로 stdout)
// 이 파일의 수식이 RULES 와 다르면 RULES 가 정본이다. 변경 시 docs/GDD.md §13 표를 다시 생성할 것.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// ---- RULES §6.1 앞면 확률 ----
export function pHeads(coinHeads, { luck = 0, blessed = 0, jinx = 0, glitch = false } = {}) {
  if (glitch) return clamp(coinHeads, 5, 95);
  return clamp(coinHeads + luck + 5 * blessed - 5 * jinx, 5, 95);
}
// ---- RULES §6.2 가장자리 확률 ----
export function pEdge(coinEdge = 2, edgeBonus = 0) {
  return clamp(coinEdge + edgeBonus, 0, 50);
}
// 세 면의 확률(0~1)
export function faceProbs(coinHeads, opts = {}, coinEdge = 2, edgeBonus = 0) {
  const e = pEdge(coinEdge, edgeBonus) / 100;
  const h = pHeads(coinHeads, opts) / 100;
  return { edge: e, heads: (1 - e) * h, tails: (1 - e) * (1 - h) };
}
// ---- RULES §8.2 배드 트립 확률(퍼센트) ----
export function pBust(trip, safe = 4) {
  if (trip <= safe) return 0;
  return Math.min(95, 20 * (trip - safe));
}
// ---- RULES §8.3 트립 배수: floor(n * (10 + trip) / 10) ----
export function tripMul(n, trip) {
  return Math.floor((n * (10 + trip)) / 10);
}

// 코인 한 번 던질 때의 기대 피해(가장자리 = 양면 동시 발동)
export function coinEv(coin, opts = {}, edgeBonus = 0) {
  const p = faceProbs(coin.heads, opts, coin.edge ?? 2, edgeBonus);
  return p.heads * coin.H + p.tails * coin.T + p.edge * (coin.H + coin.T);
}

// 턴 시뮬레이션(해석적): 모조 토스 m회(트립 +1 씩) 후 푸시 k회(트립 +2 씩).
// 각 토스의 기대 피해 ev, 배드 트립은 토스 직후 판정. 배드 트립이 나면 테이블 전부 상실(0).
export function turnEv({ ev, mojoTosses = 3, pushes = 0, safe = 4 }) {
  let trip = 0;
  let survive = 1;
  let coins = 0;
  for (let i = 0; i < mojoTosses; i++) {
    trip += 1; coins += 1;
    survive *= 1 - pBust(trip, safe) / 100;
  }
  for (let i = 0; i < pushes; i++) {
    trip += 2; coins += 1;
    survive *= 1 - pBust(trip, safe) / 100;
  }
  const payout = tripMul(Math.round(ev * coins * 10), trip) / 10; // 소수 1자리 근사
  return { trip, survive, payout, ev: survive * payout, bustProb: 1 - survive };
}

const COINS = [
  { id: 'BAS_jab', name: '네온 잽', heads: 50, H: 6, T: 3 },
  { id: 'BAS_jab+', name: '네온 잽(양면 강화)', heads: 50, H: 9, T: 5 },
  { id: 'MOG_spore_bomb', name: '포자 폭탄', heads: 40, H: 11, T: 2 },
  { id: 'GLM_lucky_star', name: '행운별', heads: 60, H: 7, T: 2 },
  { id: 'NUL_shade_blade', name: '그림자 칼날', heads: 50, H: 2, T: 8 },
  { id: 'COM_laser_lollipop', name: '레이저 롤리팝', heads: 50, H: 9, T: 0 },
];

function fmt(n, d = 1) { return Number(n).toFixed(d); }

function main() {
  console.log('### A. 코인별 기대 피해(1회 토스, 가장자리 2%)');
  console.log('| 코인 | 앞면% | 앞/뒤 피해 | 행운 −20 | 행운 0 | 행운 +10 | 행운 +20 | 행운 +40 |');
  console.log('|---|---|---|---|---|---|---|---|');
  for (const c of COINS) {
    const row = [-20, 0, 10, 20, 40].map((luck) => fmt(coinEv(c, { luck })));
    console.log(`| ${c.name} | ${c.heads} | ${c.H}/${c.T} | ${row.join(' | ')} |`);
  }
  console.log('\n### B. 면 확률(앞면 50 코인, 가장자리 2%)');
  console.log('| 행운 | 앞면% (보정 전) | 가장자리 | 앞면 | 뒷면 |');
  console.log('|---|---|---|---|---|');
  for (const luck of [-60, -20, 0, 10, 25, 45, 60]) {
    const p = faceProbs(50, { luck });
    console.log(`| ${luck} | ${pHeads(50, { luck })} | ${fmt(p.edge * 100)}% | ${fmt(p.heads * 100)}% | ${fmt(p.tails * 100)}% |`);
  }
  console.log('\n### C. 배드 트립 확률(안전 임계 safe 별, 토스 직후 판정)');
  console.log('| 트립 | safe 3 | safe 4 (기본) | safe 5 | safe 6 |');
  console.log('|---|---|---|---|---|');
  for (let t = 3; t <= 10; t++) console.log(`| ${t} | ${pBust(t, 3)}% | ${pBust(t, 4)}% | ${pBust(t, 5)}% | ${pBust(t, 6)}% |`);
  console.log('\n### D. 턴 기대 피해 — 공격 코인(기대 4.5)만 던질 때, 모조 토스 3회 + 푸시 k회');
  console.log('| 푸시 k | 최종 트립 | 생존 확률 | 생존 시 피해 | 기대 피해(safe 4) | 기대 피해(safe 5) | 기대 피해(safe 6) |');
  console.log('|---|---|---|---|---|---|---|');
  for (let k = 0; k <= 3; k++) {
    const a = turnEv({ ev: 4.5, pushes: k, safe: 4 });
    const b = turnEv({ ev: 4.5, pushes: k, safe: 5 });
    const c = turnEv({ ev: 4.5, pushes: k, safe: 6 });
    console.log(`| ${k} | ${a.trip} | ${fmt(a.survive * 100)}% | ${fmt(a.payout)} | ${fmt(a.ev)} | ${fmt(b.ev)} | ${fmt(c.ev)} |`);
  }
  console.log('\n### E. 모조 5(유물 보정)일 때 모조 토스 5회 + 푸시 k회(safe 4)');
  console.log('| 푸시 k | 최종 트립 | 생존 확률 | 기대 피해 |');
  console.log('|---|---|---|---|');
  for (let k = 0; k <= 2; k++) {
    const a = turnEv({ ev: 4.5, mojoTosses: 5, pushes: k, safe: 4 });
    console.log(`| ${k} | ${a.trip} | ${fmt(a.survive * 100)}% | ${fmt(a.ev)} |`);
  }
  console.log('\n### F. 콜(Call) 손익분기 — 맞으면 ×1.5, 틀리면 0');
  console.log('| 앞면 확률 p | 콜 안 함(상대값) | 콜 기대(상대값) | 콜 유리? |');
  console.log('|---|---|---|---|');
  for (const p of [50, 60, 65, 67, 70, 80, 90]) {
    const ev = (p / 100) * 1.5;
    console.log(`| ${p}% | 1.00 | ${fmt(ev, 2)} | ${ev > 1 ? '예' : '아니오'} |`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
