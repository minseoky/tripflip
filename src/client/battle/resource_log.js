// 자원 변화 기록·말풍선(순수·DOM 없음). 연출 감독이 mojo·luck·trip·calls 이벤트를 반영할 때 원인(cause.js)과 함께 기록하고,
// HUD 가 자원 옆에 "← 공명 ×4 보너스" 같은 말풍선을 그리고 툴팁이 「최근 변화」 3줄을 보여 준다.
import { bubbleText, logLine } from './cause.js';
import { NOTICE, noticeTicks } from './timing.js';

export const RES_KEYS = Object.freeze(['mojo', 'luck', 'trip', 'calls']);
export const RES_NAME = Object.freeze({ mojo: '모조', luck: '행운', trip: '트립', calls: '콜' });
export const BUBBLE_TICKS = NOTICE.baseTicks + NOTICE.fadeTicks; // 기본 체류 2.2s + 페이드 0.5s(FX7: 기존 1.2s 의 ×2.2). 긴 문구는 b.life 가 더 길다
export const LOG_KEEP = 12;
export const MAX_STACK = 2;
export const STACK_MAX = Object.freeze({ mojo: 2, luck: 2, trip: 2, calls: 1 }); // 콜은 자리가 좁아 한 개만

export function createResState() {
  return { log: { mojo: [], luck: [], trip: [], calls: [] }, bubbles: [], hl: { relic: {}, coin: {} }, note: null, notes: [], hold: false };
}

/** 자원 변화 한 건을 기록. delta 0 은 무시. 같은 원인의 연속 변화는 한 줄로 합친다. */
export function recordChange(R, res, delta, cause, turn = 0) {
  const list = R.log[res];
  if (!list || !delta) return null;
  const c = cause || { kind: 'unknown', label: '', ref: null };
  const last = list[list.length - 1];
  if (last && last.turn === turn && last.cause.kind === c.kind && last.cause.label === c.label && Math.sign(last.delta) === Math.sign(delta) && c.kind !== 'unknown') last.delta += delta;
  else list.push({ delta, cause: c, turn });
  if (list.length > LOG_KEEP) list.shift();
  return list[list.length - 1];
}

/** 「최근 변화」: 최근 n 건(새것 먼저) → 문자열 줄. */
export function recentLines(R, res, n = 3) {
  const list = (R && R.log[res]) || [];
  return list.slice(-n).reverse().map((e) => logLine(e));
}

/**
 * 늘어난 자원에 말풍선을 띄운다(줄어든 건 말풍선 없음). 같은 자원·같은 문구가 남아 있으면 수치를 합치고 시간을 갱신.
 * 반환: 말풍선 또는 null(원인 불명·감소).
 */
export function pushBubble(R, res, cause, delta, speed = 1) {
  if (!(delta > 0)) return null;
  const text = bubbleText(cause, delta);
  if (!text) return null;
  const same = R.bubbles.find((b) => b.res === res && b.text === text && b.t < (b.life || BUBBLE_TICKS) - 8);
  if (same) { same.delta += delta; same.t = 0; return same; }
  const b = { res, text, delta, t: 0, kind: cause.kind, life: noticeTicks(text, speed) + NOTICE.fadeTicks };
  R.bubbles.push(b);
  // 자원마다 동시에 MAX_STACK 개까지(오래된 것부터 제거)
  const mine = R.bubbles.filter((x) => x.res === res);
  for (let k = 0; k < mine.length - STACK_MAX[res]; k++) R.bubbles.splice(R.bubbles.indexOf(mine[k]), 1);
  return b;
}

export function tickResState(R) {
  if (!R.hold) {
    for (const b of R.bubbles) b.t++;
    R.bubbles = R.bubbles.filter((b) => b.t < (b.life || BUBBLE_TICKS));
    for (const n of R.notes) n.t++;
    R.notes = R.notes.filter((n) => n.t < n.life);
  }
  R.note = R.notes.length ? R.notes[R.notes.length - 1] : null;
  for (const grp of [R.hl.relic, R.hl.coin]) for (const k of Object.keys(grp)) { if (grp[k] > 0) grp[k]--; if (grp[k] <= 0) delete grp[k]; }
}

/**
 * 하단 문구(공명 보상 한 줄 등) 쌓기: 최대 NOTICE.maxLines 줄, 넘치면 가장 오래된 줄부터 페이드로 밀어낸다(덮어쓰기 없음).
 * note = streakNote() 결과. 같은 단계의 같은 문구가 이미 떠 있으면 시간만 갱신한다.
 */
