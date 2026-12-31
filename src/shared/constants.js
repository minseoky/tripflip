// 공용 상수·열거형 (브라우저·Node 공용, 부작용 없음).
// 정본: docs/API_CONTRACT.md §2. 값 출처: RULES.md §1·§5·§13, DATA_SCHEMA.md §2·§3·§10·§11, GDD.md §3·§10.
// 소유: O0(계약서 작성자). 변경은 계약서 갱신과 함께만 한다. 튜닝 값의 런타임 정본은 data/constants.json
// (content.js 가 이 DEFAULT_CONSTANTS 위에 얕은 병합한다).

const F = Object.freeze;

export const DEFAULT_CONSTANTS = F({
  BASE_MOJO: 3, BASE_DRAW: 5, HAND_MAX: 10, TABLE_MAX: 10,
  LUCK_MIN: -60, LUCK_MAX: 60, P_MIN: 5, P_MAX: 95,
  EDGE_BASE: 2, EDGE_MAX: 50, TRIP_SAFE: 4, TRIP_MAX: 12, BUST_STEP: 20, BUST_CAP: 95, PUSH_TRIP: 2,
  CALLS_PER_TURN: 1, CALL_MUL_PCT: 150, STREAK_BONUS: 2, ENEMY_MAX: 3, ITEM_SLOTS: 3, MAX_TRIGGER_DEPTH: 16,
  MERGED_HEADS: 5, MERGED_EDGE: 3,
  START_GOLD: 99, REST_HEAL_PCT: 30, ACT_HEAL_PCT: 25, REMOVE_BASE: 60, REMOVE_STEP: 20, SKIP_GOLD: 5,
  GOLD: F({ normal: F([10, 18]), elite: F([25, 35]), boss: F([70, 90]) }),
  ITEM_DROP_PCT: F({ normal: 25, elite: 50 }),
  RARITY_WEIGHTS: F({
    normal: F({ common: 62, uncommon: 31, rare: 7 }),
    elite: F({ common: 50, uncommon: 38, rare: 12 }),
    boss: F({ common: 0, uncommon: 50, rare: 50 }),
  }),
  SHOP: F({
    coinPrice: F({ common: 45, uncommon: 70, rare: 110 }),
    relicPrice: F({ common: 140, boss: 200 }),
    coins: F([3, 1, 1]), items: 3,
    service: F({ upgrade: 75, merge: 50, reforge: 45 }),
  }),
  SCORE: F({ kill: 10, elite: 50, boss: 200, floor: 5, hpMul: 2, goldDiv: 2, edge: 25, streak: 15, timeBase: 2700, timeDiv: 10 }),
  RUN_ROWS: F({ act: 10, final: 3 }),
  MAP_COLS: 3,
  RELIC_FALLBACK_GOLD: 50,
});

export const ID_RE = /^[A-Z]+_[a-z0-9_]+$/;
export const FLAG_RE = /^[a-z0-9_]{1,40}$/;
export const ASSET_ID_RE = /^[a-z]+_[a-z0-9_]+$/;
export const PATTERN_RE = /^[HTE]{1,6}$/;

export const FACES = F(['H', 'T', 'E']);
export const TAGS = F(['strike', 'guard', 'luck', 'trick', 'combo', 'trip', 'vision', 'edge']);
export const RARITIES = F(['basic', 'curse', 'common', 'uncommon', 'rare']);
export const REWARD_RARITIES = F(['common', 'uncommon', 'rare']);

export const SPECIES_IDS = F(['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null', 'SP_echo']);
// 스토리 기본 캐릭터(CHAR1·CHAR2): 종족 선택 기본 포커스·허브 무대 기본. 데이터 순서가 아니라 이 상수가 정본이다(잠금 아님).
export const DEFAULT_SPECIES = 'SP_glim';
// 종족 전용 코인 ID 접두 → 종족 (DATA_SCHEMA §0)
export const SPECIES_PREFIX = F({ GLM: 'SP_glim', MOG: 'SP_moog', CAR: 'SP_carapace', ZIZ: 'SP_zizi', NUL: 'SP_null', ECH: 'SP_echo' });
// 공용 코인 접두 → rarity
export const COIN_PREFIX_RARITY = F({ BAS: 'basic', CUR: 'curse', COM: 'common', UNC: 'uncommon', RAR: 'rare' });

