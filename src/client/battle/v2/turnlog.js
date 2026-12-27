// 턴 기록·패배 원인 문구(v2 용어: 터짐·열기). 집계는 v1 turnlog.js 와 같고, 화면에 나가는 말만 바꾼다.
import { createTurnLog, summarizeEvents } from '../turnlog.js';

export { createTurnLog, summarizeEvents };

/** 문장형 피해 요약(화살표 없이, FX16-6). 내 공격: "내가 7 때림"(막혔으면 "… 적 방어가 6 막음 → 적 체력 −1"). */
export function dealtSentence(amount, blocked, hpLoss) {
  if (blocked > 0) return `내가 ${amount} 때림, 적 방어가 ${blocked} 막음 → 적 체력 ${hpLoss > 0 ? `−${hpLoss}` : '그대로'}`;
  return `내가 ${amount} 때림`;
}
/** 적의 공격: "적이 8 때림, 방어로 6 막음 → 체력 −2". */
export function takenSentence(amount, blocked, hpLoss) {
  const lost = hpLoss > 0 ? `체력 −${hpLoss}` : '체력 그대로';
  return blocked > 0 ? `적이 ${amount} 때림, 방어로 ${blocked} 막음 → ${lost}` : `적이 ${amount} 때림 → ${lost}`;
}
export const SHIELDED_NOTE = '방패에 막혔어요 — 방패가 풀린 턴에 몰아쳐요';

/** 정산 직후 요약 줄들(색 힌트 포함). 일어난 일이 없으면 []. */
export function settleLines(sum, { multi = false } = {}) {
  const lines = [];
  let shielded = false;
  for (const d of sum.dealt) {
    if (d.amount <= 0) continue;
    const base = dealtSentence(d.amount, d.blocked, d.hpLoss);
    const zero = d.blocked > 0 && d.hpLoss === 0;
    if (zero) shielded = true;
    lines.push({ text: multi && d.target ? `${d.target}: ${base}` : base, tone: zero ? 'warn' : 'good' });
  }
  if (shielded) lines.push({ text: SHIELDED_NOTE, tone: 'warn' });
  const t = { amount: 0, blocked: 0, hpLoss: 0 };
  for (const x of sum.taken) { t.amount += x.amount; t.blocked += x.blocked; t.hpLoss += x.hpLoss; }
  if (t.amount > 0) lines.push({ text: takenSentence(t.amount, t.blocked, t.hpLoss), tone: t.hpLoss > 0 ? 'bad' : 'good' });
  return lines;
}

/** 한 턴 기록 → 한 줄("2턴  내가 6 때림 · 터짐(코인 3장, 체력 −3) · 적이 7 때림, 방어로 4 막음 → 체력 −3"). */
export function turnLine(t) {
  const parts = [];
  if (t.dealt > 0 || t.blocked > 0) parts.push(t.blocked > 0 ? `내가 ${t.dealt + t.blocked} 때림(적 방어가 ${t.blocked} 막음)` : `내가 ${t.dealt} 때림`);
  else parts.push('내가 0 때림');
  if (t.bust) parts.push(`터짐(코인 ${t.bust.lost}장${t.bust.selfDamage > 0 ? `, 체력 −${t.bust.selfDamage}` : ''})`);
  const tk = { a: 0, b: 0, h: 0 };
  for (const x of t.taken) { tk.a += x.amount; tk.b += x.blocked; tk.h += x.hpLoss; }
  if (tk.a > 0) parts.push(takenSentence(tk.a, tk.b, tk.h));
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
