// 연출 감독: 전투 이벤트 로그(계약 §8.12)를 표시 상태(disp)에 한 개씩 반영하며 연출을 재생한다.
// 제너레이터 기반 시퀀서 — `yield n` = n 틱 대기, `yield fn` = fn() 이 참이 될 때까지 대기. skip() 은 대기 없이 상태만 따라잡는다(결과 동일).
import { applyEvent, landEntry, tossTailLength, splitCashout, segmentTarget, KNOWN_EVENTS, STATUS_INFO, VIBE_KEYS } from './model.js';
import { cashoutTimeline, BLUR_TICKS, REST_FRAME } from '../tosscinema.js';
import { tableSlot } from './geom.js';
import { bossLine } from '../story.js';
import { C, PAL } from '../text.js';
import { drawCoin } from '../gfx/coins.js';
import { ease } from '../tween.js';
import { bustLine } from './turnlog.js';
import { bustHitLine } from './bust_text.js';
import { RES_KEYS, recordChange, pushBubble, pushNote, highlightCause, streakNote } from './resource_log.js';
import { ENEMY, scaleTicks } from './timing.js';
import { classifyMove, isVibeMove, EnemyFx } from './enemyfx.js';

const DRAW_POS = { x: 22, y: 348 };
const DISCARD_POS = { x: 618, y: 348 };
const VANISH_POS = { x: 574, y: 348 };
const TABLE_CENTER = { x: 256, y: 188 };

const FLIP_FRAMES = {
  HT: [0, 1, 2, 3, 4, 5, 6, 6],
  TH: [6, 7, 8, 9, 10, 11, 0, 0],
  EH: [12, 3, 2, 1, 0, 0, 0, 0],
};


export class Director {
  /** E = 씬이 제공하는 환경(disp·stage·overlay·핸드테이블·flights·ctx 등). */
  constructor(E) {
    this.E = E;
    this.jobs = [];
    this.gen = null;
    this.wait = 0;
    this.waitFn = null;
    this.timers = [];
    this.fast = false;
    this.flies = [];
    this.enemyBanner = false;
    this.marks = new Map();
    this.warned = new Set();
    this.efx = new EnemyFx(E); // 적 행동 연출(enemyfx.js)
    this.act = null; // 지금 연출 중인 적 행동 { instId, kind }
    this.tiered = false; // UIQ3: v2 감독이 켠다 — 연출 단계(T0~T3) 상한을 따른다(v1 은 예전 그대로)
  }

  /** UIQ3: 지금 연출 단계가 n 이상인가. v1 은 항상 참(예전 동작 유지). */
  tierGE(n) { return !this.tiered || (this.tier || 0) >= n; }

  /** 저주 코인 강제 토스(CUR1): 뽑힌 저주는 손에 머무르지 않게, 뒤에 같은 inst 의 auto 토스가 있으면 draw 를 이연한다. */
  deferCurseDraw(ev, job) {
    const E = this.E;
    let rare = null;
    try { rare = E.content.getCoin(ev.id).rarity; } catch { return false; }
    if (rare !== 'curse' || !job || !job.events) return false;
    const at = job.events.indexOf(ev);
    if (at < 0 || !job.events.slice(at + 1).some((e) => e.t === 'toss' && e.auto && e.inst === ev.inst)) return false;
    if (!this.deferred) this.deferred = new Map();
    this.deferred.set(ev.inst, ev);
    return true;
  }

  /** 자동 토스 도입(≈0.25초): 이연한 draw 를 조용히 반영하고, 보라 "저주!" 배너를 띄운다. reduceFx 에선 정적 문구만. */
  *curseIntro(ev) {
    const E = this.E;
    const dv = this.deferred && this.deferred.get(ev.inst);
    if (dv) { this.deferred.delete(ev.inst); this.apply(dv); }
    if (this.fast) return;
    const red = E.reduce();
    E.overlay.bigText('저주!', TABLE_CENTER.x, 84, { scale: 2, color: C.violet_4, chroma: red ? 0 : 2, ticks: 36 });
    this.sfx('sfx_status_debuff');
    yield 14;
  }

  /** 자동 토스 착지(≈0.25초): 판에 꽂히는 짧은 팝. */
  *curseLand(ev) {
    const E = this.E;
    const idx = E.disp.table.findIndex((x) => x.inst === ev.inst);
    const e = E.disp.table[idx];
    if (!e || this.fast) return;
    e.pulse = 8;
    if (!E.reduce()) {
      const s = tableSlot(idx);
      E.ctx.fx.burst('dust', s.cx, s.cy, { count: 6, color: PAL[9] });
    }
    yield 14;
  }

  /** 연출 속도 배율(1·1.5·2). 환경이 주지 않으면 1. */
  speed() { return (this.E.speed && this.E.speed()) || 1; }
  wt(n) { return scaleTicks(n, this.speed()); }

  get busy() { return !!this.gen || this.jobs.length > 0; }

  /** 이벤트 묶음 하나를 대기열에 넣는다. job = { events, coinIdx, final(BattleState) }. */
  enqueue(job) { this.jobs.push(job); }

  // ── 틱 ──
  update() {
    for (const f of this.flies) f.t++;
    this.flies = this.flies.filter((f) => f.t < f.ticks);
    for (const tm of this.timers) tm.left--;
    const due = this.timers.filter((tm) => tm.left <= 0);
    this.timers = this.timers.filter((tm) => tm.left > 0);
    for (const tm of due) tm.fn();
    this.efx.update();
    try { this.step(); } catch (e) { this.fail(e); }
  }

  /** 연출 중 예외: 로그를 남기고 대기열을 비운 뒤 엔진 상태로 표시를 맞춘다(게임이 멈추지 않게). */
  fail(e) {
    console.error('[battle] 연출 오류 — 상태로 복구', e);
    this.gen = null; this.job = null; this.jobs = []; this.timers = []; this.flies = []; this.waitFn = null; this.wait = 0; this.fast = false;
    this.efx.finish(); this.act = null;
    this.E.recover();
  }

