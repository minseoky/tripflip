// 전투 화면 v2 표시 모델(순수·DOM 없음). 엔진(src/shared/v2)의 최종 상태는 이미 확정돼 있고, 연출은 이벤트 로그를 따라
// "표시 상태(disp)"를 한 이벤트씩 앞으로 돌리며 보여 준다 → 연출을 건너뛰어도(reconcile) 상태는 같다.
// v1 model.js 와 같은 모양(player/enemies/hand/table/…)에 열기(heat)·잭팟(J)·의도 v2 를 더한 것.
import { intentView, heatView } from '../../../shared/v2/index.js';
import { statusExplainer } from '../../keywords/status_explain.js';

export const KNOWN_EVENTS_V2 = new Set([
  'battleStart', 'turnStart', 'turnEnd', 'shuffle', 'draw', 'drawStop', 'toss', 'heat', 'jackpot', 'streak', 'bustCheck', 'bust', 'flip', 'clone',
  'fizzle', 'consume', 'cashoutStart', 'payout', 'cashoutEnd', 'damage', 'block', 'blockReset', 'heal', 'maxHp', 'status', 'statusBlocked', 'coinMoved', 'coinAdded',
  'choiceRequest', 'choiceMade', 'choiceSkipped', 'trigger', 'triggerDepth', 'itemUsed', 'itemGained', 'itemLost', 'relicUsed', 'relicSealed',
  'intent', 'enemyMove', 'phase', 'phaseSkip', 'summon', 'summonFailed', 'death', 'gold', 'ignored', 'rejected', 'victory', 'defeat', 'curseFired', 'curseCapped',
]);

// ───────── 상태 8종(REDESIGN §4.8) — 설명은 한 문장·변수 n 금지 ─────────
export const STATUS_INFO_V2 = Object.freeze({
  strength: { name: '힘', kind: 'buff', desc: '공격 한 번마다 피해가 수치만큼 늘어요.' },
  weak: { name: '약화', kind: 'debuff', desc: '주는 공격과 얻는 방어가 4분의 3으로 줄어요.' },
  vulnerable: { name: '취약', kind: 'debuff', desc: '받는 공격 피해가 1.5배가 돼요.' },
  melt: { name: '용해', kind: 'debuff', desc: '턴 시작에 수치만큼 체력을 잃고 1 줄어요.' },
  spikes: { name: '가시', kind: 'buff', desc: '맞을 때마다 상대에게 수치만큼 피해를 돌려줘요.' },
  blessed: { name: '축복', kind: 'buff', desc: '겹마다 앞면 확률 +10%p.' },
  jinx: { name: '징크스', kind: 'debuff', desc: '겹마다 앞면 확률 −10%p.' },
  ember: { name: '불씨', kind: 'debuff', desc: '다음 턴 열기가 수치만큼 높게 시작해요.' },
});
export const STATUS_ORDER_V2 = Object.freeze(['strength', 'spikes', 'blessed', 'weak', 'vulnerable', 'melt', 'jinx', 'ember']);
/** 상태 키 → 아이콘 에셋 id. */
export const statusIconV2 = (key) => `icon_status_${key}`;

/** 턴마다 1씩 줄어드는(= 남은 턴이 곧 수치인) 상태. 힘·가시는 사라지지 않는다. */
export const TIMED_STATUS_V2 = Object.freeze(['weak', 'vulnerable', 'melt', 'blessed', 'jinx', 'ember']);
export const isTimedStatusV2 = (key) => TIMED_STATUS_V2.includes(key);

