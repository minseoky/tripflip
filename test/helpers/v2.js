// Rules v2 테스트 헬퍼 (docs/API_CONTRACT_V2.md §17). src 를 정적 import 하지 않는다(동적 import 만) —
// 구현 전에도 이 모듈과 v1 테스트가 로드되어야 하기 때문이다(test/index.js 가 모든 *.test.js 를 한 프로세스에서 import).
// 근거: REDESIGN_V2 §4(규칙서)·부록 A(상수)·부록 B(경계 사례).
import { rngStateFor, mulberryNext } from './rng_stub.js';

// ---------------------------------------------------------------- 모듈 로더
// 없으면 Node 의 ERR_MODULE_NOT_FOUND 를 그대로 던진다(= "모듈 없음" 실패가 정상인 TDD 상태).
export async function loadV2() {
  return import('../../src/shared/v2/index.js');
}
export async function loadRules() {
  return import('../../src/shared/rules.js');
}

// ---------------------------------------------------------------- 효과·면·코인 빌더(v2 문법, API_CONTRACT_V2 §4.1·§5.1)
export const dmg = (n, extra = {}) => ({ op: 'damage', n, ...extra });
export const blk = (n, extra = {}) => ({ op: 'block', n, ...extra });
export const heal = (n, extra = {}) => ({ op: 'heal', n, ...extra });
export const heatOp = (n) => ({ op: 'heat', n });
export const cool = (n) => ({ op: 'cool', n });
export const draw = (n) => ({ op: 'draw', n });
export const flipOp = (target) => ({ op: 'flip', target });
export const cloneOp = (target, n) => (n === undefined ? { op: 'clone', target } : { op: 'clone', target, n });
export const applyOp = (status, n, extra = {}) => ({ op: 'apply', status, n, ...extra });

// face(heat, { instant, payout }) — text 는 시험용 고정 문구(엔진은 text 를 해석하지 않는다).
export function face(heat, { instant = [], payout = [], text = '시험' } = {}) {
  return { heat, instant, payout, text };
}

const RARITY_OF = { BAS: 'basic', CUR: 'curse', COM: 'common', UNC: 'uncommon', RAR: 'rare' };
const SPECIES_OF = { GLM: 'SP_glim', MOG: 'SP_moog' };

// coin(id, H, T, extra) — 접두로 rarity/species 를 정한다(검증 BAD_PREFIX 회피).
export function coin(id, H, T, extra = {}) {
  const pre = id.split('_')[0];
  const species = SPECIES_OF[pre] || null;
  return {
    id,
    name: id,
    rarity: RARITY_OF[pre] || 'common',
    species,
    heads: 50,
    jackpot: 2,
    tags: ['strike'],
    vanish: false,
    faces: { H, T },
    art: `coin_${id.toLowerCase()}`,
    ...extra,
  };
}

