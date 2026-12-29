// 연출 감독 v2: v1 Director(제너레이터 시퀀서·적 턴 연출 FX7)를 그대로 상속하고, v2 이벤트(열기·잭팟·터짐 판정·정산 결과)만 덮어쓴다.
//  토스: 착지 → 열기 반영·원인 문구 → (즉시 효과) → 터짐 판정 `안전!`(시안)/`터짐!`(마젠타) → 터짐이면 판이 녹아내림
//  정산: 배수 → 코인이 차례로 날아감 → 결과 3감정(대박·보통·쪽박)에 따라 배너·SFX·카메라
import { Director } from '../director.js';
import { bossLine, bossesOf } from '../../story.js';
import { applyEvent, KNOWN_EVENTS_V2, STATUS_INFO_V2, tossTailLength, splitCashout, segmentTarget, multText } from './model.js';
import { classifyCashout, cashoutFacts, outcomeLine, OUTCOME } from './fx.js';
import { tossTier, cashoutTier, phaseTier, enemyActTier, streakShowsText, safeBanner, skipsMotion, tossFxTier, capFx } from './emphasis.js';
import { cashoutTimeline, REST_FRAME } from '../../tosscinema.js';
import { tableSlot } from '../geom.js';
import { C, PAL } from '../../text.js';
import { HEAT_POP, stageText } from './hud.js';
import { bustStage } from './model.js';
import { CHIP_STYLE } from '../../gfx/cursechip.js';
import { planDamageBeat } from './beat.js';
import { createHitFx, browserCanvasFactory } from './hitfx/index.js';
import { resolveHitFx, hitFxTableOf, levelOf, relicTargetsRandom } from './hitfx/resolve.js';

const TABLE_CENTER = { x: 256, y: 188 };
// UIQ1: 판 위 글자는 열기 띠(y 94~145) 아래, 판 패널 안(y ≥ 146)에 뜬다 — 위 좌표들은 옛 위치 + 28.
const DISCARD_POS = { x: 618, y: 348 };
const outcomeColor = (name) => (name === 'magenta' ? C.magenta_3 : C.cyan_4);

export class DirectorV2 extends Director {
  constructor(E) {
    super(E);
    this.tiered = true; // UIQ3: 연출 단계 상한(TIER_CAPS)을 따른다
    this.tier = 0;
    this.auxHold = false; // T3 연출 중에는 보조 글자(연속 ×n·원인 말풍선)를 큐에 쌓았다가 판정 공개 뒤에 띄운다
    this.auxQ = [];
    this.jackpotShown = false; // 이번 토스에 「잭팟!」이 떴으면 「안전」은 생략
    this.beaten = new WeakSet(); // FX63: 전체 피해 묶음 비트가 이미 재생한 이벤트(뒤따라 오면 건너뛴다)
    this.sfxOnce = null; // FX63: 비트 중에는 같은 종류 효과음을 한 번만
    this.hitTable = hitFxTableOf(E.ctx); // FX65: 코인별 타격 연출 배정표(data/v2/hit_fx.json) — 없으면 모든 피해가 기존 연출
    this.hitfx = null; // 재생기(처음 쓸 때 만든다)
    this.hitHandled = false; // 이번 damageFx 의 적 피격을 코인별 연출이 맡았나
    this.hitEff = null; // 그 연출의 히트스톱·화면 효과
    this.hitBeat = null; // FX63 묶음 안에서 미리 재생한 { set, eff }
    this.pickedRelics = new Set(); // 이번 턴에 고르기 큐를 이미 보인 유물
  }

  /** FX65: 코인별 타격 연출 재생기(지연 생성). 배정표가 없으면 false. */
  hitfxGet() {
    if (this.hitfx !== null) return this.hitfx;
    const E = this.E;
    if (!this.hitTable) { this.hitfx = false; return false; }
    const SECOND = { 1: C.lime_2, 2: C.cyan_2, 3: C.mauve_2, 4: C.yellow_2 }; // 막 secondary(UIQ2) — 3막 마젠타는 ≤ 3% 규칙으로 mauve_2
    this.hitfx = createHitFx({
      stage: E.stage,
      getReduceFx: () => E.reduce(),
      getSpeed: () => Math.min(2, this.speed()),
      getTier: () => (this.tierGE(3) ? 3 : 2),
      onSfx: (name, o) => this.sfx(name, o),
      makeCanvas: browserCanvasFactory(),
      getSecondary: () => SECOND[(E.ctx.state && E.ctx.state.run && E.ctx.state.run.act) || 1] || C.mauve_2,
    });
    if (E.ctx.fx && E.ctx.fx.setLayer) E.ctx.fx.setLayer('hitfx', this.hitfx);
    if (E.ctx.debug && typeof window !== 'undefined') window.__hitfx = { play: (spec) => this.hitfx.play(spec), state: () => this.hitfx.state(), fx: this.hitfx };
    return this.hitfx;
  }