/** 상태 한 줄 설명(FX29a): "이름 수치: 효과. 얼마나 남았는지". 호버 툴팁·적 툴팁이 같이 쓴다(순수). */
export function statusLineV2(key, n, side = 'player') {
  if (side === 'enemy') { // FX31: 적이 가진 상태는 "적이 행동한 뒤" 기준 — 풀이는 statusExplainer 한 곳
    const x = statusExplainer(key, n, { side: 'enemy' });
    if (x) return `${x.head}: ${x.lines.filter((l) => l.kind === 'now' || l.kind === 'decay').map((l) => l.text).join(' · ')}`;
  }
  const left = `${n}턴 남음`;
  switch (key) {
    case 'strength': return `힘 ${n}: 공격 한 번마다 피해 +${n}. 사라지지 않아요.`;
    case 'spikes': return `가시 ${n}: 맞을 때마다 ${n} 피해를 돌려줘요. 사라지지 않아요.`;
    case 'weak': return `약화 ${n}: 주는 피해·방어가 3/4로 줄어요. ${left}.`;
    case 'vulnerable': return `취약 ${n}: 받는 피해가 1.5배예요. ${left}.`;
    case 'melt': return `용해 ${n}: 다음 턴 시작에 체력 −${n}, 그 뒤 ${n - 1}. ${left}.`;
    case 'blessed': return `축복 ${n}: 앞면 확률 +${10 * n}%p. ${left}.`;
    case 'jinx': return `징크스 ${n}: 앞면 확률 −${10 * n}%p. ${left}.`;
    case 'ember': return `불씨 ${n}: 턴 시작 열기 +${n}. ${left}.`;
    default: return `${key} ${n}`;
  }
}

/** 상태 아이콘 표시 순서(강화 → 약화). 반환 [{key, n, kind}]. */
export function statusListV2(statuses) {
  const out = [];
  for (const k of STATUS_ORDER_V2) {
    const n = statuses && statuses[k];
    if (!n) continue;
    out.push({ key: k, n, kind: STATUS_INFO_V2[k].kind });
  }
  return out;
}

// ───────── 적 의도(§4.9): 아이콘 + 한 단어 + 숫자 ─────────
const INTENT_WORD = { attack: '공격', defend: '방어', buff: '강화', hinder: '방해', summon: '소환' };
export const intentWordV2 = (view) => (!view || view.hidden || view.icon === 'unknown' ? '' : INTENT_WORD[view.icon] || '');

/** 의도 숫자 문자열: 공격 "7"·"5×2", 방어·강화·방해는 라벨 끝 숫자("방어 8"→"8", "힘 +2"→"+2"), 숨김 "?". */
export function intentNumberV2(view) {
  if (!view) return '';
  if (view.hidden || view.icon === 'unknown') return '?';
  if (view.icon === 'attack') return view.damage == null ? '' : view.times > 1 ? `${view.damage}×${view.times}` : `${view.damage}`;
  const m = /([+−-]?\d+)\s*$/.exec(view.label || '');
  return m ? m[1].replace('-', '−') : '';
}

/** 의도 아이콘(main, badge). move = 적 행동 정의(없으면 null). */
export function intentIconsV2(view, move) {
  if (!view || view.hidden || view.icon === 'unknown') return { main: 'icon_intent_unknown', badge: null };
  const badgeOf = (s) => (s === 'defend' ? 'icon_intent_defend' : s === 'hinder' ? 'icon_intent_debuff' : s === 'buff' ? 'icon_intent_buff' : null);
  let main = `icon_intent_${view.icon}`;
  if (view.icon === 'hinder') {
    main = 'icon_intent_debuff';
    const eff = [];
    const walk = (l) => { for (const e of l || []) { eff.push(e); if (e.op === 'if') walk(e.then); if (e.op === 'repeat') walk(e.effects); } };
    walk(move && move.effects);
    const st = eff.find((e) => e.op === 'apply' && e.target !== 'self' && (e.status === 'jinx' || e.status === 'ember'));
    if (st) main = st.status === 'jinx' ? 'icon_intent_jinx' : 'icon_intent_tilt';
  }
  if (view.icon === 'attack' && view.total >= 15) main = 'icon_intent_attack_heavy';
  return { main, badge: view.icon === 'attack' ? badgeOf(view.secondary) : null };
}

/**
 * FX24-5: 의도 칩의 구성요소 전부 — [{ icon, num, word, line }]. 복합 행동(피해+상태 등)도 요소마다 아이콘+숫자가 나온다.
 * 엔진 view.parts(intentView) 가 정본. word 는 요소가 하나일 때만 곁들이는 한 단어(상태 이름), line 은 툴팁 한 줄 풀이.
 */
