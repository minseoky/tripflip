// 전투 화면의 표시 모델(순수·DOM 없음). 엔진의 최종 상태는 이미 확정되어 있고, 연출은 이벤트 로그를 따라
// "표시 상태(disp)"를 한 이벤트씩 앞으로 돌리며 보여 준다 → 연출을 건너뛰어도(마지막에 reconcile) 상태는 같다.
// 계약 §8.12 의 모든 이벤트를 applyEvent 가 처리하고, 모르는 타입은 경고 콜백 후 무시한다.

import { intentView } from '../../shared/battle.js';

export const KNOWN_EVENTS = new Set([
  'battleStart', 'turnStart', 'turnEnd', 'shuffle', 'draw', 'drawStop', 'toss', 'bustCheck', 'bust', 'bustCancelled', 'streak', 'flip', 'retoss', 'clone',
  'vision', 'fizzle', 'mojo', 'luck', 'trip', 'calls', 'foresight', 'consume', 'cashoutStart', 'payout', 'cashoutEnd', 'damage', 'block', 'blockReset', 'heal',
  'maxHp', 'status', 'statusBlocked', 'coinMoved', 'coinAdded', 'choiceRequest', 'choiceMade', 'choiceSkipped', 'trigger', 'triggerDepth', 'itemUsed',
  'itemGained', 'itemLost', 'relicUsed', 'relicSealed', 'rewind', 'intent', 'enemyMove', 'stunned', 'phase', 'summon', 'summonFailed', 'death', 'gold',
  'ignored', 'rejected', 'victory', 'defeat',
]);

// ───────── 상태·의도 설명(한국어; RULES §5) ─────────
export const STATUS_INFO = Object.freeze({
  strength: { name: '힘', kind: 'buff', desc: '공격 피해 1타마다 +수치.' },
  dexterity: { name: '민첩', kind: 'buff', desc: '방어도를 얻을 때 +수치.' },
  weak: { name: '약화', kind: 'debuff', desc: '공격 피해가 3/4 로 줄어요. 턴 종료마다 −1.' },
  vulnerable: { name: '취약', kind: 'debuff', desc: '받는 공격 피해가 1.5배. 턴 종료마다 −1.' },
  frail: { name: '허약', kind: 'debuff', desc: '얻는 방어도가 3/4 로 줄어요. 턴 종료마다 −1.' },
  melt: { name: '용해', kind: 'debuff', desc: '턴 시작에 체력 −수치(방어 무시), 그 뒤 수치 −1.' },
  spikes: { name: '가시', kind: 'buff', desc: '공격 피해를 받을 때 공격자에게 수치만큼 피해.' },
  regen: { name: '재생', kind: 'buff', desc: '턴 종료에 체력 +수치, 그 뒤 수치 −1.' },
  stun: { name: '기절', kind: 'debuff', desc: '다음 행동을 건너뛰어요.' },
  marked: { name: '표적', kind: 'debuff', desc: '받는 공격 1타마다 피해 +수치. 턴 종료마다 −1.' },
  blessed: { name: '축복', kind: 'buff', desc: '겹마다 앞면 확률 +5%p. 턴 종료마다 −1.' },
  jinx: { name: '징크스', kind: 'debuff', desc: '겹마다 앞면 확률 −5%p. 턴 종료마다 −1.' },
  glitch: { name: '글리치', kind: 'debuff', desc: '행운·축복·징크스를 무시하고 코인 기본 확률로만 던져요.' },
  hex: { name: '저주', kind: 'debuff', desc: '수치만큼의 토스는 굴리지 않고 뒷면이 나와요.' },
  dazed: { name: '혼미', kind: 'debuff', desc: '다음 턴 드로우 −수치.' },
  tilt: { name: '틸트', kind: 'debuff', desc: '트립 안전선 −수치. 턴 종료마다 −1.' },
  chill: { name: '냉정', kind: 'buff', desc: '토스마다 트립 증가 −1(최소 0). 턴 종료마다 −1.' },
  hype: { name: '과열', kind: 'buff', desc: '정산 피해 +10% × 겹 수. 턴 종료마다 −1.' },
});
export const VIBE_KEYS = Object.freeze(['jinx', 'hex', 'glitch', 'tilt']);
const BUFF_ORDER = ['strength', 'dexterity', 'spikes', 'regen', 'blessed', 'chill', 'hype'];

