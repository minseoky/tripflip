// 테스트용 소형 콘텐츠 (계약서 §19). RawContent 모양(계약서 §4.1), 값은 GDD·RULES·DATA_SCHEMA 예시와 같다.
// fixtureRaw() 는 매번 새 깊은 복사본을 반환하므로 테스트 안에서 자유롭게 고쳐 써도 된다.
// O0 소유 — 테스트 작성자는 수정하지 말고 반환값을 고쳐 쓸 것(fixtureContent(raw => …)).
// src 를 import 하지 않는다.

const dmg = (n, extra = {}) => ({ op: 'damage', n, ...extra });
const blk = (n, extra = {}) => ({ op: 'block', n, ...extra });

const COINS = [
  // ---- 기본(basic) — RULES §16.1, GDD §7.1 ----
  {
    id: 'BAS_jab', name: '네온 잽', rarity: 'basic', species: null, cost: 1, heads: 50, edge: 2, trip: 1, tags: ['strike'],
    faces: { H: { payout: [dmg(6)], text: '피해 6' }, T: { payout: [dmg(3)], text: '피해 3' } },
    up: { H: { payout: [dmg(9)], text: '피해 9' }, T: { payout: [dmg(5)], text: '피해 5' } },
    art: 'coin_bas_jab',
  },
  {
    id: 'BAS_shell', name: '껍질 방패', rarity: 'basic', species: null, cost: 1, heads: 50, edge: 2, trip: 1, tags: ['guard'],
    faces: { H: { payout: [blk(6)], text: '방어 6' }, T: { payout: [blk(3)], text: '방어 3' } },
    up: { H: { payout: [blk(9)], text: '방어 9' }, T: { payout: [blk(5)], text: '방어 5' } },
    art: 'coin_bas_shell',
  },
  {
    id: 'BAS_penny', name: '행운 페니', rarity: 'basic', species: null, cost: 0, heads: 50, edge: 2, trip: 1, tags: ['luck'],
    faces: {
      H: { instant: [{ op: 'luck', n: 10 }, { op: 'draw', n: 1 }], text: '행운 +10, 드로우 1' },
      T: { instant: [{ op: 'luck', n: 5 }], text: '행운 +5' },
    },
    up: {
      H: { instant: [{ op: 'luck', n: 15 }, { op: 'draw', n: 1 }], text: '행운 +15, 드로우 1' },
      T: { instant: [{ op: 'luck', n: 10 }], text: '행운 +10' },
    },
    art: 'coin_bas_penny',
  },
  // ---- 저주 — DATA_SCHEMA §4.3 ----
  {
    id: 'CUR_lead_slug', name: '납 조각', rarity: 'curse', species: null, cost: 0, heads: 50, tags: ['trip'],
    faces: { H: { text: '없음' }, T: { instant: [{ op: 'trip', n: 1 }, { op: 'luck', n: -5 }], text: '트립 +1, 행운 −5' } },
    art: 'coin_cur_lead_slug',
  },
  // ---- 종족 전용(글림) — GDD §7.2 ----
  {
    id: 'GLM_star_chart', name: '별자리표', rarity: 'common', species: 'SP_glim', cost: 0, heads: 60, edge: 2, trip: 1, tags: ['luck'],
    faces: {
      H: { instant: [{ op: 'luck', n: 15 }, { op: 'draw', n: 1 }], text: '행운 +15, 드로우 1' },
      T: { instant: [{ op: 'luck', n: 5 }], text: '행운 +5' },
    },
    up: {
      H: { instant: [{ op: 'luck', n: 20 }, { op: 'draw', n: 1 }], text: '행운 +20, 드로우 1' },
      T: { instant: [{ op: 'luck', n: 10 }], text: '행운 +10' },
    },
    art: 'coin_glm_star_chart',
  },
  // ---- 일반 — RULES §16.4 ----
  {
    id: 'COM_streak_hammer', name: '연타 망치', rarity: 'common', species: null, cost: 1, heads: 50, edge: 2, trip: 1, tags: ['strike', 'combo'],
    faces: {
      H: { payout: [dmg(4, { scale: { by: 'streak', mul: 2 } })], text: '피해 4 + 공명 ×2' },
      T: { payout: [blk(3, { scale: { by: 'streak', mul: 1 } })], text: '방어 3 + 공명' },
    },
    up: {
      H: { payout: [dmg(6, { scale: { by: 'streak', mul: 2 } })], text: '피해 6 + 공명 ×2' },
      T: { payout: [blk(5, { scale: { by: 'streak', mul: 1 } })], text: '방어 5 + 공명' },
    },
    art: 'coin_com_streak_hammer',
  },
  // ---- 희귀(uncommon) — RULES §16.2 ----
  {
    id: 'UNC_mirror', name: '거울 코인', rarity: 'uncommon', species: null, cost: 0, heads: 50, edge: 2, trip: 1, tags: ['trick'],
    faces: {
      H: { instant: [{ op: 'flip', target: 'prev' }], text: '앞 코인 뒤집기' },
      T: { instant: [{ op: 'retoss', target: 'prev' }], text: '앞 코인 재던지기' },
      E: { instant: [{ op: 'flip', target: 'allTails' }], text: '테이블의 뒷면 전부 앞면으로' },
    },
    up: {
      H: { instant: [{ op: 'flip', target: 'choose' }], text: '코인 하나 뒤집기' },
      T: { instant: [{ op: 'retoss', target: 'prev' }, { op: 'draw', n: 1 }], text: '앞 코인 재던지기, 드로우 1' },
    },
    art: 'coin_unc_mirror',
  },
  // ---- 전설(rare) — RULES §16.3, DATA_SCHEMA §4.2 ----
  {
    id: 'RAR_third_eye', name: '세 번째 눈', rarity: 'rare', species: null, cost: 2, heads: 50, edge: 2, trip: 1, tags: ['vision'],
    faces: {
      H: { instant: [{ op: 'vision', triggers: [{ on: 'tossed', filter: { face: 'H' }, effects: [{ op: 'luck', n: 5 }] }] }], text: '비전: 앞면이 나올 때마다 행운 +5' },
      T: { instant: [{ op: 'vision', triggers: [{ on: 'tossed', filter: { face: 'T' }, effects: [{ op: 'trip', n: -1 }] }] }], text: '비전: 뒷면이 나올 때마다 트립 −1' },
    },
    up: {
      H: { instant: [{ op: 'vision', triggers: [{ on: 'tossed', filter: { face: 'H' }, effects: [{ op: 'luck', n: 8 }] }] }], text: '비전: 앞면이 나올 때마다 행운 +8' },
      T: { instant: [{ op: 'vision', triggers: [{ on: 'tossed', filter: { face: 'T' }, effects: [{ op: 'trip', n: -1 }, { op: 'draw', n: 1 }] }] }], text: '비전: 뒷면마다 트립 −1, 드로우 1' },
    },
    art: 'coin_rar_third_eye',
  },
  {
    id: 'RAR_golden_edge', name: '황금 가장자리', rarity: 'rare', species: null, cost: 1, heads: 50, edge: 20, trip: 1, tags: ['edge', 'strike', 'guard'],
    faces: {
      H: { payout: [dmg(6)], text: '피해 6' },
      T: { payout: [blk(6)], text: '방어 6' },
      E: { instant: [{ op: 'mojo', n: 1 }], payout: [dmg(12), blk(12)], text: '피해 12·방어 12·모조 +1' },
    },
    up: {
      H: { payout: [dmg(9)], text: '피해 9' },
      T: { payout: [blk(9)], text: '방어 9' },
      E: { payout: [dmg(18), blk(18)], text: '피해 18·방어 18·모조 +1' },
    },
    unlock: { ach: 'ACH_edge_10' },
    art: 'coin_rar_golden_edge',
  },
];

