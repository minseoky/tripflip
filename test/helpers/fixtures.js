// 테스트용 소형 콘텐츠 (계약서 §17). RawContent 모양(계약서 §4.1)이며 값은 GDD·RULES·DATA_SCHEMA 예시와 같다.
// fixtureRaw() 는 매번 새 깊은 복사본을 반환하므로 테스트 안에서 자유롭게 고쳐 써도 된다.
// 이 파일은 O0 소유 — 테스트 작성자는 수정하지 말고 반환값을 고쳐 쓸 것.

const CARDS = [
  // ---- STK (시작 덱 전용, basic) ----
  {
    id: 'STK_foil_jab', pack: 'STK', name: '은박 잽', type: 'attack', rarity: 'basic', cost: 1, tags: ['foil'], target: 'enemy',
    effects: [{ op: 'damage', n: 6 }], text: '피해 6.',
    upgrade: { effects: [{ op: 'damage', n: 9 }], text: '피해 9.' }, art: 'card_stk_foil_jab',
  },
  {
    id: 'STK_foil_hat', pack: 'STK', name: '은박 모자', type: 'skill', rarity: 'basic', cost: 1, tags: ['foil'], target: 'self',
    effects: [{ op: 'block', n: 5 }], text: '방어 5.',
    upgrade: { effects: [{ op: 'block', n: 8 }], text: '방어 8.' }, art: 'card_stk_foil_hat',
  },
  {
    id: 'STK_red_thread', pack: 'STK', name: '빨간 실', type: 'skill', rarity: 'basic', cost: 0, tags: ['plot'], target: 'none',
    effects: [{ op: 'thread', n: 1 }, { op: 'draw', n: 1 }], text: '실 +1, 드로우 1.',
    upgrade: { effects: [{ op: 'thread', n: 2 }, { op: 'draw', n: 1 }], text: '실 +2, 드로우 1.' }, art: 'card_stk_red_thread',
  },
  {
    id: 'STK_connect_dots', pack: 'STK', name: '점 잇기', type: 'attack', rarity: 'basic', cost: 1, tags: ['plot', 'foil'], target: 'enemy',
    effects: [{ op: 'damage', n: 4 }], onLink: [{ op: 'damage', n: 4 }], text: '피해 4. 연결: 피해 4 추가.',
    upgrade: { effects: [{ op: 'damage', n: 6 }], onLink: [{ op: 'damage', n: 6 }], text: '피해 6. 연결: 피해 6 추가.' },
    art: 'card_stk_connect_dots',
  },
  {
    id: 'STK_expose_truth', pack: 'STK', name: '진실 폭로', type: 'attack', rarity: 'basic', cost: 1, tags: ['plot'], target: 'enemy',
    effects: [{ op: 'damage', n: 0, scale: { by: 'thread', mul: 3, consume: true } }],
    text: '폭로: 실을 전부 소비하고 소비한 실 ×3 피해.',
    upgrade: { effects: [{ op: 'damage', n: 0, scale: { by: 'thread', mul: 4, consume: true } }], text: '폭로: 소비한 실 ×4 피해.' },
    art: 'card_stk_expose_truth',
  },
  {
    id: 'STK_antenna_hat', pack: 'STK', name: '안테나 모자', type: 'power', rarity: 'basic', cost: 2, tags: ['foil', 'signal'], target: 'self',
    effects: [{ op: 'power', triggers: [{ on: 'link', effects: [{ op: 'block', n: 2, target: 'self' }] }] }],
    text: '연결할 때마다 방어 2.', upgrade: { cost: 1 }, art: 'card_stk_antenna_hat',
  },
  {
    id: 'STK_overtime', pack: 'STK', name: '야근', type: 'skill', rarity: 'basic', cost: 0, tags: ['bureau'], target: 'none',
    effects: [{ op: 'draw', n: 1 }, { op: 'discard', n: 1, select: 'choose' }], text: '드로우 1, 카드 1장 버리기.',
    upgrade: { effects: [{ op: 'draw', n: 2 }, { op: 'discard', n: 1, select: 'choose' }], text: '드로우 2, 카드 1장 버리기.' },
    art: 'card_stk_overtime',
  },
  // ---- CORE ----
  {
    id: 'CORE_quick_jab', pack: 'CORE', name: '잽', type: 'attack', rarity: 'common', cost: 0, tags: ['tentacle'], target: 'enemy',
    effects: [{ op: 'damage', n: 3 }], text: '피해 3.',
    upgrade: { effects: [{ op: 'damage', n: 5 }], text: '피해 5.' }, art: 'card_core_quick_jab',
  },
  {
    id: 'CORE_whistleblow', pack: 'CORE', name: '내부고발', type: 'attack', rarity: 'uncommon', cost: 2, tags: ['plot', 'paper'], target: 'enemy',
    effects: [{ op: 'damage', n: 10 }, { op: 'apply', status: 'busted', n: 2 }], text: '피해 10, 들통 2.',
    upgrade: { effects: [{ op: 'damage', n: 13 }, { op: 'apply', status: 'busted', n: 3 }], text: '피해 13, 들통 3.' },
    art: 'card_core_whistleblow',
  },
  {
    id: 'CORE_coffee', pack: 'CORE', name: '사무실 커피', type: 'power', rarity: 'rare', cost: 1, tags: ['bureau'], target: 'self',
    effects: [{ op: 'power', triggers: [{ on: 'turnStart', effects: [{ op: 'draw', n: 1 }] }] }],
    text: '턴 시작 시 드로우 +1.', upgrade: { cost: 0 }, art: 'card_core_coffee',
  },
  {
    id: 'CORE_curse_paperwork', pack: 'CORE', name: '서류 지옥', type: 'curse', rarity: 'basic', cost: 0, tags: [], target: 'none',
    unplayable: true, effects: [],
    curseEndTurn: [{ op: 'damage', n: 1, nonAttack: true, ignoreBlock: true, target: 'player' }],
    text: '사용 불가. 턴 종료 시 손패에 있으면 피해 1.', art: 'card_core_curse_paperwork',
  },
  // ---- TIN ----
  {
    id: 'TIN_tinfoil_tornado', pack: 'TIN', name: '은박 토네이도', type: 'attack', rarity: 'uncommon', cost: 1, tags: ['foil', 'signal'], target: 'enemy',
    effects: [{ op: 'damage', n: 2, times: 1, timesScale: { by: 'thread', mul: 1 } }], text: '피해 2 를 (1 + 실) 회.',
    upgrade: { effects: [{ op: 'damage', n: 3, times: 1, timesScale: { by: 'thread', mul: 1 } }], text: '피해 3 을 (1 + 실) 회.' },
    art: 'card_tin_tinfoil_tornado',
  },
];

