// 적 행동 연출(FX7): 한 행동 = 예고(하이라이트·이름 라벨) → 모션(윈드업·돌진/투사체/웅크림/도약) → [명중: director.doDamage] → 복귀·여운.
// 순수 계산(분류·단계 길이·자세 곡선)은 export 해서 단위 테스트한다. 새 에셋 없이 코드 애니메이션(위치 이징·잔상·링·점선)만 쓴다.
import { ease } from '../tween.js';
import { drawTextScaled, measureText, PAL, C } from '../text.js';
import { drawIcon } from '../gfx/sprites.js';
import { ENEMY, scaleTicks } from './timing.js';
import { VIBE_KEYS } from './model.js';

const KIND_ICON = Object.freeze({ attack: 'icon_intent_attack', ranged: 'icon_intent_attack', defend: 'icon_intent_defend', buff: 'icon_intent_buff', debuff: 'icon_intent_debuff', summon: 'icon_intent_summon' });
const RANGED_RE = /뿜|던지|독침|화살|번개|도깨비불|빛|울음|비명|통곡|저주|폭발|침|뿌리/;

export const KIND_COLOR = Object.freeze({
  attack: () => C.orange_3, ranged: () => C.yellow_3, defend: () => C.cyan_4, buff: () => C.lime_3, debuff: () => C.magenta_3, summon: () => C.violet_4,
});

/** 행동(move)의 연출 종류. 피해가 있으면 공격(이름이 원거리 암시면 ranged), 없으면 소환 > 디버프(플레이어 대상 apply·행운 감소) > 버프(자신 apply) > 방어(block·heal). */
export function classifyMove(move) {
  const eff = [];
  const walk = (l) => { for (const x of l || []) { eff.push(x); if (x.op === 'if') walk(x.then); if (x.op === 'repeat') walk(x.effects); } };
  walk(move ? move.effects : []);
  const dmg = eff.some((x) => x.op === 'damage' && (x.target ?? 'enemy') !== 'self');
  if (dmg) return RANGED_RE.test((move && move.name) || '') ? 'ranged' : 'attack';
  if (eff.some((x) => x.op === 'summon')) return 'summon';
  const vibe = eff.some((x) => (x.op === 'apply' && x.target !== 'self' && x.target !== 'allies') || (x.op === 'luck' && x.n < 0));
  if (vibe) return 'debuff';
  if (eff.some((x) => x.op === 'apply')) return 'buff';
  return 'defend';
}

/** 확률 간섭(행운 감소·vibe 상태이상)을 거는 행동인가 — 이름 라벨을 마젠타로, 효과음을 vibe 로. */
export function isVibeMove(move) {
  const eff = [];
  const walk = (l) => { for (const x of l || []) { eff.push(x); if (x.op === 'if') walk(x.then); if (x.op === 'repeat') walk(x.effects); } };
  walk(move ? move.effects : []);
  return eff.some((x) => (x.op === 'apply' && VIBE_KEYS.includes(x.status) && x.target !== 'self') || (x.op === 'luck' && x.n < 0));
}

/** 행동의 단계 길이(틱, 속도 배율 적용). lead = 예고+모션(명중 직전까지). */
export function motionPlan(kind, { boss = false, speed = 1 } = {}) {
  const sc = (n) => scaleTicks(n, speed);
  const tele = sc(ENEMY.telegraph);
  const wind = kind === 'attack' ? sc(boss ? ENEMY.bossWindup : ENEMY.windup) : kind === 'ranged' ? sc(ENEMY.windup) : 0;
  const dash = kind === 'attack' ? sc(boss ? ENEMY.bossDash : ENEMY.dash) : kind === 'ranged' ? sc(6) : sc(ENEMY.support);
  const ret = sc(ENEMY.ret);
  return { tele, wind, dash, ret, lead: tele + wind + dash };
}

/** 돌진 거리(px): 일반 84, 보스 56. 테이블(x<330)로 들어가지 않고 화면 가장자리까지 가지 않는다. */
export function reachFor(x, boss) {
  return Math.max(0, Math.min(boss ? 56 : 84, x - 330));
}