// ---------------------------------------------------------------- 최소 v2 콘텐츠(손으로 정의 — 엔진 단위 격리)
const COINS = [
  // 부록 A·REDESIGN §4.5 예시 코인
  coin('BAS_jab', face(2, { payout: [dmg(6)] }), face(1, { payout: [dmg(3)] }), {
    up: { H: { heat: 3, payout: [dmg(9)], text: '시험' }, T: { heat: 1, payout: [dmg(5)], text: '시험' } },
  }),
  coin('BAS_shell', face(0, { payout: [blk(6)] }), face(0, { payout: [blk(3)] }), {
    tags: ['guard'], up: { H: { heat: 0, payout: [blk(9)], text: '시험' } },
  }),
  coin('BAS_penny', face(0, { instant: [draw(1)] }), face(0, { instant: [cool(1)] }), { tags: ['trick'] }),
  coin('GLM_star', face(0, { instant: [applyOp('blessed', 1), draw(1)] }), face(0, { instant: [draw(1)] }), { heads: 60, tags: ['trick'] }),
  coin('MOG_spore', face(3, { payout: [dmg(9)] }), face(0, { payout: [dmg(2)] }), { heads: 40 }),
  // 포자 폭탄(앞 40%, H 🔥3 피해 9 / T 🔥0 피해 2) — REDESIGN §4.5 토스 4
  coin('COM_bomb', face(3, { payout: [dmg(9)] }), face(0, { payout: [dmg(2)] }), { heads: 40 }),
  coin('COM_zero', face(2, { payout: [dmg(6)] }), face(1, { payout: [dmg(3)] }), { jackpot: 0 }),
  coin('COM_guard0', face(0, { payout: [blk(6)] }), face(0, { payout: [blk(3)] }), { jackpot: 0, tags: ['guard'] }),
  coin('COM_calm', face(0, { instant: [cool(1)] }), face(0, { instant: [cool(2)] }), { jackpot: 0, tags: ['trick'] }),
  coin('COM_cooler2', face(0, { instant: [cool(2)] }), face(0, { instant: [cool(2)] }), { jackpot: 0, tags: ['trick'] }),
  coin('COM_heater', face(0, { instant: [heatOp(2)] }), face(0, { instant: [heatOp(2)] }), { jackpot: 0, tags: ['trick'] }),
  coin('UNC_mirror', face(0, { instant: [flipOp('prev')] }), face(0, { instant: [flipOp('choose')] }), { tags: ['trick'] }),
  coin('COM_flipme', face(2, { instant: [draw(1)], payout: [dmg(6)] }), face(1, { payout: [dmg(3)] })),
  coin('COM_cloner', face(1, { instant: [cloneOp('last')], payout: [dmg(4)] }), face(1, { payout: [dmg(3)] }), { tags: ['trick'] }),
  coin('COM_hammer', face(1, { payout: [dmg(4, { scale: { by: 'streak', mul: 2 } })] }), face(0, { payout: [blk(3, { scale: { by: 'streak' } })] }), { tags: ['strike', 'combo'] }),
  coin('COM_heatscale', face(0, { payout: [dmg(0, { scale: { by: 'heat', mul: 2 } })] }), face(0, { payout: [dmg(0, { scale: { by: 'heat', mul: 2 } })] }), { jackpot: 0 }),
  coin('COM_ifheat', face(0, { payout: [{ op: 'if', cond: { var: 'heat', op: '>=', value: 5 }, then: [dmg(10)], else: [dmg(1)] }] }),
    face(0, { payout: [{ op: 'if', cond: { var: 'heat', op: '>=', value: 5 }, then: [dmg(10)], else: [dmg(1)] }] }), { jackpot: 0 }),
  coin('COM_pattern', face(0, { instant: [{ op: 'if', cond: { pattern: 'HH' }, then: [draw(1)] }] }), face(0, {}), { tags: ['combo'] }),
  coin('COM_weakener', face(1, { payout: [dmg(4), applyOp('weak', 1)] }), face(1, { payout: [dmg(2), applyOp('vulnerable', 1)] })),
  coin('COM_multi', face(3, { payout: [dmg(3, { times: 3 })] }), face(0, { payout: [blk(4)] })),
  coin('COM_aoe', face(2, { payout: [dmg(4, { target: 'allEnemies' })] }), face(0, { payout: [blk(3)] })),
  coin('COM_blesser', face(0, { instant: [applyOp('blessed', 1)] }), face(0, { instant: [applyOp('ember', 1)] }), { tags: ['trick'] }),
  coin('COM_healer', face(0, { payout: [heal(4)] }), face(0, { payout: [heal(2)] }), { tags: ['guard'] }),
  coin('COM_once', face(2, { payout: [dmg(8)] }), face(1, { payout: [dmg(4)] }), { vanish: true }),
  // 와일드 코인(잭팟 50%) — REDESIGN §4.10
  coin('RAR_wild', face(2, { payout: [dmg(6)] }), face(0, { payout: [blk(6)] }), { jackpot: 50, tags: ['strike', 'guard'] }),
];

