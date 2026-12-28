// D2: 코인 "구조 시그니처"(F4 설계의 meta.sig 와 같은 형식) — 구조 중복률 계산용. 수치는 보지 않고 op·상태·대상·조건·산식 종류만 본다.
const eff = (e) => {
  if (e.op === 'if') {
    const c = e.cond || {};
    const cond = c.pattern ? 'pat' : c.var || (c.all ? 'all' : c.any ? 'any' : c.not ? 'not' : '?');
    const side = (l) => (l || []).map(eff).join('+');
    return `if?${cond}{${side(e.then)}/${side(e.else)}}`;
  }
  let t = e.op;
  if (e.status) t += `:${e.status}`;
  if (e.target) t += `@${e.target}`;
  if (e.from) t += `<${e.from}`;
  if (e.scale && e.scale.by) t += `~${e.scale.by}${e.scale.consume ? '!' : ''}`;
  if (e.times > 1) t += 'x';
  return t;
};
export const faceSig = (f) => [...(f.instant || []), ...(f.payout || [])].map(eff).join('+');
export const coinSig = (c) => `${faceSig(c.faces.H)}|${faceSig(c.faces.T)}`;

/** { total, groups, dupCoins, excess, excessPct } — excess = 같은 시그니처의 두 번째 이후 코인 수. */
export function structureDup(coins) {
  const m = new Map();
  for (const c of coins) m.set(coinSig(c), (m.get(coinSig(c)) || 0) + 1);
  const excess = coins.length - m.size;
  return { total: coins.length, groups: [...m].filter(([, n]) => n > 1), unique: m.size, excess, excessPct: (100 * excess) / coins.length };
}