export const STATUS_KEYS = F([
  'strength', 'dexterity', 'weak', 'vulnerable', 'frail', 'melt', 'spikes', 'regen', 'stun', 'marked',
  'blessed', 'jinx', 'glitch', 'hex', 'dazed', 'tilt', 'chill', 'hype',
]);
export const STATUS_KIND = F({
  strength: 'buff', dexterity: 'buff', spikes: 'buff', regen: 'buff', blessed: 'buff', chill: 'buff', hype: 'buff',
  weak: 'debuff', vulnerable: 'debuff', frail: 'debuff', melt: 'debuff', stun: 'debuff', marked: 'debuff',
  jinx: 'debuff', glitch: 'debuff', hex: 'debuff', dazed: 'debuff', tilt: 'debuff',
});
// [min, max] (RULES §5 범위 열). 힘·민첩만 음수 허용.
export const STATUS_RANGE = F({
  strength: F([-99, 99]), dexterity: F([-99, 99]), weak: F([0, 99]), vulnerable: F([0, 99]), frail: F([0, 99]),
  melt: F([0, 99]), spikes: F([0, 99]), regen: F([0, 99]), stun: F([0, 1]), marked: F([0, 99]),
  blessed: F([0, 12]), jinx: F([0, 12]), glitch: F([0, 9]), hex: F([0, 9]), dazed: F([0, 5]), tilt: F([0, 4]),
  chill: F([0, 9]), hype: F([0, 9]),
});
// apply 시 target 을 무시하고 항상 플레이어에게 가는 상태(DATA_SCHEMA §3.1 apply 비고)
export const PLAYER_ONLY_STATUSES = F(['blessed', 'jinx', 'glitch', 'hex', 'dazed', 'tilt', 'chill', 'hype']);
export const ENEMY_ONLY_STATUSES = F(['stun', 'marked']);
// 확률 간섭(vibe) 상태 — 의도 아이콘 vibe, ignoreFirstVibe 대상(음수 luck op 포함)
export const VIBE_STATUSES = F(['jinx', 'hex', 'glitch', 'tilt']);
// 턴 종료 1 감소(RULES §3.6-4 / §3.7-5)
export const PLAYER_DECAY = F(['weak', 'vulnerable', 'frail', 'blessed', 'jinx', 'glitch', 'chill', 'hype', 'tilt']);
export const ENEMY_DECAY = F(['weak', 'vulnerable', 'frail', 'marked']);

export const TARGETS = F(['self', 'player', 'enemy', 'allEnemies', 'randomEnemy', 'allAllies', 'owner']);
export const ENEMY_KINDS = F(['normal', 'elite', 'boss']);
export const ENEMY_SIZES = F(['normal', 'elite', 'boss']);
export const RELIC_KINDS = F(['starter', 'common', 'boss', 'event']);
export const AI_TYPES = F(['sequence', 'weighted', 'phased', 'reactive']);

// op → 허용 단계 문자. I=instant P=payout B=적 행동 R=런 T=트리거(유물·비전·적·종족 전투 트리거)
// X=beforeBust 트리거 전용, M=유물 manual 전용. if/repeat 는 모든 단계(내부 op 에 제약 적용).
// 소모품 effects 는 I∪P(vision 제외), manual.effects 는 I + M. (계약 §5.6)
export const OPS = F({
  damage: 'PBT', block: 'PBT', heal: 'PBRT', loseHp: 'IPBRT', maxHp: 'RPT', apply: 'IPBT', cleanse: 'IPBT',
  doubleStatus: 'PT', draw: 'IT', mojo: 'IT', luck: 'IBT', trip: 'IT', calls: 'IT',
  flip: 'IT', retoss: 'IT', clone: 'IT', vanishCoin: 'IT', discard: 'IT', addCoin: 'IRT', vision: 'I', foresee: 'IRT',
  cancelBust: 'X', keepTable: 'X', summon: 'BT', gold: 'RPT', relic: 'R', item: 'RT', coinChoice: 'R',
  upgradeFace: 'R', removeCoin: 'R', mergeCoin: 'R', transformCoin: 'R', combat: 'R', setFlag: 'R', swapFaces: 'R',
  modifier: 'R', rewindTurn: 'M',
  // 계약 확장(§19): 이벤트 전용 런 op
  loseRelic: 'R', nextCombat: 'R', shop: 'R',
  if: 'IPBRTXM', repeat: 'IPBRTXM',
});

// 트리거 on → 소유 가능(v=비전, r=유물, e=적, s=종족). DATA_SCHEMA §3.4
export const TRIGGER_EVENTS = F({
  combatStart: 'res', turnStart: 'vres', turnEnd: 'vres', tossed: 'vrs', streak: 'vrs', edge: 'vr', call: 'vrs',
  cloned: 'vrs', beforeCashout: 'vrs', afterCashout: 'vrs', beforeBust: 'vrs', afterBust: 'vrs', shuffle: 'r',
  enemyKilled: 'vr', allyKilled: 'e', damageTaken: 'er', death: 'e', playerBust: 'e', playerEdge: 'e', playerCashout: 'e',
  combatEnd: 'r', rest: 'r', pickup: 'r', shop: 'r',
});
// 런 문맥(R 단계) 트리거
export const RUN_TRIGGERS = F(['rest', 'pickup', 'shop']);