const SPECIES = [
  {
    id: 'SP_glim', name: '글림', subtitle: '확률 조작형', maxHp: 70, relic: 'REL_lucky_antenna',
    pouch: [
      { id: 'BAS_jab', count: 3 }, { id: 'BAS_shell', count: 2 }, { id: 'BAS_penny', count: 1 }, { id: 'GLM_star_chart', count: 4 },
    ],
    modifiers: { luckBase: 10, calls: 1 },
    unlock: {},
    sprite: 'species_glim', portrait: 'portrait_glim', desc: '행운 +10, 턴당 콜 2회.',
  },
];

const RELICS = [
  {
    id: 'REL_lucky_antenna', name: '행운 안테나', kind: 'starter', species: 'SP_glim', text: '전투 시작 시 축복 1.', art: 'relic_lucky_antenna',
    triggers: [{ on: 'combatStart', effects: [{ op: 'apply', status: 'blessed', n: 1, target: 'player' }] }],
  },
  {
    id: 'REL_insurance', name: '트립 보험 증서', kind: 'common', text: '전투마다 첫 배드 트립을 무효로 한다.', art: 'relic_insurance',
    triggers: [{ on: 'beforeBust', once: true, effects: [{ op: 'cancelBust' }] }],
  },
  {
    id: 'REL_mojo_jar', name: '모조 단지', kind: 'common', text: '턴당 모조 +1, 안전선 −1.', art: 'relic_mojo_jar',
    modifiers: { mojoPerTurn: 1, tripSafe: -1 },
  },
  {
    id: 'REL_monks_calm', name: '수도승의 고요', kind: 'boss', text: '트립이 오르지 않는다. 모든 payout 첫 수치 +3.', art: 'relic_monks_calm',
    modifiers: { noTrip: true, payoutBonus: 3 },
  },
];

