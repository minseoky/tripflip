// 연출 감독 v2: v1 Director(제너레이터 시퀀서·적 턴 연출 FX7)를 그대로 상속하고, v2 이벤트(열기·잭팟·터짐 판정·정산 결과)만 덮어쓴다.
//  토스: 착지 → 열기 반영·원인 문구 → (즉시 효과) → 터짐 판정 `안전!`(시안)/`터짐!`(마젠타) → 터짐이면 판이 녹아내림
//  정산: 배수 → 코인이 차례로 날아감 → 결과 3감정(대박·보통·쪽박)에 따라 배너·SFX·카메라
import { Director } from '../director.js';
import { bossLine, bossesOf } from '../../story.js';
import { applyEvent, KNOWN_EVENTS_V2, STATUS_INFO_V2, tossTailLength, splitCashout, segmentTarget, multText } from './model.js';
import { classifyCashout, cashoutFacts, outcomeLine, OUTCOME } from './fx.js';
import { tossTier, cashoutTier, phaseTier, enemyActTier, streakShowsText, safeBanner, skipsMotion } from './emphasis.js';
import { cashoutTimeline, REST_FRAME } from '../../tosscinema.js';
import { tableSlot } from '../geom.js';
import { C, PAL } from '../../text.js';
import { gaugeRowY, stageText } from './hud.js';
import { bustStage } from './model.js';
import { CHIP_STYLE } from '../../gfx/cursechip.js';

const TABLE_CENTER = { x: 256, y: 188 };
const DISCARD_POS = { x: 618, y: 348 };
const outcomeColor = (name) => (name === 'magenta' ? C.magenta_3 : C.cyan_4);

export class DirectorV2 extends Director {
  /** FX25 반복 압축: this.mul(0~1) 이 작을수록 모든 wt() 대기·적 모션이 빨라진다. 즉시(speed 3)는 설정 쪽에서 반영된다. */
  speed() { const b = super.speed(); return (b >= 3 && (this.tier || 0) >= 3 ? 1 : b) / (this.mul || 1); } // 즉시(3×)도 특별한 사건(tier ≥ 3)은 보통 속도
  fail(e) { this.mul = 1; this.tier = 0; super.fail(e); }
  skipAll() { super.skipAll(); this.mul = 1; this.tier = 0; }
  kindOf(instId) { const e = this.E.disp.enemies.find((x) => x.instId === instId); return e ? e.kind || 'normal' : 'normal'; }
  hpPct() { const p = this.E.disp.player; return (p.hp / Math.max(1, p.maxHp)) * 100; }
  cfg() { return this.E.cfg; }

  apply(ev) {
    const E = this.E;
    applyEvent(E.disp, ev, {
      coin: (inst) => (this.job && this.job.coinIdx.get(inst)) || null,
      content: E.content,
      warn: (m) => { if (!this.warned.has(ev.t)) { this.warned.add(ev.t); console.warn(`[battle v2] ${m}`); } },
    });
  }

  /** 보스 대사 컷인: v2 데이터(data/v2/bosses.json)의 lines 를 읽는다(TXT1c 결정 ④ — v1 파일은 하우스 잭팟 대사 등이 v1 용어였다). */
  bossSay(enemyId, kind, ticks = 110) {
    const bl = bossLine(bossesOf(this.E.ctx), enemyId, kind);
    if (!bl) return false;
    this.E.overlay.say({ name: bl.name, portrait: bl.portrait, text: bl.text }, ticks);
    return true;
  }

