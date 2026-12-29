// 전투 결과 요약(순수): 정산 직후 한 줄 요약(HW-04), 배드 트립 상세, 패배 원인·마지막 3턴(JA-07).
// 입력은 전투 이벤트 배열(damage·enemyMove·bust·turnStart…). 화면과 무관하다.

const ATTACK_KINDS = new Set(['attack', 'nonAttack']);

/** 한 번의 행동(정산+적 턴 포함)에서 일어난 일: { dealt:[{target,amount,blocked,hpLoss}], taken:[{enemy,move,amount,blocked,hpLoss}], bust, other } */
export function summarizeEvents(events, nameOf = (id) => id) {
  const dealt = new Map();
  const taken = [];
  const other = [];
  let bust = null;
  let chk = null; // RS1: 직전 터짐 판정의 확률(v2 bustCheck 만 있다)
  let move = null;
  for (const e of events || []) {
    if (e.t === 'enemyMove') move = { enemy: nameOf(e.instId), move: e.name || null };
    else if (e.t === 'turnStart' && e.side === 'player') move = null;
    else if (e.t === 'bustCheck' && typeof e.pBust === 'number') chk = e.pBust;
    else if (e.t === 'bust') bust = { lost: e.lost, selfDamage: e.selfDamage, ...(chk !== null ? { pBust: chk } : {}) };
    else if (e.t === 'damage') {
      if (e.target === 'player') {
        if (e.kind === 'attack' || e.kind === 'nonAttack') taken.push({ enemy: move ? move.enemy : null, move: move ? move.move : null, amount: e.amount, blocked: e.blocked, hpLoss: e.hpLoss });
        else if (e.kind === 'melt' || e.kind === 'loseHp' || e.kind === 'spikes') other.push({ kind: e.kind, hpLoss: e.hpLoss });
      } else if (e.source === 'player' && ATTACK_KINDS.has(e.kind)) {
        const d = dealt.get(e.target) || { target: nameOf(e.target), amount: 0, blocked: 0, hpLoss: 0 };
        d.amount += e.amount; d.blocked += e.blocked; d.hpLoss += e.hpLoss;
        dealt.set(e.target, d);
      }
    }
  }
  return { dealt: [...dealt.values()], taken, bust, other };
}

/** "피해 21 → 방어 15 흡수 → 6" (막힌 게 없으면 "피해 21 → 21"). */
export function damageChain(label, amount, blocked, hpLoss) {
  if (blocked > 0) return `${label} ${amount} → 방어 ${blocked} 흡수 → ${hpLoss}`;
  return `${label} ${amount} → ${hpLoss}`;
}

/** 정산 직후 요약 줄들(색 힌트 포함). 일어난 일이 없으면 []. */
export function settleLines(sum, { multi = false } = {}) {
  const lines = [];
  for (const d of sum.dealt) {
    if (d.amount <= 0) continue;
    const base = damageChain('피해', d.amount, d.blocked, d.hpLoss);
    lines.push({ text: multi && d.target ? `${d.target}: ${base}` : base, tone: d.blocked > 0 && d.hpLoss === 0 ? 'warn' : 'good' });
  }
  const t = { amount: 0, blocked: 0, hpLoss: 0 };
  for (const x of sum.taken) { t.amount += x.amount; t.blocked += x.blocked; t.hpLoss += x.hpLoss; }
  if (t.amount > 0) lines.push({ text: damageChain('받은 피해', t.amount, t.blocked, t.hpLoss), tone: t.hpLoss > 0 ? 'bad' : 'good' });
  return lines;
}

/** 배드 트립 상세 한 줄: "테이블 코인 4장 소멸 · 체력 −6" */
export function bustLine(bust) {
  if (!bust) return '';
  return bust.selfDamage > 0 ? `테이블 코인 ${bust.lost}장 소멸 · 체력 −${bust.selfDamage}` : `테이블 코인 ${bust.lost}장 소멸`;
}

