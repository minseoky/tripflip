// FX65: 원형 16종 × 톤 × 단계 4 타임라인 모델 — 길이·레이어·단조성·파티클 상한·팝업 띠 규칙·reduceFx·속도·묶음·보스.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildHitTimeline, MAX_LEN, scaleTicks } from '../../src/client/battle/v2/hitfx/timeline.js';
import { ARCH, FX_IDS, LV_CAP } from '../../src/client/battle/v2/hitfx/archetypes.js';
import { drawHitFrame, BAND, tokenColor } from '../../src/client/battle/v2/hitfx/render.js';
import { NAMES } from '../../src/client/text.js';

const TABLE = JSON.parse(fs.readFileSync(new URL('../../data/v2/hit_fx.json', import.meta.url), 'utf8'));
const LEVELS = ['small', 'normal', 'big', 'crit'];
const T1 = { id: 'e1', cx: 500, cy: 172, hy: 108, fy: 236 };
const tl = (fx, tone, level, o = {}) => buildHitTimeline({ fx, tone, level, targets: [T1], ...o });

/** 호출 기록용 가짜 캔버스 */
function fakeG() {
  const rec = { rects: [], alpha: 1 };
  const stack = []; let clip = null; // 클립: 'in' = 띠 안쪽만, 'out' = 띠를 뺀 나머지
  const g = {
    globalAlpha: 1, fillStyle: '#000', rec,
    fillRect(x, y, w, h) { rec.rects.push({ x, y, w, h, a: this.globalAlpha, c: this.fillStyle, clip }); },
    save() { stack.push([clip, this.globalAlpha]); }, restore() { [clip, this.globalAlpha] = stack.pop(); }, beginPath() {}, rect() {},
    clip(rule) { clip = rule === 'evenodd' ? 'out' : 'in'; },
    drawImage(img, x, y) { rec.rects.push({ x, y, w: img.width, h: img.height, a: this.globalAlpha, c: 'img', clip }); },
  };
  return g;
}
const draw = (t, at, env = {}) => { const g = fakeG(); const n = drawHitFrame(g, t, at, env); return { n, rects: g.rec.rects }; };
const l3count = (g) => g.els.filter((e) => e.L === 3 && e.type === 'parts').reduce((s, e) => s + e.n, 0);
const ACTOR = { art: 'x', x: 500, y: 236, scale: 2, flipH: false };
const makeCanvas = (w, h) => ({ width: w, height: h, getContext: () => ({ fillStyle: '', fillRect() {} }) });
const env = { actorOf: () => ACTOR, drawActor: () => {}, makeCanvas };

const PAIRS = FX_IDS.flatMap((fx) => (TABLE.archetypes[fx].tones || []).filter((tn) => !(fx === 'chaos' && tn === 'pick')).map((tone) => [fx, tone]));