  // ── 던지기 큐: 잭팟 문구·가장자리 맥동 ──
  cue(fl, cue) {
    const E = this.E;
    if (cue.kind === 'text' && cue.id === 'edge') {
      E.overlay.bigText('잭팟!', Math.max(60, fl.to.x + 24), Math.max(52, fl.to.y - 58), { scale: 2, color: C.white, chroma: 2, ticks: 52 });
      return;
    }
    if (cue.kind === 'text' && cue.id === 'safe') return; // TXT1c: 안전 배너·효과음은 doBustCheck 가 단계(tier)·확률 조건으로 그린다 — 타임라인 큐가 또 그리면 이중 렌더
    if (cue.kind === 'sfx' && cue.id === 'sfx_safe') return;
    if (cue.kind === 'ui' && cue.id === 'edgePulse') { E.setSuspense(E.tick() + cue.ticks); return; }
    if (cue.kind === 'ui' && cue.id === 'tripGauge') { E.pulse.gauge = 10; return; }
    super.cue(fl, cue);
  }

  // ── 저주(D3): 시점별 변형 ──
  /** 자동 토스 도입: 보라 "저주!"(첫 토스 뒤) · 정산 끝=하단 줄무늬 · 터질 때=붉은 보라. 시점 이름은 작은 글씨로 덧붙인다. */
  *curseIntro(ev) {
    const t = ev.timing;
    if (!t || t === 'firstToss') { yield* super.curseIntro(ev); return; }
    const E = this.E;
    const dv = this.deferred && this.deferred.get(ev.inst);
    if (dv) { this.deferred.delete(ev.inst); this.apply(dv); }
    if (this.fast) return;
    const st = CHIP_STYLE[t];
    const red = E.reduce();
    if (t === 'cashoutEnd') E.overlay.stripe(PAL[st.color], 44);
    if (t === 'onBust' && !red) yield 28; // 터짐! 글자가 사라진 뒤에 이어서
    E.overlay.bigText('저주!', TABLE_CENTER.x, 84, { scale: 2, color: t === 'onBust' ? PAL[23] : PAL[10], chroma: red ? 0 : 2, ticks: 36 });
    E.ctx.fx.text(st.label, TABLE_CENTER.x, 66, { font: 'sm', color: PAL[st.fg === 0 ? 21 : 31], ticks: 40, rise: 0 });
    this.sfx('sfx_status_debuff');
    yield 14;
  }

  /** 고정형·손에 남은 저주: 손에서 코인이 중앙으로 떠 "저주!" 배너 후 효과 숫자가 이어진다(손에 남으면: 손패 위에서 가라앉는다). */
  *doMoved(ev) {
    if (ev.reason !== 'curseFixed' || ev.from !== 'hand') { yield* super.doMoved(ev); return; }
    const E = this.E;
    const fired = this.job && this.job.events.find((e) => e.t === 'curseFired' && e.inst === ev.inst);
    const timing = fired ? fired.timing : 'firstToss';
    const idx = E.disp.hand.findIndex((c) => c.inst === ev.inst);
    let from = null;
    let view = null;
    if (idx >= 0) { const c = E.disp.hand[idx]; from = E.ht.handCenter(c.inst, idx, E.disp.hand.length); view = E.viewOf(c); }
    this.apply(ev);
    if (this.fast || !view || !from) return;
    const st = CHIP_STYLE[timing] || CHIP_STYLE.firstToss;
    const fx = E.ctx.fx;
    const red = E.reduce();
    if (timing === 'endTurnHeld') {
      fx.text('손에 남은 저주', from.x, from.y - 30, { font: 'sm', color: PAL[21], ticks: 44, rise: 0 });
      this.flyTo(view, from, { x: from.x, y: from.y + (red ? 0 : 26) }, { ticks: red ? 6 : 22, frame: 0 });
      this.sfx('sfx_status_debuff');
      yield red ? 6 : 16;
      return;
    }
    if (timing === 'cashoutEnd') E.overlay.stripe(PAL[st.color], 44);
    this.flyTo(view, from, { x: TABLE_CENTER.x, y: 124 }, { ticks: red ? 4 : 14, frame: 0 });
    yield red ? 4 : 14;
    E.overlay.bigText('저주!', TABLE_CENTER.x, 84, { scale: 2, color: timing === 'onBust' ? PAL[23] : PAL[10], chroma: red ? 0 : 2, ticks: 36 });
    fx.text(st.label, TABLE_CENTER.x, 66, { font: 'sm', color: PAL[st.fg === 0 ? 21 : 31], ticks: 40, rise: 0 });
    this.sfx('sfx_status_debuff');
    yield 10;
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
    if (fl && !this.fast) yield () => fl.t >= fl.land;
    this.apply(ev);
    const entry = E.disp.table.find((x) => x.inst === ev.inst);
    if (entry) {
      entry.labelShow = false;
      Object.assign(entry, this.marks.get(ev.inst) || {});
      this.marks.delete(ev.inst);
    }
    if (fl) fl.applied = true;
    for (const t of tailEvs) {
      if (t.t === 'heat') yield* this.doHeat(t, job);
      else if (t.t === 'streak') { this.apply(t); if (!this.fast) this.streakFx(t); } else this.apply(t);
    }
    if (ev.auto) yield* this.curseLand(ev);
    if (fl && !this.fast) yield () => fl.t >= fl.land + fl.w(6);
    return i + 1 + tail;
  }