/** 상태 아이콘 표시 순서: buff → debuff, 각 부여 순(statuses 삽입 순서). 반환 [{key, n, kind}]. */
export function statusList(statuses) {
  const out = [];
  for (const [key, n] of Object.entries(statuses || {})) {
    if (!n) continue;
    const info = STATUS_INFO[key];
    out.push({ key, n, kind: info ? info.kind : 'debuff' });
  }
  const buffs = out.filter((s) => s.kind === 'buff');
  const debuffs = out.filter((s) => s.kind !== 'buff');
  return [...buffs, ...debuffs];
}
void BUFF_ORDER;

const nameOfStatus = (k) => (STATUS_INFO[k] ? STATUS_INFO[k].name : k);

/** 적 행동 효과(DSL) 한 줄 설명. */
export function describeEffects(effects) {
  const parts = [];
  const walk = (list) => {
    for (const e of list || []) {
      switch (e.op) {
        case 'damage': parts.push(`피해 ${e.n}${e.times > 1 ? `×${e.times}` : ''}`); break;
        case 'block': parts.push(`방어 ${e.n}${e.target === 'allAllies' ? '(모두)' : ''}`); break;
        case 'heal': parts.push(`회복 ${e.n}`); break;
        case 'apply': parts.push(`${nameOfStatus(e.status)} ${e.n > 0 ? '+' : ''}${e.n}${e.target === 'self' ? '(자신)' : ''}`); break;
        case 'luck': parts.push(`행운 ${e.n > 0 ? '+' : '−'}${Math.abs(e.n)}`); break;
        case 'summon': parts.push('소환'); break;
        case 'cleanse': parts.push('정화'); break;
        case 'loseHp': parts.push(`체력 −${e.n}`); break;
        case 'if': walk(e.then); break;
        case 'repeat': walk(e.effects); break;
        default: break;
      }
    }
  };
  walk(effects);
  return parts.join(', ');
}

/** 의도 아이콘 에셋 id 와 보조 아이콘. view = IntentView, move = enemy.moves[...] (없으면 null). */
export function intentIcons(view, move) {
  if (!view) return { main: 'icon_intent_unknown', badge: null };
  if (view.hidden || view.icon === 'unknown') return { main: 'icon_intent_unknown', badge: view.vibe ? 'icon_intent_vibe' : null };
  let main = `icon_intent_${view.icon}`;
  const eff = (move && move.effects) || [];
  const flat = [];
  const walk = (l) => { for (const e of l || []) { flat.push(e); if (e.op === 'if') walk(e.then); if (e.op === 'repeat') walk(e.effects); } };
  walk(eff);
  if (view.icon === 'attack' && view.total >= 15) main = 'icon_intent_attack_heavy';
  if (view.icon === 'debuff' || view.icon === 'vibe' || view.vibe) {
    const st = flat.find((e) => e.op === 'apply' && VIBE_KEYS.includes(e.status) && e.target !== 'self');
    if (st) main = `icon_intent_${st.status}`;
    else if (flat.some((e) => e.op === 'luck' && e.n < 0)) main = 'icon_intent_luck_down';
    else if (view.icon === 'vibe') main = 'icon_intent_vibe';
  }
  const badge = view.vibe && view.icon === 'attack' ? 'icon_intent_vibe' : view.secondary === 'vibe' && main !== 'icon_intent_vibe' ? 'icon_intent_vibe' : null;
  return { main, badge };
}