  step() {
    for (let guard = 0; guard < 64; guard++) {
      if (this.waitFn) { if (!this.waitFn()) return; this.waitFn = null; }
      if (this.wait > 0) { this.wait--; if (this.wait > 0) return; }
      if (!this.gen) {
        const job = this.jobs.shift();
        if (!job) return;
        this.job = job;
        this.gen = this.run(job);
      }
      const r = this.gen.next();
      if (r.done) { this.gen = null; this.job = null; continue; }
      const v = r.value;
      if (typeof v === 'function') this.waitFn = v;
      else if (v > 0) { this.wait = v; return; }
    }
  }

  after(ticks, fn) { if (this.fast) fn(); else this.timers.push({ left: ticks, fn }); }

  /** 건너뛰기: 남은 모든 이벤트를 연출 없이 반영한다. */
  skip() {
    try { this.skipAll(); } catch (e) { this.fail(e); }
  }

  skipAll() {
    this.fast = true;
    for (let guard = 0; guard < 20000 && (this.gen || this.jobs.length || this.timers.length || this.waitFn); guard++) {
      const tm = this.timers.splice(0);
      for (const t of tm) t.fn();
      this.waitFn = null;
      this.wait = 0;
      if (!this.gen) {
        const job = this.jobs.shift();
        if (!job) break;
        this.job = job;
        this.gen = this.run(job);
      }
      const r = this.gen.next();
      if (r.done) { this.gen = null; this.job = null; }
    }
    this.fast = false;
    this.flies = [];
    this.efx.finish(); this.act = null;
    this.E.afterSkip();
  }

  // ── 상태 반영 ──
  apply(ev) {
    const E = this.E;
    applyEvent(E.disp, ev, {
      coin: (inst) => (this.job && this.job.coinIdx.get(inst)) || null,
      content: E.content,
      warn: (m) => { if (!this.warned.has(ev.t)) { this.warned.add(ev.t); console.warn(`[battle] ${m}`); } },
    });
  }

  mark(inst, props) {
    const e = this.E.disp.table.find((x) => x.inst === inst);
    if (e) Object.assign(e, props);
    else this.marks.set(inst, { ...(this.marks.get(inst) || {}), ...props });
  }

  sfx(name, o) { if (!this.fast) this.E.audio.playSfx(name, o); }

  // ── 던지기 큐(Timeline.cues) ──
  cue(fl, cue) {
    const E = this.E;
    const fx = E.ctx.fx;
    const to = fl.to;
    switch (cue.kind) {
      case 'sfx':
        if (cue.id === 'sfx_resonance') break; // 공명 소리는 streak 반영 때 낸다
        if (cue.id === 'sfx_coin_spin') { fl.spin = E.audio.playSfx(cue.id); fl.spinStop = cue.tick + cue.duration; break; }
        E.audio.playSfx(cue.id, cue.semitones ? { semitones: cue.semitones } : undefined);
        break;
      case 'fx':
        if (cue.id === 'fx_coin_trail') fx.play('fx_coin_trail', fl.pos().x, fl.pos().y, { until: Math.max(2, cue.until - cue.tick), follow: () => { const p = fl.pos(); return { x: p.x, y: p.y }; } });
        else if (cue.id === 'fx_spark') fx.play('fx_spark', to.x + cue.dx, to.y + 10);
        else if (cue.id === 'fx_burst_kaleido') fx.play('fx_burst_kaleido', to.x, to.y, {});
        else if (cue.id === 'fx_ring') fx.play('fx_ring', to.x, to.y, { recolor: cue.color, static: cue.static });
        else if (cue.id === 'fx_shockwave') fx.play('fx_shockwave', TABLE_CENTER.x, TABLE_CENTER.y, { scale: 2 });
        break;
      case 'screen':
        if (cue.id === 'bgSpeed') E.overlay.bgBoost(E.tick() + cue.until - cue.tick);
        else if (cue.id === 'tableFlash') E.overlay.tableFlash();
        else if (cue.id === 'glitch') fx.glitch(cue.ticks);
        else if (cue.id === 'vignette') fx.vignette(cue.color === 'rainbow' ? 'rainbow' : C[cue.color], cue.ticks);
        break;
      case 'ui':
        if (cue.id === 'tripGauge') E.pulse.gauge = 10;
        else if (cue.id === 'tableBand') E.overlay.tableBand(E.tick() + cue.until - cue.tick, C[cue.color]);
        else if (cue.id === 'bustRoll') E.overlay.bustRoll(cue.pBust, fl.bustEv ? fl.bustEv.r : 0, fl.bustEv ? !!fl.bustEv.bust : false, cue.ticks);
        else if (cue.id === 'rimHighlight') fl.rim = cue.ticks;
        else if (cue.id === 'goldRim') { this.mark(fl.inst, { callShown: true }); fx.burst('star', to.x, to.y, { count: 6, color: PAL[27] }); }
        else if (cue.id === 'greyX') this.mark(fl.inst, { callShown: true });
        break;
      case 'text':
        if (cue.id === 'edge') E.overlay.bigText('EDGE!', Math.max(60, to.x + 24), Math.max(52, to.y - 58), { scale: 2, color: C.white, chroma: 2, ticks: 52 });
        else if (cue.id === 'safe') fx.text('안전!', TABLE_CENTER.x, 118, { font: 'lg', color: C.cyan_4, ticks: 46, rise: 6 });
        else if (cue.id === 'popup') {
          this.mark(fl.inst, { labelShow: true });
          const pv = E.previewMap.get(fl.inst);
          if (pv && !fl.ev.miss) {
            const val = pv.damage > 0 ? pv.damage : pv.block > 0 ? pv.block : pv.heal;
            if (val > 0) fx.popup(`${val}`, to.x, to.y - 18, { kind: pv.damage > 0 ? 'dmg' : pv.block > 0 ? 'block' : 'heal', rise: cue.rise, ticks: cue.ticks });
          }
        }
        break;
      default: break;
    }
  }

  // ── 시퀀서 ──
  *run(job) {
    const ev = job.events;
    let i = 0;
    while (i < ev.length) {
      const e = ev[i];
      if (e.t === 'toss') i = yield* this.doToss(job, i);
      else if (e.t === 'cashoutStart') i = yield* this.doCashout(job, i);
      else { yield* this.doEvent(e, job); i++; }
    }
    this.E.afterJob(job);
  }