  /** 열기 변화: 게이지 칸이 켜지고(또는 꺼지고) 원인 문구가 게이지 옆에 잠깐 뜬다. */
  *doHeat(ev, job) {
    const E = this.E;
    this.apply(ev);
    if (this.fast || !ev.delta) return;
    E.pulse.gauge = 10;
    this.sfx(ev.delta > 0 ? 'sfx_trip_up' : 'sfx_trip_down');
    const cause = job && job.causes && job.causes.get(ev);
    const st = bustStage(E.heatBust(ev.value));
    const y = gaugeRowY(Math.max(0, Math.min(10, ev.value))) - 5;
    const delta = `${ev.delta > 0 ? '+' : '−'}${Math.abs(ev.delta)}`;
    E.ctx.fx.text(`${delta} 🔥${Math.max(0, Math.min(10, ev.value))}`, 70, y, { font: 'md', color: ev.delta > 0 ? stageText(st) : C.cyan_4, ticks: 40, rise: E.reduce() ? 0 : 6 });
    if (cause && cause.label && cause.kind !== 'bust' && !(E.p2Block && E.p2Block())) { // FX26: 튜토리얼·해설 카드가 떠 있으면 말풍선은 만들지 않는다(P2 는 한 번에 1개)
      E.ctx.fx.text(cause.label, 150, y + 12, { font: 'sm', color: C.mauve_2, ticks: 64, rise: 0 });
      if (E.noteCause) E.noteCause({ x: 150, y: y + 11, w: Math.min(120, cause.label.length * 6 + 4), h: 10 }, 64);
    }
    if (cause && cause.ref && cause.kind === 'relic') E.pulse.relic[cause.ref] = 40;
    yield 3;
  }

  streakFx(t) {
    const E = this.E;
    const idx = E.disp.table.findIndex((x) => x.inst === t.inst);
    const e = E.disp.table[idx];
    if (!e) return;
    e.pulse = 8;
    if (idx > 0) E.disp.table[idx - 1].pulse = 8;
    const s = tableSlot(idx);
    E.ctx.fx.play('fx_spark', s.cx - 16, s.cy, { scale: 1 });
    if (streakShowsText(t.streakAt, this.cfg())) E.ctx.fx.text(`연속 ×${t.streakAt}`, TABLE_CENTER.x, 136, { font: 'md', color: [null, null, C.cyan_4, C.lime_4, C.yellow_4, C.magenta_4, C.white, C.white][Math.min(7, t.streakAt)], ticks: 40, rise: 8 });
    this.sfx('sfx_resonance', { semitones: 2 * (t.streakAt - 2) });
  }