const ITEMS = [
  { id: 'ITM_trip_candy', name: '트립 캔디', text: '트립 −3.', art: 'item_trip_candy', price: 40, target: 'none', effects: [{ op: 'trip', n: -3 }] },
  { id: 'ITM_mirror_candy', name: '거울 사탕', text: '코인 하나를 뒤집는다.', art: 'item_mirror_candy', price: 50, target: 'tableCoin', effects: [{ op: 'flip', target: 'choose' }] },
];

const ENEMIES = [
  {
    id: 'EN_slime_slot', name: '점액 슬롯', kind: 'normal', act: 1, hp: 24, size: 'normal',
    moves: {
      chip: { name: '칩 던지기', effects: [dmg(7, { target: 'player' })] },
      guard: { name: '점액 막', effects: [blk(5, { target: 'self' })] },
    },
    ai: { type: 'sequence', moves: ['chip', 'guard'], loop: true },
    art: 'alien_slime_slot',
  },
  {
    id: 'EN_drip_bat', name: '물방울 박쥐', kind: 'normal', act: 1, hp: 16, size: 'normal',
    moves: {
      drip: { name: '물방울 연타', effects: [dmg(3, { times: 2, target: 'player' })] },
      jinx: { name: '젖은 눈길', effects: [{ op: 'apply', status: 'jinx', n: 1, target: 'player' }] },
    },
    ai: { type: 'weighted', moves: [{ id: 'drip', w: 3, maxRepeat: 2 }, { id: 'jinx', w: 2, maxRepeat: 1 }] },
    art: 'alien_drip_bat',
  },
  {
    id: 'EL_moon_rabbit', name: '달 토끼', kind: 'elite', act: 1, hp: 60, size: 'elite',
    moves: {
      hop: { name: '절구 내려치기', effects: [dmg(8, { target: 'player' })] },
      stare: { name: '달빛 응시', effects: [{ op: 'luck', n: -15 }] },
      pump: { name: '떡 먹기', effects: [{ op: 'apply', status: 'strength', n: 2, target: 'self' }] },
    },
    ai: { type: 'sequence', moves: ['hop', 'stare', 'hop', 'pump'], loop: true },
    art: 'alien_moon_rabbit',
  },
];