  // ── 토스 ──
  *doToss(job, i) {
    const E = this.E;
    const events = job.events;
    const ev = events[i];
    const tail = tossTailLength(events, i);
    const tailEvs = events.slice(i + 1, i + 1 + tail);
    if (ev.auto) yield* this.curseIntro(ev);
    const fl = E.flights.get(ev.inst);
    // 던질 때 지불하는 것(모조·콜·예지·저주 소모)
    for (const t of tailEvs) if (t.t === 'mojo' || t.t === 'calls' || t.t === 'foresight' || t.t === 'status') this.applyTail(t);
    if (fl && !this.fast) yield () => fl.t >= fl.land;
    // 착지: 코인을 테이블에 올리고 행운·트립 반영
    this.apply(ev);
    const entry = E.disp.table.find((x) => x.inst === ev.inst);
    if (entry) {
      entry.callShown = !ev.called;
      entry.labelShow = false;
      Object.assign(entry, this.marks.get(ev.inst) || {});
      this.marks.delete(ev.inst);
    }
    if (fl) fl.applied = true;
    for (const t of tailEvs) if (t.t === 'luck' || t.t === 'trip') this.applyTail(t);
    if (fl && !this.fast) yield () => fl.t >= fl.land + 6;
    for (const t of tailEvs) if (t.t === 'streak') this.applyTail(t);
    if (ev.auto) yield* this.curseLand(ev);
    if (fl && !this.fast) yield () => fl.t >= fl.land + 8;
    return i + 1 + tail;
  }

  /** 자원 변화(mojo·luck·trip·calls)를 원인(job.causes)과 함께 기록하고, 늘었으면 그 자리에 +n 과 원인 말풍선을 띄운다. */
  noteRes(t) {
    const E = this.E;
    const R = E.res;
    if (!R || !RES_KEYS.includes(t.t) || !t.delta) return;
    const cause = (this.job && this.job.causes && this.job.causes.get(t)) || null;
    recordChange(R, t.t, t.delta, cause, E.disp.turn);
    // [FX9] 냉정 소급(RULES §3.3-7a): 줄어든 트립도 원인을 보여 준다 — "냉정 덕분에 트립 +0"
    if (t.t === 'trip' && t.cause === 'chill' && cause && !this.fast) E.ctx.fx.text(cause.label, 104, 82, { font: 'sm', color: C.cyan_3, ticks: 70, rise: E.reduce() ? 0 : 6 });
    if (this.fast || !(t.delta > 0)) return;
    highlightCause(R, cause);
    if (cause && cause.kind === 'relic' && cause.ref) E.pulse.relic[cause.ref] = 40;
    if (t.t === 'trip' && cause && cause.kind === 'toss') return; // 던질 때마다 오르는 트립은 말풍선 없이 게이지로만
    const b = pushBubble(R, t.t, cause, t.delta, this.speed());
    if (b && (t.t === 'mojo' || t.t === 'calls')) {
      const at = t.t === 'mojo' ? { x: 40, y: 312 } : { x: 92, y: 306 };
      E.ctx.fx.text(`+${t.delta}`, at.x, at.y, { font: 'md', color: t.t === 'mojo' ? C.violet_4 : C.yellow_3, ticks: 36, rise: E.reduce() ? 0 : 8 });
    }
  }

  applyTail(t) {
    const E = this.E;
    this.apply(t);
    this.noteRes(t);
    if (this.fast) return;
    if (t.t === 'mojo') { E.pulse.mojo = 10; if (t.delta < 0) this.sfx('sfx_mojo'); }
    else if (t.t === 'luck') this.luckFx(t);
    else if (t.t === 'trip') { E.pulse.gauge = 10; this.sfx(t.delta > 0 ? 'sfx_trip_up' : 'sfx_trip_down'); }
    else if (t.t === 'streak') this.streakFx(t);
    else if (t.t === 'calls') E.pulse.calls = 10;
  }

  luckFx(t) {
    const E = this.E;
    E.pulse.luck = 14;
    this.sfx(t.delta > 0 ? 'sfx_luck_up' : 'sfx_luck_down');
    E.ctx.fx.popup(`${t.delta > 0 ? '+' : '-'}${Math.abs(t.delta)}`, 62, 50, { kind: 'luck', rise: 14 });
    E.ctx.fx.burst(t.delta > 0 ? 'star' : 'dust', 26, 40, { count: 5, color: t.delta > 0 ? PAL[27] : PAL[13] });
  }

  streakFx(t) {
    const E = this.E;
    const idx = E.disp.table.findIndex((x) => x.inst === t.inst);
    const e = E.disp.table[idx];
    if (!e) return;
    e.resOn = true;
    e.pulse = 8;
    if (idx > 0) E.disp.table[idx - 1].pulse = 8;
    const s = tableSlot(idx);
    const a = tableSlot(Math.max(0, idx - 1));
    const fx = E.ctx.fx;
    fx.play('fx_spark', s.cx - 16, s.cy, { scale: 1 });
    fx.play('fx_spark', a.cx + 16, a.cy, { scale: 1 });
    const col = [null, null, C.cyan_4, C.lime_4, C.yellow_4, C.magenta_4, C.white, C.white][Math.min(7, t.streakAt)];
    fx.text(`공명 ×${t.streakAt}`, TABLE_CENTER.x, 136, { font: 'md', color: col, ticks: 44, rise: 8 });
    this.sfx('sfx_resonance', { semitones: 2 * (t.streakAt - 2) });
    const note = streakNote(t, E.disp.player);
    if (note && E.res) pushNote(E.res, note, this.speed());
  }