  // ── 정산 ──
  *doCashout(job, i) {
    const E = this.E;
    const events = job.events;
    const cs = events[i];
    const sp = splitCashout(events, i);
    const slice = events.slice(i, sp.end);
    const kindOf = (id) => this.kindOf(id);
    const cls = classifyCashout(slice, kindOf, this.cfg());
    const style = OUTCOME[cls];
    // FX25: 정산 강약 — 반복되는 평범한 정산은 압축, 대박·처치·고열기는 100%
    const tier = cashoutTier({ ...cashoutFacts(slice, kindOf), hpPct: this.hpPct() }, this.cfg());
    this.mul = skipsMotion(tier, super.speed()) ? 0.3 : E.tempo.note('cashout', tier);
    this.tier = tier;
    const slots = E.disp.table.map((e, k) => ({ inst: e.inst, slot: tableSlot(k), e }));
    const tl = cashoutTimeline({ coins: sp.segments.length, mult: cs.mult / 10 });
    this.apply(cs);
    this.sfx(style.sfx);
    E.pulse.cashout = 12;
    const st = bustStage(E.heatBust(cs.heat));
    if (!this.fast) {
      E.ctx.fx.text(multText(cs.mult), TABLE_CENTER.x, 140, { font: 'lg', color: stageText(st), ticks: 40, rise: 12 });
      if (cs.mult >= 160) { this.sfx('sfx_mult_up'); E.pulse.mult = 12; }
    }
    const ending = [];
    for (const e of sp.pre) { if (e.t === 'victory' || e.t === 'defeat') ending.push(e); else yield* this.doEvent(e, job); }
    if (tl.multTicks && !this.fast) yield this.wt(tl.multTicks);
    for (let k = 0; k < sp.segments.length; k++) {
      const seg = sp.segments[k];
      const sl = slots.find((s) => s.inst === seg.payout.inst);
      this.apply(seg.payout);
      const tgt = segmentTarget(seg);
      if (sl) {
        sl.e.hidden = true;
        const to = tgt ? E.stage.center(tgt) : DISCARD_POS;
        this.fly({ view: E.viewOf(sl.e), frame: REST_FRAME[sl.e.face === 'J' ? 'E' : sl.e.face], from: { x: sl.slot.cx, y: sl.slot.cy }, to, ticks: this.wt(9), arc: tgt ? 18 : 30, trail: true });
      }
      if (!this.fast) yield this.wt(9);
      for (const e of seg.effects) { if (e.t === 'victory' || e.t === 'defeat') ending.push(e); else yield* this.doEvent(e, job); }
      if (!this.fast && k < sp.segments.length - 1) yield this.wt(3);
    }
    for (const e of sp.post) yield* this.doEvent(e, job);
    if (!this.fast && sp.segments.length) yield* this.outcomeBanner(cls, events.slice(i, sp.end));
    for (const e of ending) yield* this.doEvent(e, job); // 승패 연출은 결과 배너 다음에
    this.mul = 1;
    this.tier = 0;
    return sp.end;
  }

  /** 결과 3감정 배너(대박·보통): 카메라·흔들림·색을 가른다. 쪽박(터짐)은 doBust 가 한다. */
  *outcomeBanner(cls, evs) {
    const E = this.E;
    const style = OUTCOME[cls];
    const line = outcomeLine(evs);
    if (cls === 'big') {
      E.overlay.bigText(style.banner, TABLE_CENTER.x, 66, { scale: style.bannerScale, color: C.magenta_3, chroma: 2, ticks: 56 });
      E.ctx.fx.play('fx_burst_kaleido', TABLE_CENTER.x, TABLE_CENTER.y, { scale: 2 });
      E.camera.kick({ zoom: style.zoom, total: 40, fx: TABLE_CENTER.x, fy: TABLE_CENTER.y });
      E.ctx.fx.shake(style.shake[0], style.shake[1]);
      if (line) E.ctx.fx.text(line, TABLE_CENTER.x, 132, { font: 'md', color: C.yellow_4, ticks: 60 });
      yield 22;
    } else if (line) {
      E.ctx.fx.text(`${style.banner} ${line}`, TABLE_CENTER.x, 124, { font: 'md', color: C.cyan_4, ticks: 50, rise: 6 });
    }
  }