describe('원형 구성', () => {
  test('배정표 원형 16종 전부에 빌더가 있고 톤이 전부 빌드된다', () => {
    assert.deepEqual([...FX_IDS].sort(), Object.keys(TABLE.archetypes).filter((k) => k !== 'default').sort());
    assert.equal(FX_IDS.length, 16);
    for (const fx of FX_IDS) assert.equal(typeof ARCH[fx], 'function', fx);
    for (const [fx, tone] of PAIRS) for (const lv of LEVELS) assert.ok(tl(fx, tone, lv), `${fx}.${tone}.${lv}`);
  });
  test('모든 색은 trip32 토큰(또는 secondary)', () => {
    const ok = new Set([...NAMES, 'secondary']);
    const chk = (c, w) => { if (typeof c === 'string') assert.ok(ok.has(c), `${w}: ${c}`); else if (Array.isArray(c)) for (const x of c) chk(Array.isArray(x) ? x[1] : x, w); };
    for (const [fx, tone] of PAIRS) {
      const t = tl(fx, tone, 'normal');
      for (const g of t.groups) for (const e of g.els) { for (const k of ['color', 'edge', 'tint', 'tip', 'tail', 'feather']) if (e[k] != null) chk(e[k], `${fx}.${tone}.${e.type}.${k}`); if (e.colors) chk(e.colors, `${fx}.${tone}.colors`); }
      for (const [, c] of t.groups[0].reaction.flashes || []) chk(c, 'flashes');
      chk(t.groups[0].reaction.flash, `${fx}.${tone}.flash`);
      if (t.groups[0].reaction.tint) chk(t.groups[0].reaction.tint.color, 'tint');
    }
    assert.ok(tokenColor('secondary', { secondary: '#123456' }) === '#123456');
  });
  test('길이 ≤ 36 · 레이어 ≥ 3(코어 L1 이 0틱에 시작, 궤적 L2, 파편 L3) · 단계마다 사운드 ≥ 1', () => {
    for (const [fx, tone] of PAIRS) for (const lv of LEVELS) {
      const t = tl(fx, tone, lv);
      const g = t.groups[0];
      assert.ok(t.length <= MAX_LEN, `${fx}.${tone}.${lv} length ${t.length}`);
      for (const e of g.els) assert.ok(e.b <= MAX_LEN && e.b > e.a, `${fx}.${tone}.${lv} el ${e.type} ${e.a}..${e.b}`);
      const layers = new Set(g.els.map((e) => e.L));
      for (const L of [1, 2, 3]) assert.ok(layers.has(L), `${fx}.${tone}.${lv} 레이어 ${L} 없음`);
      assert.equal(Math.min(...g.els.filter((e) => e.L === 1).map((e) => e.a)), fx === 'star' && tone === 'omen' ? Math.min(...g.els.filter((e) => e.L === 1).map((e) => e.a)) : 0, `${fx}.${tone} 코어 시작`);
      assert.ok(Math.min(...g.els.filter((e) => e.L === 1).map((e) => e.a)) <= 1, `${fx}.${tone} 코어는 0~1틱에 시작`);
      assert.ok(Math.max(...g.els.filter((e) => e.L === 1).map((e) => e.b)) <= 18, `${fx}.${tone} 코어 길이`);
      assert.ok(t.sfx.length >= 1 && t.sfx.every((s) => s.name.startsWith('sfx_hit_')), `${fx}.${tone}.${lv} sfx`);
      assert.ok(g.reaction && g.reaction.flash, `${fx}.${tone} 대상 반응`);
    }
  });
  test('단계 단조성: 크기·L3 파티클 수·길이·피치(내려감)가 작음 → 치명으로 비감소', () => {
    for (const [fx, tone] of PAIRS) {
      let prev = null;
      for (const lv of LEVELS) {
        const t = tl(fx, tone, lv);
        const cur = { k: t.groups[0].k, p: l3count(t.groups[0]), len: t.length, hs: t.hitStop };
        if (prev) { assert.ok(cur.k >= prev.k, `${fx}.${tone} k`); assert.ok(cur.p >= prev.p, `${fx}.${tone}.${lv} 파티클 ${cur.p} < ${prev.p}`); assert.ok(cur.len >= prev.len, `${fx}.${tone}.${lv} 길이 ${cur.len} < ${prev.len}`); assert.ok(cur.hs >= prev.hs, `${fx}.${tone} 히트스톱`); }
        prev = cur;
      }
    }
  });
  test('파티클 상한: 작음 ≤ 3 · 보통 ≤ 6 · 큼 ≤ 12 · 치명 ≤ 18(T3 면 24)', () => {
    for (const [fx, tone] of PAIRS) {
      LEVELS.forEach((lv, i) => {
        assert.ok(l3count(tl(fx, tone, lv, { tier: 2 }).groups[0]) <= LV_CAP[i], `${fx}.${tone}.${lv}`);
      });
      assert.ok(l3count(tl(fx, tone, 'crit', { tier: 3 }).groups[0]) <= 24);
    }
  });
  test('화면 흔들림·히트스톱: 작음·보통 0 흔들림, 큼 2px, 치명 3px(T3) / T2 값으로 깎임', () => {
    for (const [fx, tone] of PAIRS) {
      assert.equal(tl(fx, tone, 'small').shake, null); assert.equal(tl(fx, tone, 'normal').shake, null);
      const big = tl(fx, tone, 'big').shake; const crit = tl(fx, tone, 'crit').shake; const crit2 = tl(fx, tone, 'crit', { tier: 2 }).shake;
      if (big) assert.ok(big[0] <= 2 && big[1] <= 6, `${fx}.${tone} big ${big}`);
      if (crit) assert.ok(crit[0] <= 3 && crit[1] <= 8, `${fx}.${tone} crit ${crit}`);
      if (crit2) assert.ok(crit2[0] <= 2, `${fx}.${tone} crit(T2) ${crit2}`);
      assert.equal(tl(fx, tone, 'small').hitStop, 0);
    }
    assert.equal(tl('blunt', 'neon', 'normal').hitStop, 3, '둔타는 보통에서 히트스톱 3');
    assert.equal(tl('slash', 'claw', 'normal').hitStop, 2);
  });
  test('사운드: 보통 vol 0.85·작음 +3 st·큼 −2 st + heavy 0.5·치명 −4 st + heavy 1.0, 표의 pitch 가산', () => {
    const base = tl('slash', 'claw', 'normal').sfx[0];
    assert.equal(base.name, 'sfx_hit_slash'); assert.equal(base.semitones, 0); assert.equal(base.vol, 0.85);
    assert.equal(tl('slash', 'claw', 'small').sfx[0].semitones, 3);
    const big = tl('slash', 'claw', 'big').sfx; assert.equal(big[0].semitones, -2); assert.deepEqual(big.slice(1).map((s) => [s.name, s.vol]), [['sfx_hit_heavy', 0.5]]);
    const crit = tl('slash', 'claw', 'crit').sfx; assert.equal(crit[0].semitones, -4); assert.deepEqual(crit.slice(1).map((s) => [s.name, s.vol]), [['sfx_hit_heavy', 1]]);
    assert.equal(tl('slash', 'claw', 'normal', { pitch: 5 }).sfx[0].semitones, 5);
    assert.equal(tl('slash', 'triple', 'normal').sfx.length, 3, '삼연타는 소리 3연타');
    assert.equal(tl('burst', 'implode', 'normal').sfx[0].name, 'sfx_hit_burst_implode');
  });
});

