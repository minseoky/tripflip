// 코인 비행: tosscinema.buildTossTimeline 의 Frame/Cue 를 틱 단위로 재생한다(결과는 이미 확정). 결과 은폐는 타임라인이 보장한다.
import { buildTossTimeline } from '../tosscinema.js';
import { drawCoin, drawCoinShadow } from '../gfx/coins.js';

/** shadowSize(h).w → fx_coin_shadow 프레임(0~7). */
export const shadowFrame = (w) => Math.max(0, Math.min(7, Math.round(((28 - w) / 12) * 7)));

export class Flight {
  /**
   * ev = toss 이벤트, coin = 손패 코인 객체, view = coinView, from/to = 코인 중심 좌표.
   * opts = { speed, reduceFx, flick, bust }.
   */
  constructor({ ev, coin, view, from, to, speed = 1, reduceFx = false, flick = 0, bust = null }) {
    this.ev = ev;
    this.inst = ev.inst;
    this.coin = coin;
    this.view = view;
    this.from = from;
    this.to = to;
    this.tl = buildTossTimeline(ev, { from, to, speed, reduceFx, flick, bust });
    this.t = 0;
    this.applied = false; // 표시 상태(테이블)에 반영됨
    this.cueIdx = 0;
    this.spin = null; // sfx_coin_spin 핸들
    this.rim = 0; // 림 하이라이트 남은 틱
    this.goldRim = false;
    this.greyX = false;
  }

  get land() { return this.tl.land; }
  get landed() { return this.t >= this.tl.land; }
  get finished() { return this.t >= this.tl.length; }
  get frame() { return this.tl.frames[Math.min(this.t, this.tl.length - 1)]; }
  /** 비행·바운스 그리기가 끝났고 테이블에 반영되었으면 정적 그리기로 넘어간다. */
  get visible() { return !(this.t >= this.tl.land + 16 && this.applied); }

  /** 이번 틱에 도래한 큐를 돌려주고 시간을 한 틱 진행한다. */
  step() {
    const due = [];
    const cues = this.tl.cues;
    while (this.cueIdx < cues.length && cues[this.cueIdx].tick <= this.t) due.push(cues[this.cueIdx++]);
    if (this.rim > 0) this.rim--;
    this.t++;
    return due;
  }

  /** 현재 프레임의 코인 중심·배율. */
  pos() {
    const f = this.frame;
    return { x: f.x, y: f.y, scale: f.scale, frame: f.frame };
  }

  draw(g, clock, { disabled = false } = {}) {
    const f = this.frame;
    if (f.shadow) drawCoinShadow(g, f.shadow.x, f.shadow.y + 14, Math.round(((28 - f.shadow.w) / 12) * 72), 1);
    const s = f.scale;
    drawCoin(g, this.view, { x: f.x - 16 * s, y: f.y - 16 * s, frame: f.frame, scale: s, spinning: f.frame !== 0 && f.frame !== 6 && f.frame !== 12, clock, disabled, selected: this.rim > 0 });
  }
}