  // ── 개별 이벤트 ──
  *doEvent(ev, job) {
    const E = this.E;
    const fx = E.ctx.fx;
    const f = !this.fast;
    if (!KNOWN_EVENTS_V2.has(ev.t)) {
      if (!this.warned.has(ev.t)) { this.warned.add(ev.t); console.warn(`[battle v2] 알 수 없는 이벤트 무시: ${ev.t}`); }
      return;
    }
    switch (ev.t) {
      case 'turnStart':
        yield* this.endAct();
        this.apply(ev);
        if (ev.side === 'player') {
          this.enemyBanner = false;
          E.onPlayerTurn(ev);
          // 첫 턴은 100%, 이후 턴 도입(배너·뽑기)은 70% → 45%로 줄어든다. 뽑는 코인 연출도 이 배율을 따른다
          this.tier = 0;
          this.mul = ev.turn <= 1 ? 1 : E.tempo.note('turn', 1);
          if (f) { E.overlay.banner(ev.turn <= 1 ? '전투 시작' : '내 턴', C.yellow_3); this.sfx('sfx_turn_start'); if (this.mul >= 0.7) yield this.wt(14); }
        } else if (!this.enemyBanner) {
          this.enemyBanner = true;
          this.mul = E.tempo.note('enemyTurn', 1);
          if (f) { E.overlay.banner('적의 턴', C.magenta_3, 'danger'); this.sfx('sfx_turn_end'); if (this.mul >= 0.7) yield this.wt(16); }
        }
        break;
      case 'heat': yield* this.doHeat(ev, job); break;
      case 'jackpot': this.apply(ev); break;
      case 'bustCheck': yield* this.doBustCheck(ev); break;
      case 'bust': yield* this.doBust(ev); break;
      case 'bustCancelled':
        this.apply(ev);
        E.clearSuspense();
        if (f) { fx.text('터짐 취소!', TABLE_CENTER.x, 120, { font: 'md', color: C.lime_3, ticks: 48 }); this.sfx('sfx_safe'); yield 12; }
        break;
      case 'status': yield* this.doStatusV2(ev); break;
      case 'statusBlocked':
        this.apply(ev);
        if (f) { fx.text(ev.reason === 'jinxShield' ? '방벽!' : '면역!', E.stage.center(ev.target).x, E.stage.head(ev.target).y - 8, { font: 'md', color: C.cyan_4 }); this.sfx('sfx_block'); yield 4; }
        break;
      case 'fizzle':
        this.apply(ev);
        if (f && ev.reason === 'tableFull') fx.text('판이 가득 찼어요', TABLE_CENTER.x, 140, { font: 'sm', color: C.orange_3, ticks: 40 });
        break;
      case 'flip': yield* this.doFlip(ev); break;
      case 'streak': this.apply(ev); if (f) { this.streakFx(ev); yield 8; } break;
      case 'phaseSkip':
        this.apply(ev);
        if (f) { fx.text('전환! 이번 턴은 쉬어요', E.stage.center(ev.instId).x, E.stage.head(ev.instId).y - 14, { font: 'md', color: C.magenta_3, ticks: 54 }); yield 24; }
        break;
      case 'curseFired': break; // 연출은 자동 토스 도입/coinMoved(curseFixed)가 맡는다
      case 'curseCapped':
        if (f) fx.text('저주는 한 턴에 3번까지만 발동해요', TABLE_CENTER.x, 150, { font: 'sm', color: PAL[21], ticks: 60, rise: 0 });
        break;
      default:
        yield* super.doEvent(ev, job);
    }
  }