// RULES §16.5 그대로
const BOSSES = [
  {
    id: 'BOSS_the_house', name: '하우스', kind: 'boss', act: 4, hp: 320, size: 'boss', immune: ['stun'],
    moves: {
      rake: { name: '판돈 회수', effects: [dmg(14, { target: 'player' })] },
      rig: { name: '조작된 동전', effects: [{ op: 'apply', status: 'hex', n: 2, target: 'player' }, { op: 'luck', n: -15 }] },
      rules: { name: '하우스 룰', effects: [{ op: 'apply', status: 'glitch', n: 2, target: 'player' }, blk(15, { target: 'self' })] },
      tilt: { name: '틸트 유도', effects: [{ op: 'apply', status: 'tilt', n: 2, target: 'player' }, dmg(8, { target: 'player' })] },
      punish: { name: '탐욕의 대가', effects: [dmg(9, { times: 3, target: 'player' })] },
      deal: { name: '새 판', hidden: true, effects: [{ op: 'heal', n: 20, target: 'self' }, { op: 'apply', status: 'strength', n: 2, target: 'self' }] },
      rake2: { name: '판돈 회수', effects: [dmg(18, { target: 'player' })] },
    },
    ai: {
      type: 'reactive',
      rules: [
        { when: { var: 'lastTurnBusts', op: '>=', value: 1 }, move: 'punish' },
        { when: { var: 'playerLuck', op: '>=', value: 20 }, move: 'rules' },
      ],
      fallback: {
        type: 'phased',
        phases: [
          { id: 'p1', until: { var: 'hpPct', op: '<=', value: 50 }, ai: { type: 'sequence', loop: true, moves: ['rig', 'rake', 'tilt', 'rake'] } },
          {
            id: 'p2', until: { var: 'hpPct', op: '<=', value: 18 },
            onEnter: [{ op: 'apply', status: 'strength', n: 2, target: 'self' }],
            ai: { type: 'sequence', loop: true, moves: ['deal', 'punish', 'rig', 'rake'] },
          },
          {
            id: 'p3',
            onEnter: [{ op: 'apply', status: 'strength', n: 3, target: 'self' }, { op: 'apply', status: 'tilt', n: 2, target: 'player' }],
            ai: { type: 'sequence', loop: true, moves: ['rake2', 'rules'] },
          },
        ],
      },
    },
    triggers: [{ on: 'playerEdge', effects: [dmg(5, { nonAttack: true, target: 'player' })] }],
    art: 'boss_the_house',
  },
];

const ACT_ENC = {
  weak: [['EN_slime_slot'], ['EN_drip_bat']],
  strong: [['EN_slime_slot', 'EN_drip_bat']],
  elite: [['EL_moon_rabbit']],
  boss: ['BOSS_the_house'],
};
const ENCOUNTERS = {
  1: ACT_ENC, 2: ACT_ENC, 3: ACT_ENC,
  4: { weak: [], strong: [], elite: [['EL_moon_rabbit']], boss: ['BOSS_the_house'] },
};

// DATA_SCHEMA §8 예시 그대로
const EVENTS = [
  {
    id: 'EV_street_flipper', name: '길거리 플리퍼', art: 'event_street_flipper',
    text: ['눈이 세 개인 외계인이 코인을 튕기며 말한다. "앞이냐 뒤냐. 30 걸어."'],
    choices: [
      {
        label: '30골드 걸기 (맞으면 90골드)', require: { var: 'gold', op: '>=', value: 30 },
        effects: [{ op: 'gold', n: -30 }],
        chance: {
          p: 0.5, effects: [{ op: 'gold', n: 90 }], resultText: '맞았다! 외계인이 눈 세 개를 다 감는다.',
          else: [], elseText: '틀렸다. 외계인이 코인을 삼킨다.', tossFx: true,
        },
        resultText: '',
      },
      { label: '거절', effects: [], resultText: '"운이 없는 게 아니라 용기가 없는 거야."' },
    ],
  },
];

const ROW_TEMPLATES_ACT = [
  'combatWeak', 'combatWeakOrEvent', 'shopGuaranteed', 'eliteGuaranteed', 'restGuaranteed',
  'combatStrongOrEvent', 'eliteGuaranteed', 'shopGuaranteed', 'shopOrRestOnly',
];
const ACTS = [
  { id: 'ACT_1', n: 1, title: '용해하는 버섯 달', rows: 10, rowTemplates: ROW_TEMPLATES_ACT, bg: 'bg_act1', bgm: 'bgm_act1', bossBgm: 'bgm_boss', shopkeeper: 'npc_octo_dealer' },
  { id: 'ACT_2', n: 2, title: '만화경 사막', rows: 10, rowTemplates: ROW_TEMPLATES_ACT, bg: 'bg_act2', bgm: 'bgm_act2', bossBgm: 'bgm_boss', shopkeeper: 'npc_octo_dealer' },
  { id: 'ACT_3', n: 3, title: '글리치 성당', rows: 10, rowTemplates: ROW_TEMPLATES_ACT, bg: 'bg_act3', bgm: 'bgm_act3', bossBgm: 'bgm_boss', shopkeeper: 'npc_octo_dealer' },
  { id: 'ACT_4', n: 4, title: '공허 카지노', rows: 3, rowTemplates: ['rest', 'elite'], bg: 'bg_final', bgm: 'bgm_house', bossBgm: 'bgm_house', shopkeeper: 'npc_octo_dealer' },
];

