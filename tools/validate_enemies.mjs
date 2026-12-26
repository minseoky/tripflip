// TRIPFLIP C3 자체 점검 — data/enemies.json · data/bosses.json
// 실행: node tools/validate_enemies.mjs   (의존성 0; 오류가 있으면 종료 코드 1)
// 검사 근거: DATA_SCHEMA §0(ID)·§3(DSL)·§7(Enemy/EncounterTable)·§12-6, RULES §5(상태)·§10(AI), GDD §7.8(난이도 곡선)·§7.9~7.11(수량).
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const errors = [];
const warns = [];
const err = (m) => errors.push(m);
const warn = (m) => warns.push(m);

// ---------- 어휘(DATA_SCHEMA §2·§3) ----------
const STATUS = new Set(['strength', 'dexterity', 'weak', 'vulnerable', 'frail', 'melt', 'spikes', 'regen', 'stun', 'marked', 'blessed', 'jinx', 'glitch', 'hex', 'dazed', 'tilt', 'chill', 'hype']);
const PLAYER_ONLY = new Set(['blessed', 'jinx', 'glitch', 'hex', 'dazed', 'tilt', 'chill', 'hype']);
const ENEMY_ONLY = new Set(['stun', 'marked']);
const BUFFS = new Set(['strength', 'dexterity', 'spikes', 'regen', 'blessed', 'chill', 'hype']);
const VIBE_STATUS = new Set(['jinx', 'hex', 'glitch', 'tilt']);
const TARGET = new Set(['self', 'player', 'enemy', 'allEnemies', 'randomEnemy', 'allAllies', 'owner']);
const B_OPS = new Set(['damage', 'block', 'heal', 'loseHp', 'apply', 'cleanse', 'luck', 'summon', 'if', 'repeat']);
const T_OPS = new Set([...B_OPS, 'maxHp', 'doubleStatus', 'draw', 'mojo', 'trip', 'calls', 'flip', 'retoss', 'clone', 'vanishCoin', 'discard', 'addCoin', 'foresee', 'gold', 'item']);
const SCALE_BY = new Set(['trip', 'luck', 'streak', 'streakAt', 'headsOnTable', 'tailsOnTable', 'edgesOnTable', 'tableCount', 'block', 'mojo', 'missingHp', 'strength', 'handSize', 'callsLeft', 'stacks']);
const COND_VAR = new Set([...SCALE_BY, 'hp', 'hpPct', 'turn', 'enemyCount', 'targetHp', 'targetHpPct', 'face', 'called', 'hit', 'pushed', 'calls', 'tripSafe', 'foresight', 'lastFace', 'gold', 'maxHp', 'pouchSize',
  'playerTrip', 'playerLuck', 'playerBlock', 'playerHpPct', 'lastTurnBusts', 'lastTurnTosses', 'lastTurnHeads', 'lastTurnTails', 'lastTurnEdges']);
const COND_OP = new Set(['<', '<=', '==', '>=', '>', '!=']);
const ENEMY_TRIGGERS = new Set(['combatStart', 'turnStart', 'turnEnd', 'allyKilled', 'damageTaken', 'death', 'playerBust', 'playerEdge', 'playerCashout']);
const VIBE_TYPES = new Set(['luck', 'jinx', 'hex', 'glitch', 'tilt', 'mixed']);
const ID_RE = /^[A-Z]+_[a-z0-9_]+$/;
const ART_RE = /^[a-z]+_[a-z0-9_]+$/;
const isInt = (v) => Number.isInteger(v);

// GDD §7.8 난이도 곡선(도즈 0)
const CURVE = {
  1: { hp: [16, 34], hit: [5, 8], elite: [60, 70], boss: [100, 110] },
  2: { hp: [32, 55], hit: [7, 12], elite: [95, 110], boss: [140, 160] },
  3: { hp: [50, 75], hit: [9, 15], elite: [130, 150], boss: [180, 210] },
  4: { hp: [0, 0], hit: [0, 0], elite: [160, 160], boss: [320, 320] },
};

