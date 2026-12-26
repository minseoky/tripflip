// 튜토리얼 전용 전투 시나리오(순수·결정론): 고정 주머니·허수아비 적·고정 시드로 실제 battle.js 엔진을 돌린다.
// 계획(PLAN)은 UI 단계(battle_tutorial.js)와 헤드리스 시뮬레이션(simulate)이 같이 쓴다 — 시드 탐색·테스트가 UI 흐름을 그대로 검증한다.
import { createBattle, dispatch } from '../../shared/battle.js';
import { createRun } from '../../shared/run.js';
import { forceToss } from './force.js';

export const TUT_SPECIES = 'SP_glim';
export const TUT_ENEMY_ID = 'EN_tutorial_dummy';
export const TUT_ENEMY_NAME = '연습용 배드 바이브';
export const TUT_ENEMY_HP = 28;
export const TUT_ENEMY_HIT = 8;
export const TUT_HP = 80;
/** 헤드리스 탐색(tools/k6_seedsearch.mjs)으로 찾은 combat 스트림 시작값: 첫 손패·2턴째 손패·3턴째 손패가 시나리오와 맞는다. */
export const TUT_COMBAT_SEED = 12;
export const TUT_TOSS_SEED = 4242;
export const TUT_BUST_SEED = 2424;

/** GDD §4.3 예시 A 의 코인으로 구성한 10장 주머니. */
export const TUT_POUCH_IDS = Object.freeze([
  'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_shell', 'BAS_shell', 'GLM_star_chart', 'GLM_fortune_dart', 'GLM_fortune_dart', 'UNC_mirror',
]);
/** 첫 손패(순서 무관). */
export const TUT_HAND1 = Object.freeze(['BAS_jab', 'GLM_star_chart', 'GLM_fortune_dart', 'BAS_shell', 'BAS_jab']);

/** 단계별로 고정할 토스 결과. face = 착지 면, bust = 배드 트립 판정(위험이 있을 때만 의미). */
export const FORCE = Object.freeze({
  jab: { face: 'H' }, star: { face: 'H' }, dart: { face: 'H' }, shell: { face: 'H' },
  t2a: { face: 'H' }, t2b: { face: 'T' }, t2c: { face: 'H' },
  push1: { face: 'T', bust: false }, push2: { face: 'H', bust: true },
  edge: { face: 'E' },
});

/** 허수아비 적 정의: 기존 적 하나를 바탕으로 이름·체력·행동을 고정한다(데이터 파일은 건드리지 않는다). */
export function tutorialEnemyDef(base) {
  return {
    ...base,
    id: TUT_ENEMY_ID, name: TUT_ENEMY_NAME, kind: 'normal', hp: TUT_ENEMY_HP, size: 'normal', vibe: null, triggers: [],
    mechanic: `연습용 허수아비. 매 턴 공격(${TUT_ENEMY_HIT})만 해요.`,
    moves: { whack: { name: '콩!', effects: [{ op: 'damage', n: TUT_ENEMY_HIT, target: 'player' }] } },
    ai: { type: 'sequence', moves: ['whack'], loop: true },
    quote: '때려 봐. 아프지 않으니까.', flavor: '튜토리얼용 허수아비. 의도가 한 가지뿐이라 다음 행동이 늘 보인다.',
  };
}

/** content 를 감싸 허수아비 적을 추가한 읽기 전용 뷰(원본 content 는 그대로). */
export function tutorialContent(content) {
  const dummy = tutorialEnemyDef(content.getEnemy('EN_slime_slot'));
  const wrapped = Object.create(content);
  // content 는 동결돼 있어 할당이 막힌다 — 자기 속성으로 정의해 덮는다.
  Object.defineProperty(wrapped, 'getEnemy', { value: (id) => (id === TUT_ENEMY_ID ? dummy : content.getEnemy(id)) });
  return wrapped;
}

export const tutorialPouch = () => TUT_POUCH_IDS.map((id, i) => ({ inst: `t${i}`, id, up: null }));

export function tutorialSetup({ combat = TUT_COMBAT_SEED } = {}) {
  return {
    rng: { toss: TUT_TOSS_SEED, bust: TUT_BUST_SEED, combat }, kind: 'normal', speciesId: TUT_SPECIES, relics: [],
    player: { hp: TUT_HP, maxHp: TUT_HP }, pouch: tutorialPouch(), enemies: [TUT_ENEMY_ID], items: [],
  };
}