  // ── 정산 ──
  *doCashout(job, i) {
    const E = this.E;
    const events = job.events;
    const cs = events[i];
    const sp = splitCashout(events, i);
    const slots = E.disp.table.map((e, k) => ({ inst: e.inst, slot: tableSlot(k), e }));
    const tl = cashoutTimeline({ coins: sp.segments.length, mult: cs.mult });
    this.apply(cs);
    this.sfx('sfx_cashout');
    E.pulse.cashout = 12;
    if (!this.fast && cs.mult >= 13) {
      E.ctx.fx.text(`×${(cs.mult / 10).toFixed(1)}`, TABLE_CENTER.x, 140, { font: 'lg', color: cs.mult >= 15 ? C.magenta_3 : C.yellow_3, ticks: 40, rise: 12 });
      this.sfx('sfx_mult_up');
      E.pulse.mult = 12;
    }
    for (const e of sp.pre) yield* this.doEvent(e, job);
    if (tl.multTicks && !this.fast) yield tl.multTicks;
    for (let k = 0; k < sp.segments.length; k++) {
      const seg = sp.segments[k];
      const sl = slots.find((s) => s.inst === seg.payout.inst);
      this.apply(seg.payout);
      const tgt = segmentTarget(seg);
      if (sl && !seg.payout.miss) {
        sl.e.hidden = true;
        const to = tgt ? E.stage.center(tgt) : DISCARD_POS;
        this.fly({ view: E.viewOf(sl.e), frame: REST_FRAME[sl.e.face], from: { x: sl.slot.cx, y: sl.slot.cy }, to, ticks: 9, arc: tgt ? 18 : 30, trail: true });
      } else if (sl) sl.e.hidden = true;
      if (!this.fast) yield 9;
      for (const e of seg.effects) yield* this.doEvent(e, job);
      if (!this.fast && k < sp.segments.length - 1) yield 3;
    }
    for (const e of sp.post) yield* this.doEvent(e, job);
    return sp.end;
  }

  fly(o) { if (!this.fast) this.flies.push({ t: 0, ...o }); }

  /** 코인 스프라이트를 pile 로 날려 보낸다(표시 상태는 이미 갱신됨). */
  flyTo(view, from, to, { ticks = 14, frame = 0, delay = 0 } = {}) {
    if (this.fast) return;
    const f = { view, frame, from, to, ticks, arc: 24, t: -delay, trail: false };
    this.flies.push(f);
  }

  drawFlies(g, clock) {
    for (const f of this.flies) {
      if (f.t < 0) continue;
      const k = Math.min(1, f.t / f.ticks);
      const e = f.ease === 'out' ? ease.outCubic(k) : ease.inQuad(k);
      const x = Math.round(f.from.x + (f.to.x - f.from.x) * e);
      const y = Math.round(f.from.y + (f.to.y - f.from.y) * e - Math.sin(k * Math.PI) * (f.arc || 0));
      const spin = f.spin ? Math.floor(f.t / 2) % 12 : f.frame;
      drawCoin(g, f.view, { x: x - 16, y: y - 16, frame: spin, rarityMark: false, clock, alpha: k > 0.85 ? (1 - k) / 0.15 : 1 });
    }
  }