// ---------- 로드 ----------
const enemiesDoc = read('data/enemies.json');
const bossesDoc = read('data/bosses.json');
if (!Array.isArray(enemiesDoc.enemies)) err('enemies.json: `enemies` 배열 없음');
if (!Array.isArray(bossesDoc.bosses)) err('bosses.json: `bosses` 배열 없음');
if (!enemiesDoc.encounters || typeof enemiesDoc.encounters !== 'object') err('enemies.json: `encounters` 없음');
const all = [...(enemiesDoc.enemies ?? []), ...(bossesDoc.bosses ?? [])];
const byId = new Map();
for (const e of all) {
  if (byId.has(e.id)) err(`ID 중복: ${e.id}`);
  byId.set(e.id, e);
}
const slugOf = (id) => id.replace(/^(EN|EL|BOSS)_/, '').toLowerCase();
const partyMemberOf = new Map();
for (const e of all) for (const p of e.party ?? []) partyMemberOf.set(p, e.id);
const isMeta = (e) => Array.isArray(e.party);
const isPartyMember = (e) => partyMemberOf.has(e.id);
const isRepresentativeBoss = (e) => e.kind === 'boss' && !isPartyMember(e);

// ---------- 효과 DSL ----------
function checkCond(c, where) {
  if (!c || typeof c !== 'object') return err(`${where}: cond 가 객체가 아님`);
  if ('pattern' in c) { if (!/^[HTE]{1,6}$/.test(c.pattern)) err(`${where}: pattern 형식 오류 ${c.pattern}`); return; }
  if ('all' in c || 'any' in c) { const arr = c.all ?? c.any; if (!Array.isArray(arr) || !arr.length) err(`${where}: all/any 는 비지 않은 배열`); else arr.forEach((x, i) => checkCond(x, `${where}[${i}]`)); return; }
  if ('not' in c) return checkCond(c.not, `${where}.not`);
  if (!COND_VAR.has(c.var) && !/^(hasFlag|hasRelic|targetStatus):/.test(c.var ?? '')) err(`${where}: 알 수 없는 cond.var ${c.var}`);
  if (!COND_OP.has(c.op)) err(`${where}: 알 수 없는 cond.op ${c.op}`);
  if (typeof c.value !== 'number') err(`${where}: cond.value 는 숫자`);
}
function checkScale(s, where) {
  if (!SCALE_BY.has(s.by) && !/^targetStatus:/.test(s.by ?? '')) err(`${where}: 알 수 없는 scale.by ${s.by}`);
  if (s.div !== undefined && (!isInt(s.div) || s.div < 1)) err(`${where}: scale.div ≥ 1`);
}
function checkEffects(list, where, stage, ctx) {
  if (!Array.isArray(list)) return err(`${where}: effects 배열 아님`);
  list.forEach((fx, i) => checkEffect(fx, `${where}[${i}]`, stage, ctx));
}
function checkEffect(fx, where, stage, ctx) {
  if (!fx || typeof fx !== 'object') return err(`${where}: 효과가 객체가 아님`);
  const ops = stage === 'B' ? B_OPS : T_OPS;
  if (!ops.has(fx.op)) return err(`${where}: 단계 ${stage} 에서 허용되지 않는 op "${fx.op}"`);
  if (fx.target !== undefined && !TARGET.has(fx.target)) err(`${where}: 알 수 없는 target ${fx.target}`);
  if (fx.scale) checkScale(fx.scale, where);
  const needN = ['damage', 'block', 'heal', 'loseHp', 'apply', 'luck', 'maxHp', 'draw', 'mojo', 'trip', 'calls', 'foresee', 'gold'];
  if (needN.includes(fx.op) && !isInt(fx.n)) err(`${where}: ${fx.op}.n 은 정수여야 함`);
  switch (fx.op) {
    case 'damage':
      if (fx.n < 1) err(`${where}: damage.n ≥ 1`);
      if (fx.times !== undefined && (!isInt(fx.times) || fx.times < 2)) err(`${where}: damage.times 는 2 이상 정수(1 이면 생략)`);
      if (fx.target !== 'player') err(`${where}: 적의 damage 는 target:"player" 명시(DATA_SCHEMA §3)`);
      ctx.hits.push((fx.n) * (fx.times ?? 1));
      ctx.singleHit.push(fx.n);
      break;
    case 'block':
      if (fx.n < 1) err(`${where}: block.n ≥ 1`);
      if (fx.target !== 'self' && fx.target !== 'allAllies') err(`${where}: 적의 block 은 self/allAllies`);
      break;
    case 'heal':
      if (fx.n < 1) err(`${where}: heal.n ≥ 1`);
      if (fx.target !== 'self' && fx.target !== 'allAllies') err(`${where}: 적의 heal 은 self/allAllies`);
      break;
    case 'apply': {
      if (!STATUS.has(fx.status)) err(`${where}: 알 수 없는 status ${fx.status}`);
      if (fx.n === 0) err(`${where}: apply.n 은 0 이 아님`);
      const t = fx.target ?? 'player';
      if (PLAYER_ONLY.has(fx.status) && t !== 'player') err(`${where}: ${fx.status} 는 플레이어 전용 — target:"player"`);
      if (ENEMY_ONLY.has(fx.status) && t === 'player') err(`${where}: ${fx.status} 는 적 전용 — 플레이어에게 부여 불가`);
      if (BUFFS.has(fx.status) && t === 'player' && fx.n > 0) warn(`${where}: 적이 플레이어에게 버프 ${fx.status} 부여(의도?)`);
      if (!BUFFS.has(fx.status) && (t === 'self' || t === 'allAllies') && fx.n > 0) err(`${where}: 적이 자기편에 디버프 ${fx.status}`);
      if (VIBE_STATUS.has(fx.status) && t === 'player') ctx.vibes.add(fx.status);
      break;
    }
    case 'luck':
      if (fx.n >= 0) warn(`${where}: 적의 luck 이 양수(의도?)`);
      else ctx.vibes.add('luck');
      break;
    case 'summon': {
      const s = byId.get(fx.enemy);
      if (!s) err(`${where}: summon 대상 없음 ${fx.enemy}`);
      else if (s.kind !== 'normal') warn(`${where}: 일반이 아닌 적 소환 ${fx.enemy}`);
      if (fx.n !== undefined && (!isInt(fx.n) || fx.n < 1 || fx.n > 2)) err(`${where}: summon.n 1~2`);
      break;
    }
    case 'if':
      checkCond(fx.cond, `${where}.cond`);
      checkEffects(fx.then, `${where}.then`, stage, ctx);
      if (fx.else !== undefined) checkEffects(fx.else, `${where}.else`, stage, ctx);
      break;
    case 'repeat':
      if (!isInt(fx.n) || fx.n < 1) err(`${where}: repeat.n ≥ 1`);
      checkEffects(fx.effects, `${where}.effects`, stage, ctx);
      break;
    default: break;
  }
}