  /** FX65: 피해 이벤트 → 배정 조회(순수 resolve) — 이 감독의 잡(job)·코인 색인을 문맥으로 쓴다. */
  hitResolve(ev) {
    const job = this.job;
    const events = (job && job.events) || [];
    return resolveHitFx(ev, { table: this.hitTable, events, index: events.indexOf(ev), coinOf: (i) => (job && job.coinIdx && job.coinIdx.get(i)) || null });
  }

  /** FX65: 화면 효과(흔들림·비네트·열기 펄스)를 단계 상한(capFx)으로 깎아 적용한다. */
  applyHitEff(eff) {
    const E = this.E;
    const fx = E.ctx.fx;
    const tier = this.tiered ? Math.max(0, Math.min(3, this.tier || 0)) : 3;
    const cap = capFx(tier, { shake: eff.shake || undefined }, { reduce: E.reduce() });
    if (cap.shake) fx.shake(cap.shake[0], cap.shake[1]);
    if (eff.vignette && !E.reduce() && this.tierGE(3)) fx.vignette(C[eff.vignette], 8);
    if (eff.pulse === 'gauge' && E.pulse && !E.reduce()) E.pulse.gauge = Math.max(E.pulse.gauge || 0, 10);
  }

  /** FX65: 단일 피해(또는 가시 반격) 한 건의 코인별 연출 시작. 재생하면 hitHandled/hitEff 를 채운다. */
  hitPlay(ev) {
    const hf = this.hitfxGet();
    if (!hf) return;
    const res = this.hitResolve(ev);
    if (!res) return;
    const reflect = ev.kind === 'spikes';
    if (reflect && !(this.E.stage.unit && this.E.stage.unit(ev.source))) return;
    const target = reflect ? { id: ev.source, dir: -1, level: res.level } : { id: ev.target, level: res.level };
    const eff = hf.play({ ...res, targets: [target], reactions: !reflect });
    if (!eff) return;
    this.applyHitEff(eff);
    if (!reflect) { this.hitHandled = true; this.hitEff = eff; }
  }

  /** FX65: 묶음 한 타(round)의 코인별 연출을 같은 틱·사운드 1세트로 시작한다(FX63). */
  hitBeatBegin(round) {
    this.hitBeat = null;
    if (this.fast) return;
    const hf = this.hitfxGet();
    if (!hf) return;
    const enemy = round.filter((e) => e.target !== 'player');
    const res = enemy.length ? this.hitResolve(enemy[0]) : null;
    if (!res) return;
    const targets = enemy.map((e) => ({ id: e.target, level: levelOf(e) || 'blocked' })).filter((t) => t.level);
    const eff = hf.play({ ...res, targets });
    if (!eff) return;
    this.applyHitEff(eff);
    this.hitBeat = { set: new Set(enemy), eff };
  }

  hitFxEnemy(ev) {
    if (!this.hitHandled) return false;
    if (ev.hpLoss <= 0) this.sfx('sfx_block'); // 전부 막힘: 방패 소리는 기존 그대로
    return true;
  }

  hitStopOf(ev, heavy) { return this.hitEff ? this.hitEff.hitStop : super.hitStopOf(ev, heavy); }

  /** FX65: 피해 한 건의 연출 — 코인별 연출을 먼저 시작하고 나머지(숫자·체력·플레이어 피격)는 기존 damageFx. */
  damageFx(ev) {
    this.hitHandled = false;
    this.hitEff = null;
    if (!this.fast) {
      if (this.hitBeat && this.hitBeat.set.has(ev)) { this.hitHandled = true; this.hitEff = this.hitBeat.eff; } else this.hitPlay(ev);
    }
    return super.damageFx(ev);
  }