export function pushNote(R, note, speed = 1) {
  if (!note) return null;
  const same = R.notes.find((n) => n.n === note.n && n.text === note.text && n.t < n.life - NOTICE.fadeTicks);
  if (same) { same.t = 0; return same; }
  const life = noticeTicks(note.text, speed) + NOTICE.fadeTicks;
  const n = { ...note, t: 0, life };
  R.notes.push(n);
  const live = R.notes.filter((x) => x.life - x.t > NOTICE.fadeTicks);
  for (let k = 0; k < live.length - NOTICE.maxLines; k++) live[k].t = live[k].life - NOTICE.fadeTicks; // 오래된 것부터 페이드 시작
  R.note = n;
  return n;
}

/** 문구 알파: 체류 동안 1, 마지막 fadeTicks 동안 선형 감소. life = 체류+페이드 총 틱. */
export const noticeAlpha = (t, life) => (t >= life ? 0 : t > life - NOTICE.fadeTicks ? (life - t) / NOTICE.fadeTicks : 1);

/** 원인이 유물·코인이면 그 아이콘을 잠깐 하이라이트(테두리 펄스). */
export function highlightCause(R, cause, ticks = 40) {
  if (!cause) return;
  if (cause.kind === 'relic' && cause.ref) R.hl.relic[cause.ref] = ticks;
  else if ((cause.kind === 'coin' || cause.kind === 'payout' || cause.kind === 'resonance') && cause.ref) R.hl.coin[cause.ref] = ticks;
}

/**
 * streak 이벤트가 준 것의 내역. 반환 { parts:[{kind, text}], text } 또는 null(내역 없음).
 * "이 코인 판돈 +2 · 코인 1장 뽑기 · 모조 +1" — 수치는 이벤트(= 엔진이 constants·유물·종족 보정을 반영해 계산한 값)에서 그대로 읽는다.
 */
export function streakNote(t) {
  const parts = [];
  if (t.bonus) parts.push({ kind: 'bonus', text: `이 코인 판돈 +${t.bonus}` });
  if (t.draw) parts.push({ kind: 'draw', text: `코인 ${t.draw}장 뽑기` });
  if (t.mojo) parts.push({ kind: 'mojo', text: `모조 +${t.mojo}` });
  if (t.calls) parts.push({ kind: 'calls', text: `콜 +${t.calls}` });
  if (!parts.length) return null;
  return { n: t.streakAt, parts, text: parts.map((p) => p.text).join(' · ') };
}

// ───────── 레이아웃 ─────────
/** 자원별 말풍선 기준점(논리 좌표)과 쌓는 방향·최대 폭. 다른 HUD 요소(게이지 글자·콜 버튼·정보 줄)와 겹치지 않게 잡았다. */
export const BUBBLE_ANCHOR = Object.freeze({
  mojo: { x: 4, y: 262, dir: -1, maxW: 150 },
  luck: { x: 54, y: 58, dir: 1, maxW: 130 },
  trip: { x: 54, y: 172, dir: 1, maxW: 94 },
  calls: { x: 80, y: 281, dir: -1, maxW: 92 },
});
export const BUBBLE_H = 13;

/** 테이블 위 「×n」 라벨의 히트 사각형(handtable.coinMarks 가 그리는 자리: 슬롯 x+28, y−8). */
export const resLabelRect = (slot, n) => ({ x: slot.x + 26, y: slot.y - 10, w: 8 * String(n).length + 12, h: 14 });

/** 문자열을 maxW(px) 안에 맞춘다(넘치면 … 로 자름). measure(text) → px. */
export function fitText(text, maxW, measure) {
  if (measure(text) <= maxW) return text;
  let s = text;
  while (s.length > 1 && measure(`${s}…`) > maxW) s = s.slice(0, -1);
  return `${s}…`;
}

/**
 * 살아 있는 말풍선들의 사각형. 반환 [{b, text, x, y, w, h, alpha, rise}]. measure(text) → px.
 * 같은 자원 안에서 최신이 기준점, 오래된 것이 BUBBLE_H+1 씩 바깥쪽으로 밀린다. reduce 면 떠오름 없음.
 */
export function layoutBubbles(R, measure, { reduce = false } = {}) {
  const out = [];
  for (const res of RES_KEYS) {
    const a = BUBBLE_ANCHOR[res];
    const mine = R.bubbles.filter((b) => b.res === res).sort((p, q) => p.t - q.t); // 새것 먼저
    mine.forEach((b, i) => {
      const text = fitText(b.text, a.maxW - 8, measure);
      const w = measure(text) + 8;
      const rise = reduce ? 0 : Math.min(4, Math.floor(b.t / 6));
      const y = a.y + a.dir * i * (BUBBLE_H + 1) - (reduce ? 0 : a.dir === -1 ? rise : -rise);
      const alpha = noticeAlpha(b.t, b.life || BUBBLE_TICKS);
      out.push({ b, text, x: a.x, y, w, h: BUBBLE_H, alpha, rise });
    });
  }
  return out;
}
