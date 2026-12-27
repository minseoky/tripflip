// 코인 비행 v2: v1 Flight 의 타임라인(97틱)을 그대로 쓰되, 잭팟 면(J)을 세운 코인 프레임으로 바꾸고,
// 터질 확률이 높으면 착지 직전 20틱을 느리게 늘려 서스펜스를 만든다(심장박동 SFX·가장자리 맥동 큐 추가).
import { Flight } from '../flight.js';
import { hasSuspense, stretchTimeline, SUSPENSE } from './fx.js';

/** v1 타임라인이 이해하는 이벤트로 바꾼다: J → 세운 코인(E 프레임·잭팟 큐), 터짐 위험·콜·미스 필드 제거(판정 연출은 디렉터가 한다). */
export function shimTossEvent(ev) {
  return { ...ev, face: ev.face === 'J' ? 'E' : ev.face, bustRisk: false, tripAfter: ev.heatAfter, hit: null, miss: false };
}

export class FlightV2 extends Flight {
  /** o = { ev(v2 toss), coin, view, from, to, speed, reduceFx, flick, bust(bustCheck 이벤트|null) }. */
  constructor(o) {
    super({ ...o, ev: shimTossEvent(o.ev), bust: null });
    this.ev = o.ev;
    this.pBust = o.bust ? o.bust.pBust : 0;
    this.suspense = hasSuspense(this.pBust);
    this.slowFrom = null;
    if (this.suspense) {
      this.slowFrom = this.tl.land - SUSPENSE.slowTicks;
      const from = this.slowFrom;
      this.tl = stretchTimeline(this.tl, { from });
      this.tl.cues.push({ tick: from, kind: 'sfx', id: 'sfx_heartbeat' }, { tick: from, kind: 'ui', id: 'edgePulse', ticks: this.tl.land - from + 40 });
      this.tl.cues.sort((a, b) => a.tick - b.tick);
    }
  }
}