  /** FX65: 무작위 적을 때리는 유물 — 맞기 6틱 전에 「고르기 큐」(머리 위 점 깜빡 + 소리)를 보인다(이번 턴 첫 번째만). */
  *doDamage(ev) {
    if (!this.fast && this.hitTable && ev.target !== 'player' && ev.kind === 'attack' && !ev.inst) {
      const res = this.hitResolve(ev);
      const hf = res && res.source.type === 'relic' && !this.pickedRelics.has(res.source.id) ? this.hitfxGet() : null;
      let def = null;
      try { def = hf ? this.E.content.getRelic(res.source.id) : null; } catch { def = null; }
      if (hf && def && relicTargetsRandom(def)) {
        this.pickedRelics.add(res.source.id);
        hf.play({ fx: 'chaos', tone: 'pick', level: 'normal', targets: [{ id: ev.target }], reactions: false });
        yield this.wt(6);
      }
    }
    yield* super.doDamage(ev);
  }

  /** FX63: 묶음 비트 중이면 같은 종류(타격음은 경중 무관 한 종류) 효과음은 한 번만 낸다 — 적 수만큼 겹쳐 터지지 않게. */
  sfx(name, o) {
    if (this.sfxOnce) {
      const key = name === 'sfx_hit_light' || name === 'sfx_hit_heavy' ? 'sfx_hit' : name; // 기존 타격음은 경중 무관 한 종류, FX65 원형 음은 이름별
      if (this.sfxOnce.has(key)) return;
      this.sfxOnce.add(key);
    }
    super.sfx(name, o);
  }

  /** 보조 글자 한 건: T3 연출 중이면 큐, 아니면 바로. */
  aux(fn) { if (this.auxHold) this.auxQ.push(fn); else fn(); }
  flushAux() { this.auxHold = false; const q = this.auxQ; this.auxQ = []; for (const fn of q) fn(); }
  dropAux() { this.auxHold = false; this.auxQ = []; }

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
      this.jackpotShown = true;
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
    E.overlay.bigText('저주!', TABLE_CENTER.x, 84, { scale: 1, color: t === 'onBust' ? PAL[23] : PAL[10], chroma: red ? 0 : 2, ticks: 36 });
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
    E.overlay.bigText('저주!', TABLE_CENTER.x, 84, { scale: 1, color: timing === 'onBust' ? PAL[23] : PAL[10], chroma: red ? 0 : 2, ticks: 36 });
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
    this.dropAux();
    this.jackpotShown = false;
    this.auxHold = !!(fl && !this.fast && (fl.tier || 0) >= 3); // 이 토스가 T3 연출(큰 「안전」·터짐)이면 보조 글자는 판정 공개 뒤로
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
    if (!events.slice(i + 1 + tail).some((t) => t.t === 'bustCheck' && t.inst === ev.inst)) this.flushAux(); // 뒤에 판정 공개가 없으면 바로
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
    const y = HEAT_POP.y;
    const delta = `${ev.delta > 0 ? '+' : '−'}${Math.abs(ev.delta)}`;
    E.ctx.fx.text(`${delta} 🔥${Math.max(0, Math.min(10, ev.value))}`, HEAT_POP.x, y, { font: 'md', color: ev.delta > 0 ? stageText(st) : C.cyan_4, ticks: 40, rise: E.reduce() ? 0 : 6 });
    if (cause && cause.label && cause.kind !== 'bust' && !(E.p2Block && E.p2Block())) { // FX26: 튜토리얼·해설 카드가 떠 있으면 말풍선은 만들지 않는다(P2 는 한 번에 1개)
      this.aux(() => {
        E.ctx.fx.text(cause.label, HEAT_POP.causeX, y - 12, { font: 'sm', color: C.mauve_2, ticks: 64, rise: 0 });
        if (E.noteCause) E.noteCause({ x: HEAT_POP.causeX, y: y - 13, w: Math.min(120, cause.label.length * 6 + 4), h: 10 }, 64);
      });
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
    if (streakShowsText(t.streakAt, this.cfg())) this.aux(() => E.ctx.fx.text(`연속 ×${t.streakAt}`, TABLE_CENTER.x, 164, { font: 'md', color: [null, null, C.cyan_4, C.lime_4, C.yellow_4, C.magenta_4, C.white, C.white][Math.min(7, t.streakAt)], ticks: 40, rise: 8 }));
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
    this.dropAux();
    const slots = E.disp.table.map((e, k) => ({ inst: e.inst, slot: tableSlot(k), e }));
    const tl = cashoutTimeline({ coins: sp.segments.length, mult: cs.mult / 10 });
    this.apply(cs);
    this.sfx(style.sfx);
    E.pulse.cashout = 12;
    const st = bustStage(E.heatBust(cs.heat));
    if (!this.fast) {
      E.ctx.fx.text(multText(cs.mult), TABLE_CENTER.x, 168, { font: 'lg', color: stageText(st), ticks: 40, rise: 12 });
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
      const cap = capFx(3, { shake: style.shake, zoom: style.zoom }, { reduce: E.reduce() }); // T3 상한
      E.overlay.bigText(style.banner, TABLE_CENTER.x, 66, { scale: style.bannerScale, color: C.magenta_3, chroma: 2, ticks: 44 }); // 56 → 44: 다음 턴으로 새어 들지 않는다
      E.ctx.fx.play('fx_burst_kaleido', TABLE_CENTER.x, TABLE_CENTER.y, { scale: 2 });
      E.camera.kick({ zoom: cap.zoom, total: 40, fx: TABLE_CENTER.x, fy: TABLE_CENTER.y });
      if (cap.shake) E.ctx.fx.shake(cap.shake[0], cap.shake[1]);
      if (line) E.ctx.fx.text(line, TABLE_CENTER.x, 160, { font: 'md', color: C.yellow_4, ticks: 60 });
      yield 22;
    } else if (line) {
      E.ctx.fx.text(`${style.banner} ${line}`, TABLE_CENTER.x, 152, { font: 'md', color: C.cyan_4, ticks: 50, rise: 6 });
    }
  }