// scale.by 소스 → consume 가능 여부 (DATA_SCHEMA §3.2). targetStatus:<key> 는 consume 가능(별도 처리).
export const SCALE_SOURCES = F({
  trip: true, luck: true, streak: false, streakAt: false, headsOnTable: false, tailsOnTable: false, edgesOnTable: false,
  tableCount: false, block: true, mojo: true, missingHp: false, strength: false, handSize: false, callsLeft: true, stacks: false,
});
// cond.var 추가 이름(SCALE_SOURCES 전부 + targetStatus:<k> + hasFlag:<f> + hasRelic:<id> + 아래)
export const COND_EXTRA_VARS = F([
  'hp', 'hpPct', 'turn', 'enemyCount', 'targetHp', 'targetHpPct', 'face', 'called', 'hit', 'pushed', 'calls',
  'tripSafe', 'foresight', 'lastFace', 'gold', 'maxHp', 'pouchSize',
  // 계약 확장(§19): 런 조건
  'pairs', 'curses', 'relicCount', 'act', 'dose',
]);
// reactive AI 전용(적 문맥)
export const AI_COND_VARS = F([
  'playerTrip', 'playerLuck', 'playerBlock', 'playerHpPct', 'lastTurnBusts', 'lastTurnTosses', 'lastTurnHeads',
  'lastTurnTails', 'lastTurnEdges',
]);
export const COND_OPS = F(['<', '<=', '==', '>=', '>', '!=']);

// 수정자 키와 기본값·합산 규칙(계약 §4.5). sum=합, mul=100 기준 곱(floor), or=논리합, count=참 개수+정수 합,
// pct=합 후 [0,100] 자르기, delta=희귀도별 합.
export const MODIFIER_DEFAULTS = F({
  maxHp: 0, mojoPerTurn: 0, firstTurnMojo: 0, drawPerTurn: 0, firstTurnDraw: 0, handMax: 0, tableMax: 0,
  luckBase: 0, luckPerTurn: 0, headsBonus: 0, edgeBonus: 0, mergedEdgeBonus: 0, tripSafe: 0, tripMulBonus: 0,
  calls: 0, callMulPct: 0, streakBonus: 0, keepBlockPct: 0, bustDamagePct: 100,
  tailsBonus: 0, headsPayoutBonus: 0, payoutBonus: 0, damageTakenFlat: 0, damageTakenPct: 100,
  shopDiscountPct: 0, rewardChoices: 0, rarityDelta: F({ common: 0, uncommon: 0, rare: 0 }), restHealBonus: 0,
  goldBonusPct: 0, skipGoldBonus: 0, itemSlots: 0, ignoreFirstVibe: 0, tiltImmune: false, noTrip: false,
  dazedOnBust: 0, swapAllFaces: false, vibeReveal: false, startSpikes: 0, startForesight: 0,
});
export const MODIFIER_COMBINE = F({
  bustDamagePct: 'mul', damageTakenPct: 'mul', keepBlockPct: 'pct', rarityDelta: 'delta', ignoreFirstVibe: 'count',
  tiltImmune: 'or', noTrip: 'or', swapAllFaces: 'or', vibeReveal: 'or',
});
export const MODIFIER_KEYS = F(Object.keys(MODIFIER_DEFAULTS));

// 업적 조건 이름(계약 §13.1). achievements.js 가 재수출한다.
export const RUN_STATS = F([
  'floors', 'kills', 'elites', 'bosses', 'actsCleared', 'tosses', 'heads', 'tails', 'edges', 'busts', 'maxStreak', 'maxTrip',
  'calls', 'callHits', 'maxCallStreak', 'maxLuck', 'minLuck', 'maxCashoutTrip', 'allHeads5', 'allTails5', 'merges',
  'oneTurnBoss', 'fullHpBoss', 'victory', 'pouchSize', 'timeSec', 'dose', 'doseWin',
]);
export const SAVE_STAT_KEYS = F([
  'runs', 'wins', 'tosses', 'heads', 'tails', 'edges', 'busts', 'calls', 'callHits', 'maxStreak', 'maxTrip', 'kills', 'gold', 'playSec',
]);
export const ACCOUNT_STATS = F([...SAVE_STAT_KEYS, 'speciesWins', 'dailyRuns', 'codexCoins', 'codexRelics']);
// data/achievements.json(C2)이 쓰는 이름이 정본(docs/BALANCE_NOTES_C2.md §5, 계약 §13.1).
export const CUSTOM_CONDS = F([
  'all_species_win', 'win_no_bust', 'call_hit_streak_5', 'all_tails_cashout_5', 'all_heads_cashout_5',
  'luck_reach_60', 'luck_reach_m60', 'run_merges_3', 'win_pouch_le_8', 'win_pouch_ge_30', 'boss_kill_turn_1',
  'win_dose_5', 'win_dose_10', 'daily_runs_7', 'win_under_20min', 'boss_kill_full_hp', 'codex_coins_full',
]);