// ---------- AI ----------
function checkAI(ai, e, where, used, allowEmpty) {
  if (!ai || typeof ai !== 'object') return err(`${where}: ai 없음`);
  const moves = e.moves ?? {};
  const ref = (m, w) => { if (!(m in moves)) err(`${w}: 참조한 move 없음 "${m}"`); else used.add(m); };
  switch (ai.type) {
    case 'sequence':
      if (!Array.isArray(ai.moves)) return err(`${where}: sequence.moves 배열 아님`);
      if (!ai.moves.length && !allowEmpty) err(`${where}: sequence.moves 가 비어 있음`);
      ai.moves.forEach((m, i) => ref(m, `${where}.moves[${i}]`));
      if (typeof ai.loop !== 'boolean') err(`${where}: sequence.loop 는 boolean`);
      if (ai.startIndex !== undefined && (!isInt(ai.startIndex) || ai.startIndex < 0 || ai.startIndex >= ai.moves.length)) err(`${where}: startIndex 범위 밖`);
      break;
    case 'weighted':
      if (!Array.isArray(ai.moves) || !ai.moves.length) return err(`${where}: weighted.moves 비어 있음`);
      ai.moves.forEach((m, i) => {
        ref(m.id, `${where}.moves[${i}]`);
        if (!isInt(m.w) || m.w < 1) err(`${where}.moves[${i}]: w ≥ 1 정수`);
        if (m.maxRepeat !== undefined && (!isInt(m.maxRepeat) || m.maxRepeat < 1)) err(`${where}.moves[${i}]: maxRepeat ≥ 1`);
      });
      break;
    case 'phased':
      if (!Array.isArray(ai.phases) || ai.phases.length < 2) return err(`${where}: phased 는 단계 2개 이상`);
      ai.phases.forEach((p, i) => {
        const w = `${where}.phases[${i}]`;
        if (typeof p.id !== 'string') err(`${w}: id 없음`);
        const last = i === ai.phases.length - 1;
        if (last && p.until !== undefined) err(`${w}: 마지막 단계는 until 금지(DATA_SCHEMA §12-6)`);
        if (!last && p.until === undefined) err(`${w}: 마지막이 아닌 단계는 until 필요`);
        if (p.until) checkCond(p.until, `${w}.until`);
        if (p.onEnter) checkEffects(p.onEnter, `${w}.onEnter`, 'T', ctxOf(e));
        checkAI(p.ai, e, `${w}.ai`, used, false);
      });
      break;
    case 'reactive':
      if (!Array.isArray(ai.rules) || !ai.rules.length) err(`${where}: reactive.rules 비어 있음`);
      (ai.rules ?? []).forEach((r, i) => { checkCond(r.when, `${where}.rules[${i}].when`); ref(r.move, `${where}.rules[${i}].move`); });
      checkAI(ai.fallback, e, `${where}.fallback`, used, false);
      break;
    default: err(`${where}: 알 수 없는 ai.type ${ai.type}`);
  }
}
const ctxCache = new Map();
const ctxOf = (e) => { if (!ctxCache.has(e.id)) ctxCache.set(e.id, { hits: [], singleHit: [], vibes: new Set() }); return ctxCache.get(e.id); };

