// Rules v2 상수·열거형 — 수치의 유일한 정본(docs/RULES_V2.md, API_CONTRACT_V2 §2). 브라우저·Node 공용, 부작용 없음.
// 튜닝은 콘텐츠 `constants` 로 얕은 병합해 덮는다(content.js). 이 파일의 기본값을 바꾸면 REDESIGN 부록 A·계약 §2.1·heat.test.js 를 함께 고친다.

const F = Object.freeze;

export const RULES_VERSION = 2;

export const DEFAULT_CONSTANTS_V2 = F({
  HAND_SIZE: 5, HAND_MAX: 10, TABLE_MAX: 10, ATTACK_HAND_GUARANTEE: true,
  HEAT_MAX: 10, HEAT_CARRY_MODE: 'flat', HEAT_DECAY_FLAT: 3, HEAT_CARRY_PCT: 50, // RULE1: 턴 사이 열기 3 감소(v8 은 'pct' 50%)
  BUST_PCT: F([0, 2, 5, 10, 15, 25, 35, 45, 60, 75, 90]),
  MULT_PCT: F([100, 110, 120, 140, 160, 180, 200, 220, 240, 270, 300]),
  BUST_HP_CAP: 10,
  JACKPOT_BASE: 2, JACKPOT_MAX: 50,
  P_MIN: 5, P_MAX: 95, BLESS_PCT: 10,
  MERGED_HEADS: 5, MERGED_JACKPOT: 3,
  ENEMY_MAX: 3, ITEM_SLOTS: 3, MAX_TRIGGER_DEPTH: 16,
  ENEMY_HP_PCT: 80, BOSS_HP_PCT: 85, ENEMY_DMG_PCT: 100,
  START_GOLD: 99, REST_HEAL_PCT: 30, ACT_HEAL_PCT: 25, REMOVE_BASE: 60, REMOVE_STEP: 20, SKIP_GOLD: 5,
  RELIC_SKIP_GOLD: 0, // FX37: 보상 유물을 받지 않을 때의 별빛 조각(0 이면 보상 없음 — 주인님 결정 2026-12-28: 소모품처럼 보상 없이)
  GOLD: F({ normal: F([10, 18]), elite: F([25, 35]), boss: F([70, 90]) }),
  ITEM_DROP_PCT: F({ normal: 25, elite: 50 }),
  RARITY_WEIGHTS: F({
    normal: F({ common: 62, uncommon: 31, rare: 7 }),
    elite: F({ common: 50, uncommon: 38, rare: 12 }),
    boss: F({ common: 0, uncommon: 50, rare: 50 }),
  }),
  // CURSE_V2: 유물 등급 가중(저주 등급은 풀 가중치 0 — 이벤트·묶음 전용). boss 풀은 후보 3 중 희귀 ≥ 1
  RELIC_RARITY_WEIGHTS: F({ common: F({ common: 58, uncommon: 32, rare: 10 }), boss: F({ uncommon: 30, rare: 70 }) }),
  SHOP: F({
    coinPrice: F({ common: 45, uncommon: 70, rare: 110 }),
    relicPrice: F({ common: 140, boss: 200 }),
    relicPriceByRarity: F({ common: 120, uncommon: 160, rare: 220 }),
    coins: F([3, 1, 1]), items: 3,
    service: F({ upgrade: 75 }),
  }),
  SCORE: F({ kill: 10, elite: 50, boss: 200, floor: 5, hpMul: 2, goldDiv: 2, jackpot: 25, heat: 10, timeBase: 2700, timeDiv: 10 }),
  RUN_ROWS: F({ act: 10, final: 3 }),
  MAP_COLS: 3,
  RELIC_FALLBACK_GOLD: 50,
  // CURSE_V2(D3): 저주 자동 발동 상한·제거 가격·딜러 보너스
  CURSE_AUTO_CAP: 3, CURSE_REMOVE_PRICE: 35, CURSE_RELIC_REMOVE_PRICE: 90, CURSE_POUCH_SOFTCAP: 8, CURSE_DEALER_GOLD: 45, CURSE_REWARD_UPGRADES: 1,
});
export const V2_CONSTANTS = DEFAULT_CONSTANTS_V2;

// D4(F6 JOB_COINS_V2): 코인 전략 태그(아키타입 9)·등장 보정 상수. 순서는 지배 태그 동률 판정 순서. 튜닝은 tuning.json `jobBias`.
export const STRAT_TAGS = F(['heat', 'streak', 'jackpot', 'clone', 'block', 'status', 'draw', 'tails', 'curse']);
export const JOB_BIAS = F({
  enabled: true, A: 1, LOW: 0.85, HIGH: 1.35, actScale: F({ 1: 0.5, 2: 1, 3: 1 }),
  dominantShare: 0.4, secondaryWeight: 0.5, classFloor: 1, freeSlot: true, markThreshold: 1.15,
});

