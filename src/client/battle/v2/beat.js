// FX63: 전체 피해 묶음 비트(순수). 같은 코인·같은 효과가 모든 적에게 낸 damage 이벤트들을 한 비트로 묶는다.
// 엔진 이벤트 순서·내용은 그대로 두고, 연출 계층이 이 계획대로 같은 틱에 재생한다.
//  묶는 기준: 같은 source · 같은 inst(코인/유물/도구) · 같은 kind 의 적 대상 damage, 중간에 낀 가시 반격(spikes)·그 적의 death.
//  보스 처치(대사·슬로모션·소환 소멸)는 묶지 않는다 — 그 보스의 damage 앞에서 묶음을 끊어 기존 규칙으로 재생한다.

/** 이 비트가 묶을 수 있는 damage 인가(적 대상, 터짐·녹음 자해 제외). */
const batchable = (e) => e && e.t === 'damage' && e.target !== 'player' && (e.kind === 'attack' || e.kind === 'nonAttack');

/**
 * events[i] 에서 시작하는 전체 피해 묶음 계획. 묶을 게 없으면(대상 적이 둘 미만) null.
 * 반환 { rounds: damage[][], deaths: death[], end } — rounds[k] = k번째 타를 같은 틱에 맞는 이벤트들(가시 반격 포함),
 * end = 묶음이 먹은 마지막 이벤트 다음 인덱스(events.slice(i, end) 전부가 이 묶음 소속).
 */
export function planDamageBeat(events, i, kindOf) {
  const first = events[i];
  if (!batchable(first)) return null;
  const same = (e) => batchable(e) && e.source === first.source && e.inst === first.inst && e.kind === first.kind;
  const hitCount = new Map();
  const members = []; // { ev, round, target? }
  let end = i;
  let lastRound = 0;
  for (let j = i; j < events.length; j++) {
    const e = events[j];
    if (same(e)) {
      const n = hitCount.get(e.target) || 0;
      hitCount.set(e.target, n + 1);
      lastRound = n;
      members.push({ ev: e, round: n, enemy: e.target });
    } else if (e.t === 'damage' && e.kind === 'spikes' && e.target === 'player' && members.length) {
      members.push({ ev: e, round: lastRound, enemy: null });
    } else if (e.t === 'death' && hitCount.has(e.target)) {
      members.push({ ev: e, round: -1, enemy: e.target, death: true });
    } else break;
    end = j + 1;
  }
  // 보스 처치는 묶지 않는다: 그 보스의 첫 damage 부터 뒤를 잘라 낸다.
  const bossAt = members.findIndex((m) => m.death && kindOf(m.enemy) === 'boss');
  let kept = members;
  if (bossAt >= 0) {
    const cut = members.findIndex((m) => !m.death && m.enemy === members[bossAt].enemy);
    kept = members.slice(0, cut);
    end = i + kept.length;
  }
  const targets = new Set(kept.filter((m) => m.enemy && !m.death).map((m) => m.enemy));
  if (targets.size < 2) return null;
  const rounds = [];
  for (const m of kept) if (!m.death) (rounds[m.round] ||= []).push(m.ev);
  return { rounds, deaths: kept.filter((m) => m.death).map((m) => m.ev), end };
}