/**
 * 자세 곡선. phase ∈ tele|wind|dash|hold|ret, k ∈ [0,1].
 * 반환 { dx, dy, ghost, ring }: dx<0 = 플레이어 쪽. 모두 정수. 복귀 끝(ret, k=1)은 항상 0.
 */
export function poseAt(kind, phase, k, { boss = false, reach = 80 } = {}) {
  const back = boss ? 14 : 8;
  const r = (v) => Math.round(v) || 0; // -0 → 0
  if (kind === 'attack' || kind === 'ranged') {
    const fwd = kind === 'ranged' ? 6 : reach;
    if (phase === 'tele') return { dx: 0, dy: 0, ghost: false, ring: true };
    if (phase === 'wind') return { dx: r(back * ease.outQuad(k)), dy: r(2 * k), ghost: false, ring: true };
    if (phase === 'dash') return { dx: r(back - (back + fwd) * ease.inCubic(k)), dy: r(2 - 5 * Math.sin(Math.PI * k) - 2 * k), ghost: kind === 'attack', ring: false };
    if (phase === 'hold') return { dx: -fwd, dy: 0, ghost: false, ring: false };
    return { dx: r(-fwd * (1 - ease.outQuad(k))), dy: 0, ghost: false, ring: false };
  }
  if (phase === 'tele') return { dx: 0, dy: 0, ghost: false, ring: true };
  if (phase === 'dash') { // 지원 모션: 방어 = 웅크렸다 일어남, 그 외 = 제자리 점프
    const dy = kind === 'defend' ? r(3 * Math.sin(Math.PI * Math.min(1, k * 1.2))) : -r(7 * Math.sin(Math.PI * k));
    return { dx: 0, dy, ghost: false, ring: false };
  }
  return { dx: 0, dy: 0, ghost: false, ring: false };
}

/** 단계 이름 순서. */
const ORDER = ['tele', 'wind', 'dash', 'hold', 'ret'];

export class EnemyFx {
  constructor(E) {
    this.E = E;
    this.cur = null;
    this.rings = [];
  }

  get active() { return !!this.cur; }
  /** 명중 직전(모션 끝)에 도달했나. */
  get atImpact() { return !this.cur || this.cur.phase === 'hold' || this.cur.phase === 'ret'; }
  get instId() { return this.cur ? this.cur.instId : null; }

  begin({ instId, name, kind, boss, vibe, speed = 1 }) {
    this.finish();
    const u = this.E.stage.unit(instId);
    const plan = motionPlan(kind, { boss, speed });
    const x = u ? u.actor.x : 500;
    this.cur = { instId, name, kind, boss, vibe, plan, phase: 'tele', t: 0, reach: reachFor(x, boss), wantRet: false, speed };
    for (const o of this.units()) {
      if (o.instId !== instId) { o.actor.alpha = ENEMY.dimAlpha; o.sats.forEach((s) => { s.alpha = ENEMY.dimAlpha; }); }
    }
    this.apply();
  }

  /** 명중·효과가 끝났다 — 복귀를 시작한다. */
  release() {
    const c = this.cur;
    if (!c) return;
    if (c.phase === 'hold') this.setPhase('ret');
    else if (c.phase !== 'ret') c.wantRet = true;
  }

  units() { const m = this.E.stage.units; return m ? [...m.values()] : []; }

  setPhase(p) { this.cur.phase = p; this.cur.t = 0; }

  phaseLen(c) {
    const p = c.plan;
    return c.phase === 'tele' ? p.tele : c.phase === 'wind' ? p.wind : c.phase === 'dash' ? p.dash : c.phase === 'ret' ? p.ret : Infinity;
  }