const DECKS = [
  {
    id: 'DECK_tinfoil', name: '은박 모자단 신입', subtitle: '실·연결·폭로 폭발형', maxHp: 70, relic: 'REL_tinfoil_crown',
    cards: [
      { id: 'STK_foil_jab', count: 4 }, { id: 'STK_foil_hat', count: 3 }, { id: 'STK_red_thread', count: 2 },
      { id: 'STK_connect_dots', count: 1 }, { id: 'STK_expose_truth', count: 1 }, { id: 'STK_antenna_hat', count: 1 },
    ],
    unlock: {}, sprite: 'player_tinfoil', avatar: 'portrait_tinfoil', desc: '실을 모아 한 번에 폭로한다.',
  },
];

const PACKS = [
  { id: 'STK', name: '시작 키트', desc: '시작 덱 전용', order: 0, unlock: { flag: '__never__' }, inRewardPool: false, icon: 'icon_pack_stk' },
  { id: 'CORE', name: '인터넷 기초 상식', desc: '공용 팩', order: 1, unlock: {}, inRewardPool: true, icon: 'icon_pack_core' },
  { id: 'TIN', name: '은박 모자단 입문 키트', desc: '실·폭로·들통', order: 2, unlock: { flag: 'ch1_pack' }, inRewardPool: true, icon: 'icon_pack_tin' },
];

