// FX76: 잭팟 분류 — ① ok 정상 ② conflict 상충 ③ loss 손해 ④ dup 중복 낭비 (docs/JACKPOT_AUDIT.md §2).
// 손해 = 시뮬레이션에서 어떤 상황이든 잭팟 가치 < max(앞면, 뒷면).
// 상충 = 손해는 아니지만 잭팟 안에서 효과끼리 서로 깎는다: 다른 코인을 잭팟/앞면에서 뒤집음(엔진 이벤트로 판정),
//        열기 올림↔식히기, 축복↔징크스(정적 검사). 중복 = 같은 연산 두 번이 의미 없음(정적 검사).

const walk = (list, fn) => {
  for (const e of list || []) {
    fn(e);
    if (e.op === 'if') { walk(e.then, fn); walk(e.else, fn); }
    if (e.op === 'repeat') walk(e.effects, fn);
  }
};

/** 잭팟 때 엔진이 실행하는 목록(뷰 기준 — 명시 정의가 있으면 그것). */
export function jackpotListsOf(view) {
  if (view.jackpotFace) return [...view.jackpotFace.instant, ...view.jackpotFace.payout];
  return [...view.faces.H.instant, ...view.faces.T.instant, ...view.faces.H.payout, ...view.faces.T.payout];
}

/** 정적 플래그: 상충(conflict:*)·중복(dup:*)·대가(cost:*, 참고용). */
export function staticFlags(list) {
  const ops = [];
  walk(list, (e) => ops.push(e));
  const has = (p) => ops.some(p);
  const flags = [];
  if (has((e) => e.op === 'apply' && e.status === 'blessed') && has((e) => e.op === 'apply' && e.status === 'jinx')) flags.push('conflict:bless+jinx');
  // 열기↔식히기는 최상위끼리만(조건 분기 안의 열기/식히기는 서로 배타라 상충이 아니다)
  if ((list || []).some((e) => e.op === 'heat') && (list || []).some((e) => e.op === 'cool')) flags.push('conflict:heat+cool');
  if (has((e) => e.op === 'loseHp')) flags.push('cost:loseHp');
  if (has((e) => e.op === 'apply' && (['weak', 'vulnerable'].includes(e.status) && (e.target === 'self' || e.target === 'player') || e.status === 'jinx'))) flags.push('cost:selfDebuff');
  if (has((e) => e.op === 'addCoin')) flags.push('cost:addCoin');
  const sig = (e) => JSON.stringify(e);
  const seen = new Map();
  for (const e of list || []) seen.set(sig(e), (seen.get(sig(e)) ?? 0) + 1);
  for (const [k, n] of seen) {
    if (n < 2) continue;
    const e = JSON.parse(k);
    if (e.op === 'cleanse' || (e.op === 'flip' && ['allTails', 'allHeads', 'all'].includes(e.target)) || (e.op === 'vanishCoin' && e.from === 'self')) flags.push(`dup:${e.op}:${e.target ?? e.status ?? ''}`);
  }
  return flags;
}

/** audits = auditCoin 결과 배열(강화 조합별). */
export function classifyCoin(env, coin, audits) {
  const flags = [];
  const addF = (f) => { if (!flags.includes(f)) flags.push(f); };
  for (const up of [{ H: 0, T: 0 }, { H: 1, T: 1 }]) {
    if (up.H && !coin.up) continue;
    for (const f of staticFlags(jackpotListsOf(env.C.coinView({ id: coin.id, up })))) addF(f);
  }
  for (const a of audits) for (const r of a.rows) for (const h of r.harms) if (h.startsWith('flip')) addF(`conflict:${h}`);
  const lossy = audits.some((a) => a.worst.gap < 0);
  const broken = audits.some((a) => a.rows.some((r) => !Number.isFinite(r.gap)));
  let cls = 'ok';
  if (broken) cls = 'error'; // 시뮬레이션이 돌지 못함(표에 그대로 드러나게)
  else if (lossy) cls = 'loss';
  else if (flags.some((f) => f.startsWith('conflict:'))) cls = 'conflict';
  else if (flags.some((f) => f.startsWith('dup:'))) cls = 'dup';
  return { cls, flags };
}