  // ── 개별 이벤트 ──
  *doEvent(ev, job) {
    const E = this.E;
    const fx = E.ctx.fx;
    const f = !this.fast;
    if (!KNOWN_EVENTS.has(ev.t)) {
      if (!this.warned.has(ev.t)) { this.warned.add(ev.t); console.warn(`[battle] 알 수 없는 이벤트 무시: ${ev.t}`); }
      return;
    }
    switch (ev.t) {
      case 'turnStart':
        yield* this.endAct();
        this.apply(ev);
        if (ev.side === 'player') {
          this.enemyBanner = false;
          E.onPlayerTurn(ev);
          if (f) { E.overlay.banner(ev.turn <= 1 ? '전투 시작!' : '내 턴', C.yellow_3); this.sfx('sfx_turn_start'); yield 14; }
        } else if (!this.enemyBanner) {
          this.enemyBanner = true;
          if (f) { E.overlay.banner('배드 바이브의 턴', C.magenta_3, 'danger'); this.sfx('sfx_turn_end'); yield 16; }
        }
        break;
      case 'turnEnd':
        yield* this.endAct();
        this.apply(ev);
        if (f && ev.side === 'player') { this.sfx('sfx_turn_end'); E.pulse.gauge = 8; }
        break;
      case 'shuffle':
        this.apply(ev);
        if (f && !ev.initial) {
          this.sfx('sfx_draw');
          for (let k = 0; k < 6; k++) this.flyTo(E.viewOf({ id: 'BAS_jab', up: { H: 0, T: 0 } }), DISCARD_POS, DRAW_POS, { ticks: 16, frame: 3, delay: k * 2 });
          E.pulse.pile = 14;
          yield this.wt(14);
        }
        break;
      case 'draw': {
        if (this.deferCurseDraw(ev, job)) break;
        this.apply(ev);
        const c = E.disp.hand[E.disp.hand.length - 1];
        if (c) E.ht.spawnAt(c.inst, DRAW_POS.x + 12, DRAW_POS.y);
        if (f) { this.sfx('sfx_draw'); E.pulse.pile = 6; yield this.wt(3); }
        break;
      }
      case 'drawStop':
        this.apply(ev);
        if (f && ev.reason === 'handFull' && ev.remaining > 0) fx.text('손패가 가득 찼어요', 320, 276, { font: 'sm', color: C.mauve_2, ticks: 40, rise: 6 });
        break;
      case 'bustCheck': {
        const fl = E.flights.get(ev.inst);
        this.lastBustP = ev.pBust; // [FX9] 배드 트립 배너에 "n% 확률에 걸렸어요"
        this.apply(ev);
        if (fl && f) yield () => fl.t >= fl.land + 18;
        break;
      }
      case 'bust': {
        this.apply(ev);
        if (f) {
          const coins = E.disp.table.map((e, k) => ({ slot: tableSlot(k), view: E.viewOf(e), frame: REST_FRAME[e.face] }));
          E.overlay.startMelt(coins, 18);
          fx.play('fx_badtrip', TABLE_CENTER.x, TABLE_CENTER.y, { scale: 2 });
          E.overlay.bigText('배드 트립!', TABLE_CENTER.x, 96, { scale: 2, color: C.magenta_3, chroma: 2 });
          fx.text(bustLine({ lost: ev.lost, selfDamage: ev.selfDamage }), TABLE_CENTER.x, 122, { font: 'md', color: C.yellow_4, ticks: 70 }); // HW-04: 무슨 일이 일어났는지 한 줄
          const hitLine = bustHitLine(this.lastBustP);
          if (hitLine) fx.text(hitLine, TABLE_CENTER.x, 138, { font: 'sm', color: C.violet_4, ticks: 70 }); // [FX9] 운인지 버그인지: 판정 확률
          E.pulse.gauge = 20;
          fx.shake(3, 8);
          yield 22;
        }
        break;
      }
      case 'bustCancelled':
        this.apply(ev);
        if (f) { fx.text('배드 트립 취소!', TABLE_CENTER.x, 120, { font: 'md', color: C.lime_3, ticks: 48 }); this.sfx('sfx_safe'); yield 12; }
        break;
      case 'streak': this.apply(ev); if (f) { this.streakFx(ev); yield 8; } break;
      case 'flip': yield* this.doFlip(ev); break;
      case 'retoss': yield* this.doRetoss(ev); break;
      case 'clone': {
        this.apply(ev);
        const idx = E.disp.table.findIndex((x) => x.inst === ev.inst);
        const e = E.disp.table[idx];
        if (e) { e.appear = 8; e.callShown = false; e.labelShow = true; }
        if (f) {
          const s = tableSlot(Math.max(0, idx));
          this.sfx('sfx_clone');
          fx.play('fx_spark', s.cx, s.cy, {});
          fx.burst('spark', s.cx, s.cy, { count: 6, color: PAL[14] });
          yield 8;
        }
        break;
      }
      case 'vision':
        this.apply(ev);
        if (f) { fx.text(`비전 ×${ev.stacks}`, 96, 70, { font: 'md', color: C.violet_4 }); this.sfx('sfx_status_buff'); yield 6; }
        break;
      case 'fizzle':
        this.apply(ev);
        if (f && ev.reason === 'tableFull') fx.text('테이블이 가득 찼어요', TABLE_CENTER.x, 140, { font: 'sm', color: C.orange_3, ticks: 40 });
        break;
      case 'mojo': case 'calls': case 'foresight': case 'luck': case 'trip': this.applyTail(ev); if (f) yield 3; break;
      case 'damage': yield* this.doDamage(ev); break;
      case 'block': {
        this.apply(ev);
        if (f && ev.delta > 0) {
          const c = E.stage.center(ev.target);
          fx.play('fx_guard', c.x, c.y, { scale: 2 });
          fx.popup(`+${ev.delta}`, c.x, E.stage.head(ev.target).y - (ev.target === 'player' ? 16 : 4), { kind: 'block' });
          this.sfx('sfx_block');
          if (ev.target !== 'player') { const u = E.stage.unit(ev.target); if (u) u.actor.guard({}); }
          yield this.wt(6);
        }
        break;
      }
      case 'blockReset': this.apply(ev); break;
      case 'heal': {
        this.apply(ev);
        if (f) {
          const c = E.stage.center(ev.target);
          fx.play('fx_heal', c.x, c.y, { scale: 2 });
          fx.popup(`+${ev.amount}`, c.x, E.stage.head(ev.target).y - (ev.target === 'player' ? 16 : 4), { kind: 'heal' });
          this.sfx('sfx_heal');
          yield this.wt(6);
        }
        break;
      }
      case 'maxHp':
        this.apply(ev);
        if (f) fx.text(`최대 체력 ${ev.delta > 0 ? '+' : '−'}${Math.abs(ev.delta)}`, E.stage.center(ev.target).x, E.stage.head(ev.target).y - 14, { font: 'md', color: ev.delta > 0 ? C.lime_3 : C.magenta_3 });
        break;
      case 'status': yield* this.doStatus(ev); break;
      case 'statusBlocked':
        this.apply(ev);
        if (f) { fx.text(ev.reason === 'vibeShield' ? '방벽!' : '면역!', E.stage.center(ev.target).x, E.stage.head(ev.target).y - 8, { font: 'md', color: C.cyan_4 }); this.sfx('sfx_block'); yield 4; }
        break;
      case 'coinMoved': yield* this.doMoved(ev); break;
      case 'coinAdded': {
        this.apply(ev);
        if (ev.to === 'hand') {
          const c = E.disp.hand[E.disp.hand.length - 1];
          if (c) E.ht.spawnAt(c.inst, DRAW_POS.x + 12, DRAW_POS.y);
        }
        if (f) { this.sfx('sfx_draw'); E.pulse.pile = 10; fx.text('코인 추가!', ev.to === 'hand' ? 320 : 60, 280, { font: 'sm', color: C.lime_3 }); yield 4; }
        break;
      }
      case 'choiceRequest':
        this.apply(ev);
        E.onPending();
        if (f) this.sfx('sfx_ui_hover');
        break;
      case 'choiceMade': this.apply(ev); break;
      case 'choiceSkipped': this.apply(ev); if (f) fx.text('건너뜀', 320, 250, { font: 'sm', color: C.mauve_2 }); break;
      case 'trigger':
        this.apply(ev);
        if (f && ev.source === 'relic') { E.pulse.relic[ev.id] = 24; }
        break;
      case 'itemUsed':
        if (f) { E.pulse.item[ev.slot] = 16; this.sfx('sfx_item_use'); fx.burst('star', 508 + ev.slot * 30, 22, { count: 6 }); }
        this.apply(ev);
        break;
      case 'itemGained': this.apply(ev); if (f) { E.pulse.item[ev.slot] = 20; this.sfx('sfx_relic_get'); } break;
      case 'itemLost': this.apply(ev); break;
      case 'relicUsed': if (f) { E.pulse.relic[ev.id] = 24; this.sfx('sfx_item_use'); } break;
      case 'relicSealed': {
        this.apply(ev);
        if (f) {
          fx.text('유물 봉인!', 320, 100, { font: 'lg', color: C.magenta_3, ticks: 60 });
          fx.glitch(6);
          this.sfx('sfx_boss_phase');
          yield 20;
        }
        break;
      }
      case 'rewind':
        E.reconcile(job);
        if (f) { fx.text('되감기!', 320, 110, { font: 'lg', color: C.violet_4 }); this.sfx('sfx_flip'); yield 14; }
        break;
      case 'intent': {
        if (ev.reason === 'next') yield* this.endAct(); // 행동 한 건의 마지막: 복귀 + 여운
        this.apply(ev);
        const u = E.stage.unit(ev.instId);
        if (u) u.intentPop = 0;
        if (f && ev.reason === 'react') { const a = u && u.actor; if (a) a.emote('alert'); }
        break;
      }
      case 'enemyMove': yield* this.doEnemyMove(ev); break;
      case 'stunned': {
        this.apply(ev);
        if (f) {
          const u = E.stage.unit(ev.instId);
          if (u) u.actor.emote('sleep');
          fx.text('기절!', E.stage.center(ev.instId).x, E.stage.head(ev.instId).y - 10, { font: 'md', color: C.violet_4 });
          this.sfx('sfx_status_debuff');
          yield this.wt(40); // FX7: 기절한 적의 턴은 건너뛰는 게 아니라 한 박자 보여 준다
        }
        break;
      }
      case 'phase': yield* this.doPhase(ev); break;
      case 'summon': {
        this.apply(ev);
        const e = E.disp.enemies.find((x) => x.instId === ev.instId);
        if (e) { E.stage.addUnit(e, { appear: f }); E.stage.relayout(E.disp, !f); }
        if (f) { this.sfx('sfx_summon'); yield 20; }
        break;
      }
      case 'summonFailed': this.apply(ev); if (f) fx.text('자리가 없어요', 500, 120, { font: 'sm', color: C.mauve_2 }); break;
      case 'death': yield* this.doDeath(ev); break;
      case 'gold':
        this.apply(ev);
        if (f && ev.delta) { fx.popup(`${ev.delta > 0 ? '+' : ''}${ev.delta}`, 30, 40, { kind: 'dmg', rise: 10 }); this.sfx('sfx_gold'); }
        break;
      case 'victory':
        yield* this.endAct();
        this.apply(ev);
        if (f) {
          E.overlay.bigText('승리!', 320, 104, { scale: 3, color: C.yellow_3, chroma: 0, ticks: 80 });
          E.ctx.audio.playBgm('bgm_victory', { fade: 0.4 });
          yield 70;
        }
        break;
      case 'defeat':
        yield* this.endAct();
        this.apply(ev);
        if (f) {
          E.stage.player.die({});
          E.overlay.bigText('패배…', 320, 104, { scale: 3, color: C.magenta_3, chroma: 0, ticks: 90 });
          E.ctx.audio.playBgm('bgm_defeat', { fade: 0.4 });
          yield 80;
        }
        break;
      default:
        this.apply(ev);
    }
  }