/** S1: 의도 한 단어(공격/방어/강화/방해/소환). 숨은 의도는 ''(물음표 아이콘만). */
export function intentWord(view) {
  if (!view || view.hidden || view.icon === 'unknown') return '';
  if (view.icon === 'stun') return '기절';
  if (view.icon === 'attack') return '공격';
  if (view.icon === 'defend') return '방어';
  if (view.icon === 'buff') return '강화';
  if (view.icon === 'summon') return '소환';
  if (view.icon === 'debuff' || view.icon === 'vibe') return '방해';
  return view.damage != null ? '공격' : '';
}

/** 의도 숫자 문자열: 공격 "7" / "7×3" / 숨김 "?" / 그 외 ''. */
export function intentNumber(view) {
  if (!view || view.hidden) return view && view.hidden ? '?' : '';
  if (view.damage == null) return '';
  return view.times > 1 ? `${view.damage}×${view.times}` : `${view.damage}`;
}

// ───────── 표시 상태 ─────────
const copyCoin = (c) => ({ ...c, up: c.up ? { ...c.up } : { H: 0, T: 0 }, ...(c.faceFrom ? { faceFrom: { ...c.faceFrom } } : {}) });
const copyEntry = (c) => ({ ...copyCoin(c) });

function playerDisp(st) {
  const p = st.player;
  return {
    hp: p.hp, maxHp: p.maxHp, block: p.block, mojo: p.mojo, luck: p.luck, trip: p.trip, tripSafe: p.tripSafe, callsLeft: p.callsLeft,
    foresight: p.foresight, statuses: { ...p.statuses }, visions: (p.visions || []).map((v) => ({ ...v })),
  };
}

function enemyDisp(content, st, e) {
  const def = content.getEnemy(e.id);
  return {
    instId: e.instId, id: e.id, slot: e.slot, hp: e.hp, maxHp: e.maxHp, block: e.block, statuses: { ...e.statuses }, alive: e.alive !== false,
    move: e.intent ? e.intent.move : null, view: e.intent && e.alive !== false ? safeIntent(content, st, e.instId) : null,
    name: def.name, art: def.art, size: def.size, kind: def.kind, phase: 0,
  };
}

function safeIntent(content, st, instId) {
  try { return intentViewOf(content, st, instId); } catch { return null; }
}

const intentViewOf = (content, st, instId) => intentView(content, st, instId);

/** 상태(BattleState)에서 표시 상태를 만든다(이어하기·reconcile). run = 골드 표시용 런(선택). */
export function makeDisp(content, st, { gold = 0 } = {}) {
  return {
    turn: st.turn, phase: st.phase, callsPerTurn: Math.max(0, (content.constants.CALLS_PER_TURN ?? 1) + (st.modifiers ? st.modifiers.calls : 0)),
    player: playerDisp(st),
    enemies: st.enemies.map((e) => enemyDisp(content, st, e)),
    hand: st.hand.map(copyCoin), table: st.table.map(copyEntry),
    drawN: st.drawPile.length, discardN: st.discardPile.length, vanishN: st.vanishPile.length,
    items: [...st.items], relics: [...st.relics], sealed: [...(st.sealed || [])],
    pending: st.pending ? { kind: st.pending.kind, options: [...st.pending.options], remaining: st.pending.remaining ?? 1 } : null,
    gold, goldDelta: 0, outcome: st.outcome ?? null,
  };
}