  update() {
    for (const r of this.rings) r.t++;
    this.rings = this.rings.filter((r) => r.t < r.ticks);
    const c = this.cur;
    if (!c) return;
    c.t++;
    c.clock = (c.clock || 0) + 1;
    const len = this.phaseLen(c);
    if (c.t >= len) {
      if (c.phase === 'ret') { this.clearPose(); c.phase = 'done'; this.cur = null; return; }
      const i = ORDER.indexOf(c.phase);
      let next = ORDER[i + 1];
      while (next && (next === 'wind' && c.plan.wind === 0)) next = ORDER[ORDER.indexOf(next) + 1];
      this.setPhase(next);
      if (next === 'hold' && c.wantRet) this.setPhase('ret');
    }
    this.apply();
  }

  apply() {
    const c = this.cur;
    if (!c) return;
    const u = this.E.stage.unit(c.instId);
    if (!u || u.dying) return;
    const len = this.phaseLen(c);
    const k = Number.isFinite(len) ? Math.min(1, c.t / Math.max(1, len)) : 0;
    const pz = poseAt(c.kind, c.phase, k, { boss: c.boss, reach: c.reach });
    const reduce = this.E.reduce();
    u.actor.pose = { dx: pz.dx, dy: pz.dy, ghost: pz.ghost && !reduce, ring: pz.ring, flash: c.phase === 'tele' && c.t < 2 && !reduce };
  }

  clearPose() {
    for (const o of this.units()) {
      o.actor.pose = null; o.actor.alpha = 1;
      o.sats.forEach((s) => { s.alpha = 1; });
    }
  }

  /** 즉시 종료(스킵·오류·죽음): 자세와 어둡게 한 것을 모두 되돌린다. */
  finish() {
    if (this.cur || this.rings.length) this.clearPose();
    this.cur = null;
    this.rings = [];
  }

  /** 플레이어 명중 지점의 충격파 링(효과 줄이기에서는 만들지 않는다). */
  impactRing(x, y, big = false) {
    if (this.E.reduce()) return;
    this.rings.push({ x, y, t: 0, ticks: 12, big });
  }