export function intentChipParts(view) {
  if (!view || view.hidden || view.icon === 'unknown') return [];
  const out = [];
  for (const p of view.parts || []) {
    const st = p.status ? STATUS_INFO_V2[p.status] : null;
    const nm = st ? st.name : '';
    switch (p.kind) {
      case 'attack': out.push({ icon: view.total >= 15 ? 'icon_intent_attack_heavy' : 'icon_intent_attack', num: p.times > 1 ? `${p.n}×${p.times}` : `${p.n}`, word: '공격', line: `공격: 피해 ${p.times > 1 ? `${p.n}×${p.times}(총 ${p.total})` : p.n}` }); break;
      case 'defend': out.push({ icon: 'icon_intent_defend', num: `${p.n}`, word: '방어', line: `방어: 방어 ${p.n}` }); break;
      case 'heal': out.push({ icon: 'icon_intent_buff', num: `+${p.n}`, word: '회복', line: `회복: 체력 +${p.n}` }); break;
      case 'summon': out.push({ icon: 'icon_intent_summon', num: `${p.n}`, word: '소환', line: `소환: 부하 ${p.n}` }); break;
      case 'curse': out.push({ icon: 'icon_intent_hex', num: `${p.n}`, word: '저주', line: `저주: 주머니에 저주 코인 ${p.n}장` }); break;
      case 'heat': out.push({ icon: 'icon_intent_heat', num: `+${p.n}`, word: '달아오름', line: `달아오름 +${p.n}: 적이 움직이면 내 열기가 올라요${p.gain < p.n ? `(지금은 +${p.gain})` : ''}` }); break;
      case 'buff': out.push({ icon: 'icon_intent_buff', num: `+${p.n}`, word: nm || '강화', line: `${nm || '강화'} +${p.n}: ${st ? st.desc : '스스로를 강화해요'}` }); break;
      case 'debuff': out.push({ icon: p.status === 'jinx' ? 'icon_intent_jinx' : p.status === 'ember' ? 'icon_intent_tilt' : 'icon_intent_debuff', num: `${p.n}`, word: nm || '방해', line: `${nm || '방해'} ${p.n}: ${st ? st.desc : '내게 해로운 효과가 걸려요'}` }); break;
      default: break;
    }
  }
  return out;
}

/**
 * 의도 칩 접기(DIFF1): 칩 폭(widthOf(요소))이 maxW 를 넘고 요소가 3개 이상이면 "핵심 2개 + 외 N" 으로 줄인다.
 * 핵심 우선순위: 달아오름(열기 칩은 접히지 않는다) > 피해 > 나머지(원래 순서). 남은 요소는 접힌 칸 `{ fold: N, line }` 하나로 — 툴팁에는 전부 나온다.
 */
export function foldIntentChip(chip, widthOf, maxW = 90) {
  const total = (list) => list.reduce((n, c) => n + widthOf(c), 0) + (list.length - 1) * 8;
  if (chip.length < 3 || total(chip) <= maxW) return chip;
  const rank = (c) => (c.icon === 'icon_intent_heat' ? 0 : /attack/.test(c.icon) ? 1 : 2);
  const keep = new Set([...chip].sort((a, b) => rank(a) - rank(b) || chip.indexOf(a) - chip.indexOf(b)).slice(0, 2));
  const kept = chip.filter((c) => keep.has(c));
  const rest = chip.filter((c) => !keep.has(c));
  return [...kept, { icon: null, fold: rest.length, num: `외 ${rest.length}`, word: '', line: rest.map((c) => c.line).join(' / ') }];
}