export const FACES = F(['H', 'T', 'J']);
export const PATTERN_RE = /^[HTJ]{1,6}$/;
export const TAGS = F(['strike', 'guard', 'trick', 'combo', 'curse']);
export const CURSE_TIMINGS = F(['firstToss', 'cashoutEnd', 'onBust', 'endTurnHeld']);
// 타이밍 칩 문구(CURSE_V2 §7). 면 문구·화면 칩 공용.
export const CURSE_CHIPS = F({ firstToss: '첫 토스 뒤', cashoutEnd: '정산 끝', onBust: '터질 때', endTurnHeld: '손에 남으면' });
export const CURSE_MODES = F(['toss', 'fixed']);
export const RELIC_RARITIES = F(['common', 'uncommon', 'rare', 'curse']);
export const COIN_TYPES = F(['safe', 'gamble', 'prep']);

export const STATUS_KEYS = F(['strength', 'weak', 'vulnerable', 'melt', 'spikes', 'blessed', 'jinx', 'ember']);
export const STATUS_RANGE = F({
  strength: F([-99, 99]), weak: F([0, 99]), vulnerable: F([0, 99]), melt: F([0, 99]), spikes: F([0, 99]),
  blessed: F([0, 6]), jinx: F([0, 6]), ember: F([0, 5]),
});
// 불리한 상태(cleanse "debuffs" 대상)
export const DEBUFF_STATUSES = F(['weak', 'vulnerable', 'melt', 'jinx', 'ember']);
export const PLAYER_ONLY_STATUSES = F(['blessed', 'jinx', 'ember']);
export const PLAYER_DECAY = F(['weak', 'vulnerable', 'blessed', 'jinx', 'ember']);
export const ENEMY_DECAY = F(['weak', 'vulnerable']);
// v1 상태 중 v2 에 없는 것 — 검증 REMOVED_STATUS
export const REMOVED_STATUSES = F(['dexterity', 'frail', 'regen', 'stun', 'marked', 'glitch', 'hex', 'dazed', 'tilt', 'chill', 'hype']);

export const TARGETS = F(['self', 'player', 'enemy', 'allEnemies', 'randomEnemy', 'allAllies', 'owner']);

// op → 허용 단계 문자. I=instant P=payout B=적 행동 R=런 T=전투 트리거 X=beforeBust 트리거 M=manual 유물
export const OPS = F({
  damage: 'PBT', block: 'PBT', heal: 'PBRT', loseHp: 'IPBRT', maxHp: 'RPT', apply: 'IPBT', cleanse: 'IPBT',
  draw: 'IT', heat: 'ITB', cool: 'IT', flip: 'IT', clone: 'IT', vanishCoin: 'IT', addCoin: 'IRBT',
  cancelBust: 'X', keepTable: 'X', summon: 'BT', gold: 'RPT', relic: 'R', item: 'RT', coinChoice: 'R',
  upgradeFace: 'R', removeCoin: 'R', mergeCoin: 'R', transformCoin: 'R', combat: 'R', setFlag: 'R', swapFaces: 'R',
  modifier: 'R', rewindTurn: 'M', loseRelic: 'R', nextCombat: 'R', shop: 'R',
  if: 'IPBRTXM', repeat: 'IPBRTXM',
});
export const REMOVED_OPS = F(['luck', 'trip', 'calls', 'retoss', 'foresee', 'vision', 'mojo', 'doubleStatus', 'discard']);

// 트리거 on → 소유 가능(r=유물, e=적, s=종족)
export const TRIGGER_EVENTS = F({
  combatStart: 'res', turnStart: 'res', turnEnd: 'res', tossed: 'rs', streak: 'rs', jackpot: 'rs', cloned: 'rs',
  beforeCashout: 'rs', afterCashout: 'rs', beforeBust: 'rs', afterBust: 'rs', shuffle: 'r', enemyKilled: 'r',
  allyKilled: 'e', death: 'e', damageTaken: 'er', playerBust: 'e', playerJackpot: 'e', playerCashout: 'e',
  combatEnd: 'r', rest: 'r', pickup: 'r', shop: 'r', curseFired: 'rs',
});
export const RUN_TRIGGERS = F(['rest', 'pickup', 'shop']);