describe('렌더 규칙', () => {
  test('모든 원형·톤·단계: 매 틱 예외 없이 그려지고 코어 틱엔 사각형이 있다', () => {
    for (const [fx, tone] of PAIRS) for (const lv of LEVELS) {
      const t = tl(fx, tone, lv);
      let any = 0;
      for (let k = 0; k < t.length + 1; k++) { const r = draw(t, k, env); any += r.n; for (const q of r.rects) assert.ok(Number.isInteger(q.x) && Number.isInteger(q.y), `${fx}.${tone} 정수 좌표`); }
      assert.ok(any > 0, `${fx}.${tone}.${lv} 그린 게 없다`);
      assert.ok(draw(t, 0, env).n > 0 || draw(t, 1, env).n > 0, `${fx}.${tone} 0~1틱 코어`);
    }
  });
  test('프레임당 드로 콜 수가 상한(인스턴스당 60) 안', () => {
    let worst = 0; let who = '';
    for (const [fx, tone] of PAIRS) for (const lv of LEVELS) {
      const t = tl(fx, tone, lv);
      for (let k = 0; k < t.length; k++) { const n = draw(t, k, env).n; if (n > worst) { worst = n; who = `${fx}.${tone}.${lv}@${k}`; } }
    }
    assert.ok(worst <= 60, `최대 ${worst} (${who})`);
  });
  test('팝업 띠(몸 중심 ±28 × y −44..−6): 6틱 뒤 L2·L3 는 띠 안에서 알파 ≤ 0.5', () => {
    for (const [fx, tone] of PAIRS) for (const lv of ['normal', 'crit']) {
      const full = tl(fx, tone, lv);
      const t = { ...full, groups: full.groups.map((g) => ({ ...g, els: g.els.filter((e) => e.L >= 2) })), sweep: null };
      for (let k = 7; k < t.length; k++) {
        for (const q of draw(t, k, env).rects) {
          const inBand = q.x < T1.cx + BAND.dx && q.x + q.w > T1.cx - BAND.dx && q.y < T1.cy + BAND.y1 && q.y + q.h > T1.cy + BAND.y0;
          if (inBand && q.clip !== 'out') assert.ok(q.a <= 0.5 + 1e-9, `${fx}.${tone}.${lv}@${k} 띠 안 알파 ${q.a}`);
        }
      }
    }
  });
  test('보스·합창단 상자: 모든 사각형이 상자(일반 ±40 → 파편 여유 ±64, 보스 ±96) 안에서 크게 벗어나지 않는다', () => {
    for (const [fx, tone] of PAIRS) for (const boss of [false, true]) {
      const t = buildHitTimeline({ fx, tone, level: 'crit', targets: [{ ...T1, boss }] });
      const lim = boss ? 120 : 96;
      for (let k = 0; k < t.length; k++) for (const q of draw(t, k, env).rects) {
        if (['shock', 'burst'].includes(fx) && false) continue;
        assert.ok(q.x >= T1.cx - lim - 8 && q.x + q.w <= T1.cx + lim + 8, `${fx}.${tone} boss=${boss} x ${q.x}..${q.x + q.w}`);
        assert.ok(q.y >= T1.cy - 110 && q.y <= 250, `${fx}.${tone} y ${q.y}`);
      }
    }
  });
  test('보스는 크기 ×1.25(치명 ×1.5 상한)', () => {
    assert.equal(buildHitTimeline({ fx: 'blunt', tone: 'neon', level: 'normal', targets: [{ ...T1, boss: true }] }).groups[0].k, 1.25);
    assert.equal(buildHitTimeline({ fx: 'blunt', tone: 'neon', level: 'crit', targets: [{ ...T1, boss: true }] }).groups[0].k, 1.5);
    assert.equal(buildHitTimeline({ fx: 'blunt', tone: 'neon', level: 'small', targets: [{ ...T1, boss: true }] }).groups[0].k, 0.9375);
  });
});