/** 턴별 기록기: 행동마다 feed(events), 플레이어 턴 번호별 한 줄 요약을 모은다. */
export function createTurnLog(nameOf = (id) => id) {
  const turns = []; // { turn, dealt, bust, taken:[], other:[] }
  let cur = null;
  const ensure = (turn) => {
    if (!cur || cur.turn !== turn) { cur = { turn, dealt: 0, blocked: 0, bust: null, taken: [], other: [] }; turns.push(cur); }
    return cur;
  };
  return {
    turns,
    feed(events, turn) {
      const s = summarizeEvents(events, nameOf);
      const c = ensure(turn);
      for (const d of s.dealt) { c.dealt += d.hpLoss; c.blocked += d.blocked; }
      if (s.bust) c.bust = s.bust;
      c.taken.push(...s.taken);
      c.other.push(...s.other);
    },
    last(n = 3) { return turns.slice(-n); },
  };
}

/** 한 턴 기록 → 한 줄("2턴: 입힌 피해 6(방어 4 흡수) · 배드 트립 −3 · 받은 피해 7 → 3"). */
export function turnLine(t) {
  const parts = [];
  if (t.dealt > 0 || t.blocked > 0) parts.push(t.blocked > 0 ? `입힌 피해 ${t.dealt}(방어 ${t.blocked} 흡수)` : `입힌 피해 ${t.dealt}`);
  else parts.push('입힌 피해 0');
  if (t.bust) parts.push(`배드 트립(코인 ${t.bust.lost}장${t.bust.selfDamage > 0 ? `, 체력 −${t.bust.selfDamage}` : ''})`);
  const tk = { a: 0, b: 0, h: 0 };
  for (const x of t.taken) { tk.a += x.amount; tk.b += x.blocked; tk.h += x.hpLoss; }
  if (tk.a > 0) parts.push(damageChain('받은 피해', tk.a, tk.b, tk.h));
  const oh = t.other.reduce((a, x) => a + x.hpLoss, 0);
  if (oh > 0) parts.push(`상태 피해 ${oh}`);
  return `${t.turn}턴  ${parts.join(' · ')}`;
}

/** 패배 원인: 마지막으로 체력을 깎은 사건. 반환 { headline, detail } — 없으면 일반 문구. */
export function defeatCause(log) {
  const turns = log.turns || [];
  for (let i = turns.length - 1; i >= 0; i--) {
    const t = turns[i];
    const hit = [...t.taken].reverse().find((x) => x.hpLoss > 0);
    if (hit) {
      const who = hit.enemy || '적';
      const mv = hit.move ? ` ${hit.move}` : '';
      const why = hit.blocked > 0 ? `방어 ${hit.blocked}로 막고도 ${hit.hpLoss} 들어왔어요.` : '방어도가 없었어요.';
      return { headline: `${who}의${mv}에 쓰러졌어요`, detail: `${t.turn}턴 적의 공격 피해 ${hit.amount}. ${why}` };
    }
    if (t.bust && t.bust.selfDamage > 0) return { headline: '배드 트립으로 쓰러졌어요', detail: `${t.turn}턴에 코인 ${t.bust.lost}장을 잃고 체력 −${t.bust.selfDamage}.` };
    if (t.other.some((x) => x.hpLoss > 0)) return { headline: '상태이상 피해로 쓰러졌어요', detail: `${t.turn}턴 용해·가시 같은 피해가 쌓였어요.` };
  }
  return { headline: '체력이 바닥났어요', detail: '' };
}

/** 패배 팁 한 줄(원인에 맞춰). */
export function defeatTip(cause, log) {
  const last = (log.turns || []).at(-1);
  if (last && last.bust) return '팁: 안전선을 넘기 전에 정산하세요. 배드 트립은 테이블을 통째로 날려요.';
  if (cause.detail.includes('방어도가 없었어요')) return '팁: 적의 의도 아이콘 숫자를 보고, 그만큼 방어 코인을 먼저 던져 보세요.';
  return '팁: 적의 의도 숫자를 보고 방어와 공격 비중을 정하세요.';
}