// ---------- 개체 검사 ----------
for (const e of all) {
  const w = e.id ?? '(no id)';
  if (!ID_RE.test(e.id ?? '')) err(`${w}: ID 정규식 불일치`);
  const prefix = (e.id ?? '').split('_')[0];
  const expectKind = { EN: 'normal', EL: 'elite', BOSS: 'boss' }[prefix];
  if (!expectKind) err(`${w}: 접두 EN_/EL_/BOSS_ 아님`);
  else if (e.kind !== expectKind) err(`${w}: 접두 ${prefix} 와 kind ${e.kind} 불일치`);
  if (typeof e.name !== 'string' || !e.name.trim()) err(`${w}: name 없음`);
  if (!isInt(e.act) || e.act < 0 || e.act > 4) err(`${w}: act 0~4`);
  if (!isInt(e.hp) || e.hp < 1) err(`${w}: hp ≥ 1 정수`);
  if (!['normal', 'elite', 'boss'].includes(e.size)) err(`${w}: size 오류`);
  if (e.size !== e.kind) warn(`${w}: size(${e.size}) ≠ kind(${e.kind})`);
  if (!e.moves || typeof e.moves !== 'object' || Array.isArray(e.moves)) err(`${w}: moves 객체 아님`);
  if (e.immune !== undefined && (!Array.isArray(e.immune) || e.immune.some((s) => !STATUS.has(s)))) err(`${w}: immune 상태 키 오류`);
  if (e.kind === 'boss' && !(e.immune ?? []).includes('stun')) err(`${w}: 보스는 immune:["stun"] (GDD §7.11)`);
  if (e.modifiers !== undefined) {
    for (const k of Object.keys(e.modifiers)) if (k !== 'damageTakenPct') err(`${w}: 적 modifiers 는 damageTakenPct 만 허용`);
    if (e.modifiers.damageTakenPct !== undefined && (!isInt(e.modifiers.damageTakenPct) || e.modifiers.damageTakenPct < 1 || e.modifiers.damageTakenPct > 200)) err(`${w}: damageTakenPct 1~200`);
  }
  // 텍스트 필드
  for (const k of ['mechanic', 'quote', 'flavor']) if (typeof e[k] !== 'string' || !e[k].trim()) err(`${w}: ${k} 없음(한 줄 필수)`);
  if (e.flavor && e.flavor.length > 90) warn(`${w}: flavor 90자 초과(${e.flavor.length})`);
  if (e.vibe !== null && e.vibe !== undefined) {
    if (!VIBE_TYPES.has(e.vibe.type)) err(`${w}: vibe.type 오류 ${e.vibe?.type}`);
    if (typeof e.vibe.text !== 'string' || !e.vibe.text) err(`${w}: vibe.text 없음`);
  } else if (e.vibe === undefined) err(`${w}: vibe 는 null 또는 객체(필수)`);
  // 아트
  if (typeof e.art !== 'string' || !ART_RE.test(e.art)) err(`${w}: art ID 형식 오류 ${e.art}`);
  else {
    const slug = slugOf(e.id);
    if (e.variantOf) {
      const base = byId.get(e.variantOf);
      if (!base) err(`${w}: variantOf 대상 없음 ${e.variantOf}`);
      else if (e.art !== base.art) err(`${w}: 변형은 원본과 같은 art 를 써야 함`);
    } else if (isPartyMember(e)) {
      const meta = byId.get(partyMemberOf.get(e.id));
      if (!e.art.startsWith(`boss_${slugOf(meta.id)}_`)) err(`${w}: 파티 개체 art 는 boss_${slugOf(meta.id)}_* 이어야 함`);
    } else {
      const want = e.kind === 'boss' ? `boss_${slug}` : `alien_${slug}`;
      if (e.art !== want) err(`${w}: art 는 ART_BIBLE §12.1 규칙상 ${want} (현재 ${e.art})`);
    }
  }
  // 보스 전용
  if (isRepresentativeBoss(e)) {
    if (e.portrait !== `portrait_${slugOf(e.id)}`) err(`${w}: portrait 는 portrait_${slugOf(e.id)}`);
    if (!Array.isArray(e.satellites) || e.satellites.length !== 2) err(`${w}: satellites 2개(ART_BIBLE §12.2)`);
    else e.satellites.forEach((s, i) => { if (s.art !== `boss_${slugOf(e.id)}_sat${i + 1}` || !s.name) err(`${w}: satellites[${i}] art/name 오류`); });
    if (!e.lines || !e.lines.intro || !e.lines.death) err(`${w}: lines.intro/death 필요`);
    if (e.ai?.type === 'phased' || e.ai?.fallback?.type === 'phased') { if (!e.lines?.phase2) err(`${w}: 단계 보스는 lines.phase2 필요`); }
    if (e.party && !e.lines?.ally) err(`${w}: 다개체 보스는 lines.ally 필요`);
  }
  // party
  if (e.party) {
    if (e.kind !== 'boss') err(`${w}: party 는 보스 대표 항목 전용`);
    let sum = 0;
    for (const p of e.party) {
      const m = byId.get(p);
      if (!m) { err(`${w}: party 개체 없음 ${p}`); continue; }
      if (m.kind !== 'boss') err(`${w}: party 개체 ${p} 는 kind boss`);
      if (m.act !== e.act) err(`${w}: party 개체 ${p} 의 act 불일치`);
      sum += m.hp;
    }
    if (sum !== e.hp) err(`${w}: hp(${e.hp}) ≠ party 합계(${sum}) — 대표 hp 는 합계 표시용`);
    if (e.party.length < 2 || e.party.length > 3) err(`${w}: party 2~3`);
  }
  // moves
  const ctx = ctxOf(e);
  const moveIds = Object.keys(e.moves ?? {});
  if (!moveIds.length && !isMeta(e)) err(`${w}: move 가 하나도 없음`);
  if (moveIds.length && isMeta(e)) err(`${w}: 대표(메타) 항목은 moves 를 비운다(개체는 party)`);
  for (const [mid, m] of Object.entries(e.moves ?? {})) {
    const mw = `${w}.moves.${mid}`;
    if (!/^[a-z][a-z0-9_]*$/.test(mid)) err(`${mw}: move 키 형식`);
    if (typeof m.name !== 'string' || !m.name) err(`${mw}: name 없음`);
    if (m.hidden !== undefined && typeof m.hidden !== 'boolean') err(`${mw}: hidden 은 boolean`);
    checkEffects(m.effects, mw, 'B', ctx);
    if (Array.isArray(m.effects) && !m.effects.length) err(`${mw}: effects 비어 있음`);
  }
  const used = new Set();
  checkAI(e.ai, e, `${w}.ai`, used, isMeta(e));
  for (const mid of moveIds) if (!used.has(mid)) warn(`${w}: AI 가 참조하지 않는 move "${mid}"`);
  // triggers
  if (e.triggers !== undefined) {
    if (!Array.isArray(e.triggers)) err(`${w}: triggers 배열 아님`);
    else e.triggers.forEach((t, i) => {
      if (!ENEMY_TRIGGERS.has(t.on)) err(`${w}.triggers[${i}]: 적이 가질 수 없는 트리거 ${t.on}`);
      checkEffects(t.effects, `${w}.triggers[${i}]`, 'T', ctx);
    });
  }
  // vibe.text 의 숫자가 실제 효과 수치와 맞는지(느슨한 검사: text 의 숫자 집합 ⊆ 효과 수치 집합)
  if (e.vibe && !isMeta(e)) {
    const nums = new Set();
    const collect = (fx) => { if (!fx) return; if (fx.op === 'luck') nums.add(Math.abs(fx.n)); if (fx.op === 'apply' && VIBE_STATUS.has(fx.status)) nums.add(fx.n); if (fx.op === 'if') { fx.then?.forEach(collect); fx.else?.forEach(collect); } };
    for (const m of Object.values(e.moves)) m.effects.forEach(collect);
    for (const ph of e.ai?.phases ?? e.ai?.fallback?.phases ?? []) ph.onEnter?.forEach(collect);
    for (const n of e.vibe.text.match(/\d+/g) ?? []) if (!nums.has(Number(n)) && !/15↑|20↑/.test(e.vibe.text)) err(`${w}: vibe.text 의 수치 ${n} 이 효과에 없음`);
  }
}