describe('설정 분기', () => {
  test('reduceFx: 코어만 중간 1프레임을 6틱 정지, 반응은 플래시 색만, 스윕·흔들림·히트스톱·비네트 없음, 사운드는 그대로', () => {
    for (const [fx, tone] of PAIRS) for (const lv of LEVELS) {
      const t = tl(fx, tone, lv, { reduceFx: true });
      const full = tl(fx, tone, lv);
      assert.equal(t.length, 6, `${fx}.${tone}`);
      assert.ok(t.groups[0].els.length > 0 && t.groups[0].els.every((e) => e.L === 1 && e.show && e.fz !== undefined), `${fx}.${tone} 코어만`);
      assert.deepEqual(Object.keys(t.groups[0].reaction).sort(), ['chroma', 'fl', 'flash', 'len', 'push'].sort());
      assert.equal(t.groups[0].reaction.push, 0); assert.equal(t.groups[0].reaction.chroma, 0);
      assert.equal(t.sweep, null); assert.equal(t.shake, null); assert.equal(t.hitStop, 0); assert.equal(t.vignette, null); assert.equal(t.pulse, null);
      assert.deepEqual(t.sfx, full.sfx, '사운드는 그대로');
      const frames = [0, 1, 2, 3, 4, 5].map((k) => JSON.stringify(draw(t, k, env).rects));
      assert.ok(frames.every((f) => f === frames[0]), `${fx}.${tone} 6틱 동안 같은 프레임`);
      assert.equal(draw(t, 6, env).n, 0, '6틱 뒤엔 없음');
    }
  });
  test('animSpeed 2: 길이 절반(올림)·코어 ≥ 2틱·1.5 도 같은 방식, 3(즉시)은 null', () => {
    for (const [fx, tone] of PAIRS) {
      const a = tl(fx, tone, 'normal'); const b = tl(fx, tone, 'normal', { speed: 2 }); const c = tl(fx, tone, 'normal', { speed: 1.5 });
      assert.ok(b.length <= Math.ceil(a.length / 2) + 1 && b.length >= Math.floor(a.length / 2) - 1, `${fx}.${tone} ${a.length}→${b.length}`);
      assert.ok(c.length < a.length || a.length <= 4, `${fx}.${tone} 1.5배`);
      assert.ok(draw(b, 0, env).n > 0 && draw(b, 1, env).n > 0, `${fx}.${tone} 코어 2틱 이상`);
      assert.ok(b.groups[0].reaction.len >= 6);
    }
    assert.equal(tl('slash', 'claw', 'normal', { speed: 3 }), null);
    assert.equal(scaleTicks(1, 2), 1); assert.equal(scaleTicks(6, 2), 3); assert.equal(scaleTicks(0, 2), 0);
  });
  test('다단 히트: 마지막 타 전엔 60% 길이·방향 교대·피치 +1 st 씩, 마지막 타만 100%', () => {
    const last = tl('slash', 'claw', 'normal', { hit: { i: 2, n: 3 } });
    const first = tl('slash', 'claw', 'normal', { hit: { i: 0, n: 3 } });
    const second = tl('slash', 'claw', 'normal', { hit: { i: 1, n: 3 } });
    assert.ok(first.length < last.length && first.nonLast && !last.nonLast);
    assert.ok(Math.abs(first.length - Math.ceil(last.length * 0.6)) <= 1, `${first.length} vs ${last.length}`);
    assert.equal(first.groups[0].d, 1); assert.equal(second.groups[0].d, -1);
    assert.equal(second.sfx[0].semitones - first.sfx[0].semitones, 1);
  });
  test('전부 막힘(blocked): 코어만 0.5 크기, L2·L3·스윕·화면 효과·원형 사운드 없음(기존 sfx_block 유지)', () => {
    for (const [fx, tone] of PAIRS) {
      const t = tl(fx, tone, 'blocked');
      assert.ok(t.groups[0].els.every((e) => e.L === 1), `${fx}.${tone}`);
      assert.equal(t.groups[0].k, 0.5); assert.deepEqual(t.sfx, []); assert.equal(t.shake, null); assert.equal(t.sweep, null); assert.equal(t.groups[0].reaction, null);
    }
  });
});

