// 공용 상수·열거형 (브라우저·Node 공용, 부작용 없음).
// 정본: docs/API_CONTRACT.md §2. 값 출처: DATA_SCHEMA.md §2·§3·§11, RULES.md §1·§5, GDD.md §11.
// 소유: O0(계약서 작성자). 변경은 계약서 갱신과 함께만 한다.

export const DEFAULT_CONSTANTS = Object.freeze({
  BASE_ENERGY: 3,
  BASE_DRAW: 5,
  HAND_MAX: 10,
  THREAD_MAX: 10,
  MADNESS_MAX: 10,
  MADNESS_BURST_DAMAGE: 10,
  ENEMY_MAX: 3,
  START_GOLD: 99,
  REST_HEAL_PCT: 30,
  REMOVE_BASE: 75,
  REMOVE_STEP: 25,
  GOLD: Object.freeze({ normal: Object.freeze([12, 20]), elite: Object.freeze([28, 38]), boss: Object.freeze([80, 100]) }),
  RARITY_WEIGHTS: Object.freeze({
    normal: Object.freeze({ common: 60, uncommon: 33, rare: 7 }),
    elite: Object.freeze({ common: 50, uncommon: 40, rare: 10 }),
    boss: Object.freeze({ common: 0, uncommon: 50, rare: 50 }),
  }),
  SHOP: Object.freeze({
    cardPrice: Object.freeze({ common: 50, uncommon: 75, rare: 120 }),
    relicPrice: Object.freeze({ common: 150, boss: 220 }),
    cards: Object.freeze([3, 1, 1]),
  }),
  RUN_ROWS: Object.freeze({ chapter: 12, final: 14 }),
  MAP_COLS: 3,
  RELIC_FALLBACK_GOLD: 50,
  MAX_TRIGGER_DEPTH: 16,
  // 기록 칩·보스 도전 (docs/BOSS_CHALLENGE.md §2.9.1)
  CHIP: Object.freeze({
    POINTS: Object.freeze({ basic: 1, common: 1, uncommon: 2, rare: 3 }),
    UPGRADE_BONUS: 1, CAP_BASE: 24, CAP_PER_CHAPTER: 1, CAP_FINAL: 2, CAP_BONUS_MAX: 8, DAMAGED_CAP_PCT: 60,
    RELIC_MAX: 6, ARCHIVE_SLOTS: 8, NAME_MAX: 16, CARDS_MAX: 60, MIN_CARDS: 5,
  }),
  CHALLENGE: Object.freeze({
    TIERS: Object.freeze([
      Object.freeze({ hpPct: 100, dmgPct: 100, scorePct: 100, mutations: Object.freeze([]) }),
      Object.freeze({ hpPct: 125, dmgPct: 125, scorePct: 130, mutations: Object.freeze([]) }),
      Object.freeze({ hpPct: 150, dmgPct: 150, scorePct: 170, mutations: Object.freeze(['paperwork']) }),
      Object.freeze({ hpPct: 175, dmgPct: 175, scorePct: 220, mutations: Object.freeze(['paperwork', 'budget_cut']) }),
    ]),
    SCORE: Object.freeze({ win: 300, hpMul: 2, turnBase: 20, turnMul: 10 }),
  }),
});

export const ID_RE = /^[A-Z]+_[a-z0-9_]+$/;
export const FLAG_RE = /^[a-z0-9_]{1,40}$/;

export const TAGS = Object.freeze(['foil', 'plot', 'signal', 'flat', 'paper', 'bureau', 'needle', 'tentacle', 'abyss', 'madness']);

export const STATUS_KEYS = Object.freeze([
  'strength', 'tempStrength', 'dexterity', 'weak', 'vulnerable', 'poison', 'frail',
  'thorns', 'regen', 'busted', 'madness', 'stun', 'metallicize',
]);

// buff / debuff / resource (RULES §5)
export const STATUS_KIND = Object.freeze({
  strength: 'buff', tempStrength: 'buff', dexterity: 'buff', thorns: 'buff', regen: 'buff', metallicize: 'buff',
  weak: 'debuff', vulnerable: 'debuff', poison: 'debuff', frail: 'debuff', busted: 'debuff', stun: 'debuff',
  madness: 'resource',
});

// [min, max] (RULES §5 범위 열)
export const STATUS_RANGE = Object.freeze({
  strength: Object.freeze([-999, 999]), tempStrength: Object.freeze([0, 999]), dexterity: Object.freeze([-999, 999]),
  weak: Object.freeze([0, 999]), vulnerable: Object.freeze([0, 999]), poison: Object.freeze([0, 999]),
  frail: Object.freeze([0, 999]), thorns: Object.freeze([0, 999]), regen: Object.freeze([0, 999]),
  busted: Object.freeze([0, 999]), madness: Object.freeze([0, 10]), stun: Object.freeze([0, 1]),
  metallicize: Object.freeze([0, 999]),
});

// 방호복(ignoreFirstDebuff)이 막는 디버프
export const SHIELDABLE_DEBUFFS = Object.freeze(['weak', 'vulnerable', 'frail', 'poison']);