/** 튜토리얼 런(메모리 전용): createRun 으로 만든 뒤 전투 상태를 끼워 넣는다. 세이브에 쓰지 않는다. */
export function buildTutorialRun(tcontent, { combat = TUT_COMBAT_SEED } = {}) {
  const { run } = createRun(tcontent, { seed: 7, speciesId: TUT_SPECIES });
  const { state } = createBattle(tcontent, tutorialSetup({ combat }));
  return { ...run, relics: [], items: run.items.map(() => null), hp: TUT_HP, maxHp: TUT_HP, screen: 'battle', battle: state, nodeId: null };
}

// ── 헤드리스 시뮬레이션 ──
const costOf = (content, c) => content.getCoin(c.id).cost;
const find = (state, id) => state.hand.find((c) => c.id === id);

/**
 * 계획 전체를 엔진으로 돌려 본다. 반환 { ok, why, hands, enemyAfterT1, hpAfterT2, finalOutcome }.
 * ok 조건: 1턴 손패 일치·2턴 손패가 모두 비용≥1(푸시 가능)·3턴 손패에 피해 코인(네온 잽/운세 다트)·마지막 정산으로 승리.
 */
export function simulate(content, combat = TUT_COMBAT_SEED) {
  const tc = tutorialContent(content);
  let { state } = createBattle(tc, tutorialSetup({ combat }));
  const hands = [state.hand.map((c) => c.id)];
  const bad = (why) => ({ ok: false, why, hands });
  const act = (a, force) => {
    if (force && a.inst) { const f = forceToss(tc, state, a.inst, force); if (!f.ok) return null; }
    const r = dispatch(tc, state, a);
    if (r.events[0] && r.events[0].t === 'rejected') return null;
    state = r.state;
    return r.events;
  };
  const sortedIds = (arr) => [...arr].sort().join(',');
  if (sortedIds(hands[0]) !== sortedIds(TUT_HAND1)) return bad('hand1');
  // 1턴
  const J = find(state, 'BAS_jab'); const ST = find(state, 'GLM_star_chart'); const DT = find(state, 'GLM_fortune_dart'); const SH = find(state, 'BAS_shell');
  if (!act({ type: 'toss', inst: J.inst }, FORCE.jab)) return bad('jab');
  if (!act({ type: 'toss', inst: ST.inst }, FORCE.star)) return bad('star');
  if (!act({ type: 'toss', inst: DT.inst }, FORCE.dart)) return bad('dart');
  if (!act({ type: 'toss', inst: SH.inst, call: 'H' }, FORCE.shell)) return bad('shell');
  if (!act({ type: 'cashout' })) return bad('cashout1');
  if (state.phase === 'over') return bad('over1');
  const enemyAfterT1 = state.enemies[0].hp;
  hands.push(state.hand.map((c) => c.id));
  if (state.turn !== 2) return bad('turn2');
  // 2턴: 3장 모조 → 푸시(안전) → 푸시(배드 트립)
  if (state.hand.length !== 5 || state.hand.some((c) => costOf(tc, c) < 1)) return bad('hand2');
  const t2 = [FORCE.t2a, FORCE.t2b, FORCE.t2c];
  for (let i = 0; i < 3; i++) if (!act({ type: 'toss', inst: state.hand[0].inst }, t2[i])) return bad(`t2-${i}`);
  if (state.player.mojo !== 0) return bad('mojo0');
  if (!act({ type: 'toss', inst: state.hand[0].inst }, FORCE.push1)) return bad('push1');
  if (state.table.length !== 4) return bad('push1-bust');
  if (!act({ type: 'toss', inst: state.hand[0].inst }, FORCE.push2)) return bad('push2');
  if (state.table.length !== 0 || state.stats.busts !== 1) return bad('bust');
  if (!act({ type: 'cashout' })) return bad('cashout2');
  if (state.phase === 'over') return bad('over2');
  const hpAfterT2 = state.player.hp;
  hands.push(state.hand.map((c) => c.id));
  if (state.turn !== 3) return bad('turn3');
  // 3턴: 가장자리 + 마무리
  const dmg = state.hand.find((c) => c.id === 'BAS_jab' || c.id === 'GLM_fortune_dart');
  if (!dmg) return bad('hand3');
  if (!act({ type: 'toss', inst: dmg.inst }, FORCE.edge)) return bad('edge');
  if (state.table[0].face !== 'E') return bad('edgeFace');
  if (!act({ type: 'cashout' })) return bad('cashout3');
  if (state.outcome !== 'victory') return bad('victory');
  return { ok: true, why: null, hands, enemyAfterT1, hpAfterT2, finalOutcome: state.outcome };
}