/** 적 행동(DSL)을 한 줄로(툴팁): 피해·방어·상태. */
export function describeEffectsV2(effects) {
  const parts = [];
  const walk = (list) => {
    for (const e of list || []) {
      switch (e.op) {
        case 'damage': parts.push(`피해 ${e.n}${e.times > 1 ? `×${e.times}` : ''}`); break;
        case 'block': parts.push(`방어 ${e.n}${e.target === 'allAllies' ? '(모두)' : ''}`); break;
        case 'heal': parts.push(`회복 ${e.n}`); break;
        case 'apply': { const s = STATUS_INFO_V2[e.status]; parts.push(`${s ? s.name : e.status} ${e.n > 0 ? '+' : ''}${e.n}${e.target === 'self' ? '(자신)' : ''}`); break; }
        case 'summon': parts.push('소환'); break;
        case 'heat': if (e.n > 0) parts.push(`달아오름 +${e.n}`); break;
        case 'cleanse': parts.push('나쁜 상태 제거'); break;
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

// ───────── 열기 표(게이지·색) ─────────
/** 터질 확률 → 단계 0..3: 0 안전(≤5%) · 1 주의(≤15%) · 2 위험(≤45%) · 3 극한. 게이지 색·배경 사이클·오라가 같이 쓴다. */
export function bustStage(pct) {
  if (!(pct > 5)) return 0;
  if (pct <= 15) return 1;
  if (pct <= 45) return 2;
  return 3;
}

/** 열기 칸 라벨: { heat, bust, mult, stage, label }. heat = 0..10, 표는 heatView().table. */
export function gaugeRows(table) {
  return table.map((r) => ({ ...r, stage: bustStage(r.bust), label: `${r.bust}% ${multText(r.mult)}` }));
}

/** 배수 문구 "×1.6"(정수 분수 분모 100 → 소수 한 자리). */
export const multText = (mult) => `×${(mult / 100).toFixed(1)}`;

// ───────── FX18: 코인별 피해 산식 ─────────
/** 배수 정확한 값 "2.2"·"2.35"(툴팁 산식용; 게이지의 ×2.2 표기와 같은 숫자). */
export const multExact = (mult) => `${+(mult / 100).toFixed(2)}`;
/** FX69: 배수 출처 한 줄 "기본 ×1.0 + 보너스 0.3"(보너스 0 이면 ''). base = 상수 MULT_PCT[열기], mult = 엔진이 준 표시 값(= base + multBonus). */
export function multSourceLine(mult, base, who = '') {
  const bonus = mult - base;
  if (!bonus) return '';
  return `기본 ${multText(base)} ${bonus > 0 ? '+' : '−'} ${who ? `「${who}」` : '보너스'} ${multExact(Math.abs(bonus))}`;
}
/** FX70: 정산 배수 보정(multBonus)을 주는 유물 이름들 — 글림의 시작 유물 행운 안테나 등. 없으면 ''(보너스로 표기). */
export function multBonusSource(content, relicIds = []) {
  const names = [];
  for (const id of relicIds) {
    let r = null;
    try { r = content.getRelic(id); } catch { /* 모르는 유물 */ }
    if (r && r.modifiers && r.modifiers.multBonus) names.push(r.name);
  }
  return names.join('·');
}
const FACE_WORD ={ H: '앞', T: '뒤', J: '세움' };

/** FX51: 방어 산식 "면 방어 6 × 배수 1.4 = 8"(피해와 같은 형식). blockCalc 없으면 결과만. */
export function blockFormulaLine(pv) {
  const k = pv.blockCalc;
  const tail = pv.heal ? ` · 회복 ${pv.heal}` : '';
  if (!k) return `방어 ${pv.block}${tail}`;
  let f = `면 방어 ${k.base} × 배수 ${multExact(k.mult)}`;
  if (k.weak > 0) f += ' × 약화 0.75';
  return `${f} = 방어 ${pv.block}${tail}`;
}

/**
 * 판 코인 호버 산식 줄들(cashoutPreview 코인 하나 → 문장). 피해가 없는 코인(방어·회복)은 결과만.
 * pv = { damage, block, heal, calc, over, wouldDamage }. 방어 흡수량은 calc.blocked.
 */
export function coinFormulaLines(pv, { name = '', face = 'H' } = {}) {
  if (!pv) return [];
  const head = `${name} · ${FACE_WORD[face] || face}`;
  const c = pv.calc;
  const lines = [];
  if (c) {
    const hits = c.hits || 1;
    const baseTxt = c.strength ? `(면 피해 ${c.base - c.strength * hits} + 힘 ${c.strength})` : `면 피해 ${c.base}`;
    let f = `${baseTxt} × 배수 ${multExact(c.mult)}`;
    if (c.weak > 0) f += ' × 약화 0.75';
    if (c.vulnerable > 0) f += ' × 적 취약 1.5';
    const val = pv.over ? pv.wouldDamage : pv.damage;
    lines.push(head, `${f} = ${val}${hits > 1 ? ` (${hits}번 합)` : ''}`);
    if (pv.over) lines.push(`초과: 앞서 놓인 코인들이 이미 적을 쓰러뜨렸어요. 이 코인의 피해(${pv.wouldDamage})는 쓰이지 않아요.`);
    else if (c.blocked > 0) lines.push(`방어 ${c.blocked} 흡수 → 체력 피해 ${Math.max(0, pv.damage - c.blocked)}`);
    if (pv.block) lines.push(blockFormulaLine(pv));
  } else {
    const bits = [];
    if (pv.damage) bits.push(`피해 ${pv.damage}`);
    if (pv.block) bits.push(`방어 ${pv.block}`);
    if (pv.heal) bits.push(`회복 ${pv.heal}`);
    if (pv.blockCalc && pv.block && !pv.damage) lines.push(head, blockFormulaLine(pv));
    else lines.push(head, bits.length ? `지금 정산하면 ${bits.join(' · ')}` : '정산 때 피해·방어·회복은 없어요');
  }
  return lines;
}

/** 합계 줄 호버: "각 코인의 면 피해 합 15 × 열기 배수 1.6 = 24" + 초과분. coins = cashoutPreview().coins. */
export function settleFormulaLines(coins, total, mult) {
  const used = coins.filter((x) => x.calc && !x.over);
  const lines = [];
  if (used.length && total.damage > 0) {
    const sum = used.reduce((a, x) => a + x.calc.base, 0);
    const coinDmg = coins.filter((x) => !x.over).reduce((a, x) => a + x.damage, 0);
    const extra = Math.max(0, total.damage - coinDmg); // 코인 밖 트리거(유물·저주)가 더한 피해 — 합계에는 든다(FX28)
    const exact = Math.floor((sum * mult) / 100) === coinDmg;
    lines.push(`각 코인의 면 피해 합 ${sum} × 배수 ${multExact(mult)} = ${coinDmg}${exact ? '' : ' (코인마다 소수점을 내려서 더해요)'}${extra > 0 ? ` + 효과 ${extra} = ${total.damage}` : ''}`);
  }
  const bused = coins.filter((x) => x.blockCalc && x.block > 0);
  if (bused.length && total.block > 0) {
    const bsum = bused.reduce((a, x) => a + x.blockCalc.base, 0);
    const bsumOut = bused.reduce((a, x) => a + x.block, 0);
    const weakNote = bused.some((x) => x.blockCalc.weak > 0) ? ' (약화 ×0.75 포함)' : Math.floor((bsum * mult) / 100) === bsumOut ? '' : ' (코인마다 소수점을 내려서 더해요)';
    lines.push(`각 코인의 면 방어 합 ${bsum} × 배수 ${multExact(mult)} = ${bsumOut}${weakNote}`);
  }
  const over = coins.filter((x) => x.over);
  if (over.length) lines.push(`초과 ${over.reduce((a, x) => a + x.wouldDamage, 0)} — 적이 쓰러져서 남은 코인 ${over.length}장은 쓰이지 않아요.`);
  return lines;
}

/** 다음 목표 한 줄(KID2 스릴): 지금 열기보다 배수가 오르는 가장 가까운 열기 칸 — "열기 5↑는 ×1.4 (터질 확률 12%)". 더 오를 곳이 없으면 null. table = heatView().table. */
export function nextGoalLine(table, heat) {
  const h = Math.max(0, Math.min(10, Math.round(heat)));
  const cur = table[h];
  if (!cur) return null;
  for (let k = h + 1; k <= 10 && table[k]; k++) {
    if (table[k].mult > cur.mult) return { heat: k, bust: table[k].bust, mult: table[k].mult, text: `열기 ${k}↑는 ${multText(table[k].mult)} (터질 확률 ${table[k].bust}%)` };
  }
  return null;
}

/** "지금 정산하면" 합계: 피해·방어·회복이 있는 것만 + 배수. */
export function settleSummary(total, mult) {
  const parts = [];
  if (total && total.damage > 0) parts.push(`피해 ${total.damage}`);
  if (total && total.block > 0) parts.push(`방어 ${total.block}`);
  if (total && total.heal > 0) parts.push(`회복 ${total.heal}`);
  parts.push(multText(mult));
  return parts.join(' · ');
}

// ───────── 표시 상태 ─────────
const copyCoin = (c) => ({ ...c, up: c.up ? { ...c.up } : { H: 0, T: 0 }, ...(c.faceFrom ? { faceFrom: { ...c.faceFrom } } : {}) });

function playerDisp(st) {
  const p = st.player;
  const added = st.table.reduce((a, c) => a + (c.heatAdded || 0), 0);
  return { hp: p.hp, maxHp: p.maxHp, block: p.block, heat: p.heat || 0, heatBase: Math.max(0, Math.min(p.heat || 0, (p.heat || 0) - added)), statuses: { ...p.statuses } };
}

function safeIntent(content, st, instId) {
  try { return intentView(content, st, instId); } catch { return null; }
}

function enemyDisp(content, st, e) {
  const def = content.getEnemy(e.id);
  return {
    instId: e.instId, id: e.id, slot: e.slot, hp: e.hp, maxHp: e.maxHp, block: e.block, statuses: { ...e.statuses }, alive: e.alive !== false,
    move: e.intent ? e.intent.move : null, view: e.intent && e.alive !== false ? safeIntent(content, st, e.instId) : null,
    name: def.name, art: def.art, size: def.size, kind: def.kind, phase: 0,
  };
}

/** 상태(BattleState v2)에서 표시 상태를 만든다(이어하기·reconcile). */
export function makeDisp(content, st, { gold = 0 } = {}) {
  return {
    turn: st.turn, phase: st.phase, player: playerDisp(st),
    enemies: st.enemies.map((e) => enemyDisp(content, st, e)),
    hand: st.hand.map(copyCoin), table: st.table.map((c) => ({ ...copyCoin(c) })),
    drawN: st.drawPile.length, discardN: st.discardPile.length, vanishN: st.vanishPile.length,
    items: [...st.items], relics: [...st.relics], sealed: [...(st.sealed || [])],
    pending: st.pending ? { kind: st.pending.kind, options: [...st.pending.options], remaining: st.pending.remaining ?? 1 } : null,
    gold, goldDelta: 0, outcome: st.outcome ?? null,
  };
}

/** 새 전투의 첫 화면: 손·판이 비어 있고 모든 코인이 뽑기 더미에 있다(이벤트 재생으로 코인이 날아 들어온다). */
export function makeDispAtStart(content, st, { gold = 0 } = {}) {
  const total = st.hand.length + st.drawPile.length + st.discardPile.length + st.vanishPile.length + st.table.length;
  return {
    turn: 0, phase: 'toss',
    player: { hp: st.player.hp, maxHp: st.player.maxHp, block: 0, heat: 0, heatBase: 0, statuses: {} },
    enemies: st.enemies.map((e) => {
      const def = content.getEnemy(e.id);
      return { instId: e.instId, id: e.id, slot: e.slot, hp: e.hp, maxHp: e.maxHp, block: 0, statuses: {}, alive: true, move: null, view: null, name: def.name, art: def.art, size: def.size, kind: def.kind, phase: 0 };
    }),
    hand: [], table: [], drawN: total, discardN: 0, vanishN: 0,
    items: [...st.items], relics: [...st.relics], sealed: [], pending: null, gold, goldDelta: 0, outcome: null,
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

/** 토스 착지 시 판에 올릴 항목. */
export function landEntry(ev, coin) {
  const base = coin ? copyCoin(coin) : { inst: ev.inst, id: ev.id, up: { H: 0, T: 0 }, merged: false };
  return { ...base, face: ev.face, heatAdded: ev.heatAdded || 0, bonus: ev.bonus || 0, order: ev.order, streakAt: ev.streakAt || 1, target: ev.target ?? null };
}

/** 이벤트 하나를 표시 상태에 반영. aux = { coin(inst), content, warn(msg) }. */
export function applyEvent(d, ev, aux = {}) {
  const coin = aux.coin || (() => null);
  switch (ev.t) {
    case 'battleStart': case 'drawStop': case 'bustCheck': case 'fizzle': case 'consume': case 'trigger': case 'triggerDepth':
    case 'statusBlocked': case 'relicUsed': case 'enemyMove': case 'summonFailed': case 'ignored': case 'rejected': case 'cashoutStart':
    case 'cashoutEnd': case 'turnEnd': case 'bust': case 'jackpot':
      break;
    case 'payout': { const c = d.table.find((x) => x.inst === ev.inst); if (c) c.paid = true; break; }
    case 'turnStart':
      d.turn = ev.turn;
      if (ev.side === 'player') { d.table = []; d.phase = 'toss'; d.player.heatBase = d.player.heat; } else d.phase = 'enemy';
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
    case 'heat':
      d.player.heat = ev.value;
      if (ev.cause === 'carry') d.player.heatBase = ev.value;
      else if (ev.cause === 'bust') d.player.heatBase = 0;
      else d.player.heatBase = Math.min(d.player.heatBase || 0, ev.value);
      break;
    case 'streak': { const c = d.table.find((x) => x.inst === ev.inst); if (c) c.streakAt = ev.streakAt; break; }
    case 'flip': { const c = d.table.find((x) => x.inst === ev.inst); if (c) c.face = ev.to; break; }
    case 'clone': {
      const src = d.table.find((x) => x.inst === ev.from);
      const base = src ? { ...copyCoin(src) } : { inst: ev.inst, id: ev.inst, up: { H: 0, T: 0 }, merged: false };
      d.table.push({ ...base, inst: ev.inst, face: ev.face, heatAdded: 0, bonus: 0, temp: true, paid: false });
      break;
    }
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
    case 'intent': { const e = entity(d, ev.instId); if (e) { e.move = ev.move; e.view = ev.view || null; } break; }
    case 'phase': { const e = entity(d, ev.instId); if (e) e.phase = ev.phase; break; }
    case 'phaseSkip': break; // 연출은 director 가, 칩 표식은 intent 이벤트(view.phaseSkip)가 맡는다(FX28)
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

/** 새 전투의 도입 연출용 합성 이벤트(상태에서 역산): 의도·시작 수치·시작 열기·첫 손 드로우. makeDispAtStart 와 짝. */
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
  // 저주 코인 강제 토스(CUR1): 첫 턴 시작에 이미 판에 올라간 저주를 draw → 자동 toss 쌍으로 재현한다(열기는 토스마다 오른다).
  const autos = [...st.table].sort((a, b) => a.order - b.order);
  const carry = p.heat - autos.reduce((n, c) => n + (c.heatAdded || 0), 0);
  if (carry > 0) out.push({ t: 'heat', value: carry, delta: carry, cause: 'carry' });
  for (const c of st.hand) out.push({ t: 'draw', inst: c.inst, id: c.id });
  let heat = Math.max(0, carry);
  autos.forEach((c, k) => {
    out.push({ t: 'draw', inst: c.inst, id: c.id });
    out.push({ t: 'toss', inst: c.inst, id: c.id, handIndex: 0, tableIndex: k, order: c.order, target: c.target ?? null, face: c.face, heatAdded: c.heatAdded || 0, bonus: c.bonus || 0, streakAt: c.streakAt || 1, auto: true, timing: 'firstToss' });
    if (c.heatAdded) { heat += c.heatAdded; out.push({ t: 'heat', value: heat, delta: c.heatAdded, cause: 'face' }); }
  });
  return out;
}

// ───────── 이벤트 묶음 ─────────
/** events[i] 가 toss 일 때 같이 묶을 꼬리 이벤트 수: heat(cause face)·jackpot·streak 는 착지와 함께 반영한다. */
export function tossTailLength(events, i) {
  let n = 0;
  for (let j = i + 1; j < events.length; j++) {
    const t = events[j].t;
    if (t === 'heat' && events[j].cause === 'face') { n++; continue; }
    if (t === 'jackpot' || t === 'streak') { n++; continue; }
    break;
  }
  return n;
}

/**
 * cashoutStart(= events[i]) 부터 cashoutEnd 까지를 코인별 조각으로 나눈다.
 * 반환 { pre, segments:[{payout, effects}], post, end } — end = cashoutEnd 다음 인덱스.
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

/** 한 조각의 날아갈 목표: 첫 damage 가 있으면 적, block/heal 이면 플레이어, 아니면 null. */
export function segmentTarget(seg) {
  for (const e of seg.effects) {
    if (e.t === 'damage' && e.kind !== 'bust') return e.target;
    if (e.t === 'block' && e.delta > 0) return e.target;
    if (e.t === 'heal') return e.target;
  }
  return null;
}

// ───────── 입력 보조(v1 과 같은 규칙) ─────────
export function handKeyIndex(key) {
  if (key.length !== 1) return -1;
  if (key >= '1' && key <= '9') return Number(key) - 1;
  if (key === '0') return 9;
  return -1;
}
export function dragState(sx, sy, x, y) { const dy = y - sy; return { dx: x - sx, dy, armed: dy <= -24 }; }
export function flickAmount(vy) { return Math.max(0, Math.min(16, Math.round(Math.max(0, -vy) * 1.6))); }
export function countStep(cur, target, ticksLeft) {
  if (cur === target) return target;
  if (ticksLeft <= 1) return target;
  const step = Math.ceil(Math.abs(target - cur) / ticksLeft);
  return cur < target ? Math.min(target, cur + step) : Math.max(target, cur - step);
}

export { heatView };