const SPECIES = [
  {
    id: 'SP_glim', name: '글림', subtitle: '시험', maxHp: 70, relic: 'REL_lucky_antenna',
    pouch: [{ id: 'BAS_jab', count: 4 }, { id: 'BAS_shell', count: 3 }, { id: 'BAS_penny', count: 1 }, { id: 'GLM_star', count: 2 }],
    modifiers: { headsBonus: 10 }, unlock: {}, sprite: 'species_glim', portrait: 'portrait_glim', desc: '앞면이 잘 나온다',
  },
  {
    id: 'SP_moog', name: '무그', subtitle: '시험', maxHp: 65, relic: 'REL_spore_cap',
    pouch: [{ id: 'BAS_jab', count: 5 }, { id: 'BAS_shell', count: 4 }, { id: 'MOG_spore', count: 1 }],
    modifiers: { safeHeat: 1, bustDamagePct: 0 }, unlock: {}, sprite: 'species_moog', portrait: 'portrait_moog', desc: '터져도 아프지 않다',
  },
];

const relic = (id, kind, extra) => ({ id, name: id, kind, text: '시험', art: `relic_${id.slice(4).toLowerCase()}`, ...extra });
const RELICS = [
  relic('REL_lucky_antenna', 'starter', { species: 'SP_glim', triggers: [{ on: 'combatStart', effects: [applyOp('blessed', 2)] }] }),
  relic('REL_spore_cap', 'starter', {
    species: 'SP_moog',
    triggers: [{ on: 'beforeCashout', effects: [{ op: 'if', cond: { var: 'heat', op: '>=', value: 5 }, then: [heal(2)] }] }],
  }),
  relic('REL_insurance', 'common', { triggers: [{ on: 'beforeBust', once: true, effects: [{ op: 'cancelBust' }] }] }),
  relic('REL_keep', 'common', { triggers: [{ on: 'beforeBust', effects: [{ op: 'keepTable' }] }] }),
  relic('REL_bust_alarm', 'common', { triggers: [{ on: 'beforeBust', effects: [blk(2)] }] }),
  relic('REL_bust_battery', 'common', { triggers: [{ on: 'afterBust', effects: [draw(1)] }] }),
  relic('REL_chill_stone', 'common', { modifiers: { safeHeat: 1 } }),
  relic('REL_hot_sauce', 'common', { modifiers: { multBonus: 10 } }),
  relic('REL_pre_heat', 'common', { triggers: [{ on: 'beforeCashout', effects: [heatOp(1)] }] }),
  relic('REL_laser', 'common', { triggers: [{ on: 'tossed', filter: { face: 'H' }, effects: [dmg(1)] }] }),
  relic('REL_ember_core', 'common', { triggers: [{ on: 'tossed', filter: { face: 'T' }, effects: [heatOp(1)] }] }),
  relic('REL_clone_on_toss', 'common', { triggers: [{ on: 'tossed', filter: { face: 'H' }, effects: [cloneOp('last')] }] }),
  relic('REL_clone_chain', 'common', { triggers: [{ on: 'cloned', effects: [cloneOp('last')] }] }),
  relic('REL_jackpot_drum', 'common', { triggers: [{ on: 'jackpot', effects: [blk(3)] }] }),
  relic('REL_flip_glove', 'common', { manual: { label: '뒤집기', perCombat: 1, effects: [flipOp('choose')] } }),
  relic('REL_monks_calm', 'boss', { modifiers: { noHeat: true, payoutBonus: 1 } }),
  relic('REL_heat_cap2', 'boss', { modifiers: { heatCap: 2 } }),
];

const ITEMS = [
  { id: 'ITM_cool_candy', name: '식힘 사탕', text: '시험', art: 'item_cool_candy', price: 40, target: 'none', effects: [cool(3)] },
  { id: 'ITM_mirror_candy', name: '거울 사탕', text: '시험', art: 'item_mirror_candy', price: 50, target: 'tableCoin', effects: [flipOp('choose')] },
  { id: 'ITM_firecracker', name: '폭죽', text: '시험', art: 'item_firecracker', price: 50, target: 'none', effects: [dmg(10)] },
];