// ---------- 2차 패스: vibe ↔ 실제 효과 일치(메타는 party 합산 — 개체 검사가 끝난 뒤에만 가능) ----------
for (const e of all) {
  const w = e.id;
  const vibeSet = new Set(ctxOf(e).vibes);
  if (isMeta(e)) for (const p of e.party) { const m = byId.get(p); if (m) for (const v of ctxOf(m).vibes) vibeSet.add(v); }
  if (e.vibe) {
    if (e.vibe.type === 'mixed') { if (vibeSet.size < 2) err(`${w}: vibe mixed 인데 간섭 종류가 ${vibeSet.size}개`); }
    else if (!vibeSet.has(e.vibe.type)) err(`${w}: vibe.type ${e.vibe.type} 에 해당하는 효과가 없음`);
  } else if (vibeSet.size) err(`${w}: 확률 간섭 효과(${[...vibeSet].join(',')})가 있는데 vibe 가 null`);
}

// ---------- 인카운터 ----------
const enc = enemiesDoc.encounters ?? {};
const rules = enemiesDoc.encounterRules ?? {};
const appearsIn = new Map(); // id → Set(act)
const bossActs = new Map();
for (const act of ['1', '2', '3', '4']) {
  const t = enc[act];
  if (!t) { err(`encounters["${act}"] 없음`); continue; }
  const N = Number(act);
  for (const pool of ['weak', 'strong', 'elite']) {
    const list = t[pool];
    if (!Array.isArray(list)) { err(`encounters[${act}].${pool} 배열 아님`); continue; }
    const seen = new Map(); // key → 등장 횟수(가중치 = 반복)
    list.forEach((grp, i) => {
      const w = `encounters[${act}].${pool}[${i}]`;
      if (!Array.isArray(grp) || grp.length < 1 || grp.length > 3) return err(`${w}: 1~3마리`);
      const key = grp.join('+');
      seen.set(key, (seen.get(key) ?? 0) + 1);
      if (seen.get(key) > 1) return; // 반복 항목은 아래 개체 검사를 다시 하지 않는다
      grp.forEach((id, j) => {
        const m = byId.get(id);
        if (!m) return err(`${w}[${j}]: 적 없음 ${id}`);
        if (pool !== 'elite' && m.kind !== 'normal') err(`${w}[${j}]: ${pool} 풀엔 일반만`);
        if (pool === 'elite' && j === 0 && m.kind !== 'elite') err(`${w}: 정예 조합의 첫 개체는 정예`);
        if (pool === 'elite' && m.kind === 'boss') err(`${w}[${j}]: 정예 풀에 보스`);
        if (isMeta(m) || isPartyMember(m)) err(`${w}[${j}]: 보스 개체는 일반/정예 풀 금지`);
        const cross = rules[act]?.crossAct ?? [];
        if (m.act !== N && m.act !== 0 && !cross.includes(id)) err(`${w}[${j}]: ${id} 의 act ${m.act} ≠ ${N}`);
        if (!appearsIn.has(id)) appearsIn.set(id, new Set());
        appearsIn.get(id).add(N);
      });
      const hp = grp.reduce((s, id) => s + (byId.get(id)?.hp ?? 0), 0);
      const band = rules[act]?.hpBand?.[pool];
      if (band && (hp < band[0] || hp > band[1])) warn(`${w}: 합계 HP ${hp} 가 설계 밴드 ${band} 밖 (${key})`);
      const vibeCount = grp.filter((id) => byId.get(id)?.vibe).length;
      if (pool !== 'elite' && vibeCount > 1 && new Set(grp).size > 1) warn(`${w}: 간섭 적 2종 조합 (${key})`);
    });
    // encounterRules.pools(원본 조합·가중) ↔ encounters(가중만큼 반복) 일치
    const pools = rules[act]?.pools?.[pool];
    if (pools) {
      const want = new Map();
      pools.forEach((p, i) => {
        if (!Array.isArray(p.ids) || !isInt(p.w) || p.w < 1) return err(`encounterRules[${act}].pools.${pool}[${i}]: {ids, w≥1} 형식`);
        const k = p.ids.join('+');
        if (want.has(k)) err(`encounterRules[${act}].pools.${pool}: 조합 중복 ${k}`);
        want.set(k, p.w);
      });
      for (const [k, n] of seen) if (want.get(k) !== n) err(`encounters[${act}].${pool}: ${k} 반복 ${n} ≠ 가중 ${want.get(k) ?? 0}`);
      for (const k of want.keys()) if (!seen.has(k)) err(`encounters[${act}].${pool}: pools 의 ${k} 가 없음`);
    } else if (list.length) warn(`encounterRules[${act}].pools.${pool} 없음(가중 검사 생략)`);
  }
  if (!Array.isArray(t.boss)) err(`encounters[${act}].boss 배열 아님`);
  else {
    const want = N === 4 ? [1, 1] : [1, 2];
    if (t.boss.length < want[0] || t.boss.length > want[1]) err(`encounters[${act}].boss 는 ${want[0]}~${want[1]}개`);
    for (const id of t.boss) {
      const b = byId.get(id);
      if (!b) { err(`encounters[${act}].boss: 없음 ${id}`); continue; }
      if (!isRepresentativeBoss(b)) err(`encounters[${act}].boss: ${id} 는 보스 대표 항목이 아님`);
      if (b.act !== N) err(`encounters[${act}].boss: ${id} act 불일치`);
      if (bossActs.has(id)) err(`보스 ${id} 가 여러 막에 등장`);
      bossActs.set(id, N);
    }
  }
  if (N === 4 && (t.weak.length || t.strong.length)) err('최종막 weak/strong 은 비어 있어야 함');
}