/** 새 전투의 첫 화면: 손패·테이블이 비어 있고 모든 코인이 뽑기 더미에 있다(이벤트 재생으로 코인이 날아 들어온다). */
export function makeDispAtStart(content, st, startEvent, { gold = 0 } = {}) {
  const total = st.hand.length + st.drawPile.length + st.discardPile.length + st.vanishPile.length + st.table.length;
  const evEnemies = startEvent ? startEvent.enemies : st.enemies.map((e) => ({ instId: e.instId, id: e.id, slot: e.slot, hp: e.hp, maxHp: e.maxHp }));
  const p = startEvent ? startEvent.player : { hp: st.player.hp, maxHp: st.player.maxHp };
  return {
    turn: 0, phase: 'toss', callsPerTurn: Math.max(0, (content.constants.CALLS_PER_TURN ?? 1) + (st.modifiers ? st.modifiers.calls : 0)),
    player: { hp: p.hp, maxHp: p.maxHp, block: 0, mojo: 0, luck: 0, trip: 0, tripSafe: st.player.tripSafe, callsLeft: 0, foresight: 0, statuses: {}, visions: [] },
    enemies: evEnemies.map((e) => {
      const def = content.getEnemy(e.id);
      return { instId: e.instId, id: e.id, slot: e.slot, hp: e.hp, maxHp: e.maxHp, block: 0, statuses: {}, alive: true, move: null, view: null,
        name: def.name, art: def.art, size: def.size, kind: def.kind, phase: 0 };
    }),
    hand: [], table: [], drawN: total, discardN: 0, vanishN: 0,
    items: [...st.items], relics: [...st.relics], sealed: [], pending: null, gold, goldDelta: 0, outcome: null, // 소모품은 처음부터 보인다(HW-01: 첫 정산 전까지 빈 칸으로 보였다)
  };
}

/** inst → 코인 객체 사전(여러 BattleState 의 모든 더미 합집합). */
export function coinIndex(...states) {
  const m = new Map();
  for (const st of states) {
    if (!st) continue;
    for (const pile of [st.hand, st.drawPile, st.discardPile, st.vanishPile, st.table]) for (const c of pile) if (!m.has(c.inst)) m.set(c.inst, copyCoin(c));
  }
  return m;
}

const entity = (d, id) => (id === 'player' ? d.player : d.enemies.find((e) => e.instId === id) || null);
const removeInst = (list, inst) => { const i = list.findIndex((c) => c.inst === inst); if (i >= 0) return list.splice(i, 1)[0]; return null; };

/** 토스 착지 시 테이블에 올릴 항목. coin = 손패에서 나온 코인 객체(없으면 id 만). */
export function landEntry(ev, coin) {
  const base = coin ? copyCoin(coin) : { inst: ev.inst, id: ev.id, up: { H: 0, T: 0 }, merged: false };
  return { ...base, face: ev.face, called: ev.called ?? null, hit: ev.hit ?? null, miss: !!ev.miss, pushed: ev.mode === 'push', bonus: ev.bonus || 0, order: ev.order, streakAt: ev.streakAt || 1, target: ev.target ?? null };
}

/**
 * 이벤트 하나를 표시 상태에 반영. aux = { coin(inst) → 코인 객체|null, warn(msg) }.
 * toss 는 '손에서 빼기 + 테이블에 올리기'를 한 번에 한다(연출이 둘로 나눌 땐 liftFromHand/landEntry 를 따로 쓴다).
 */