const seq = (moves) => ({ type: 'sequence', moves, loop: true });
const enemy = (id, hp, moves, ai, extra = {}) => ({
  id, name: id, kind: id.startsWith('EL_') ? 'elite' : 'normal', act: 1, hp, size: id.startsWith('EL_') ? 'elite' : 'normal',
  moves, ai, art: `alien_${id.slice(3).toLowerCase()}`, ...extra,
});
const ENEMIES = [
  enemy('EN_dummy', 300, { poke: { name: '찌르기', effects: [dmg(1, { target: 'player' })] } }, seq(['poke'])),
  enemy('EN_idle', 300, { wait: { name: '대기', effects: [blk(1, { target: 'self' })] } }, seq(['wait'])),
  enemy('EN_slime_slot', 24, {
    chip: { name: '칩 던지기', effects: [dmg(7, { target: 'player' })] },
    guard: { name: '점액 막', effects: [blk(5, { target: 'self' })] },
  }, seq(['chip', 'guard'])),
  enemy('EN_hitter', 30, { smash: { name: '강타', effects: [dmg(10, { target: 'player' })] } }, seq(['smash'])),
  enemy('EN_double', 30, { twin: { name: '연타', effects: [dmg(3, { times: 2, target: 'player' })] } }, seq(['twin'])),
  enemy('EN_ember_imp', 30, { smolder: { name: '불씨 뿌리기', effects: [applyOp('ember', 2, { target: 'player' })] } }, seq(['smolder'])),
  enemy('EN_jinxer', 30, { hex: { name: '징크스', effects: [applyOp('jinx', 1, { target: 'player' })] } }, seq(['hex'])),
  enemy('EN_weakener', 30, { sap: { name: '기운 빼기', effects: [applyOp('weak', 1, { target: 'player' })] } }, seq(['sap'])),
  enemy('EN_spiky', 40, {
    curl: { name: '가시 말기', effects: [applyOp('spikes', 2, { target: 'self' })] },
    poke: { name: '찌르기', effects: [dmg(2, { target: 'player' })] },
  }, seq(['curl', 'poke'])),
  enemy('EL_brute', 40, { bash: { name: '박치기', effects: [dmg(6, { target: 'player' })] } }, seq(['bash'])),
];

// 열기 ≥ 5 로 턴을 넘기면 벌주는 보스(REDESIGN §6.5 핏 보스식 reactive, AI 조건 playerHeat)
const BOSSES = [
  {
    id: 'BOSS_test', name: '시험 보스', kind: 'boss', act: 1, hp: 60, size: 'boss', immune: [],
    moves: {
      jab: { name: '잽', effects: [dmg(5, { target: 'player' })] },
      punish: { name: '탐욕의 대가', effects: [dmg(9, { times: 2, target: 'player' })] },
    },
    ai: { type: 'reactive', rules: [{ when: { var: 'playerHeat', op: '>=', value: 5 }, move: 'punish' }], fallback: seq(['jab']) },
    art: 'boss_test',
  },
];

const ACT_ENC = { weak: [['EN_slime_slot']], strong: [['EN_slime_slot']], elite: [['EL_brute']], boss: ['BOSS_test'] };
const ENCOUNTERS = { 1: ACT_ENC, 2: ACT_ENC, 3: ACT_ENC, 4: { weak: [], strong: [], elite: [['EL_brute']], boss: ['BOSS_test'] } };

const EVENTS = [
  {
    id: 'EV_test', name: '시험 이벤트', art: 'event_test', text: ['시험.'],
    choices: [
      { label: '골드 받기', effects: [{ op: 'gold', n: 10 }], resultText: '받았다.' },
      { label: '떠나기', effects: [], resultText: '떠났다.' },
    ],
  },
];

const ROWS = ['combatWeak', 'combatWeakOrEvent', 'shopGuaranteed', 'eliteGuaranteed', 'restGuaranteed', 'combatStrongOrEvent', 'eliteGuaranteed', 'shopGuaranteed', 'shopOrRestOnly'];
const ACTS = [1, 2, 3].map((n) => ({
  id: `ACT_${n}`, n, title: `시험 ${n}막`, rows: 10, rowTemplates: ROWS, bg: `bg_act${n}`, bgm: `bgm_act${n}`, bossBgm: 'bgm_boss', shopkeeper: 'npc_octo_dealer',
})).concat([{ id: 'ACT_4', n: 4, title: '시험 최종막', rows: 3, rowTemplates: ['rest', 'elite'], bg: 'bg_final', bgm: 'bgm_house', bossBgm: 'bgm_house', shopkeeper: 'npc_octo_dealer' }]);