// ---------- 수량·커버리지·난이도 곡선 ----------
const normals = all.filter((e) => e.kind === 'normal');
const eliteBases = all.filter((e) => e.kind === 'elite' && !e.variantOf);
const bossReps = all.filter(isRepresentativeBoss);
if (normals.length !== 30) err(`일반 적 수 ${normals.length} ≠ 30`);
if (eliteBases.length !== 12) err(`정예 수(변형 제외) ${eliteBases.length} ≠ 12`);
if (bossReps.length !== 7) err(`보스 수 ${bossReps.length} ≠ 7`);
for (const act of [1, 2, 3]) {
  const n = normals.filter((e) => e.act === act).length;
  if (n !== 10) err(`${act}막 일반 ${n} ≠ 10`);
  const el = [...new Set([...(enc[String(act)]?.elite ?? []).map((g) => g[0])])].length;
  if (el !== 4) err(`${act}막 정예 인카운터 ${el} ≠ 4`);
}
for (const e of normals) if (!appearsIn.get(e.id)?.has(e.act)) err(`${e.id}: 자기 막(${e.act}) 인카운터에 등장하지 않음`);
for (const e of eliteBases) if (!appearsIn.has(e.id)) err(`${e.id}: 어떤 정예 인카운터에도 없음`);
for (const b of bossReps) if (!bossActs.has(b.id)) err(`${b.id}: 어떤 막의 boss 목록에도 없음`);