  *doFlip(ev) {
    const E = this.E;
    const e = E.disp.table.find((x) => x.inst === ev.inst);
    if (!e || this.fast) { this.apply(ev); return; }
    const key = `${ev.from}${ev.to}`;
    e.anim = { frames: FLIP_FRAMES[key] || FLIP_FRAMES.HT, t: 0 };
    this.sfx('sfx_flip');
    yield 7;
    this.apply(ev);
    e.anim = null;
    E.ctx.fx.play('fx_ring', tableSlot(E.disp.table.indexOf(e)).cx, tableSlot(E.disp.table.indexOf(e)).cy, { recolor: ev.to === 'H' ? 'orange' : 'cyan', static: E.reduce() });
    yield 4;
  }

  *doRetoss(ev) {
    const E = this.E;
    const e = E.disp.table.find((x) => x.inst === ev.inst);
    if (!e || this.fast) { this.apply(ev); return; }
    e.anim = { hop: 10, frames: Array.from({ length: 12 }, (_, k) => (k * 2 + (REST_FRAME[ev.from] || 0)) % 12), t: 0, end: REST_FRAME[ev.face] };
    this.sfx('sfx_retoss');
    yield 12;
    this.apply(ev);
    e.anim = null;
    const idx = E.disp.table.indexOf(e);
    E.ctx.fx.play('fx_ring', tableSlot(idx).cx, tableSlot(idx).cy, { recolor: ev.face === 'H' ? 'orange' : ev.face === 'T' ? 'cyan' : 'yellow', static: E.reduce() });
    if (ev.face === 'E') this.edgeFx(tableSlot(idx));
    yield 4;
  }

  edgeFx(s) {
    const E = this.E;
    E.ctx.fx.play('fx_burst_kaleido', s.cx, s.cy, {});
    E.ctx.fx.glitch(8);
    E.ctx.fx.vignette('rainbow', 10);
    E.overlay.bigText('EDGE!', s.cx, s.cy - 40, { scale: 2, color: C.white, chroma: 2 });
    this.sfx('sfx_edge');
  }

  *doDamage(ev) {
    const byEnemy = this.damageFx(ev);
    if (this.fast) return;
    if (byEnemy) yield this.wt(ev.hits > 1 && ev.hit < ev.hits ? ENEMY.hitMulti : ENEMY.hit); // 명중 0.3s(다단 히트는 타마다 짧게, 마지막 타만 길게)
    else yield this.wt(ev.hits > 1 ? 4 : 7);
  }

  /** FX65 확장점: 적 피격 기본 연출(임팩트 시트·타격음·점 파티클·흔들림)을 코인별 연출이 대신하면 true. v1 은 항상 false. */
  hitFxEnemy() { return false; }

  /** FX65 확장점: 히트스톱 틱(기본: 큰 타격 3 · 그 밖 2). */
  hitStopOf(ev, heavy) { return heavy ? 3 : 2; }