const RAW = {
  coins: { coins: COINS },
  species: { species: SPECIES },
  relics: { relics: RELICS },
  items: { items: ITEMS },
  enemies: { enemies: ENEMIES, encounters: ENCOUNTERS },
  bosses: { bosses: BOSSES },
  events: { events: EVENTS },
  acts: { acts: ACTS, doses: [] },
  achievements: { achievements: [] },
  // 적 체력 전역 배율(§6.5 첫 패스 80/85)을 100 으로 — 엔진 단위 테스트의 수치를 원본 그대로 두기 위해
  constants: { ENEMY_HP_PCT: 100, BOSS_HP_PCT: 100 },
};
const FROZEN = JSON.stringify(RAW);

// 매 호출 새 깊은 복사본. edit(raw) 가 값을 반환하면 그것을 쓴다.
export function v2Raw(edit) {
  let raw = JSON.parse(FROZEN);
  if (typeof edit === 'function') {
    const r = edit(raw);
    if (r) raw = r;
  }
  return raw;
}

export const V2_IDS = Object.freeze({
  coins: Object.freeze(COINS.map((c) => c.id)),
  relics: Object.freeze(RELICS.map((r) => r.id)),
  items: Object.freeze(ITEMS.map((i) => i.id)),
  enemies: Object.freeze(ENEMIES.map((e) => e.id)),
  // 퍼저용: 데미지를 주는 적(전투가 끝나게) / 퍼저에 넣을 유물(시작 유물 제외)
  fuzzEnemies: Object.freeze(['EN_slime_slot', 'EN_hitter', 'EN_double', 'EN_ember_imp', 'EN_jinxer', 'EN_weakener', 'EN_spiky', 'EL_brute']),
  fuzzRelics: Object.freeze(RELICS.filter((r) => r.kind !== 'starter').map((r) => r.id)),
});

// ---------------------------------------------------------------- 전투 입력
export function makePouchV2(ids, { up = {}, merged = [] } = {}) {
  return ids.map((id, i) => {
    const isMerged = merged.includes(i);
    const u = isMerged ? { H: 1, T: 1 } : { H: 0, T: 0, ...(up[i] || {}) };
    return { inst: `k${i + 1}`, id, up: { H: u.H ? 1 : 0, T: u.T ? 1 : 0 }, merged: isMerged };
  });
}