  // ── 개별 이벤트 ──
  *doEvent(ev, job) {
    const E = this.E;
    const fx = E.ctx.fx;
    const f = !this.fast;
    if (this.beaten.has(ev)) return; // FX63: 묶음 비트가 이미 재생했다
    if (!KNOWN_EVENTS_V2.has(ev.t)) {
      if (!this.warned.has(ev.t)) { this.warned.add(ev.t); console.warn(`[battle v2] 알 수 없는 이벤트 무시: ${ev.t}`); }
      return;
    }
    switch (ev.t) {
      case 'turnStart':
        yield* this.endAct();
        this.pickedRelics.clear();
        this.apply(ev);
        this.dropAux();
        if (E.overlay.clearBig) E.overlay.clearBig(); // UIQ3: 턴이 바뀌면 큰 글씨(「대박!」등)를 즉시 지운다 — 다음 단계로 새어 들지 않게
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
      case 'damage': {
        const plan = job && job.events && ev.target !== 'player' ? planDamageBeat(job.events, job.events.indexOf(ev), (id) => this.kindOf(id)) : null;
        if (plan) yield* this.doDamageBeat(plan, job);
        else yield* super.doEvent(ev, job);
        break;
      }
      case 'heat': yield* this.doHeat(ev, job); break;
      case 'jackpot': this.apply(ev); break;
      case 'bustCheck': yield* this.doBustCheck(ev); break;
      case 'bust': yield* this.doBust(ev); break;
      case 'status': yield* this.doStatusV2(ev); break;
      case 'statusBlocked':
        this.apply(ev);
        if (f) { fx.text(ev.reason === 'jinxShield' ? '방벽!' : '면역!', E.stage.center(ev.target).x, E.stage.head(ev.target).y - 8, { font: 'md', color: C.cyan_4 }); this.sfx('sfx_block'); yield 4; }
        break;
      case 'fizzle':
        this.apply(ev);
        if (f && ev.reason === 'tableFull') fx.text('판이 가득 찼어요', TABLE_CENTER.x, 168, { font: 'sm', color: C.orange_3, ticks: 40 });
        break;
      case 'flip': yield* this.doFlip(ev); break;
      case 'streak': this.apply(ev); if (f) { this.streakFx(ev); yield 8; } break;
      case 'phaseSkip':
        this.apply(ev);
        if (f) { fx.text('전환! 이번 턴은 쉬어요', E.stage.center(ev.instId).x, E.stage.head(ev.instId).y - 14, { font: 'md', color: C.magenta_3, ticks: 54 }); yield 24; }
        break;
      case 'curseFired': break; // 연출은 자동 토스 도입/coinMoved(curseFixed)가 맡는다
      case 'curseCapped':
        if (f) fx.text('저주는 한 턴에 3번까지만 발동해요', TABLE_CENTER.x, 178, { font: 'sm', color: PAL[21], ticks: 60, rise: 0 });
        break;
      default:
        yield* super.doEvent(ev, job);
    }
  }