// GDD §7.8 곡선(경고): 단독 등장 일반 적 HP, 단타 피해, 정예·보스 HP
const soloIds = new Set();
for (const act of ['1', '2', '3']) for (const pool of ['weak', 'strong']) for (const g of enc[act]?.[pool] ?? []) if (g.length === 1) soloIds.add(g[0]);
// 허용 오차 15%(GDD §7.9 표의 개별 수치가 §7.8 밴드를 조금 넘는 경우는 의도로 본다)
const TOL = 0.15;
for (const e of normals) {
  const c = CURVE[e.act];
  if (soloIds.has(e.id) && (e.hp < c.hp[0] * (1 - TOL) || e.hp > c.hp[1] * (1 + TOL))) warn(`${e.id}: 단독 등장인데 HP ${e.hp} 가 ${e.act}막 범위 ${c.hp} 밖(±15%)`);
  const ctx = ctxOf(e);
  const maxHit = Math.max(0, ...ctx.singleHit);
  const hiddenMax = Math.max(0, ...Object.values(e.moves).filter((m) => m.hidden).flatMap((m) => m.effects.filter((f) => f.op === 'damage').map((f) => f.n)));
  // 숨김 의도(?)가 있는 적의 큰 단타는 "충전 뒤 한 방"(GDD 명시) — 정보성 경고만
  const hasHidden = Object.values(e.moves).some((m) => m.hidden);
  if (maxHit > c.hit[1] * (1 + TOL) && !hasHidden) warn(`${e.id}: 단타 ${maxHit} 가 ${e.act}막 상한 ${c.hit[1]} 초과(+15%)`);
  if (maxHit > c.hit[1] && hasHidden) console.log(`INFO ${e.id}: 숨김 의도 뒤의 큰 단타 ${maxHit}(GDD 명시, 상한 ${c.hit[1]}) — 의도`);
  void hiddenMax;
}
for (const e of eliteBases) {
  const c = CURVE[e.act];
  // 정예 인카운터 합계 HP(동반 개체 포함)로 비교
  const grp = Object.values(enc).flatMap((t) => t?.elite ?? []).find((g) => g[0] === e.id) ?? [e.id];
  const hp = grp.reduce((s, id) => s + (byId.get(id)?.hp ?? 0), 0);
  if (hp < c.elite[0] * (1 - TOL) || hp > c.elite[1] * (1 + TOL)) warn(`${e.id}: 정예 인카운터 HP ${hp} 가 ${e.act}막 범위 ${c.elite} 밖(±15%)`);
}
for (const b of bossReps) {
  const c = CURVE[b.act];
  if (b.hp < c.boss[0] || b.hp > c.boss[1]) warn(`${b.id}: 보스 HP ${b.hp} 가 범위 ${c.boss} 밖`);
}
// 메커닉 다양성: 막마다 vibe 종류 ≥ 3, 일반 30 중 간섭 적 비율 ≈ 절반(GDD §2.4)
for (const act of [1, 2, 3]) {
  const kinds = new Set(normals.filter((e) => e.act === act && e.vibe).map((e) => e.vibe.type));
  if (kinds.size < 3) warn(`${act}막 일반 적의 간섭 종류 ${kinds.size} < 3`);
}
const vibeNormals = normals.filter((e) => e.vibe).length;
const vibeAll = [...normals, ...eliteBases, ...bossReps].filter((e) => e.vibe).length;
const totalAll = normals.length + eliteBases.length + bossReps.length;
if (vibeAll < totalAll * 0.4 || vibeAll > totalAll * 0.65) warn(`간섭(vibe) 적 ${vibeAll}/${totalAll} — GDD §2.4 "절반" 과 거리`);

// ---------- 결과 ----------
const summary = {
  normals: normals.length, elites: eliteBases.length, eliteVariants: all.filter((e) => e.variantOf).length,
  bosses: bossReps.length, bossUnits: all.filter((e) => e.kind === 'boss' && !isMeta(e)).length,
  encounters: Object.values(enc).reduce((s, t) => s + new Set([...(t.weak ?? []), ...(t.strong ?? []), ...(t.elite ?? [])].map((g) => g.join('+'))).size, 0),
  vibeNormals, vibeAll: `${vibeAll}/${totalAll}`,
};
console.log('요약:', JSON.stringify(summary));
for (const w of warns) console.log('WARN', w);
for (const e of errors) console.log('ERROR', e);
console.log(`\n${errors.length} errors, ${warns.length} warnings`);
process.exit(errors.length ? 1 : 0);