// 기본: seed 12345, 종족 없음, 70/70, 주머니 BAS_jab×5(손 5장 = 주머니 전부), 적 EN_dummy(HP 300, 공격 1).
export function makeV2Setup(overrides = {}) {
  return {
    seed: 12345,
    rng: null,
    kind: 'normal',
    speciesId: null,
    player: { hp: 70, maxHp: 70 },
    pouch: makePouchV2(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']),
    enemies: ['EN_dummy'],
    relics: [],
    items: [null, null, null],
    modifiers: null,
    extraModifiers: [],
    enemyScale: { hpPct: 100, bossHpPct: 100, bossDmgPct: 100, strength: 0, houseHp: null, sealRelic: false },
    playerStatus: {},
    flags: [],
    ...overrides,
  };
}

// createBattle → structuredClone → patch(s)(계약 필드만 고친다) → s
export function startV2(V, C, setupOverrides = {}, patch = null) {
  const { state } = V.createBattle(C, makeV2Setup(setupOverrides));
  const s = structuredClone(state);
  if (patch) patch(s);
  return s;
}

// ---------------------------------------------------------------- 난수 고정(실제 mulberry32 상태)
// 면: H = r1 99(≥ pJ ≤ 50) · r2 0(< pH ≥ 5) / T = r1 99 · r2 99(≥ pH ≤ 95) / J = r1 0(< pJ, pJ ≥ 1 필요)
// 판정: 터짐 = r 0(p > 0 이면 항상 터짐) / 안전 = r 99(p ≤ 90 이면 항상 안전)
export const FACE_R = Object.freeze({ H: Object.freeze([99, 0]), T: Object.freeze([99, 99]), J: Object.freeze([0]) });
const stateCache = new Map();
export function stateFor(percents) {
  const k = percents.join(',');
  if (!stateCache.has(k)) stateCache.set(k, rngStateFor(percents));
  return stateCache.get(k);
}
export function forceFace(s, f) {
  s.rng.toss = stateFor(FACE_R[f]);
  return s;
}
export function forceBust(s, bust) {
  s.rng.bust = stateFor([bust ? 0 : 99]);
  return s;
}
// mulberry32 상태를 n 스텝 진행한 상태(소비 개수 단언용)
export function advanceState(state, n) {
  let st = state >>> 0;
  for (let i = 0; i < n; i++) st = mulberryNext(st).state;
  return st;
}
// 실제 mulberry32 Rng(계약 v1 §3 메서드 일부) — peekFaces 대조용
export function mulberryRng(state) {
  let st = state >>> 0;
  const rng = {
    next() {
      const r = mulberryNext(st);
      st = r.state;
      return r.value;
    },
    pct() {
      return Math.floor(rng.next() * 100);
    },
    getState: () => st,
    setState(x) {
      st = x >>> 0;
    },
  };
  return rng;
}

// inst 코인을 면 f 로 착지시키고(판정 결과 bust 로 고정) 던진다. 입력 s 는 바꾸지 않는다.
export function tossAs(V, C, s, inst, f, { bust = false, target } = {}) {
  const x = structuredClone(s);
  forceFace(x, f);
  forceBust(x, bust);
  const action = { type: 'toss', inst };
  if (target !== undefined) action.target = target;
  const res = V.dispatch(C, x, action);
  return { ...res, before: x };
}

// 손의 i 번째 코인 inst
export const handInst = (s, i = 0) => s.hand[i].inst;

// 손에 ids 코인이 (이 순서로 앞에) 있도록 손·드로우 더미를 재배치한다(손 장수 유지). 셔플 결과에 기대지 않기 위해.
export function arrangeHand(s, ids) {
  const pool = [...s.hand, ...s.drawPile];
  const n = s.hand.length;
  const hand = [];
  for (const id of ids) {
    const i = pool.findIndex((c) => c.id === id);
    if (i < 0) throw new Error(`arrangeHand: ${id} 가 손·드로우 더미에 없다`);
    hand.push(pool.splice(i, 1)[0]);
  }
  while (hand.length < n && pool.length) hand.push(pool.shift());
  s.hand = hand;
  s.drawPile = pool;
  return s;
}

// ---------------------------------------------------------------- 불변 조건(API_CONTRACT_V2 §11)
const STATUS_RANGE_V2 = {
  strength: [-99, 99], weak: [0, 99], vulnerable: [0, 99], melt: [0, 99], spikes: [0, 99], blessed: [0, 6], jinx: [0, 6], ember: [0, 5],
};
const REMOVED_PLAYER_KEYS = ['mojo', 'luck', 'luckBase', 'trip', 'tripSafe', 'callsLeft', 'visions', 'foresight', 'vibeShield'];

function checkStatuses(errs, who, statuses) {
  if (!statuses || typeof statuses !== 'object') {
    errs.push(`${who}.statuses 가 객체가 아니다`);
    return;
  }
  for (const [k, v] of Object.entries(statuses)) {
    const r = STATUS_RANGE_V2[k];
    if (!r) errs.push(`${who}: v2 에 없는 상태 ${k}`);
    else if (!Number.isInteger(v) || v < r[0] || v > r[1]) errs.push(`${who}: 상태 ${k}=${v} 범위 밖`);
    if (v === 0) errs.push(`${who}: 값 0 인 상태 키 ${k}`);
  }
}

export function checkV2Invariants(state, { pouchInsts = null } = {}) {
  const errs = [];
  const piles = ['hand', 'drawPile', 'discardPile', 'vanishPile', 'table'];
  const seen = new Map();
  for (const p of piles) {
    if (!Array.isArray(state[p])) {
      errs.push(`${p} 가 배열이 아니다`);
      continue;
    }
    for (const c of state[p]) {
      if (seen.has(c.inst)) errs.push(`inst ${c.inst} 가 ${seen.get(c.inst)} 와 ${p} 에 중복`);
      seen.set(c.inst, p);
    }
  }
  if (pouchInsts) {
    for (const inst of pouchInsts) if (!seen.has(inst)) errs.push(`주머니 inst ${inst} 가 어느 더미에도 없다`);
    for (const inst of seen.keys()) if (!pouchInsts.includes(inst) && !/^t\d+$/.test(inst)) errs.push(`출처 불명 inst ${inst}`);
  }
  const m = state.modifiers || {};
  const pl = state.player || {};
  const intIn = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  if (state.v !== 2) errs.push(`state.v = ${state.v} (2 여야 한다)`);
  if (state.rulesVersion !== 2) errs.push(`state.rulesVersion = ${state.rulesVersion}`);
  if (!intIn(pl.heat, 0, 10)) errs.push(`heat ${pl.heat} 범위 밖`);
  if (!intIn(pl.hp, 0, pl.maxHp)) errs.push(`hp ${pl.hp} 범위 밖(maxHp ${pl.maxHp})`);
  if (!Number.isInteger(pl.block) || pl.block < 0) errs.push(`block ${pl.block}`);
  if (!Number.isInteger(pl.jinxShield) || pl.jinxShield < 0) errs.push(`jinxShield ${pl.jinxShield}`);
  for (const k of REMOVED_PLAYER_KEYS) if (k in pl) errs.push(`player.${k} 는 v2 에서 삭제된 필드`);
  checkStatuses(errs, 'player', pl.statuses);
  if (Array.isArray(state.hand) && state.hand.length > 10 + (m.handMax || 0)) errs.push(`손 ${state.hand.length}장 > 상한`);
  if (Array.isArray(state.table)) {
    if (state.table.length > 10 + (m.tableMax || 0)) errs.push(`판 ${state.table.length}장 > 상한`);
    for (const c of state.table) {
      if (!['H', 'T', 'J'].includes(c.face)) errs.push(`판 코인 ${c.inst} face ${c.face}`);
      if (!intIn(c.heatAdded, 0, 3)) errs.push(`판 코인 ${c.inst} heatAdded ${c.heatAdded}`);
      for (const k of ['called', 'hit', 'miss', 'pushed', 'streakAt']) if (k in c) errs.push(`판 코인 ${c.inst} 에 v1 필드 ${k}`);
    }
  }
  const alive = (state.enemies || []).filter((e) => e.alive);
  if (alive.length > 3) errs.push(`생존 적 ${alive.length} > 3`);
  if (new Set(alive.map((e) => e.slot)).size !== alive.length) errs.push('생존 적 slot 중복');
  for (const e of state.enemies || []) {
    if (!intIn(e.hp, 0, e.maxHp)) errs.push(`${e.instId}: hp ${e.hp} 범위 밖`);
    if (!Number.isInteger(e.block) || e.block < 0) errs.push(`${e.instId}: block 음수`);
    checkStatuses(errs, e.instId, e.statuses);
  }
  const over = state.phase === 'over';
  if (over !== (state.outcome !== null)) errs.push(`phase(${state.phase}) 와 outcome(${state.outcome}) 불일치`);
  if (over !== (state.result !== null && state.result !== undefined)) errs.push('phase over 와 result 불일치');
  if (state.pending === null && Array.isArray(state.queue) && state.queue.length > 0) errs.push('pending 이 null 인데 queue 가 비어 있지 않다');
  return errs;
}

// ---------------------------------------------------------------- 퍼저
// 결정론 선택기(mulberry32). 테스트 안에서만 쓴다.
export function seededPicker(seed) {
  let st = seed >>> 0;
  const next = () => {
    const r = mulberryNext(st);
    st = r.state;
    return r.value;
  };
  return {
    next,
    int: (n) => Math.floor(next() * n),
    pick(arr) {
      return arr[Math.floor(next() * arr.length)];
    },
  };
}

// 한 액션의 이벤트 묶음 순서 검사(API_CONTRACT_V2 §8.2). 위반 메시지 배열.
export function checkEventOrder(action, events) {
  const errs = [];
  if (events.length && events[0].t === 'rejected') return errs;
  const idx = (t) => events.findIndex((e) => e.t === t);
  const all = (t) => events.map((e, i) => (e.t === t ? i : -1)).filter((i) => i >= 0);
  if (action.type === 'toss' && events[0] && events[0].t !== 'toss') errs.push(`toss 행동의 첫 이벤트가 ${events[0].t}`);
  const checks = all('bustCheck');
  if (action.type === 'toss' || action.type === 'choose') {
    // 토스 1회당 판정 1회. choose 는 선택으로 멈춘 이전 토스의 판정을 마저 치르므로 한 번 더 허용(INT1).
    const tosses = events.filter((e) => e.t === 'toss').length + (action.type === 'choose' ? 1 : 0);
    if (checks.length > Math.max(1, tosses)) errs.push(`한 토스에 bustCheck ${checks.length}회`);
  }
  for (const bi of all('bust')) {
    if (!events.slice(0, bi).some((e) => e.t === 'bustCheck' && e.bust === true)) errs.push('bust 앞에 bustCheck{bust:true} 가 없다');
  }
  for (const ci of checks) {
    const tIdx = idx('toss');
    if (action.type === 'toss' && tIdx > ci) errs.push('bustCheck 가 toss 보다 앞');
  }
  const cs = idx('cashoutStart');
  if (cs >= 0) {
    const ce = idx('cashoutEnd');
    const pays = all('payout').filter((i) => {
      const e = events[i];
      return !e.half;
    });
    if (ce >= 0) {
      for (const p of pays) if (p < cs || p > ce) errs.push('payout 이 cashoutStart..cashoutEnd 밖');
      const te = events.findIndex((e, i) => i > ce && e.t === 'turnEnd' && e.side === 'player');
      const over = events.some((e) => e.t === 'victory' || e.t === 'defeat');
      if (te < 0 && !over) errs.push('cashoutEnd 뒤 turnEnd{player} 없음');
    }
  }
  return errs;
}

// 무작위 합법 행동으로 전투 하나를 돌린다. 매 행동 뒤 onStep(state, action, events) 호출.
// 반환: { state, actions, steps }. legalActions 의 행동이 거부되면 throw(합법 ⇒ 수락 속성).
export function fuzzBattle(V, C, setup, seed, { maxActions = 150, onStep = null } = {}) {
  const pick = seededPicker(seed);
  let { state } = V.createBattle(C, setup);
  const actions = [];
  let steps = 0;
  while (state.phase !== 'over' && steps < maxActions) {
    const legal = V.legalActions(C, state);
    if (!legal.length) throw new Error(`legalActions 가 비었는데 phase=${state.phase}`);
    const action = pick.pick(legal);
    const res = V.dispatch(C, state, action);
    if (res.events[0] && res.events[0].t === 'rejected') {
      throw new Error(`합법 행동이 거부됨: ${JSON.stringify(action)} → ${res.events[0].reason}`);
    }
    actions.push(action);
    if (onStep) onStep(res.state, action, res.events);
    state = res.state;
    steps++;
  }
  return { state, actions, steps };
}

// 상태에서 행동열을 재생한다(결정론 검사용).
export function replay(V, C, state, actions) {
  let s = state;
  const evs = [];
  for (const a of actions) {
    const r = V.dispatch(C, s, a);
    evs.push(r.events);
    s = r.state;
  }
  return { state: s, events: evs };
}

// 효과 트리 순회(이전 결과 전수 검사용)
export function walkEffects(effects, fn) {
  for (const e of effects || []) {
    if (!e || typeof e !== 'object') continue;
    fn(e);
    walkEffects(e.then, fn);
    walkEffects(e.else, fn);
    walkEffects(e.effects, fn);
  }
}