  /**
   * FX63: 전체 피해 묶음 비트 — 같은 효과가 모든 적에게 준 피해를 한 틱에 시작한다(피격·팝업·타격음 1회·체력 막대).
   * 타(round)가 여럿이면 타마다 한 비트. 쓰러지는 적은 마지막 비트 뒤 한 틱에 같이 쓰러진다(보스 처치는 계획에서 빠진다).
   */
  *doDamageBeat(plan, job) {
    const E = this.E;
    const evs = job.events;
    const from = evs.indexOf(plan.rounds[0][0]);
    for (const e of evs.slice(from, plan.end)) this.beaten.add(e);
    const multi = plan.rounds.length > 1;
    for (const round of plan.rounds) {
      this.sfxOnce = new Set();
      try { this.hitBeatBegin(round); for (const ev of round) this.damageFx(ev); } finally { this.sfxOnce = null; this.hitBeat = null; }
      if (!this.fast && E.stage.hpBeat) {
        const ids = [...new Set(round.filter((e) => e.target !== 'player').map((e) => e.target))];
        E.stage.hpBeat(ids, E.reduce() ? 0 : this.wt(14), E.disp);
      }
      if (!this.fast) yield this.wt(multi ? 4 : 7);
    }
    if (!plan.deaths.length) return;
    // 사망도 같은 틱에 시작: 각 doDeath 를 첫 대기까지 돌려 동시에 출발시킨 뒤 가장 긴 대기를 한 번만 기다린다
    this.sfxOnce = new Set();
    const gens = plan.deaths.map((e) => this.doDeath(e));
    const first = gens.map((g) => g.next());
    this.sfxOnce = null;
    const wait = Math.max(0, ...first.map((r) => (!r.done && typeof r.value === 'number' ? r.value : 0)));
    if (wait > 0) yield wait;
    for (const g of gens) { for (let r = g.next(); !r.done; r = g.next()) if (typeof r.value === 'number') yield r.value; }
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
    if (E.overlay.clearBig) E.overlay.clearBig(); // UIQ3: 적 행동 예고(기술명 라벨) 중에는 이전 큰 글씨·「적의 턴」 배너를 걷는다
    if (E.overlay.endBanner) E.overlay.endBanner();
    yield* super.doEnemyMove(ev);
  }

  /** 보스 단계 전환(UIQ3: 5종 → 3종): 문구 「N단계!」 + 글리치 + 배경 팔레트 이동. 만화경·흔들림·비네트·줌은 없다. T3 — 문구는 lg×2 1개. */
  *doPhase(ev) {
    const E = this.E;
    this.tier = phaseTier({ phase: ev.phase });
    this.apply(ev);
    if (this.fast) { this.tier = 0; return; }
    const u = E.stage.unit(ev.instId);
    const c = E.stage.center(ev.instId);
    this.sfx('sfx_boss_phase');
    E.ctx.fx.glitch(8);
    if (u) { u.phaseFlash = 20; u.actor.emote('angry'); u.sats.forEach((s) => s.guard({})); }
    E.overlay.bigText(`${ev.phase + 1}단계!`, c.x, 50, { scale: 2, color: C.magenta_3, chroma: 2, ticks: 44 }); // 체력 막대·의도 아이콘 위
    E.overlay.bgBoost(E.tick() + 90); // 팔레트 이동
    if (ev.phase >= 1) E.ctx.audio.setBgmStage(Math.min(3, ev.phase + 1));
    const kind = `phase${ev.phase + 1}`;
    if (u && bossLine(bossesOf(E.ctx), u.def.id, kind)) { // 문구가 사라진 뒤에 대사(한 번에 하나)
      yield this.wt(44);
      if (E.overlay.clearBig) E.overlay.clearBig();
      this.bossSay(u.def.id, kind, 110);
      yield this.wt(60);
    } else yield this.wt(36);
    this.tier = 0;
  }