const ENEMIES = [
  {
    id: 'EN_tuna_man', name: '참치 인간', kind: 'normal', chapter: 0, hp: 28, size: 'normal',
    moves: {
      fin_slap: { name: '지느러미 치기', effects: [{ op: 'damage', n: 7, target: 'player' }] },
      scales: { name: '비늘 세우기', effects: [{ op: 'block', n: 6, target: 'self' }] },
    },
    ai: { type: 'sequence', loop: true, moves: ['fin_slap', 'scales'] },
    art: 'enemy_tuna_man',
  },
  {
    id: 'EN_pigeon_spy', name: '비둘기 정부 요원', kind: 'normal', chapter: 1, hp: 20, size: 'normal',
    moves: {
      peck: { name: '쪼기', effects: [{ op: 'damage', n: 6, target: 'player' }] },
      wiretap: { name: '도청', effects: [{ op: 'apply', status: 'vulnerable', n: 1, target: 'player' }] },
    },
    ai: { type: 'weighted', moves: [{ id: 'peck', w: 3, maxRepeat: 2 }, { id: 'wiretap', w: 2, maxRepeat: 1 }] },
    art: 'enemy_pigeon_spy',
  },
  {
    id: 'EL_tinfoil_prophet', name: '은박 예언자', kind: 'elite', chapter: 1, hp: 70, size: 'elite',
    moves: {
      prophecy: { name: '예언', effects: [{ op: 'apply', status: 'vulnerable', n: 2, target: 'player' }] },
      bolt: { name: '번개', effects: [{ op: 'damage', n: 12, target: 'player' }] },
      ward: { name: '은박 결계', effects: [{ op: 'block', n: 12, target: 'self' }] },
    },
    ai: { type: 'sequence', loop: true, moves: ['prophecy', 'bolt', 'ward'] },
    art: 'enemy_tinfoil_prophet',
  },
];

const ENCOUNTERS = {
  1: {
    weak: [['EN_tuna_man'], ['EN_pigeon_spy']],
    strong: [['EN_tuna_man', 'EN_pigeon_spy'], ['EN_tuna_man', 'EN_tuna_man']],
    elite: [['EL_tinfoil_prophet']],
    boss: ['BOSS_lighthouse_5g'],
  },
};

const BOSSES = [
  {
    id: 'BOSS_lighthouse_5g', name: '5G 등대지기', kind: 'boss', chapter: 1, hp: 120, size: 'boss', immune: ['stun'], art: 'boss_lighthouse_5g',
    moves: {
      beam: { name: '전파 발사', effects: [{ op: 'damage', n: 10, target: 'player' }] },
      retune: { name: '주파수 변경', effects: [{ op: 'block', n: 8, target: 'self' }, { op: 'apply', status: 'weak', n: 2, target: 'player' }] },
      light: { name: '등대 빔', effects: [{ op: 'damage', n: 5, times: 3, target: 'player' }] },
      charge: { name: '송신탑 충전', effects: [{ op: 'apply', status: 'strength', n: 2, target: 'self' }] },
      overload: { name: '과부하 빔', effects: [{ op: 'damage', n: 6, times: 3, target: 'player' }] },
      retune2: { name: '주파수 변경', effects: [{ op: 'block', n: 10, target: 'self' }, { op: 'apply', status: 'weak', n: 2, target: 'player' }] },
    },
    ai: {
      type: 'phased',
      phases: [
        { id: 'p1', until: { var: 'hpPct', op: '<=', value: 50 }, ai: { type: 'sequence', loop: true, moves: ['beam', 'retune', 'light', 'charge'] } },
        { id: 'p2', onEnter: [{ op: 'apply', status: 'strength', n: 1, target: 'self' }], ai: { type: 'sequence', loop: true, moves: ['overload', 'retune2'] } },
      ],
    },
  },
];

const RELICS = [
  {
    id: 'REL_tinfoil_crown', name: '은박 왕관', kind: 'starter', deck: 'DECK_tinfoil', text: '전투 시작 시 실 +2.', art: 'relic_tinfoil_crown',
    triggers: [{ on: 'combatStart', effects: [{ op: 'thread', n: 2 }] }],
  },
  {
    id: 'REL_red_yarn', name: '빨간 털실 뭉치', kind: 'common', text: '연결 시 실을 1 더 얻는다.', art: 'relic_red_yarn',
    triggers: [{ on: 'link', effects: [{ op: 'thread', n: 1 }] }],
  },
  {
    id: 'REL_eldritch_ramen', name: '심해 컵라면', kind: 'common', text: '최대 체력 +12.', art: 'relic_eldritch_ramen',
    triggers: [{ on: 'pickup', effects: [{ op: 'maxHp', n: 12 }] }],
  },
  {
    id: 'REL_deep_state_badge', name: '딥 스테이트 신분증', kind: 'boss', text: '매 턴 에너지 +1, 최대 체력 −10.', art: 'relic_deep_state_badge',
    modifiers: { energyPerTurn: 1, maxHp: -10 },
  },
];