  /** 적 행동: 반복되는 평범한 행동은 압축(70%→50%), 보스·엘리트·큰 피해·내 체력 위기는 100% 이상. */
  *doEnemyMove(ev) {
    const E = this.E;
    const job = this.job;
    const at = job && job.events ? job.events.indexOf(ev) : -1;
    let hpLoss = 0;
    if (at >= 0) {
      for (let j = at + 1; j < job.events.length; j++) {
        const x = job.events[j];
        if (x.t === 'enemyMove' || x.t === 'turnStart' || x.t === 'turnEnd') break;
        if (x.t === 'damage' && x.target === 'player' && x.source === ev.instId) hpLoss += x.hpLoss || 0;
      }
    }
    const kind = this.kindOf(ev.instId);
    const tier = enemyActTier({ boss: kind === 'boss', elite: kind === 'elite', hpLoss, hpPct: this.hpPct() }, this.cfg());
    this.mul = skipsMotion(tier, super.speed()) ? 0.5 : E.enemyTempo.note('act', tier);
    this.tier = tier;
    yield* super.doEnemyMove(ev);
  }

  /** 보스 단계 전환: 카메라 줌 + 배경 팔레트 이동(ambience 가 phase 를 따라간다). tier 3, 마지막 단계는 4. */
  *doPhase(ev) {
    const E = this.E;
    this.tier = phaseTier({ phase: ev.phase });
    if (!this.fast && !E.reduce()) { const c = E.stage.center(ev.instId); E.camera.kick({ zoom: 1.08, total: 34, fx: c.x, fy: c.y }); }
    yield* super.doPhase(ev);
    this.tier = 0;
  }

  /** 처치: 일반 = 기본, 엘리트 = 줌·흔들림, 보스 = 슬로모션 0.6초 + 화면 번쩍 1회 + 정산 사운드. */
  *doDeath(ev) {
    const E = this.E;
    const kind = ev.target === 'player' ? 'normal' : this.kindOf(ev.target);
    this.tier = kind === 'boss' ? 4 : kind === 'elite' ? 3 : 2;
    if (!this.fast && kind !== 'normal') {
      const c = E.stage.center(ev.target);
      if (kind === 'boss') {
        E.slowmo(36);
        E.overlay.screenFlash(PAL[31], 8);
        this.sfx('sfx_cashout_big');
        E.camera.kick({ zoom: 1.12, total: 48, fx: c.x, fy: c.y });
      } else {
        E.camera.kick({ zoom: 1.06, total: 28, fx: c.x, fy: c.y });
        E.ctx.fx.shake(2, 6);
      }
    }
    yield* super.doDeath(ev);
    this.tier = 0;
  }

  /** 터짐 판정 공개: tier 0~1 은 문구 없이 소리만, 2 는 작은 "안전", 3~4 는 큰 배너 + 화면 효과. 터짐은 항상 tier ≥ 3. 서스펜스 맥동은 여기서 끝난다. */
  *doBustCheck(ev) {
    const E = this.E;
    const fl = E.flights.get(ev.inst);
    this.apply(ev);
    if (this.fast) { E.clearSuspense(); return; }
    const tier = fl && fl.tier != null ? fl.tier : tossTier({ pBust: ev.pBust, bust: ev.bust }, this.cfg());
    if (fl) yield () => fl.t >= fl.land + fl.w(tier <= 1 && !ev.bust ? 4 : 14); // 문구 없는 판정은 착지 직후에 바로 공개
    E.clearSuspense();
    const x = TABLE_CENTER.x;
    const red = E.reduce();
    if (ev.bust) {
      E.overlay.bigText('터짐!', TABLE_CENTER.x, 70, { scale: 3, color: C.magenta_3, chroma: 3, ticks: 60 });
      this.sfx('sfx_bust');
      E.ctx.fx.text(`${ev.pBust}% 확률에 걸렸어요`, TABLE_CENTER.x, 146, { font: 'sm', color: C.violet_4, ticks: 70 });
      yield 6;
      return;
    }
    if (tier <= 0) return; // 무연출: 열기 칸과 게이지만 움직인다
    this.sfx('sfx_safe');
    const sb = safeBanner(ev.pBust, tier, this.cfg());
    if (!sb) { yield 1; return; } // tier 1: 소리만
    E.overlay.bigText('안전', x, sb.scale >= 2 ? 96 : 104, { scale: sb.scale, color: C.cyan_4, chroma: 0, ticks: sb.ticks, outline: PAL[11] });
    if (tier >= 3 && !red) {
      E.ctx.fx.vignette(C.cyan_3, 10);
      E.camera.kick({ zoom: tier >= 4 ? 1.08 : 1.04, total: 24, fx: TABLE_CENTER.x, fy: TABLE_CENTER.y });
      E.ctx.fx.play('fx_burst_kaleido', TABLE_CENTER.x, TABLE_CENTER.y, { scale: tier >= 4 ? 2 : 1 });
    }
    if (tier >= 3) this.sfx('sfx_mult_up');
    yield tier >= 3 ? sb.hold + 8 : sb.hold; // 아슬아슬하게 넘긴 뒤에는 한 박자 쉬어 준다(특별할수록 길게)
  }