// GDD §6.5 (도즈 8 저주는 픽스처에 있는 CUR_lead_slug 로 대체)
const DOSES = [
  { n: 1, text: '적 체력 +10%', enemyHpPct: 110 },
  { n: 2, text: '정예 1 추가', extraElite: true },
  { n: 3, text: '시작 골드 60', startGold: 60 },
  { n: 4, text: '안전선 −1', modifiers: { tripSafe: -1 } },
  { n: 5, text: '보스 체력 +20%, 피해 +10%', bossHpPct: 120, bossDmgPct: 110 },
  { n: 6, text: '휴식 회복 20%', restHealPct: 20 },
  { n: 7, text: '가장자리 기본 1%', edgeBase: 1 },
  { n: 8, text: '턴당 콜 −1, 저주로 시작', modifiers: { calls: -1 }, startCurse: 'CUR_lead_slug' },
  { n: 9, text: '적 힘 +1', enemyStrength: 1 },
  { n: 10, text: '하우스 체력 400, 유물 봉인', houseHp: 400, sealRelic: true },
];

const ACHIEVEMENTS = [
  { id: 'ACH_first_flip', name: '첫 플립', text: '코인을 1회 던진다.', icon: 'badge_first_flip', cond: { stat: 'tosses', op: '>=', value: 1, scope: 'run' } },
  {
    id: 'ACH_edge_10', name: '가장자리 수집가', text: '한 런에서 가장자리 10회.', icon: 'badge_edge_10',
    cond: { stat: 'edges', op: '>=', value: 10, scope: 'run' }, reward: { type: 'coin', id: 'RAR_golden_edge' },
  },
  {
    id: 'ACH_house_down', name: '하우스 파산', text: '하우스를 격파한다.', icon: 'badge_house_down',
    cond: { stat: 'actsCleared', op: '>=', value: 4, scope: 'run' }, reward: { type: 'avatar', id: 'AV_house' },
  },
];

// palette/trip32.hex (ART_BIBLE §2.1)
const PALETTE = [
  '#05030f', '#120a2a', '#1d1446', '#2a1f6b', '#3b2d8f', '#4a1a5c', '#2b0f3a', '#7a1f6e', '#c92c9a', '#ff4fd8', '#ffa6ec',
  '#0f5a7a', '#1aa0c8', '#34f0ff', '#9af6ff', '#2a6a1f', '#5fbf1e', '#a4f52a', '#d9ff85', '#7a4fe0', '#a673ff', '#cfb5ff',
  '#8a2a1a', '#e0501e', '#ff8a3a', '#ffc48a', '#d9a01a', '#ffe03a', '#fff7b0', '#5a5478', '#9a93b8', '#f2eefa',
];

function buildAssets() {
  const a = [];
  const add = (id, kind, w, h, extra = {}) => a.push({ id, kind, w, h, status: 'placeholder', ...extra });
  add('coin_body', 'coin', 32, 32, { frames: 13 });
  add('coin_body_edge', 'coin', 32, 32, { frames: 78 });
  for (const c of COINS) {
    add(`${c.art}_h`, 'coin', 16, 16);
    add(`${c.art}_t`, 'coin', 16, 16);
    if (c.faces.E) add(`${c.art}_e`, 'coin', 16, 16);
  }
  add('species_glim', 'species', 64, 64);
  add('portrait_glim', 'portrait', 64, 64);
  for (const r of RELICS) add(r.art, 'relic', 16, 16);
  for (const it of ITEMS) add(it.art, 'item', 16, 16);
  for (const e of ENEMIES) add(e.art, 'alien', 64, 64);
  for (const b of BOSSES) add(b.art, 'boss', 64, 64);
  for (const ev of EVENTS) add(ev.art, 'event', 320, 100);
  for (const ach of ACHIEVEMENTS) add(ach.icon, 'badge', 24, 24);
  return a;
}