const EVENTS = [
  {
    id: 'EV_vending_machine', name: '심해 자판기', art: 'event_vending_machine',
    text: ["물속인데 자판기가 있다. 버튼에는 '라면 / 라면(짠맛) / 라면(더 짠맛)'."],
    choices: [
      {
        label: '30골드 넣기 (체력 15 회복)', require: { var: 'gold', op: '>=', value: 30 },
        effects: [{ op: 'gold', n: -30 }, { op: 'heal', n: 15 }], resultText: '짠 라면이 나왔다. 짜지만 따뜻하다.',
      },
      {
        label: '발로 차기', effects: [],
        chance: {
          p: 0.5, effects: [{ op: 'cardChoice', count: 1 }], resultText: '카드 한 장이 굴러 나왔다?!',
          else: [{ op: 'damage', n: 6, nonAttack: true, ignoreBlock: true, target: 'player' }], elseText: '자판기가 되받아찼다.',
        },
        resultText: '',
      },
      { label: '떠나기', effects: [], resultText: '자판기가 아쉬운 소리를 낸다.' },
    ],
  },
];

const STORY = {
  chapters: [
    {
      n: 1, title: '은박 포구', map: 'MAP_test', pack: 'TIN', boss: 'BOSS_lighthouse_5g', rows: 12,
      requireFlag: 'ch1_open', clearFlag: 'ch1_clear',
      rewards: [{ type: 'avatar', id: 'AV_tinfoil', onFlag: 'ch1_clear' }], summary: '5G 가 바닷물을 짜게 만든다는 의혹.',
    },
  ],
  flags: ['intro_done', 'ch1_open', 'ch1_talked_grandpa', 'ch1_pack', 'ch1_clear', 'ch2_open'],
  dialogs: {
    DLG_intro: {
      start: ['intro'],
      nodes: {
        intro: { speaker: '닥터 어항', portrait: 'portrait_doctor_tank', lines: ['어서 와.', '구독자 37명의 채널이지.'], set: ['intro_done'] },
      },
    },
    DLG_grandpa: {
      start: ['after_pack', 'first'],
      nodes: {
        after_pack: { speaker: '은박 할배', lines: ['그 상자, 잘 챙겼구먼.'], when: { var: 'hasFlag:ch1_pack', op: '==', value: 1 } },
        first: {
          speaker: '은박 할배', lines: ['젊은이, 5G 가 바다를 짜게 만든다네.', '믿겠나?'], set: ['ch1_talked_grandpa'],
          choices: [{ label: '믿는다', next: 'yes' }, { label: '안 믿는다', next: 'no' }],
        },
        yes: { speaker: '은박 할배', lines: ['역시! 등대로 가 보게.'] },
        no: { speaker: '은박 할배', lines: ['허허, 곧 알게 될 걸세.'], next: 'yes' },
      },
    },
  },
  unlocks: [
    { type: 'flag', id: 'ch1_open', onFlag: 'intro_done' },
    { type: 'flag', id: 'ch2_open', onFlag: 'ch1_clear' },
    { type: 'avatar', id: 'AV_tinfoil', onFlag: 'ch1_clear' },
  ],
};

// 8×6 맵: 테두리 벽, 안쪽 6×4 바닥. 좌표는 타일 단위.
const W = 8;
const H = 6;
const collision = [];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) collision.push(x === 0 || y === 0 || x === W - 1 || y === H - 1 ? 1 : 0);

const MAPS = {
  MAP_test: {
    id: 'MAP_test', name: '시험용 방', tileset: 'tileset_test', width: W, height: H, bgm: 'bgm_map',
    spawn: { x: 3, y: 3, dir: 'down' },
    layers: { ground: new Array(W * H).fill(1), deco: new Array(W * H).fill(0), over: new Array(W * H).fill(0) },
    collision,
    objects: [
      { id: 'obj_grandpa', type: 'npc', x: 2, y: 1, sprite: 'topdown_grandpa', dialog: 'DLG_grandpa', facing: 'down' },
      { id: 'obj_sign', type: 'sign', x: 5, y: 1, text: ['여기는 시험용 방.', '은박 착용 권장.'] },
      { id: 'obj_gate', type: 'gate', x: 6, y: 1, require: ['ch1_pack'], lockedText: '굳게 잠겨 있다.', gate: { chapter: 1, flag: 'ch1_pack' } },
      { id: 'obj_chest', type: 'chest', x: 6, y: 3, chest: { unlock: { type: 'pack', id: 'TIN', onFlag: 'ch1_pack' }, flag: 'ch1_pack', toast: 'TIN 팩 해금!' } },
      { id: 'obj_door', type: 'door', x: 1, y: 4, to: { map: 'MAP_test', x: 3, y: 2 } },
      { id: 'obj_tv', type: 'gag', x: 4, y: 4, text: ['고장난 TV 다.', '지직… 5G… 지직…'], gagFlag: 'gag_test_tv' },
      { id: 'obj_ghost', type: 'npc', x: 5, y: 4, require: ['ch1_clear'], hidden: true, dialog: 'DLG_intro' },
    ],
  },
};