export function applyEvent(d, ev, aux = {}) {
  const coin = aux.coin || (() => null);
  switch (ev.t) {
    case 'battleStart': case 'drawStop': case 'bustCheck': case 'bustCancelled': case 'vision': case 'fizzle': case 'consume': case 'trigger': case 'triggerDepth':
    case 'statusBlocked': case 'relicUsed': case 'rewind': case 'enemyMove': case 'stunned': case 'summonFailed': case 'ignored': case 'rejected': case 'payout':
    case 'cashoutStart': case 'cashoutEnd': case 'turnEnd': case 'bust':
      if (ev.t === 'payout') { const c = d.table.find((x) => x.inst === ev.inst); if (c) c.paid = true; }
      if (ev.t === 'turnEnd' && ev.side === 'player') d.player.trip = 0;
      break;
    case 'turnStart':
      d.turn = ev.turn;
      if (ev.side === 'player') { d.table = []; d.player.trip = 0; d.player.callsLeft = d.callsPerTurn; d.phase = 'toss'; } else d.phase = 'enemy';
      break;
    case 'shuffle':
      if (!ev.initial) { d.drawN += d.discardN; d.discardN = 0; }
      break;
    case 'draw': {
      const c = coin(ev.inst) || { inst: ev.inst, id: ev.id, up: { H: 0, T: 0 }, merged: false };
      d.hand.push(copyCoin(c));
      d.drawN = Math.max(0, d.drawN - 1);
      break;
    }
    case 'toss': {
      const c = removeInst(d.hand, ev.inst) || coin(ev.inst);
      d.table.push(landEntry(ev, c));
      break;
    }
    case 'streak': { const c = d.table.find((x) => x.inst === ev.inst); if (c) { c.streakAt = ev.streakAt; c.bonus = (c.bonus || 0) + (ev.bonus || 0); } break; }
    case 'flip': { const c = d.table.find((x) => x.inst === ev.inst); if (c) c.face = ev.to; break; }
    case 'retoss': { const c = d.table.find((x) => x.inst === ev.inst); if (c) c.face = ev.face; break; }
    case 'clone': {
      const src = d.table.find((x) => x.inst === ev.from);
      const base = src ? copyEntry(src) : { inst: ev.inst, id: ev.inst, up: { H: 0, T: 0 }, merged: false };
      d.table.push({ ...base, inst: ev.inst, face: ev.face, called: null, hit: null, miss: false, pushed: false, bonus: 0, temp: true, paid: false });
      break;
    }
    case 'mojo': d.player.mojo = ev.value; break;
    case 'luck': d.player.luck = ev.value; break;
    case 'trip': d.player.trip = ev.value; break;
    case 'calls': d.player.callsLeft = ev.value; break;
    case 'foresight': d.player.foresight = ev.value; break;
    case 'damage': {
      const e = entity(d, ev.target);
      if (e) { e.block = Math.max(0, e.block - (ev.blocked || 0)); e.hp = ev.hp; }
      break;
    }
    case 'block': { const e = entity(d, ev.target); if (e) e.block = ev.value; break; }
    case 'blockReset': { const e = entity(d, ev.target); if (e) e.block = ev.to; break; }
    case 'heal': { const e = entity(d, ev.target); if (e) e.hp = ev.hp; break; }
    case 'maxHp': { const e = entity(d, ev.target); if (e) { e.maxHp = ev.maxHp; e.hp = ev.hp; } break; }
    case 'status': {
      const e = entity(d, ev.target);
      if (e) { if (ev.value) e.statuses[ev.status] = ev.value; else delete e.statuses[ev.status]; }
      break;
    }
    case 'coinMoved': {
      if (ev.from === 'hand') removeInst(d.hand, ev.inst);
      else if (ev.from === 'table') removeInst(d.table, ev.inst);
      else if (ev.from === 'draw') d.drawN = Math.max(0, d.drawN - 1);
      else if (ev.from === 'discard') d.discardN = Math.max(0, d.discardN - 1);
      if (ev.to === 'discard') d.discardN += 1;
      else if (ev.to === 'vanish') d.vanishN += 1;
      else if (ev.to === 'draw') d.drawN += 1;
      break;
    }
    case 'coinAdded': {
      const c = coin(ev.inst) || { inst: ev.inst, id: ev.id, up: { H: 0, T: 0 }, merged: false, temp: !!ev.temp };
      if (ev.to === 'hand') d.hand.push(copyCoin(c));
      else if (ev.to === 'discard') d.discardN += 1;
      else d.drawN += 1;
      break;
    }
    case 'choiceRequest': d.pending = { kind: ev.kind, options: [...ev.options], remaining: 1 }; break;
    case 'choiceMade': case 'choiceSkipped': d.pending = null; break;
    case 'itemUsed': case 'itemLost': if (ev.slot != null) d.items[ev.slot] = null; break;
    case 'itemGained': if (ev.slot != null) d.items[ev.slot] = ev.id; break;
    case 'relicSealed': if (!d.sealed.includes(ev.id)) d.sealed.push(ev.id); break;
    case 'intent': {
      const e = entity(d, ev.instId);
      if (e) { e.move = ev.move; e.view = ev.view || null; }
      break;
    }
    case 'phase': { const e = entity(d, ev.instId); if (e) e.phase = ev.phase; break; }
    case 'summon': {
      const def = aux.content ? aux.content.getEnemy(ev.id) : null;
      d.enemies.push({ instId: ev.instId, id: ev.id, slot: ev.slot, hp: ev.hp, maxHp: ev.maxHp, block: 0, statuses: {}, alive: true, move: null, view: null,
        name: def ? def.name : ev.id, art: def ? def.art : null, size: def ? def.size : 'normal', kind: def ? def.kind : 'normal', phase: 0 });
      break;
    }
    case 'death': { const e = entity(d, ev.target); if (e) e.alive = false; break; }
    case 'gold': d.goldDelta += ev.delta; break;
    case 'victory': d.outcome = 'victory'; break;
    case 'defeat': d.outcome = 'defeat'; break;
    default:
      if (aux.warn) aux.warn(`알 수 없는 전투 이벤트 무시: ${ev.t}`);
  }
}