export const ROW_TEMPLATES = F([
  'combatWeak', 'combatWeakOrEvent', 'shopGuaranteed', 'eliteGuaranteed', 'restGuaranteed', 'combatStrongOrEvent',
  'shopOrRestOnly', 'rest', 'elite',
]);
export const NODE_TYPES = F(['combat', 'elite', 'rest', 'shop', 'event', 'boss']);
export const RUN_SCREENS = F(['map', 'battle', 'reward', 'shop', 'rest', 'event', 'over']);
// RULES §6.5 — 게임 상태 스트림(cosmetic 제외, 저장 대상)
export const STREAMS = F(['map', 'combat', 'toss', 'bust', 'rewards', 'shop', 'events']);
export const BATTLE_STREAMS = F(['toss', 'bust', 'combat']);

export const LOGICAL_W = 640;
export const LOGICAL_H = 360;
export const TICKS_PER_SEC = 60;

export const BGM_IDS = F([
  'bgm_title', 'bgm_hub', 'bgm_act1', 'bgm_act2', 'bgm_act3', 'bgm_boss', 'bgm_house', 'bgm_victory', 'bgm_defeat', 'bgm_result',
]);
export const SFX_NAMES = F([
  'sfx_coin_pick', 'sfx_coin_whoosh', 'sfx_coin_spin', 'sfx_coin_tick', 'sfx_coin_land', 'sfx_coin_bounce',
  'sfx_result_heads', 'sfx_result_tails', 'sfx_edge', 'sfx_number_pop', 'sfx_resonance', 'sfx_flip', 'sfx_retoss', 'sfx_clone',
  'sfx_call_hit', 'sfx_call_miss', 'sfx_bust_roll', 'sfx_safe', 'sfx_bust', 'sfx_cashout', 'sfx_mult_up',
  'sfx_hit_light', 'sfx_hit_heavy', 'sfx_block', 'sfx_heal', 'sfx_status_buff', 'sfx_status_debuff', 'sfx_vibe',
  'sfx_melt_tick', 'sfx_enemy_die', 'sfx_player_hurt', 'sfx_turn_start', 'sfx_turn_end', 'sfx_boss_phase', 'sfx_summon',
  'sfx_mojo', 'sfx_luck_up', 'sfx_luck_down', 'sfx_trip_up', 'sfx_trip_down', 'sfx_draw', 'sfx_gold', 'sfx_relic_get', 'sfx_item_use',
  'sfx_ui_click', 'sfx_ui_cancel', 'sfx_ui_hover', 'sfx_text_tick', 'sfx_node_select', 'sfx_shop_buy', 'sfx_upgrade',
  'sfx_merge', 'sfx_remove', 'sfx_unlock', 'sfx_achievement',
  'sfx_heartbeat', 'sfx_cashout_big', // Rules v2: 터질 확률 ≥25% 서스펜스 · 대박 정산
  // FX65: 코인별 타격 사운드(원형 16 + 고르기 큐 + 보이스가 달라지는 톤 6) — 정의는 battle/v2/hitfx/sfx_hit_defs.js
  'sfx_hit_slash', 'sfx_hit_pierce', 'sfx_hit_blunt', 'sfx_hit_burst', 'sfx_hit_fire', 'sfx_hit_shock', 'sfx_hit_spore', 'sfx_hit_spike',
  'sfx_hit_sonic', 'sfx_hit_echo', 'sfx_hit_mirror', 'sfx_hit_star', 'sfx_hit_jackpot', 'sfx_hit_hex', 'sfx_hit_shadow', 'sfx_hit_chaos', 'sfx_hit_pick',
  'sfx_hit_pierce_beam', 'sfx_hit_blunt_drum', 'sfx_hit_burst_implode', 'sfx_hit_sonic_clap', 'sfx_hit_sonic_bell', 'sfx_hit_mirror_glass',
]);

export const SAVE_VERSION = 2;
export const MAX_SAVE_BYTES = 256 * 1024;
export const RUN_VERSION = 1;
export const BATTLE_VERSION = 1;
export const DOSE_MAX = 10;
