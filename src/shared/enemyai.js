// 적 의도 선택·단계 전환·의도 분류 (계약 §7, RULES §10). 모든 함수 순수 — aiState 는 입력을 바꾸지 않고 새로 만든다.
import { VIBE_STATUSES } from './constants.js';

export function initAiState(ai) {
  switch (ai.type) {
    case 'sequence': return { i: null };
    case 'weighted': return { hist: [] };
    case 'phased': return { phase: 0, sub: initAiState(ai.phases[0].ai) };
    case 'reactive': return { sub: initAiState(ai.fallback) };
    default: throw Object.assign(new Error(`알 수 없는 ai.type: ${ai.type}`), { code: 'BAD_ARG' });
  }
}

function chooseSequence(ai, aiState) {
  const moves = ai.moves;
  if (moves.length === 0) return { move: null, aiState: { i: aiState.i }, rule: null };
  let i;
  if (aiState.i === null || aiState.i === undefined) i = ai.startIndex ?? 0;
  else i = aiState.i + 1;
  if (i >= moves.length) i = ai.loop === false ? moves.length - 1 : 0;
  return { move: moves[i], aiState: { i }, rule: null };
}

function chooseWeighted(ai, aiState, rng) {
  const hist = aiState.hist || [];
  const cands = ai.moves.filter((m) => {
    const mr = m.maxRepeat;
    if (!mr) return true;
    if (hist.length < mr) return true;
    return !hist.slice(-mr).every((h) => h === m.id);
  });
  const pool = cands.length > 0 ? cands : ai.moves;
  const move = pool[rng.weighted(pool.map((m) => m.w))].id;
  const cap = Math.max(1, ...ai.moves.map((m) => m.maxRepeat || 0));
  return { move, aiState: { hist: [...hist, move].slice(-cap) }, rule: null };
}

export function chooseMove(ai, aiState, rng, predicate = () => false) {
  switch (ai.type) {
    case 'sequence': return chooseSequence(ai, aiState);
    case 'weighted': return chooseWeighted(ai, aiState, rng);
    case 'phased': {
      const r = chooseMove(ai.phases[aiState.phase].ai, aiState.sub, rng, predicate);
      return { move: r.move, aiState: { phase: aiState.phase, sub: r.aiState }, rule: r.rule };
    }
    case 'reactive': {
      for (let k = 0; k < ai.rules.length; k++) {
        if (predicate(ai.rules[k].when)) return { move: ai.rules[k].move, aiState, rule: k };
      }
      const r = chooseMove(ai.fallback, aiState.sub, rng, predicate);
      return { move: r.move, aiState: { sub: r.aiState }, rule: null };
    }
    default: throw Object.assign(new Error(`알 수 없는 ai.type: ${ai.type}`), { code: 'BAD_ARG' });
  }
}

export function advancePhase(ai, aiState, predicate, maxSteps = Infinity) {
  if (ai.type === 'reactive') {
    const r = advancePhase(ai.fallback, aiState.sub, predicate, maxSteps);
    if (r.entered.length === 0) return { aiState, entered: [] };
    return { aiState: { sub: r.aiState }, entered: r.entered };
  }
  if (ai.type !== 'phased') return { aiState, entered: [] };
  let phase = aiState.phase;
  const entered = [];
  while (phase < ai.phases.length - 1 && entered.length < maxSteps) {
    const until = ai.phases[phase].until;
    if (!until || !predicate(until)) break;
    phase++;
    entered.push(phase);
  }
  if (entered.length === 0) return { aiState, entered: [] };
  return { aiState: { phase, sub: initAiState(ai.phases[phase].ai) }, entered };
}

export function currentPhase(ai, aiState) {
  if (ai.type === 'reactive') return currentPhase(ai.fallback, aiState.sub);
  if (ai.type !== 'phased') return null;
  return { index: aiState.phase, def: ai.phases[aiState.phase] };
}

// RULES §10.1 — 이 행동이 속한 범주 집합
function categories(move) {
  const cats = new Set();
  for (const e of move.effects || []) {
    const toSelf = (e.target ?? 'self') === 'self' || e.target === 'allAllies' || e.target === 'owner';
    switch (e.op) {
      case 'damage': cats.add('attack'); break;
      case 'block': cats.add('defend'); break;
      case 'heal': if (toSelf) cats.add('buff'); break;
      case 'summon': cats.add('summon'); break;
      case 'luck': if (e.n < 0) cats.add('vibe'); break;
      case 'apply': {
        const t = e.target ?? 'player';
        if (t === 'self' || t === 'allAllies' || t === 'owner') cats.add('buff');
        else cats.add(VIBE_STATUSES.includes(e.status) ? 'vibe' : 'debuff');
        break;
      }
      default: break;
    }
  }
  return cats;
}

const SECONDARY_ORDER = ['defend', 'vibe', 'debuff', 'buff'];
const ICON_ORDER = ['summon', 'vibe', 'defend', 'debuff', 'buff'];

export function classifyMove(move) {
  if (!move || move.hidden) return { icon: 'unknown', secondary: null };
  const cats = categories(move);
  if (cats.has('attack')) {
    return { icon: 'attack', secondary: SECONDARY_ORDER.find((c) => cats.has(c)) ?? null };
  }
  const present = ICON_ORDER.filter((c) => cats.has(c));
  if (present.length === 0) return { icon: 'unknown', secondary: null };
  return { icon: present[0], secondary: present[1] ?? null };
}