  /** 터짐: 판이 녹아내리고(overlay.startMelt) 화면이 흔들린다. 자해 피해는 이어지는 damage 이벤트가 보여 준다. */
  *doBust(ev) {
    const E = this.E;
    const fx = E.ctx.fx;
    const coins = E.disp.table.map((e, k) => ({ slot: tableSlot(k), view: E.viewOf(e), frame: REST_FRAME[e.face === 'J' ? 'E' : e.face] }));
    this.apply(ev);
    E.clearSuspense();
    if (ev.report && E.bustPanelShow) E.bustPanelShow(ev.report); // FX29a: 터짐 결과 패널(fast 여도 데이터는 남긴다)
    if (this.fast) return;
    E.overlay.startMelt(coins, 18);
    fx.play('fx_badtrip', TABLE_CENTER.x, TABLE_CENTER.y, { scale: 2 });
    if (!ev.report) fx.text(`판의 코인 ${ev.lost}장이 사라졌어요${ev.selfDamage > 0 ? ` · 체력 −${ev.selfDamage}` : ''}`, TABLE_CENTER.x, 130, { font: 'md', color: C.yellow_4, ticks: 70 }); // 결과 패널(bustresult.js)이 같은 내용을 한곳에서 보여 준다 (FX29a)
    E.pulse.gauge = 20;
    E.camera.kick({ zoom: OUTCOME.bust.zoom, total: 36, fx: TABLE_CENTER.x, fy: TABLE_CENTER.y });
    fx.shake(OUTCOME.bust.shake[0], OUTCOME.bust.shake[1]);
    yield 22;
  }

  *doStatusV2(ev) {
    const E = this.E;
    this.apply(ev);
    if (this.fast || ev.delta === 0) return;
    const info = STATUS_INFO_V2[ev.status];
    const fx = E.ctx.fx;
    const hy = E.stage.head(ev.target).y;
    const cx = E.stage.center(ev.target).x;
    if (ev.delta > 0) {
      const buff = info ? info.kind === 'buff' : false;
      fx.text(`${info ? info.name : ev.status} +${ev.delta}`, cx, hy - 12, { font: 'md', color: buff ? C.lime_3 : C.magenta_3, ticks: 50, rise: 10 });
      this.sfx(buff ? 'sfx_status_buff' : 'sfx_status_debuff');
      fx.burst(buff ? 'star' : 'dust', cx, hy, { count: 4, color: buff ? PAL[17] : PAL[9] });
      yield this.wt(8);
    } else if (ev.value === 0 && info && info.kind === 'debuff' && ev.target === 'player') {
      fx.text(`${info.name} 해제`, cx, hy - 12, { font: 'sm', color: C.cyan_4 });
    }
  }
}