  /** 피해 한 건의 반영 + 연출 시작(대기 없음). FX63: 전체 피해 묶음이 여러 건을 같은 틱에 부르려고 doDamage 에서 뗐다. 적 명중이면 true. */
  damageFx(ev) {
    const E = this.E;
    this.apply(ev);
    if (this.fast) return false;
    const fx = E.ctx.fx;
    const isPlayer = ev.target === 'player';
    const byEnemy = isPlayer && !!this.act && ev.source === this.act.instId; // 적 행동의 명중: 숫자를 더 오래 보여 준다
    const hold = byEnemy ? ENEMY.popupMin : 0;
    const c = E.stage.center(ev.target);
    // 플레이어는 체력바가 머리 위라 그 위에서, 적은 체력바·의도 아이콘을 피해 몸통 위쪽에서 숫자가 뜬다
    const hy = isPlayer ? E.stage.head(ev.target).y - 12 : c.y - 8;
    if (ev.hpLoss > 0) {
      // 숫자 위계: 잔타격(<5, 1배) < 보통(5+, 2배) < 큰 타격(15+, 3배·오래 머묾)
      fx.popup(`${ev.hpLoss}`, c.x, hy - 6, { kind: 'dmg', scale: ev.hpLoss >= 15 ? 3 : ev.hpLoss >= 5 ? 2 : 1, ticks: Math.max(ev.hpLoss >= 15 ? 46 : 31, hold), rise: ev.hpLoss >= 15 ? 22 : 14 });
      if (ev.blocked > 0) fx.popup(`-${ev.blocked}`, c.x + 18, hy + 8, { kind: 'block', delay: 3, ticks: Math.max(31, hold) });
    } else if (ev.blocked > 0) {
      fx.popup(`-${ev.blocked}`, c.x, hy - 6, { kind: 'block', ticks: Math.max(31, hold) });
      fx.text('막음', c.x, hy - 22, { font: 'sm', color: C.cyan_4, ticks: Math.max(28, hold) });
    } else fx.text('0', c.x, hy - 6, { font: 'md', color: C.mauve_2, ticks: Math.max(24, hold) });
    const heavy = ev.hpLoss >= 15 || ev.amount >= 20;
    if (ev.hpLoss > 0 && E.hitStop) { const hs = this.hitStopOf(ev, heavy); if (hs > 0) E.hitStop(hs); }
    if (isPlayer) {
      if (ev.hpLoss > 0 || ev.blocked > 0) E.stage.player.hit({ dir: -1 });
      fx.play('fx_impact', c.x, c.y, {});
      if (byEnemy) this.efx.impactRing(c.x, c.y, heavy);
      this.sfx(ev.hpLoss > 0 ? 'sfx_player_hurt' : 'sfx_block');
      // UIQ3: 일반 적 공격(T1)은 화면 흔들림·비네트 없이 피격 스프라이트 흔들림만 — 정예(T2) ≤ 2px, 보스·큰 타격(T3) ≤ 4px
      if (ev.hpLoss > 0) { if (this.tierGE(2)) fx.shake(heavy && this.tierGE(3) ? 4 : 2, heavy && this.tierGE(3) ? 10 : 6); E.pulse.hp = 14; }
      if ((ev.kind === 'bust' || heavy) && this.tierGE(2)) fx.vignette(C.magenta_1, 10);
    } else {
      const u = E.stage.unit(ev.target);
      if (!this.hitFxEnemy(ev, c, u, heavy)) { // FX65: 코인별 타격 연출이 맡으면 아래 기본 연출은 건너뛴다
        if (u && (ev.hpLoss > 0 || ev.blocked > 0)) { u.actor.hit({ dir: 1 }); u.sats.forEach((s) => s.hit({ dir: 1 })); }
        fx.play('fx_impact', c.x + (u ? -6 : 0), c.y, { scale: heavy ? 1 : 1 });
        this.sfx(ev.hpLoss > 0 ? (heavy ? 'sfx_hit_heavy' : 'sfx_hit_light') : 'sfx_block');
        if (this.tierGE(2)) { // UIQ3: T1 정산의 적 피격은 스프라이트 반응만
          if (heavy) fx.shake(this.tierGE(3) ? 3 : 2, 8);
          else if (ev.hpLoss >= 8) fx.shake(2, 6);
        }
        fx.burst('dot', c.x, c.y, { count: heavy ? 8 : 4 });
      }
    }
    return byEnemy;
  }

  *doStatus(ev) {
    const E = this.E;
    this.apply(ev);
    if (this.fast || ev.delta === 0) return;
    const info = STATUS_INFO[ev.status];
    const fx = E.ctx.fx;
    const p = ev.target === 'player';
    const hy = E.stage.head(ev.target).y;
    const cx = E.stage.center(ev.target).x;
    if (ev.delta > 0) {
      const buff = info ? info.kind === 'buff' : false;
      fx.text(`${info ? info.name : ev.status} +${ev.delta}`, cx, hy - 12, { font: 'md', color: buff ? C.lime_3 : C.magenta_3, ticks: 50, rise: 10 });
      this.sfx(buff ? 'sfx_status_buff' : 'sfx_status_debuff');
      if (p && VIBE_KEYS.includes(ev.status)) {
        // 확률 간섭이 눈에 보이게: 글리치 파편 + 행운 위젯 흔들림 + 사운드
        this.sfx('sfx_vibe');
        fx.play('fx_glitch_shards', cx, E.stage.center('player').y, { scale: 2 });
        E.pulse.luck = 24;
        E.pulse.vibe = 40;
        fx.burst('dust', 26, 44, { count: 6, color: PAL[9] });
      } else fx.burst(buff ? 'star' : 'dust', cx, hy, { count: 4, color: buff ? PAL[17] : PAL[9] });
      yield 8;
    } else if (ev.value === 0 && info && info.kind === 'debuff' && ev.target === 'player' && ev.status !== 'hex') {
      fx.text(`${info.name} 해제`, cx, hy - 12, { font: 'sm', color: C.cyan_4 });
    }
  }

  *doMoved(ev) {
    const E = this.E;
    const before = { hand: E.disp.hand.findIndex((c) => c.inst === ev.inst), table: E.disp.table.findIndex((c) => c.inst === ev.inst) };
    let from = null;
    let view = null;
    let frame = 0;
    if (ev.from === 'hand' && before.hand >= 0) { const c = E.disp.hand[before.hand]; from = E.ht.handCenter(c.inst, before.hand, E.disp.hand.length); view = E.viewOf(c); }
    else if (ev.from === 'table' && before.table >= 0) { const c = E.disp.table[before.table]; const s = tableSlot(before.table); from = { x: s.cx, y: s.cy }; view = E.viewOf(c); frame = REST_FRAME[c.face]; if (c.hidden) view = null; }
    this.apply(ev);
    if (this.fast || !view || !from) return;
    const to = ev.to === 'vanish' ? VANISH_POS : ev.to === 'draw' ? DRAW_POS : DISCARD_POS;
    if (ev.reason === 'bust') return; // 용해 연출이 대신한다
    if (ev.reason === 'vanish' && ev.from === 'table') {
      E.ctx.fx.burst('spark', from.x, from.y, { count: 8, color: PAL[21] });
      this.sfx('sfx_remove');
    }
    this.flyTo(view, from, to, { ticks: 14, frame: ev.from === 'hand' ? 0 : frame, delay: ev.reason === 'endTurn' ? Math.max(0, before.hand) * 2 : 0 });
    E.pulse.pile = 12;
  }