export const TARGETS = Object.freeze(['self', 'player', 'enemy', 'allEnemies', 'randomEnemy', 'allAllies', 'owner']);
export const RARITIES = Object.freeze(['basic', 'common', 'uncommon', 'rare']);
export const CARD_TYPES = Object.freeze(['attack', 'skill', 'power', 'curse']);
export const CARD_TARGETS = Object.freeze(['enemy', 'self', 'allEnemies', 'none']);
export const ENEMY_KINDS = Object.freeze(['normal', 'elite', 'boss']);
export const RELIC_KINDS = Object.freeze(['starter', 'common', 'boss']);
export const PACK_IDS = Object.freeze(['STK', 'CORE', 'TIN', 'FLAT', 'GOV', 'VAX', 'ABY']);

// 효과 op 전체(DATA_SCHEMA §3.1 + 계약 확장 clearBlock). 문맥: B=전투, R=런(이벤트·유물 pickup/rest)
export const OPS = Object.freeze({
  damage: 'BR', block: 'B', draw: 'B', energy: 'B', apply: 'B', heal: 'BR', loseHp: 'BR', maxHp: 'BR',
  thread: 'B', scry: 'B', exhaust: 'B', discard: 'B', addCard: 'BR', upgradeCard: 'BR', removeCard: 'R',
  doubleStatus: 'B', removeStatus: 'B', forceLink: 'B', power: 'B', summon: 'B', stunSkip: '',
  gold: 'BR', relic: 'R', cardChoice: 'R', combat: 'R', setFlag: 'R', if: 'BR', repeat: 'BR',
  clearBlock: 'B',
});

export const TRIGGER_EVENTS = Object.freeze([
  'combatStart', 'turnStart', 'turnEnd', 'cardPlayed', 'link', 'shuffle', 'enemyKilled',
  'allyKilled', 'damageTaken', 'death', 'combatEnd', 'rest', 'pickup',
]);

// scale.by 소스와 consume 가능 여부 (DATA_SCHEMA §3.2). targetStatus:<key> 는 별도 처리(consume 가능)
export const SCALE_SOURCES = Object.freeze({
  thread: true, madness: true, block: true, handSize: false, cardsPlayedThisTurn: false,
  strength: false, missingHp: false, energy: true, stacks: false,
});

// cond.var 추가 소스 (SCALE_SOURCES 전부 + 아래 + targetStatus:<key> + hasFlag:<flag>)
export const COND_EXTRA_VARS = Object.freeze([
  'hp', 'hpPct', 'turn', 'enemyCount', 'linked', 'targetHp', 'targetHpPct',
  'gold', 'maxHp', 'deckSize',
]);
export const COND_OPS = Object.freeze(['<', '<=', '==', '>=', '>', '!=']);

export const MODIFIER_KEYS = Object.freeze([
  'maxThread', 'energyPerTurn', 'firstTurnEnergy', 'firstTurnDraw', 'drawPerTurn', 'maxHp',
  'shopDiscountPct', 'rewardChoices', 'rarityDelta', 'restHealBonus', 'goldBonusPct',
  'damageTakenFlat', 'ignoreFirstDebuff',
]);

export const MAP_OBJECT_TYPES = Object.freeze(['npc', 'sign', 'door', 'chest', 'gag', 'gate', 'terminal']);
export const UNLOCK_TYPES = Object.freeze(['pack', 'deck', 'avatar', 'flag']);
export const ASSET_KINDS = Object.freeze([
  'card', 'enemy', 'boss', 'player', 'portrait', 'icon', 'relic', 'tile', 'tileset', 'topdown', 'bg', 'ui', 'event', 'logo',
]);

export const NODE_TYPES = Object.freeze(['combat', 'elite', 'rest', 'shop', 'event', 'boss']);

export const LOGICAL_W = 640;
export const LOGICAL_H = 360;
export const TILE = 16;

export const BGM_IDS = Object.freeze([
  'bgm_title', 'bgm_hub', 'bgm_map', 'bgm_battle', 'bgm_boss', 'bgm_final', 'bgm_victory', 'bgm_defeat', 'bgm_ending',
]);

export const SFX_NAMES = Object.freeze([
  'sfx_card_draw', 'sfx_card_play', 'sfx_card_hover', 'sfx_link', 'sfx_expose', 'sfx_hit_light', 'sfx_hit_heavy',
  'sfx_block', 'sfx_status_buff', 'sfx_status_debuff', 'sfx_poison_tick', 'sfx_heal', 'sfx_enemy_die',
  'sfx_player_hurt', 'sfx_turn_end', 'sfx_turn_start', 'sfx_energy', 'sfx_gold', 'sfx_relic_get', 'sfx_ui_click',
  'sfx_ui_cancel', 'sfx_footstep', 'sfx_door', 'sfx_chest', 'sfx_text_tick', 'sfx_madness_burst', 'sfx_boss_phase',
  'sfx_stamp',
]);

export const SAVE_VERSION = 2;
export const MAX_SAVE_BYTES = 256 * 1024;
export const RUN_VERSION = 1;
export const BATTLE_VERSION = 1;
