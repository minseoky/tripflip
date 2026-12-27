// 턴 기록·패배 원인 문구(v2 용어: 터짐·열기). 집계는 v1 turnlog.js 와 같고, 화면에 나가는 말만 바꾼다.
import { createTurnLog, summarizeEvents, settleLines, damageChain } from '../turnlog.js';

export { createTurnLog, summarizeEvents, settleLines };

/** 한 턴 기록 → 한 줄("2턴  입힌 피해 6 · 터짐(코인 3장, 체력 −3) · 받은 피해 7 → 3"). */
export function turnLine(t) {
  const parts = [];
  if (t.dealt > 0 || t.blocked > 0) parts.push(t.blocked > 0 ? `입힌 피해 ${t.dealt}(방어 ${t.blocked} 흡수)` : `입힌 피해 ${t.dealt}`);
  else parts.push('입힌 피해 0');
  if (t.bust) parts.push(`터짐(코인 ${t.bust.lost}장${t.bust.selfDamage > 0 ? `, 체력 −${t.bust.selfDamage}` : ''})`);
  const tk = { a: 0, b: 0, h: 0 };
  for (const x of t.taken) { tk.a += x.amount; tk.b += x.blocked; tk.h += x.hpLoss; }
  if (tk.a > 0) parts.push(damageChain('받은 피해', tk.a, tk.b, tk.h));
  const oh = t.other.reduce((a, x) => a + x.hpLoss, 0);
  if (oh > 0) parts.push(`상태 피해 ${oh}`);
  return `${t.turn}턴  ${parts.join(' · ')}`;
}

/** 패배 원인: 마지막으로 체력을 깎은 사건 { headline, detail }. */
export function defeatCause(log) {
  const turns = log.turns || [];
  for (let i = turns.length - 1; i >= 0; i--) {
    const t = turns[i];
    const hit = [...t.taken].reverse().find((x) => x.hpLoss > 0);
    if (hit) {
      const who = hit.enemy || '적';
      const mv = hit.move ? ` ${hit.move}` : '';
      const why = hit.blocked > 0 ? `방어 ${hit.blocked}로 막고도 ${hit.hpLoss} 들어왔어요.` : '방어가 없었어요.';
      return { headline: `${who}의${mv}에 쓰러졌어요`, detail: `${t.turn}턴 적의 공격 피해 ${hit.amount}. ${why}` };
    }
    if (t.bust && t.bust.selfDamage > 0) return { headline: '터짐으로 쓰러졌어요', detail: `${t.turn}턴에 코인 ${t.bust.lost}장을 잃고 체력 −${t.bust.selfDamage}.` };
    if (t.other.some((x) => x.hpLoss > 0)) return { headline: '상태 피해로 쓰러졌어요', detail: `${t.turn}턴 용해·가시 같은 피해가 쌓였어요.` };
  }
  return { headline: '체력이 바닥났어요', detail: '' };
}

/** 패배 팁 한 줄(원인에 맞춰). */
export function defeatTip(cause, log) {
  const last = (log.turns || []).at(-1);
  if (last && last.bust) return '팁: 터질 확률이 커지면 정산하세요. 터지면 판의 코인이 모두 사라져요.';
  if (cause.detail.includes('방어가 없었어요')) return '팁: 적 머리 위 숫자를 보고, 그만큼 방어 코인을 먼저 던져 보세요.';
  return '팁: 적 머리 위 숫자를 보고 방어와 공격 비중을 정하세요.';
}