const MANIFEST = {
  palette: ['#1b1b2f', '#ffe34d', '#ff4d5e', '#5ec8f2', '#5a5a6e', '#f4f4f4'],
  assets: [
    { id: 'card_stk_foil_jab', kind: 'card', w: 56, h: 40, status: 'placeholder' },
    { id: 'enemy_tuna_man', kind: 'enemy', w: 64, h: 64, status: 'placeholder' },
    { id: 'boss_lighthouse_5g', kind: 'boss', w: 128, h: 128, file: 'assets/bosses/boss_lighthouse_5g.png', status: 'generated' },
    { id: 'tileset_test', kind: 'tileset', w: 64, h: 64, tileW: 16, cols: 4, status: 'placeholder' },
    { id: 'player_tinfoil', kind: 'player', w: 64, h: 64, status: 'placeholder' },
  ],
};

const CONSTANTS = {
  BASE_ENERGY: 3, BASE_DRAW: 5, HAND_MAX: 10, THREAD_MAX: 10, MADNESS_MAX: 10, MADNESS_BURST_DAMAGE: 10,
  ENEMY_MAX: 3, START_GOLD: 99, REST_HEAL_PCT: 30, REMOVE_BASE: 75, REMOVE_STEP: 25,
  GOLD: { normal: [12, 20], elite: [28, 38], boss: [80, 100] },
  RARITY_WEIGHTS: {
    normal: { common: 60, uncommon: 33, rare: 7 },
    elite: { common: 50, uncommon: 40, rare: 10 },
    boss: { common: 0, uncommon: 50, rare: 50 },
  },
  SHOP: { cardPrice: { common: 50, uncommon: 75, rare: 120 }, relicPrice: { common: 150, boss: 220 }, cards: [3, 1, 1] },
  RUN_ROWS: { chapter: 12, final: 14 }, MAP_COLS: 3,
};

const RAW = {
  cards: { cards: CARDS },
  decks: { decks: DECKS },
  packs: { packs: PACKS },
  enemies: { enemies: ENEMIES, encounters: ENCOUNTERS },
  bosses: { bosses: BOSSES },
  relics: { relics: RELICS },
  events: { events: EVENTS },
  story: STORY,
  maps: MAPS,
  assets_manifest: MANIFEST,
  constants: CONSTANTS,
};

// 매 호출 새 깊은 복사본.
export function fixtureRaw() {
  return structuredClone(RAW);
}

export const FIXTURE_IDS = Object.freeze({
  cards: Object.freeze(CARDS.map((c) => c.id)),
  stk: Object.freeze(CARDS.filter((c) => c.pack === 'STK').map((c) => c.id)),
  // rewardPool(["CORE"]) 의 기대값(cards 순서)
  poolCore: Object.freeze(['CORE_quick_jab', 'CORE_whistleblow', 'CORE_coffee']),
  // rewardPool(["CORE","TIN"]) 의 기대값
  poolCoreTin: Object.freeze(['CORE_quick_jab', 'CORE_whistleblow', 'CORE_coffee', 'TIN_tinfoil_tornado']),
  deck: 'DECK_tinfoil',
  // DECK_tinfoil 펼친 순서(c1..c12)
  deckCards: Object.freeze([
    'STK_foil_jab', 'STK_foil_jab', 'STK_foil_jab', 'STK_foil_jab',
    'STK_foil_hat', 'STK_foil_hat', 'STK_foil_hat',
    'STK_red_thread', 'STK_red_thread',
    'STK_connect_dots', 'STK_expose_truth', 'STK_antenna_hat',
  ]),
  enemies: Object.freeze(['EN_tuna_man', 'EN_pigeon_spy', 'EL_tinfoil_prophet']),
  boss: 'BOSS_lighthouse_5g',
  relics: Object.freeze(['REL_tinfoil_crown', 'REL_red_yarn', 'REL_eldritch_ramen', 'REL_deep_state_badge']),
  starterRelic: 'REL_tinfoil_crown',
  event: 'EV_vending_machine',
  map: 'MAP_test',
  dialogs: Object.freeze(['DLG_intro', 'DLG_grandpa']),
});
