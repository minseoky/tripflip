// 코인 비행 v2: v1 Flight 의 타임라인(97틱)을 그대로 쓰되, 잭팟 면(J)을 세운 코인 프레임으로 바꾸고,
// 터질 확률이 높으면 착지 직전 20틱을 느리게 늘려 서스펜스를 만든다(심장박동 SFX·가장자리 맥동 큐 추가).
// FX25: 반복 토스는 타임라인 전체를 k 배(0.45~1)로 압축한다(손→판 이동·회전·착지·바운스가 한꺼번에 짧아짐).
import { Flight } from '../flight.js';
import { hasSuspense, stretchTimeline, SUSPENSE } from './fx.js';

/** v1 타임라인이 이해하는 이벤트로 바꾼다: J → 세운 코인(E 프레임·잭팟 큐), 터짐 위험·콜·미스 필드 제거(판정 연출은 디렉터가 한다). */
export function shimTossEvent(ev) {
  return { ...ev, face: ev.face === 'J' ? 'E' : ev.face, bustRisk: false, tripAfter: ev.heatAfter, hit: null, miss: false };
}

/**
 * 타임라인을 k 배로 줄인다(0<k≤1, 입력 불변). 프레임은 균등 솎아내고 큐의 tick·until·duration 도 같은 비율로 옮긴다.
 * 착지 프레임(land)은 그대로 착지 자세가 되도록 land 를 round(land·k) 로 맞춘다.
 */
export function compressTimeline(tl, k) {
  if (!(k < 1)) return tl;
  const m = (t) => Math.round(t * k);
  const length = Math.max(2, m(tl.length));
  const land = Math.max(1, Math.min(length - 1, m(tl.land)));
  const frames = [];
  for (let j = 0; j < length; j++) {
    const src = j === land ? tl.land : Math.min(tl.frames.length - 1, Math.round(j / k));
    frames.push({ ...tl.frames[src], tick: j });
  }
  const cues = tl.cues.map((c) => ({
    ...c,
    tick: m(c.tick),
    ...(c.until != null ? { until: m(c.until) } : {}),
    ...(c.duration != null ? { duration: Math.max(2, m(c.duration)) } : {}),
  })).sort((a, b) => a.tick - b.tick);
  return { length, land, frames, cues };
}

export class FlightV2 extends Flight {
  /** o = { ev(v2 toss), coin, view, from, to, speed, reduceFx, flick, bust(bustCheck 이벤트|null), k(압축 배율 0~1) }. */
  constructor(o) {
    super({ ...o, ev: shimTossEvent(o.ev), bust: null });
    this.ev = o.ev;
    this.pBust = o.bust ? o.bust.pBust : 0;
    this.suspense = hasSuspense(this.pBust) && !o.noSuspense;
    this.k = !this.suspense && o.k > 0 && o.k < 1 ? o.k : 1; // 서스펜스가 걸린 토스는 압축하지 않는다
    if (this.k < 1) this.tl = compressTimeline(this.tl, this.k);
    this.slowFrom = null;
    if (this.suspense) {
      this.slowFrom = this.tl.land - SUSPENSE.slowTicks;
      const from = this.slowFrom;
      this.tl = stretchTimeline(this.tl, { from });
      this.tl.cues.push({ tick: from, kind: 'sfx', id: 'sfx_heartbeat' }, { tick: from, kind: 'ui', id: 'edgePulse', ticks: this.tl.land - from + 40 });
      this.tl.cues.sort((a, b) => a.tick - b.tick);
    }
  }

  /** 착지 뒤 대기 틱을 압축 배율에 맞춘다(서스펜스가 걸린 토스는 k=1). */
  w(n) { return Math.max(1, Math.round(n * this.k)); }

  get visible() { return !(this.t >= this.tl.land + this.w(16) && this.applied); }
}
