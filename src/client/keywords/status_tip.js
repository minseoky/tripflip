// 상태 아이콘 툴팁(순수): 현재 스택 n 에서 실제로 무슨 일이 일어나는지 한 줄. 수치는 RULES §5·§6 과 같다.
const turns = (n) => `앞으로 ${n}턴 더 이어져요.`;

const NOW = {
  strength: (n) => `지금: 공격 피해 1타마다 ${n >= 0 ? '+' : '−'}${Math.abs(n)}.`,
  dexterity: (n) => `지금: 방어도를 얻을 때 ${n >= 0 ? '+' : '−'}${Math.abs(n)}.`,
  weak: (n) => `지금: 공격 피해 ×3/4. ${turns(n)}`,
  vulnerable: (n) => `지금: 받는 공격 피해 ×1.5. ${turns(n)}`,
  frail: (n) => `지금: 얻는 방어도 ×3/4. ${turns(n)}`,
  melt: (n) => `지금: 다음 턴 시작에 체력 −${n}(그 뒤 ${n - 1}).`,
  spikes: (n) => `지금: 공격 1타를 받을 때마다 ${n} 피해를 돌려줘요.`,
  regen: (n) => `지금: 턴 종료에 체력 +${n}(그 뒤 ${n - 1}).`,
  stun: () => '지금: 다음 행동을 건너뛰어요.',
  marked: (n) => `지금: 받는 공격 1타마다 피해 +${n}. ${turns(n)}`,
  blessed: (n) => `지금: 앞면 확률 +${5 * n}%p. ${turns(n)}`,
  jinx: (n) => `지금: 앞면 확률 −${5 * n}%p. ${turns(n)}`,
  glitch: (n) => `지금: 행운·축복·징크스 무시. ${turns(n)}`,
  hex: (n) => `지금: 다음 ${n}번 토스는 뒷면.`,
  dazed: (n) => `지금: 다음 턴 드로우 −${n}.`,
  tilt: (n) => `지금: 안전선 −${n}. ${turns(n)}`,
  chill: (n) => `지금: 토스마다 트립 −1. ${turns(n)}`,
  hype: (n) => `지금: 정산 배수 +${n}(피해 +${n * 10}%). ${turns(n)}`,
};

/** 상태 키·스택 → 현재 효과 한 줄(모르는 키는 null). */
export const statusNowLine = (key, n) => (NOW[key] ? NOW[key](n) : null);