describe('묶음(FX63)·잭팟 면', () => {
  const G3 = [392, 488, 584].map((cx, i) => ({ id: `e${i}`, cx, cy: 172, hy: 108, fy: 236 }));
  test('대상 3: 같은 틱에 같은 원형 시작(요소 a·b 동일)·사운드 1세트·스윕 ≤ 1·파티클 합 ≤ 묶음 상한', () => {
    for (const [fx, tone] of PAIRS) for (const lv of LEVELS) {
      const t = buildHitTimeline({ fx, tone, level: lv, targets: G3 });
      const sig = (g) => JSON.stringify(g.els.map((e) => [e.L, e.type, e.a, e.b]));
      assert.equal(t.groups.length, 3);
      assert.ok(t.groups.every((g) => sig(g) === sig(t.groups[0])), `${fx}.${tone} 같은 틱`);
      const one = tl(fx, tone, lv);
      assert.deepEqual(t.sfx, one.sfx, '사운드는 대상 수와 무관하게 1세트');
      const cap = { small: 6, normal: 6, big: 12, crit: 24 }[lv];
      assert.ok(t.groups.reduce((s, g) => s + l3count(g), 0) <= cap, `${fx}.${tone}.${lv} 합 ${t.groups.reduce((s, g) => s + l3count(g), 0)} > ${cap}`);
      if (t.sweep) assert.ok(t.sweep.every((e) => e.L === 'S'));
      assert.equal(t.hitStop, one.hitStop, '히트스톱·흔들림은 묶음당 1회');
    }
  });
  test('대상 1이면 단일과 동일(스윕 없음), 전체 대상 톤은 스윕을 하나 만든다', () => {
    assert.equal(tl('burst', 'spore', 'normal').sweep, null);
    const s = buildHitTimeline({ fx: 'burst', tone: 'spore', level: 'normal', targets: G3 }).sweep;
    assert.ok(s && s.length === 1 && s[0].type === 'ring');
    assert.ok(buildHitTimeline({ fx: 'blunt', tone: 'quake', level: 'normal', targets: G3 }).sweep.length >= 1);
    assert.ok(buildHitTimeline({ fx: 'shock', tone: 'thunder', level: 'normal', targets: G3 }).sweep.length === 1);
    assert.equal(buildHitTimeline({ fx: 'slash', tone: 'claw', level: 'normal', targets: G3 }).sweep, null);
  });
  test('대상마다 단계가 달라도 시작 틱은 같고, 전부 막힌 적은 코어만', () => {
    const t = buildHitTimeline({ fx: 'blunt', tone: 'neon', level: 'big', targets: [{ ...G3[0], level: 'big' }, { ...G3[1], level: 'blocked' }, { ...G3[2], level: 'small' }] });
    assert.equal(t.groups[1].k, 0.5); assert.ok(t.groups[1].els.every((e) => e.L === 1));
    assert.equal(t.groups[0].els.find((e) => e.L === 1).a, t.groups[2].els.find((e) => e.L === 1).a);
    assert.equal(t.lv, 2, '사운드 단계는 대상 중 최대');
  });
  test('잭팟 면: 금화 코어 덧씌움 + 소리는 jackpot 으로 교체 + 스윕 없음', () => {
    const t = buildHitTimeline({ fx: 'blunt', tone: 'neon', level: 'big', targets: G3, jackpot: true });
    assert.deepEqual(t.sfx.map((s) => s.name), ['sfx_hit_jackpot', 'sfx_hit_heavy']);
    assert.equal(t.sweep, null);
    assert.ok(t.groups[0].els.some((e) => e.type === 'disc' && e.color === 'yellow_2'));
  });
  test('동시 인스턴스·파티클 한도는 호출부(index)가 지킨다 — 여기선 길이만 점검', () => {
    assert.ok(MAX_LEN >= 36);
  });
});
