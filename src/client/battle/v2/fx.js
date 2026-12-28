// 전투 연출 v2의 순수 계산과 화면 효과: 서스펜스(슬로우·심장박동·가장자리 맥동), 결과 3감정 분류, 카메라(줌·흔들림).
// 모든 판정은 순수 함수(단위 테스트), 그리기만 캔버스를 만진다. 효과 줄이기(reduceFx)에서는 슬로우만 남기고 맥동·점멸·줌·흔들림은 끈다.

import { EMPHASIS, isBigCashout } from './emphasis.js';

// ───────── 서스펜스(§8 토스 연출) ─────────
export const SUSPENSE = Object.freeze({ minPct: 25, slowTicks: 20, factor: 3 }); // 착지 직전 20틱을 ×3 느리게 = 60틱(1.0초; 0.8~1.2초 범위)

/** 이 토스의 터짐 판정 확률로 서스펜스를 거는가. */
export const hasSuspense = (pBust) => typeof pBust === 'number' && pBust >= SUSPENSE.minPct;

/** 서스펜스 연출이 늘리는 틱 수(0 이면 없음). */
export const suspenseExtra = (pBust) => (hasSuspense(pBust) ? SUSPENSE.slowTicks * (SUSPENSE.factor - 1) : 0);

/**
 * 토스 타임라인(tosscinema.buildTossTimeline 결과)의 [from, from+len) 구간을 factor 배 느리게 늘린다.
 * 반환 새 타임라인 { length, land, frames, cues }(입력 불변). 큐의 tick·until 도 같은 규칙으로 옮긴다.
 */
export function stretchTimeline(tl, { from, len = SUSPENSE.slowTicks, factor = SUSPENSE.factor }) {
  const extra = len * (factor - 1);
  const mapTick = (t) => (t < from ? t : t < from + len ? from + (t - from) * factor : t + extra);
  const frames = [];
  for (let t = 0; t < from; t++) frames.push(tl.frames[t]);
  for (let j = 0; j < len * factor; j++) frames.push(tl.frames[from + Math.floor(j / factor)]);
  for (let t = from + len; t < tl.frames.length; t++) frames.push(tl.frames[t]);
  const cues = tl.cues.map((c) => ({ ...c, tick: mapTick(c.tick), ...(c.until != null ? { until: mapTick(c.until) } : {}) })).sort((a, b) => a.tick - b.tick);
  return { length: tl.length + extra, land: mapTick(tl.land), frames, cues };
}

/** 맥동 세기 0..1: 심장박동처럼 두 번 뛰고 쉰다(주기 50틱 = 초당 2.4번, 점멸 한도 3회 이하). reduceFx 면 항상 0. */
export function pulseAlpha(t, { reduceFx = false } = {}) {
  if (reduceFx) return 0;
  const k = ((t % 50) + 50) % 50;
  const bump = (c, w) => Math.max(0, 1 - Math.abs(k - c) / w);
  return Math.max(bump(2, 5), 0.7 * bump(14, 5));
}

/** 가장자리 맥동 그리기: 화면 테두리를 안쪽으로 번지는 마젠타 띠(4겹). */
export function drawEdgePulse(g, t, pal, { reduceFx = false, strength = 1 } = {}) {
  const a = pulseAlpha(t, { reduceFx }) * strength;
  if (a <= 0.02) return;
  const prev = g.globalAlpha;
  g.fillStyle = pal[9];
  for (let i = 0; i < 4; i++) {
    g.globalAlpha = prev * a * (0.4 - i * 0.09);
    const o = i * 4;
    const w = 4;
    g.fillRect(o, o, 640 - o * 2, w);
    g.fillRect(o, 360 - o - w, 640 - o * 2, w);
    g.fillRect(o, o + w, w, 360 - o * 2 - w * 2);
    g.fillRect(640 - o - w, o + w, w, 360 - o * 2 - w * 2);
  }
  g.globalAlpha = prev;
}

