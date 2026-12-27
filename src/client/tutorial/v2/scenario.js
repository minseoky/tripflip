// Rules v2 튜토리얼 시나리오(순수·결정론): 고정 주머니·고정 손·허수아비 적으로 v2 엔진을 돌린다. 세이브에는 쓰지 않는다.
// PLAN 은 UI 단계(steps.js)와 헤드리스 시뮬레이션(simulate)이 같이 쓴다 — 테스트가 UI 흐름과 같은 순서를 검증한다.
import { createBattle, dispatch, createRun } from '../../../shared/v2/index.js';
import { forceTossV2 } from './force.js';

export const TUT_SPECIES = 'SP_glim';
export const TUT_ENEMY_ID = 'EN_tutorial_dummy';
export const TUT_ENEMY_NAME = '연습용 배드 바이브';
export const TUT_ENEMY_HP = 30;
export const TUT_ENEMY_HIT = 8;
export const TUT_HP = 40;
export const TUT_TOSS_SEED = 4242;
export const TUT_BUST_SEED = 2424;
export const TUT_COMBAT_SEED = 12;

/** 주머니 10장(inst t0..t9). 손·뽑을 더미 순서는 아래 HAND1·DRAW 로 직접 정한다(셔플 시드에 기대지 않는다). */
export const TUT_POUCH_IDS = Object.freeze([
  'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_shell', 'BAS_shell', 'BAS_shell', 'GLM_fortune_dart', 'GLM_fortune_dart',
]);
/** 첫 손(던지는 순서대로): 잽(앞) → 잽(뒤) → 다트(터짐) → 잽(앞) → 껍질 방패. 남는 손패 5장은 2턴째 손. */
export const TUT_HAND1 = Object.freeze(['BAS_jab', 'BAS_jab', 'GLM_fortune_dart', 'BAS_jab', 'BAS_shell']);

/**
 * 단계별로 고정할 토스 결과. 키 = 계획 이름.
 * a: 앞면 · b: 뒷면 · burst: 앞면 + 터짐(연습판이라 체력 손실 0) · safe: 앞면 + 안전 · safeAny: 면 무관 안전.
 */
export const FORCE = Object.freeze({
  a: { face: 'H', bust: false },
  b: { face: 'T', bust: false },
  burst: { face: 'H', bust: true },
  safe: { face: 'H', bust: false },
  safeAny: { bust: false },
});

/** 허수아비 적: 기존 적 하나를 바탕으로 이름·체력·행동을 고정(데이터 파일은 건드리지 않는다). */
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

/** content 를 감싸 허수아비 적을 추가한 읽기 전용 뷰(원본은 그대로). */
export function tutorialContentV2(content) {
  const dummy = tutorialEnemyDef(content.getEnemy('EN_slime_slot'));
  const wrapped = Object.create(content);
  Object.defineProperty(wrapped, 'getEnemy', { value: (id) => (id === TUT_ENEMY_ID ? dummy : content.getEnemy(id)) });
  return wrapped;
}

export const tutorialPouch = () => TUT_POUCH_IDS.map((id, i) => ({ inst: `t${i}`, id, up: null }));

export function tutorialSetup() {
  return {
    rng: { toss: TUT_TOSS_SEED, bust: TUT_BUST_SEED, combat: TUT_COMBAT_SEED }, kind: 'normal', speciesId: TUT_SPECIES, relics: [],
    modifiers: { bustDamagePct: 0 }, // 연습판: 터져도 체력은 그대로
    player: { hp: TUT_HP, maxHp: TUT_HP }, pouch: tutorialPouch(), enemies: [TUT_ENEMY_ID], items: [],
  };
}

/** 전투 상태를 만들고 손·뽑을 더미를 계획된 순서로 바꾼다(손 1턴: TUT_HAND1, 나머지 5장이 2턴째 손). */
export function buildTutorialBattle(tcontent) {
  const { state } = createBattle(tcontent, tutorialSetup());
  const all = [...state.hand, ...state.drawPile];
  const take = (id) => { const k = all.findIndex((c) => c.id === id); return all.splice(k, 1)[0]; };
  const hand = TUT_HAND1.map(take);
  state.hand = hand;
  state.drawPile = all; // 남은 5장: 잽 2 · 껍질 2 · 다트 1 (순서는 그대로)
  return state;
}

/** 튜토리얼 런(메모리 전용): createRun 으로 만든 뒤 전투 상태를 끼워 넣는다. */
export function buildTutorialRunV2(tcontent) {
  const { run } = createRun(tcontent, { seed: 7, speciesId: TUT_SPECIES });
  return { ...run, relics: [], items: run.items.map(() => null), hp: TUT_HP, maxHp: TUT_HP, screen: 'battle', battle: buildTutorialBattle(tcontent), nodeId: null };
}

// ── 헤드리스 시뮬레이션 ──
/** 계획(1~2턴)을 엔진으로 돌려 본다. 반환 { ok, why, log }. UI 단계와 같은 순서·같은 강제값. */
export function simulate(content) {
  const tc = tutorialContentV2(content);
  let state = buildTutorialBattle(tc);
  const log = { busts: 0, hpAfterBust: null, tableAfterBust: null, heats: [], damage: 0, block: 0 };
  const bad = (why) => ({ ok: false, why, log });
  const act = (a, force) => {
    if (force && a.inst) { const f = forceTossV2(tc, state, a.inst, force); if (!f.ok) return null; }
    const r = dispatch(tc, state, a);
    if (r.events[0] && r.events[0].t === 'rejected') return null;
    state = r.state;
    return r.events;
  };
  const inst = (id, nth = 0) => state.hand.filter((c) => c.id === id)[nth] || null;
  const toss = (id, nth, force) => { const c = inst(id, nth); if (!c) return null; const ev = act({ type: 'toss', inst: c.inst }, force); if (ev) log.heats.push(state.player.heat); return ev; };
  if (!toss('BAS_jab', 0, FORCE.a)) return bad('jab1');
  if (!toss('BAS_jab', 0, FORCE.b)) return bad('jab2'); // 첫 잽이 판으로 갔으니 손의 다음 잽
  const hpBefore = state.player.hp;
  const evBust = toss('GLM_fortune_dart', 0, FORCE.burst);
  if (!evBust) return bad('burst');
  log.busts = state.stats.busts;
  log.hpAfterBust = state.player.hp - hpBefore;
  log.tableAfterBust = state.table.length;
  if (log.busts !== 1 || state.table.length !== 0 || state.player.heat !== 0 || log.hpAfterBust !== 0) return bad('bustResult');
  if (!toss('BAS_jab', 0, FORCE.safe)) return bad('jab3');
  if (!toss('BAS_shell', 0, FORCE.safe)) return bad('shell');
  const ev = act({ type: 'cashout' });
  if (!ev) return bad('cashout');
  log.events = ev;
  log.damage = ev.filter((e) => e.t === 'damage' && e.target === 'e0').reduce((a, e) => a + (e.amount || 0), 0);
  log.block = state.player.hp;
  if (state.turn !== 2 || state.outcome) return bad('turn2');
  return { ok: true, why: null, log, state };
}