/** 새 전투의 도입 연출용 합성 이벤트(상태에서 역산): 의도·시작 수치·첫 손패 드로우. makeDispAtStart 와 짝. */
export function introEvents(content, st) {
  const out = [];
  for (const e of st.enemies) {
    for (const [status, value] of Object.entries(e.statuses)) out.push({ t: 'status', target: e.instId, status, delta: value, value });
    if (e.block > 0) out.push({ t: 'block', target: e.instId, delta: e.block, value: e.block, inst: null });
    out.push({ t: 'intent', instId: e.instId, move: e.intent ? e.intent.move : null, view: e.alive === false ? null : safeIntent(content, st, e.instId), reason: 'init' });
  }
  out.push({ t: 'turnStart', side: 'player', turn: st.turn, instId: null });
  const p = st.player;
  for (const [status, value] of Object.entries(p.statuses)) out.push({ t: 'status', target: 'player', status, delta: value, value });
  if (p.block > 0) out.push({ t: 'block', target: 'player', delta: p.block, value: p.block, inst: null });
  if (p.luck !== 0) out.push({ t: 'luck', value: p.luck, delta: p.luck });
  if (p.foresight > 0) out.push({ t: 'foresight', value: p.foresight, delta: p.foresight });
  out.push({ t: 'mojo', value: p.mojo, delta: p.mojo });
  out.push({ t: 'calls', value: p.callsLeft, delta: p.callsLeft });
  for (const c of st.hand) out.push({ t: 'draw', inst: c.inst, id: c.id });
  // 저주 코인 강제 토스(CUR1): 첫 턴 시작에 이미 판에 올라간 저주를 draw → 자동 toss 쌍으로 재현한다.
  [...st.table].sort((a, b) => a.order - b.order).forEach((c, k) => {
    out.push({ t: 'draw', inst: c.inst, id: c.id });
    out.push({ t: 'toss', inst: c.inst, id: c.id, handIndex: 0, tableIndex: k, order: c.order, mode: 'auto', called: null, target: c.target ?? null, face: c.face, bonus: c.bonus || 0, streakAt: c.streakAt || 1, auto: true });
  });
  if (p.trip > 0) out.push({ t: 'trip', value: p.trip, delta: p.trip });
  return out;
}

// ───────── 이벤트 묶음 ─────────
/** toss 직후 붙는 "기록성" 이벤트(착지 시점에 같이 반영): mojo·calls·foresight·luck·trip·streak·status(hex). */
export const TOSS_TAIL = new Set(['mojo', 'calls', 'foresight', 'luck', 'trip', 'streak', 'status']);