  /** 처치: 일반 = 기본, 엘리트 = 줌·흔들림, 보스 = 슬로모션 0.6초 + 화면 번쩍 1회 + 정산 사운드. */
  *doDeath(ev) {
    const E = this.E;
    const kind = ev.target === 'player' ? 'normal' : this.kindOf(ev.target);
    this.tier = kind === 'boss' ? 4 : kind === 'elite' ? 3 : 2;
    if (!this.fast && kind !== 'normal') {
      const c = E.stage.center(ev.target);
      if (kind === 'boss') { // T3: 전면 플래시 8틱 1회(전투당) + 슬로모 + 줌 + 흔들림(글리치는 없다)
        E.slowmo(36);
        E.overlay.screenFlash(PAL[31], 8);
        this.sfx('sfx_cashout_big');
        E.camera.kick({ zoom: capFx(3, { zoom: 1.12 }).zoom, total: 48, fx: c.x, fy: c.y });
      } else { // 정예 = T2: 줌 ≤ 1.04·흔들림 ≤ 2px·6틱
        E.camera.kick({ zoom: capFx(2, { zoom: 1.06 }).zoom, total: 28, fx: c.x, fy: c.y });
        E.ctx.fx.shake(2, 6);
      }
    }
    yield* super.doDeath(ev);
    this.tier = 0;
  }

  /** 터짐 판정 공개: tier 0~1 은 문구 없이 소리만, 2 는 작은 "안전"(lg×1), 3(35~60%)은 lg×2 + 비네트만(T2), 4(≥60%)만 lg×3 + 줌 + 만화경 1(T3). 터짐은 항상 T3. 서스펜스 맥동은 여기서 끝난다. */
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
      E.ctx.fx.text(`${ev.pBust}% 확률에 걸렸어요`, TABLE_CENTER.x, 174, { font: 'sm', color: C.violet_4, ticks: 70 });
      this.dropAux(); // 터짐 연출 중에는 보조 글자 없음
      yield 6;
      return;
    }
    if (tier <= 0) { this.flushAux(); return; } // 무연출: 열기 칸과 게이지만 움직인다
    const T = tossFxTier(tier);
    if (!this.jackpotShown) this.sfx('sfx_safe'); // 잭팟이면 「잭팟!」 하나만 — 「안전」 글자·소리는 생략
    const sb = this.jackpotShown ? null : safeBanner(ev.pBust, tier, this.cfg());
    if (!sb) { this.flushAux(); yield 1; return; } // tier 1: 소리만
    const cap = capFx(T, { vignette: 10, zoom: 1.08 }, { reduce: red });
    E.overlay.bigText('안전', x, sb.scale >= 2 ? 96 : 104, { scale: sb.scale, color: C.cyan_4, chroma: 0, ticks: sb.ticks, outline: PAL[11] });
    if (tier >= 3 && !red) {
      if (cap.vignette) E.ctx.fx.vignette(C.cyan_3, cap.vignette);
      if (T >= 3) { // 만화경·줌은 T3(≥60% 통과) 전용
        E.camera.kick({ zoom: cap.zoom, total: 24, fx: TABLE_CENTER.x, fy: TABLE_CENTER.y });
        E.ctx.fx.play('fx_burst_kaleido', TABLE_CENTER.x, TABLE_CENTER.y, { scale: 2 });
      }
    }
    if (tier >= 3) this.sfx('sfx_mult_up');
    yield tier >= 3 ? sb.hold + 8 : sb.hold; // 아슬아슬하게 넘긴 뒤에는 한 박자 쉬어 준다(특별할수록 길게)
    this.flushAux(); // 연출이 끝난 뒤 보조 글자(연속 ×n·원인 말풍선)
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
    if (!ev.report) fx.text(`판의 코인 ${ev.lost}장이 사라졌어요${ev.selfDamage > 0 ? ` · 체력 −${ev.selfDamage}` : ''}`, TABLE_CENTER.x, 158, { font: 'md', color: C.yellow_4, ticks: 70 }); // 결과 패널(bustresult.js)이 같은 내용을 한곳에서 보여 준다 (FX29a)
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
    const cardUp = !!(E.overlay.stats && E.overlay.stats().kind === 'intro'); // UIQ3: 타이틀 카드가 떠 있는 동안은 상태 팝을 띄우지 않는다(입장 연출은 한 번에 하나)
    if (ev.delta > 0 && cardUp) {
      this.sfx(info && info.kind === 'buff' ? 'sfx_status_buff' : 'sfx_status_debuff');
    } else if (ev.delta > 0) {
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