  /** 적 행동 한 건의 앞부분: 예고(하이라이트·이름 라벨) → 모션(돌진·투사체·웅크림·도약). 모션이 끝나면 이어지는 효과 이벤트가 명중을 만든다. 끝맺음은 endAct. */
  *doEnemyMove(ev) {
    const E = this.E;
    this.apply(ev);
    if (this.fast) return;
    const u = E.stage.unit(ev.instId);
    const en = E.disp.enemies.find((x) => x.instId === ev.instId);
    const def = en && E.content.getEnemy(en.id);
    if (!u || !def) return;
    yield* this.endAct();
    const mv = def.moves[ev.move];
    const kind = classifyMove(mv);
    const vibe = isVibeMove(mv);
    const boss = u.def.size === 'boss';
    this.act = { instId: ev.instId, kind };
    this.efx.begin({ instId: ev.instId, name: ev.name, kind, boss, vibe, speed: this.speed() });
    const plan = this.efx.cur.plan;
    this.sfx('sfx_ui_hover');
    if (vibe && u.actor) u.actor.emote('angry');
    this.after(plan.tele + plan.wind, () => {
      if (kind === 'attack') this.sfx('sfx_coin_whoosh', { semitones: boss ? -9 : -6 });
      else if (kind === 'ranged') this.sfx('sfx_coin_whoosh', { semitones: 0 });
      else if (kind === 'defend') this.sfx('sfx_block');
      else if (kind === 'buff') this.sfx('sfx_status_buff');
      else if (kind === 'debuff') {
        this.sfx(vibe ? 'sfx_vibe' : 'sfx_status_debuff');
        if (vibe) { E.pulse.vibe = 40; E.ctx.fx.text('확률 간섭!', 62, 34, { font: 'md', color: C.magenta_3, ticks: 60, rise: 6 }); }
      }
    });
    yield () => this.efx.atImpact;
  }

  /** 적 행동의 끝: 복귀 모션 + 여운(0.25s). 행동이 없으면 아무것도 하지 않는다. */
  *endAct() {
    if (!this.act) return;
    this.act = null;
    if (this.fast) { this.efx.finish(); return; }
    this.efx.release();
    yield this.wt(ENEMY.recover);
    this.efx.finish();
  }

  *doPhase(ev) {
    const E = this.E;
    this.apply(ev);
    if (this.fast) return;
    const u = E.stage.unit(ev.instId);
    const fx = E.ctx.fx;
    const c = E.stage.center(ev.instId);
    this.sfx('sfx_boss_phase');
    fx.play('fx_burst_kaleido', c.x, c.y, { scale: 2 });
    fx.glitch(8);
    fx.shake(3, 10);
    fx.vignette('rainbow', 12);
    if (u) { u.phaseFlash = 20; u.actor.emote('angry'); u.sats.forEach((s) => s.guard({})); }
    E.overlay.bigText(`${ev.phase + 1}단계!`, c.x, 108, { scale: 2, color: C.magenta_3, chroma: 2, ticks: 60 });
    E.overlay.bgBoost(E.tick() + 90);
    if (ev.phase >= 1) E.ctx.audio.setBgmStage(Math.min(3, ev.phase + 1));
    const bl = u && this.bossSay(u.def.id, `phase${ev.phase + 1}`, 110);
    yield bl ? 96 : 36;
  }

  /** 보스 대사 컷인(DY-05): data/bosses.json lines[kind] 를 초상화와 함께 보여 준다. 대사가 없으면 false. */
  bossSay(enemyId, kind, ticks = 110) {
    const E = this.E;
    const bosses = E.ctx.raw && E.ctx.raw.bosses && E.ctx.raw.bosses.bosses;
    const bl = bossLine(bosses, enemyId, kind);
    if (!bl) return false;
    E.overlay.say({ name: bl.name, portrait: bl.portrait, text: bl.text }, ticks);
    return true;
  }

  *doDeath(ev) {
    const E = this.E;
    const u = E.stage.unit(ev.target);
    if (this.act && this.act.instId === ev.target) { this.efx.finish(); this.act = null; }
    this.apply(ev);
    if (!u) return;
    if (this.fast) { u.dying = true; u.gone = true; u.actor.dead = true; E.stage.relayout(E.disp, true); return; }
    u.dying = true;
    const boss = u.def.size === 'boss';
    const c = E.stage.center(ev.target);
    this.sfx('sfx_enemy_die');
    u.sats.forEach((s) => s.die({}));
    u.actor.die({
      onBurst: boss ? () => E.ctx.fx.play('fx_burst_kaleido', c.x, c.y, { scale: 2 }) : undefined,
      onDone: () => { u.gone = true; E.stage.relayout(E.disp); },
    });
    E.stage.relayout(E.disp);
    if (boss) { E.ctx.fx.shake(4, 12); if (!this.tiered) E.ctx.fx.glitch(6); } // UIQ3: 보스 처치는 흔들림 또는 글리치 중 하나만
    const last = !E.disp.enemies.some((e) => e.alive);
    if (boss && this.tiered) { E.overlay.clearBig && E.overlay.clearBig(); yield this.wt(34); } // UIQ3: 사망 연출(흩어짐)이 먼저 보이고 대사는 그 뒤에
    const said = boss && this.bossSay(u.def.id, last ? 'death' : 'ally', 110);
    yield said ? 100 : boss ? (this.tiered ? 8 : 40) : 26;
  }
}