// DATA_SCHEMA §10 constants.json 그대로
const CONSTANTS = {
  BASE_MOJO: 3, BASE_DRAW: 5, HAND_MAX: 10, TABLE_MAX: 10, LUCK_MIN: -60, LUCK_MAX: 60, P_MIN: 5, P_MAX: 95,
  EDGE_BASE: 2, EDGE_MAX: 50, TRIP_SAFE: 4, TRIP_MAX: 12, BUST_STEP: 20, BUST_CAP: 95, PUSH_TRIP: 2,
  CALLS_PER_TURN: 1, CALL_MUL_PCT: 150, STREAK_BONUS: 2, ENEMY_MAX: 3, ITEM_SLOTS: 3, MAX_TRIGGER_DEPTH: 16,
  START_GOLD: 99, REST_HEAL_PCT: 30, ACT_HEAL_PCT: 25, REMOVE_BASE: 60, REMOVE_STEP: 20, SKIP_GOLD: 5,
  GOLD: { normal: [10, 18], elite: [25, 35], boss: [70, 90] },
  ITEM_DROP_PCT: { normal: 25, elite: 50 },
  RARITY_WEIGHTS: { normal: { common: 62, uncommon: 31, rare: 7 }, elite: { common: 50, uncommon: 38, rare: 12 }, boss: { common: 0, uncommon: 50, rare: 50 } },
  SHOP: {
    coinPrice: { common: 45, uncommon: 70, rare: 110 }, relicPrice: { common: 140, boss: 200 }, coins: [3, 1, 1], items: 3,
    service: { upgrade: 75, merge: 50, reforge: 45 },
  },
  SCORE: { kill: 10, elite: 50, boss: 200, floor: 5, hpMul: 2, goldDiv: 2, edge: 25, streak: 15, timeBase: 2700, timeDiv: 10 },
  RUN_ROWS: { act: 10, final: 3 }, MAP_COLS: 3,
};

const RAW = {
  coins: { coins: COINS },
  species: { species: SPECIES },
  relics: { relics: RELICS },
  items: { items: ITEMS },
  enemies: { enemies: ENEMIES, encounters: ENCOUNTERS },
  bosses: { bosses: BOSSES },
  events: { events: EVENTS },
  acts: { acts: ACTS, doses: DOSES },
  achievements: { achievements: ACHIEVEMENTS },
  assets_manifest: { palette: PALETTE, assets: buildAssets() },
  constants: CONSTANTS,
};

const FROZEN = JSON.stringify(RAW);

// 매 호출 새 깊은 복사본.
export function fixtureRaw() {
  return JSON.parse(FROZEN);
}

export const FIXTURE_IDS = Object.freeze({
  coins: Object.freeze(COINS.map((c) => c.id)),
  basic: Object.freeze(['BAS_jab', 'BAS_shell', 'BAS_penny']),
  curse: 'CUR_lead_slug',
  speciesCoin: 'GLM_star_chart',
  rewardPool: Object.freeze({ common: ['COM_streak_hammer', 'GLM_star_chart'], uncommon: ['UNC_mirror'], rare: ['RAR_third_eye'] }),
  lockedCoin: 'RAR_golden_edge',
  vision: 'RAR_third_eye',
  edgeFace: 'RAR_golden_edge',
  trick: 'UNC_mirror',
  species: 'SP_glim',
  // SP_glim 시작 주머니를 펼친 순서(k1..k10)
  starterPouch: Object.freeze([
    'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_shell', 'BAS_shell', 'BAS_penny',
    'GLM_star_chart', 'GLM_star_chart', 'GLM_star_chart', 'GLM_star_chart',
  ]),
  starterRelic: 'REL_lucky_antenna',
  relics: Object.freeze(RELICS.map((r) => r.id)),
  commonRelics: Object.freeze(['REL_insurance', 'REL_mojo_jar']),
  bossRelics: Object.freeze(['REL_monks_calm']),
  items: Object.freeze(ITEMS.map((i) => i.id)),
  enemies: Object.freeze(ENEMIES.map((e) => e.id)),
  normal: Object.freeze(['EN_slime_slot', 'EN_drip_bat']),
  elite: 'EL_moon_rabbit',
  boss: 'BOSS_the_house',
  events: Object.freeze(EVENTS.map((e) => e.id)),
  acts: Object.freeze(ACTS.map((a) => a.id)),
  achievements: Object.freeze(ACHIEVEMENTS.map((a) => a.id)),
});
