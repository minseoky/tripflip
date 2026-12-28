// 종족 선택 화면의 패시브 수치(FX29b): species.json 의 modifiers·triggers 에서 문구를 만든다 — 손으로 쓴 설명과 데이터가 어긋나지 않게.
// 순수 함수(단위 테스트). 반환 { hp, short: 한 줄 요약(체력 제외), facts: [{ short, text }], common: 모든 종족 공통 규칙 한 줄 }.
const pp = (n) => `${n >= 0 ? '+' : '−'}${Math.abs(n)}%p`;
const sgn = (n) => `${n >= 0 ? '+' : '−'}${Math.abs(n)}`;

/** modifiers → [{ short, text }]. 알려진 키만 문구로 옮기고, 모르는 키는 조용히 건너뛴다(테스트가 모든 종족을 덮는다). */
function modifierFacts(m, K) {
  const out = [];
  if (!m) return out;
  if (m.headsBonus) out.push({ short: `앞면 확률 ${pp(m.headsBonus)}`, text: `앞면이 나올 확률이 ${pp(m.headsBonus)} 달라져요(코인 표기 확률에 더해져요).` });
  if (m.tailsBonus) out.push({ short: `뒷면 정산 ${sgn(m.tailsBonus)}`, text: `뒷면 코인은 정산할 때 효과 수치가 ${sgn(m.tailsBonus)} 돼요.` });
  if (m.headsPayoutBonus) out.push({ short: `앞면 정산 ${sgn(m.headsPayoutBonus)}`, text: `앞면 코인은 정산할 때 효과 수치가 ${sgn(m.headsPayoutBonus)} 돼요.` });
  const allBonus = m.payoutBonus;
  if (allBonus) out.push({ short: `정산 ${sgn(allBonus)}`, text: `모든 코인의 정산 효과 수치가 ${sgn(allBonus)} 돼요.` });
  if (m.multBonus) out.push({ short: `정산 배수 ${sgn(m.multBonus / 100)}`, text: `정산 배수가 ${sgn(m.multBonus / 100)} 달라져요.` });
  if (m.safeHeat) out.push({ short: `터질 확률 열기 ${m.safeHeat}칸 낮게`, text: `터질 확률을 열기보다 ${m.safeHeat}칸 낮은 표로 계산해요(열기 배수는 그대로).` });
  if (m.bustDamagePct !== undefined && m.bustDamagePct !== 100) {
    const cap = K && K.BUST_HP_CAP ? K.BUST_HP_CAP : 10;
    out.push(m.bustDamagePct === 0
      ? { short: '터져도 피해 0', text: `터져도 체력을 잃지 않아요(다른 종족은 판의 코인 수만큼, 최대 ${cap}).` }
      : { short: `터짐 피해 ${m.bustDamagePct}%`, text: `터짐 피해가 ${m.bustDamagePct}% 로 줄어요(기본은 판의 코인 수만큼, 최대 ${cap}).` });
  }
  if (m.keepBlockPct) out.push({ short: `방어 ${m.keepBlockPct}% 다음 턴 유지`, text: `턴이 끝나도 방어의 ${m.keepBlockPct}%(내림)가 다음 턴까지 남아요.` });
  if (m.drawPerTurn) out.push({ short: `턴마다 ${sgn(m.drawPerTurn)}장`, text: `매 턴 코인을 ${m.drawPerTurn}장 더 뽑아요.` });
  if (m.startSpikes) out.push({ short: `시작 가시 ${m.startSpikes}`, text: `전투를 가시 ${m.startSpikes}으로 시작해요.` });
  return out;
}

const faceName = (f) => (f === 'H' ? '앞면' : f === 'T' ? '뒷면' : '');

function effectText(e, statusName) {
  switch (e.op) {
    case 'apply': return `${statusName(e.status)} ${e.n}`;
    case 'draw': return `코인 ${e.n}장 뽑기`;
    case 'cool': return `열기 −${e.n}`;
    case 'clone': return '그 코인을 한 장 복제';
    default: return null;
  }
}

/** triggers → [{ short, text }]. 알려진 on/op 조합만. */
function triggerFacts(triggers, statusName) {
  const out = [];
  for (const tr of triggers || []) {
    const eff = (tr.effects || []).map((e) => effectText(e, statusName)).filter(Boolean).join(', ');
    if (!eff) continue;
    const limit = tr.once ? '전투당 1회' : tr.oncePerTurn ? '턴당 1회' : tr.perTurn ? `턴당 ${tr.perTurn}회` : '';
    const tail = limit ? ` (${limit})` : '';
    const f = tr.filter || {};
    if (tr.on === 'combatStart') out.push({ short: `시작 ${eff}`, text: `전투를 시작할 때 ${eff}.` });
    else if (tr.on === 'streak') out.push({ short: `${f.min ?? 2}연속 시 ${eff}${tail}`, text: `같은 면이 ${f.min ?? 2}번 이어지면 ${eff}${tail}.` });
    else if (tr.on === 'tossed') out.push({ short: `${faceName(f.face)} 토스 시 ${eff}${tail}`, text: `${faceName(f.face)}이 나오면 ${eff}${tail}.` });
    else if (tr.on === 'cloned') out.push({ short: `복제되면 ${eff}`, text: `코인이 복제될 때마다 ${eff}.` });
  }
  return out;
}

/** 모든 종족 공통: 터짐 뒤에도 턴이 이어진다(종족 특성이 아니다). */
export const BUST_COMMON = '터지면 판이 비고 열기가 0 이 돼요. 턴은 이어지는데, 이건 모든 종족 공통이에요.';

export function speciesPassives(sp, K = null, statusName = (k) => k) {
  const facts = [...modifierFacts(sp.modifiers, K), ...triggerFacts(sp.triggers, statusName)];
  return { hp: sp.maxHp, short: facts.map((f) => f.short).join(' · '), facts, common: BUST_COMMON }; // 체력은 화면 오른쪽에 따로 나온다
}