// ───────── 결과 3감정(§8) ─────────
export const OUTCOME = Object.freeze({
  big: { banner: '대박!', color: 'magenta', sfx: 'sfx_cashout_big', zoom: 1.1, shake: [4, 10], bannerScale: 3 },
  normal: { banner: '정산', color: 'cyan', sfx: 'sfx_cashout', zoom: 1, shake: null, bannerScale: 2 },
  bust: { banner: '터짐!', color: 'magenta', sfx: 'sfx_bust', zoom: 1.1, shake: [3, 8], bannerScale: 3 },
});
export const BIG_MULT = EMPHASIS.bigMult;

/**
 * 정산 이벤트 묶음 → 'big' | 'normal'. 조건 정본은 emphasis.isBigCashout(배수 ≥ ×2.2 · 엘리트/보스 처치 · 2마리 이상 처치 · 잭팟 면).
 * kindOf(instId) = 적 종류('normal'|'elite'|'boss'), 없으면 normal. 일반 적 1마리 처치는 대박이 아니다. 터짐은 classifyBust 가 따로 부른다.
 */
export function classifyCashout(events, kindOf = null, cfg = EMPHASIS) {
  const start = events.find((e) => e.t === 'cashoutStart');
  if (!start) return 'normal';
  return isBigCashout(cashoutFacts(events, kindOf), cfg) ? 'big' : 'normal';
}

/** 정산 묶음에서 강약 계산에 필요한 사실만 뽑는다: { mult, heat, kills: [{kind}], jackpot }. */
export function cashoutFacts(events, kindOf = null) {
  const start = events.find((e) => e.t === 'cashoutStart') || {};
  const kills = events.filter((e) => e.t === 'death' && e.target !== 'player').map((e) => ({ kind: (kindOf && kindOf(e.target)) || 'normal' }));
  return { mult: start.mult || 0, heat: start.heat || 0, kills, jackpot: events.some((e) => e.t === 'payout' && e.face === 'J') };
}

/** 정산 결과 문구 한 줄(배너 아래): "×2.2 · 피해 38". */
export function outcomeLine(events) {
  const start = events.find((e) => e.t === 'cashoutStart');
  if (!start) return '';
  let dmg = 0;
  let blk = 0;
  for (const e of events) {
    if (e.t === 'damage' && e.source === 'player' && e.kind !== 'bust') dmg += e.hpLoss + e.blocked;
    if (e.t === 'block' && e.target === 'player' && e.delta > 0) blk += e.delta;
  }
  const parts = [`×${(start.mult / 100).toFixed(1)}`];
  if (dmg > 0) parts.push(`피해 ${dmg}`);
  if (blk > 0) parts.push(`방어 ${blk}`);
  return parts.join(' · ');
}

// ───────── 카메라(줌·흔들림) ─────────
/** 줌 인 → 유지 → 복귀 곡선 z(t). total 틱, 최대 zoom. 정수 틱 입력. */
export function zoomCurve(t, { zoom = 1.1, total = 40, inTicks = 6, outTicks = 14 } = {}) {
  if (t < 0 || t >= total) return 1;
  const k = t < inTicks ? t / inTicks : t > total - outTicks ? (total - t) / outTicks : 1;
  const e = k * k * (3 - 2 * k);
  return 1 + (zoom - 1) * e;
}

export function createCamera({ reduceFx }) {
  let zoom = null; // { t, total, zoom, fx, fy }
  return {
    /** 줌(1.1×) — 효과 줄이기에서는 무시. 초점 (fx,fy) 는 논리 좌표. */
    kick({ zoom: z = 1.1, total = 40, fx = 256, fy = 188 } = {}) { if (!reduceFx()) zoom = { t: 0, total, zoom: z, fx, fy }; },
    update() { if (zoom && ++zoom.t >= zoom.total) zoom = null; },
    get active() { return !!zoom; },
    get zoom() { return zoom ? zoomCurve(zoom.t, zoom) : 1; },
    /** 그리기 전에 부른다. 반환 true 면 g.restore() 가 필요하다. */
    begin(g) {
      if (!zoom) return false;
      const z = zoomCurve(zoom.t, zoom);
      if (z === 1) return false;
      g.save();
      g.translate(zoom.fx, zoom.fy);
      g.scale(z, z);
      g.translate(-zoom.fx, -zoom.fy);
      return true;
    },
    clear() { zoom = null; },
  };
}