  // ── 그리기(액터·체력바 위) ──
  draw(g) {
    const E = this.E;
    for (const r of this.rings) {
      const k = r.t / r.ticks;
      ring(g, r.x, r.y, Math.round((r.big ? 14 : 10) + (r.big ? 40 : 28) * ease.outCubic(k)), Math.round((r.big ? 18 : 12) + (r.big ? 44 : 30) * ease.outCubic(k)), C.white, 1 - k);
    }
    const c = this.cur;
    if (!c) return;
    const u = E.stage.unit(c.instId);
    if (!u || u.dying) return;
    const col = KIND_COLOR[c.kind]();
    const ctr = E.stage.center(c.instId);
    const ptr = E.stage.center('player');
    const ph = c.phase;
    // 예고 라벨: 행동 이름을 두 배 크기로(의도 아이콘 + 이름)
    if (ph !== 'ret' || c.t < 4) this.drawLabel(g, c, col);
    // 투사체
    if (c.kind === 'ranged' && ph === 'dash') {
      const k = ease.inQuad(Math.min(1, c.t / Math.max(1, c.plan.dash)));
      const x = Math.round(ctr.x - 20 + (ptr.x + 12 - (ctr.x - 20)) * k);
      const y = Math.round(ctr.y - 6 + (ptr.y - 4 - (ctr.y - 6)) * k - Math.sin(Math.PI * k) * 10);
      const s = c.boss ? 8 : 6;
      for (let i = 3; i >= 1; i--) { g.globalAlpha = 0.28 * (4 - i) / 3; g.fillStyle = col; g.fillRect(x + i * 7 - (s >> 1), y - (s >> 1) + 1, s - 2, s - 2); }
      g.globalAlpha = 1;
      g.fillStyle = PAL[0]; g.fillRect(x - (s >> 1) - 1, y - (s >> 1) - 1, s + 2, s + 2);
      g.fillStyle = col; g.fillRect(x - (s >> 1), y - (s >> 1), s, s);
      g.fillStyle = PAL[31]; g.fillRect(x - 1, y - 1, 2, 2);
    }
    if (c.kind === 'defend' && (ph === 'dash' || (ph === 'tele' && c.t > c.plan.tele - 6))) {
      const k = ph === 'dash' ? Math.min(1, c.t / Math.max(1, c.plan.dash)) : 0;
      ring(g, ctr.x, ctr.y, Math.round(20 + 26 * ease.outCubic(k)), Math.round(30 + 30 * ease.outCubic(k)), col, 1 - 0.6 * k);
      ring(g, ctr.x, ctr.y, Math.round(14 + 20 * ease.outCubic(k)), Math.round(22 + 24 * ease.outCubic(k)), C.white, 0.5 * (1 - k));
    }
    if ((c.kind === 'buff' || c.kind === 'summon') && ph === 'dash') {
      const k = Math.min(1, c.t / Math.max(1, c.plan.dash));
      ring(g, ctr.x, ctr.y + 20 - Math.round(36 * k), 22, 7, col, 1 - k * 0.5);
      for (let i = 0; i < 6; i++) { // 위로 오르는 입자
        const p = (k + i / 6) % 1;
        g.globalAlpha = 1 - p; g.fillStyle = i % 2 ? col : C.white;
        g.fillRect(ctr.x - 24 + i * 9, ctr.y + 28 - Math.round(p * 64), 2, 2);
      }
      g.globalAlpha = 1;
    }
    if (c.kind === 'debuff' && (ph === 'tele' || ph === 'dash')) { // 대상(플레이어)으로 향하는 점선 입자
      const k = ph === 'dash' ? Math.min(1, c.t / Math.max(1, c.plan.dash)) : 0;
      const n = 12;
      for (let i = 0; i < n; i++) {
        const p = i / n;
        if (p > k * 1.2 + 0.05 && ph === 'dash') break;
        if (ph === 'tele') break;
        const wob = Math.round(Math.sin(p * 9 + c.clock * 0.3) * 3);
        g.fillStyle = i % 2 ? col : C.white;
        g.fillRect(Math.round(ctr.x + (ptr.x - ctr.x) * p), Math.round(ctr.y + (ptr.y - ctr.y) * p) + wob, 3, 3);
      }
      if (ph === 'dash' && k > 0.6) ring(g, ptr.x, ptr.y, Math.round(14 + 16 * k), Math.round(20 + 20 * k), col, 1 - k * 0.6);
    }
  }

  drawLabel(g, c, col) {
    const head = this.E.stage.head(c.instId);
    const text = c.name;
    const tw = measureText(text, 'md') * 2;
    const ic = KIND_ICON[c.kind];
    const w = tw + 30 + 20;
    const pop = c.phase === 'tele' && c.t < 6 ? [0, 6, 9, 6, 2, 0][c.t] : 0;
    const x0 = Math.max(4, Math.min(636 - w, Math.round(head.x - w / 2)));
    const y = Math.max(32, Math.round(head.y - 66 - pop));
    g.globalAlpha = 0.9;
    g.fillStyle = PAL[0]; g.fillRect(x0 - 1, y - 1, w + 2, 30);
    g.fillStyle = PAL[2]; g.fillRect(x0, y, w, 28);
    g.globalAlpha = 1;
    g.fillStyle = col; g.fillRect(x0, y, w, 2); g.fillRect(x0, y + 26, w, 2);
    let tx = x0 + 12;
    drawIcon(g, ic, x0 + 8, y + 6);
    tx += 20;
    drawTextScaled(g, text, tx, y + 5, 2, { font: 'md', color: c.vibe ? C.magenta_3 : C.white, outline: PAL[0] });
  }
}

/** 픽셀 타원 링(2×2 점). alpha 0~1. */
function ring(g, cx, cy, rx, ry, color, alpha = 1) {
  g.globalAlpha = Math.max(0, Math.min(1, alpha));
  g.fillStyle = color;
  const n = Math.max(16, Math.round((rx + ry) * 0.9));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    g.fillRect(Math.round(cx + rx * Math.cos(a)), Math.round(cy + ry * Math.sin(a)), 2, 2);
  }
  g.globalAlpha = 1;
}