/** events[i] 가 toss 일 때 같이 묶을 꼬리 이벤트 수(status 는 hex 소비만). */
export function tossTailLength(events, i) {
  let n = 0;
  for (let j = i + 1; j < events.length; j++) {
    const e = events[j];
    if (!TOSS_TAIL.has(e.t)) break;
    if (e.t === 'status' && !(e.target === 'player' && e.status === 'hex')) break;
    n++;
  }
  return n;
}

/**
 * cashoutStart(= events[i]) 부터 cashoutEnd 까지를 코인별 조각으로 나눈다.
 * 반환 { pre, segments:[{payout, effects}], post, end } — end = cashoutEnd 다음 인덱스(없으면 events.length).
 */
export function splitCashout(events, i) {
  const pre = []; const segments = []; const post = [];
  let j = i + 1;
  let cur = null;
  for (; j < events.length; j++) {
    const e = events[j];
    if (e.t === 'cashoutEnd') { j++; break; }
    if (e.t === 'payout') { cur = { payout: e, effects: [] }; segments.push(cur); continue; }
    if (e.t === 'victory' || e.t === 'defeat') { (cur ? cur.effects : pre).push(e); continue; }
    if (cur && !(e.t === 'coinMoved' && e.reason === 'cashout')) cur.effects.push(e);
    else if (cur) post.push(e);
    else pre.push(e);
  }
  return { pre, segments, post, end: j };
}

/** 한 조각의 날아갈 목표: 첫 damage/hit 가 있으면 적, block/heal 이면 플레이어, 아니면 null(코인만 사라짐). */
export function segmentTarget(seg) {
  for (const e of seg.effects) {
    if (e.t === 'damage' && e.kind !== 'bust') return e.target;
    if (e.t === 'block' && e.delta > 0) return e.target;
    if (e.t === 'heal') return e.target;
  }
  return null;
}

// ───────── 수치 표시 보조 ─────────
/** 배드 트립 확률 텍스트에 쓰는 숫자(0이면 null). */
export function bustPctText(pct) {
  return pct > 0 ? `${pct}%` : null;
}

/** 행운 표시: 부호 포함 문자열. */
export const luckText = (v) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');

/** 손패 키(1~9, 0=10번째) → 인덱스. */
export function handKeyIndex(key) {
  if (key.length !== 1) return -1;
  if (key >= '1' && key <= '9') return Number(key) - 1;
  if (key === '0') return 9;
  return -1;
}

/** 던지기 제스처 판정(순수): 시작점 → 현재점이 위로 24px 이상이면 armed. flick = 속도(px/이벤트) → 정점 보정 0~16. */
export function dragState(sx, sy, x, y) {
  const dy = y - sy;
  return { dx: x - sx, dy, armed: dy <= -24 };
}
export function flickAmount(vy) {
  return Math.max(0, Math.min(16, Math.round(Math.max(0, -vy) * 1.6)));
}

/** 정수 카운트업 보조: 현재 표시값 → 목표, 틱당 최대 증가. */
export function countStep(cur, target, ticksLeft) {
  if (cur === target) return target;
  if (ticksLeft <= 1) return target;
  const step = Math.ceil(Math.abs(target - cur) / ticksLeft);
  return cur < target ? Math.min(target, cur + step) : Math.max(target, cur - step);
}

/** 새 전투의 첫 화면인가(CUR1): 첫 턴이고, 지금까지의 토스가 전부 저주 코인의 자동 토스(= 판에 있는 저주뿐)일 때. */
export function isFreshBattle(content, b) {
  if (!b || b.turn !== 1 || b.stats.busts > 0) return false;
  if (b.stats.tosses !== b.table.length) return false;
  return b.table.every((c) => { try { return content.getCoin(c.id).rarity === 'curse'; } catch { return false; } });
}