// scale.by 소스 → consume 가능 여부. targetStatus:<k> 는 consume 가능(별도 처리).
export const SCALE_SOURCES = F({
  heat: true, streak: false, streakAt: false, headsOnTable: false, tailsOnTable: false, jackpotsOnTable: false,
  tableCount: false, block: true, missingHp: false, strength: false, handSize: false,
  cursesOnTable: false, curses: false,
});
export const COND_EXTRA_VARS = F([
  'hp', 'hpPct', 'turn', 'enemyCount', 'targetHp', 'targetHpPct', 'face', 'gold', 'maxHp', 'pouchSize',
  'pairs', 'curses', 'relicCount', 'act', 'dose', 'cursesInHand', 'cursesOnTable', 'curseRelics',
]);
export const AI_COND_VARS = F([
  'playerHeat', 'playerBlock', 'playerHpPct', 'playerBlessed', 'lastTurnBusts', 'lastTurnTosses', 'lastTurnHeads',
  'lastTurnTails', 'lastTurnJackpots', 'hp', 'hpPct', 'enemyCount', 'turn',
]);
// 조건 변수 이름(참고용 목록) — `targetStatus:<k>`·`hasFlag:<f>`·`hasRelic:<id>` 는 접두 형식
export const COND_VARS = F([...Object.keys(SCALE_SOURCES), ...COND_EXTRA_VARS]);
export const COND_OPS = F(['<', '<=', '==', '>=', '>', '!=']);

// 수정자 키와 기본값·합산 규칙(계약 §4.4). sum=합, mul=100 기준 곱(floor), or=논리합, count=참 개수+정수 합,
// pct=합 후 [0,100] 자르기, delta=희귀도별 합.
export const MODIFIER_DEFAULTS = F({
  maxHp: 0, drawPerTurn: 0, firstTurnDraw: 0, handMax: 0, tableMax: 0, headsBonus: 0, jackpotBonus: 0, safeHeat: 0,
  multBonus: 0, tailsBonus: 0, headsPayoutBonus: 0, payoutBonus: 0, damageTakenFlat: 0, shopDiscountPct: 0,
  rewardChoices: 0, restHealBonus: 0, goldBonusPct: 0, skipGoldBonus: 0, itemSlots: 0, startSpikes: 0,
  bustDamagePct: 100, damageTakenPct: 100, keepBlockPct: 0,
  rarityDelta: F({ common: 0, uncommon: 0, rare: 0 }),
  ignoreFirstJinx: 0,
  emberImmune: false, noHeat: false, swapAllFaces: false, hinderReveal: false,
  heatCap: 10,
  curseHeat: 0, curseShopSlot: false, curseRewardOffer: false, curseEvents: false, curseRelicOffer: false,
});
export const MODIFIER_COMBINE = F({
  bustDamagePct: 'mul', damageTakenPct: 'mul', keepBlockPct: 'pct', rarityDelta: 'delta', ignoreFirstJinx: 'count',
  emberImmune: 'or', noHeat: 'or', swapAllFaces: 'or', hinderReveal: 'or', heatCap: 'min',
  curseShopSlot: 'or', curseRewardOffer: 'or', curseEvents: 'or', curseRelicOffer: 'or',
});
export const MODIFIER_KEYS = F(Object.keys(MODIFIER_DEFAULTS));
// 데이터 이전(migrate)용 — v1 수정자 키 → v2 (tripMulBonus 는 ×10)
export const MODIFIER_RENAMES = F({
  luckBase: 'headsBonus', luckPerTurn: 'headsBonus', tripSafe: 'safeHeat', tripMulBonus: 'multBonus', mojoPerTurn: 'drawPerTurn',
  firstTurnMojo: 'firstTurnDraw', edgeBonus: 'jackpotBonus', mergedEdgeBonus: 'jackpotBonus', noTrip: 'noHeat',
  tiltImmune: 'emberImmune', ignoreFirstVibe: 'ignoreFirstJinx', vibeReveal: 'hinderReveal',
});
export const REMOVED_MODIFIERS = F(['calls', 'callMulPct', 'streakBonus', 'dazedOnBust', 'startForesight']);

export const RUN_STATS = F([
  'floors', 'kills', 'elites', 'bosses', 'actsCleared', 'tosses', 'heads', 'tails', 'jackpots', 'busts', 'bustChecks', 'bustOdds',
  'maxStreak', 'maxHeat', 'allHeads5', 'allTails5', 'merges', 'oneTurnBoss', 'fullHpBoss', 'timeMs',
  'damageDealt', 'blockGained', 'maxMult', // RS1: 결과 화면 통계(옛 세이브엔 없다 → 0)
  'bossBodyKills', // FX28: 전투 클리어(bosses)와 별개로 보스 본체를 쓰러뜨린 횟수(졌어도 센다)
]);

export const BATTLE_VERSION_V2 = 2;
export const RUN_VERSION_V2 = 1;
