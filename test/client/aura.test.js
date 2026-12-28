// gfx/aura.js 순수 부분: 등급→파라미터 단조 증가, reduceFx 정적, 입자 수 상한, 결정성, 점멸 속도 상한.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  auraTier, auraParams, auraColor, auraPulse, auraParticles, auraRays, auraPixels, auraSpriteAlpha, coinFlicker, seedOf, drawAura,
  claimParticles, auraBeginFrame, auraState, setAuraCanvasFactory, STEP_TICKS, MAX_PARTICLES_PER_COIN, MAX_PARTICLES_SCREEN, TIER_BY_RARITY, ringCount, crackGap,
} from '../../src/client/gfx/aura.js';
import { loadRealRaw } from '../helpers/content_loader.js';

setAuraCanvasFactory(() => null); // Node: 캔버스 없음 → 직접 그리기 경로

const mockG = () => {
  const calls = [];
  return { calls, globalAlpha: 1, fillStyle: '', fillRect(...a) { calls.push(a); }, drawImage() { calls.push(['img']); } };
};

test('희귀도 → 단계: 실제 데이터의 모든 희귀도가 매핑되고 일반/기본/저주는 오라 없음', () => {
  const raw = loadRealRaw();
  const coins = raw.coins.coins || raw.coins;
  const rarities = new Set(coins.map((c) => c.rarity));
  for (const r of rarities) assert.ok(r in TIER_BY_RARITY, `매핑 없음: ${r}`);
  assert.equal(auraTier('basic'), 0);
  assert.equal(auraTier('common'), 0);
  assert.equal(auraTier('curse'), 4);
  assert.ok(auraTier('uncommon') > 0);
  assert.ok(auraTier('rare') > auraTier('uncommon'));
  assert.equal(auraTier('???'), 0);
});

test('auraParams: 단계가 오를수록 링·후광·입자·광선·알파가 단조 증가, 링 개수는 매 단계 엄격 증가', () => {
  const ps = [0, 1, 2, 3].map((t) => auraParams(t));
  for (let i = 1; i < ps.length; i++) {
    assert.ok(ps[i].rings.length > ps[i - 1].rings.length, `링 ${i}`);
    assert.ok(ps[i].halo >= ps[i - 1].halo);
    assert.ok(ps[i].particles >= ps[i - 1].particles);
    assert.ok(ps[i].rays >= ps[i - 1].rays);
    assert.ok(ps[i].alpha >= ps[i - 1].alpha);
  }
  assert.equal(ps[0].rings.length, 0);
  assert.equal(ps[0].particles, 0);
  assert.ok(ps[3].cycle && ps[3].flicker && ps[3].rays > 0);
  assert.ok(ps[2].particles > 0 && ps[1].particles === 0);
});

test('호버·선택은 오라를 강화하지만 입자 상한은 지킨다, 일반은 호버해도 오라 없음', () => {
  for (const t of [1, 2, 3]) {
    const base = auraParams(t);
    const hov = auraParams(t, { hover: true });
    const sel = auraParams(t, { selected: true });
    assert.ok(hov.alpha >= base.alpha && sel.alpha >= hov.alpha);
    assert.ok(sel.particles >= base.particles);
    assert.ok(sel.particles <= MAX_PARTICLES_PER_COIN);
    assert.ok(sel.alpha <= 1);
  }
  assert.equal(auraParams(0, { hover: true, selected: true }).rings.length, 0);
});

test('subtle(전투): 최상위만 약하게, 나머지는 없음. compact: 링 개수·입자 수는 단계대로 유지하고 폭만 줄임', () => {
  assert.equal(auraParams(2, { subtle: true }).rings.length, 0);
  assert.equal(auraParams(1, { subtle: true }).rings.length, 0);
  const s3 = auraParams(3, { subtle: true });
  assert.ok(s3.rings.length === 1 && s3.particles <= 2 && s3.rays === 0 && !s3.flicker);
  const c2 = auraParams(2, { compact: true });
  const c3 = auraParams(3, { compact: true });
  assert.ok(c3.rings.length > c2.rings.length && c3.particles > c2.particles);
  assert.ok(Math.max(...c3.rings) <= 6 && c3.halo <= 6 && c3.rays === 0);
});

test('reduceFx: 맥동·일렁임·회전·입자·색 순환·명멸 전부 정지, 링 개수(모양)는 유지', () => {
  for (const t of [1, 2, 3]) {
    const live = auraParams(t);
    const p = auraParams(t, { reduceFx: true });
    assert.equal(p.particles, 0);
    assert.equal(p.amp, 0);
    assert.ok(!p.cycle && !p.flicker && !p.animated);
    assert.equal(p.rings.length, live.rings.length, '모양 차이 유지');
    for (const tick of [0, 7, 19, 20, 55, 400, 9999]) {
      assert.equal(auraPulse(p, tick), 1);
      assert.equal(auraSpriteAlpha(p, tick), 1);
      assert.deepEqual(auraRays(p, tick, { k: 'c', r: 32 }), auraRays(p, 0, { k: 'c', r: 32 }));
    }
    for (let i = 0; i < p.rings.length; i++) assert.equal(auraColor(p, i, 0), auraColor(p, i, 0));
  }
  assert.equal(coinFlicker('rare', { reduceFx: true, t: 1 }), 1);
  // 그려진 픽셀도 시간에 따라 변하지 않는다
  const shape = { k: 'c', r: 32 };
  const a = mockG();
  const b = mockG();
  drawAura(a, shape, 50, 50, { rarity: 'rare', reduceFx: true, t: 3, seed: 5 });
  drawAura(b, shape, 50, 50, { rarity: 'rare', reduceFx: true, t: 777, seed: 5 });
  assert.deepEqual(a.calls, b.calls);
  assert.ok(a.calls.length > 50);
});

test('애니메이션은 초당 3회 이하: 맥동·색·일렁임 단계 길이 ≥ 20틱(60Hz), 명멸은 초당 1회 미만·진폭 작음', () => {
  assert.ok(STEP_TICKS >= 20);
  for (const t of [1, 2, 3]) {
    const p = auraParams(t);
    assert.ok(p.stepTicks >= 20);
    let changes = 0;
    let prev = auraPulse(p, 0);
    for (let tick = 1; tick <= 600; tick++) { const v = auraPulse(p, tick); if (v !== prev) changes++; prev = v; }
    assert.ok(changes <= 3 * 10, `10초 동안 맥동 변화 ${changes}회`);
    let colorChanges = 0;
    let pc = auraColor(p, 0, 0);
    for (let tick = 1; tick <= 600; tick++) { const c = auraColor(p, 0, Math.floor(tick / p.stepTicks)); if (c !== pc) colorChanges++; pc = c; }
    assert.ok(colorChanges <= 30);
  }
  const p3 = auraParams(3);
  let flips = 0;
  let prev = auraSpriteAlpha(p3, 0);
  for (let tick = 1; tick <= 600; tick++) { const v = auraSpriteAlpha(p3, tick); if (v !== prev) flips++; prev = v; assert.ok(v >= 0.9); }
  assert.ok(flips <= 2 * 10, `10초 동안 명멸 전환 ${flips}회(≤ 초당 2회 = 점멸 ≤ 1회)`);
});

test('입자: 코인당 ≤ 12, 결정적(같은 시드·시각 → 같은 결과), 시드가 다르면 다름', () => {
  const p = auraParams(3);
  const shape = { k: 'r', w: 96, h: 128 };
  const a = auraParticles(seedOf('RAR_third_eye'), 99, 123, shape, p, 2);
  assert.equal(a.length, MAX_PARTICLES_PER_COIN);
  assert.deepEqual(a, auraParticles(seedOf('RAR_third_eye'), 99, 123, shape, p, 2));
  assert.notDeepEqual(a, auraParticles(seedOf('RAR_golden_edge'), 99, 123, shape, p, 2));
  assert.notDeepEqual(a, auraParticles(seedOf('RAR_third_eye'), 99, 140, shape, p, 2));
  for (const q of a) assert.ok(Number.isFinite(q.x) && Number.isFinite(q.y) && q.color >= 0 && q.color < 32);
  assert.equal(auraParticles(1, p.particles, 0, shape, p, 1).length, p.particles);
});

test('입자 수명 70틱 이상: 한 입자가 초당 3회 넘게 깜빡이지 않는다(연속 이동)', () => {
  const p = auraParams(2);
  const shape = { k: 'c', r: 16 };
  const seed = seedOf('UNC_mirror');
  const hist = [];
  for (let t = 0; t < 70; t++) hist.push(auraParticles(seed, 1, t, shape, p, 1)[0]);
  let jumps = 0;
  for (let i = 1; i < hist.length; i++) if (Math.hypot(hist[i].x - hist[i - 1].x, hist[i].y - hist[i - 1].y) > 3) jumps++;
  assert.ok(jumps <= 1, `위치 점프 ${jumps}회`);
});

test('화면 전체 입자 예산 ≤ 80: 코인이 많아도 초과해서 그리지 않는다', () => {
  auraBeginFrame();
  const g = mockG();
  let total = 0;
  for (let i = 0; i < 20; i++) {
    const r = drawAura(g, { k: 'c', r: 16 }, 30 + i * 30, 50, { rarity: 'rare', t: 40, seed: i, scale: 1 });
    total += r.particles;
  }
  assert.ok(total <= MAX_PARTICLES_SCREEN, `총 ${total}`);
  assert.equal(total, MAX_PARTICLES_SCREEN);
  assert.equal(claimParticles(5), 0);
  auraBeginFrame();
  assert.equal(claimParticles(5), 5);
  assert.equal(auraState.budget, MAX_PARTICLES_SCREEN - 5);
});

test('auraPixels: 결정적이며 단계가 높을수록 픽셀이 많다, 클립 밖에는 그리지 않는다', () => {
  const shape = { k: 'r', w: 96, h: 128, rad: 4 };
  const cnt = (t) => { const r = auraPixels(shape, auraParams(t), 0, 0); return r.halo.length + r.ring.length; };
  assert.equal(cnt(2), cnt(2));
  assert.ok(cnt(0) === 0 && cnt(1) > 0 && cnt(2) > cnt(1) && cnt(3) > cnt(2));
  const clip = { x: -60, y: -69, w: 120, h: 70 };
  const r = auraPixels(shape, auraParams(3), 2, 2, clip);
  for (const [x, y] of [...r.halo, ...r.ring]) assert.ok(x >= clip.x && x < clip.x + clip.w && y >= clip.y && y < clip.y + clip.h);
  // 코인(안쪽)을 덮지 않는다: 모든 픽셀은 모양 바깥
  for (const [x, y] of auraPixels(shape, auraParams(3), 1, 1).ring) assert.ok(Math.abs(x) >= 44 || Math.abs(y) >= 60, '카드 안쪽을 침범');
});

test('drawAura: 일반 등급은 아무것도 그리지 않는다(null), 고급·희귀는 그린다', () => {
  const g = mockG();
  assert.equal(drawAura(g, { k: 'c', r: 16 }, 20, 20, { rarity: 'common', t: 5 }), null);
  assert.equal(drawAura(g, { k: 'c', r: 16 }, 20, 20, { rarity: 'basic', t: 5 }), null);
  assert.equal(g.calls.length, 0);
  assert.ok(drawAura(g, { k: 'c', r: 16 }, 20, 20, { rarity: 'uncommon', t: 5 }));
  assert.ok(g.calls.length > 0);
});

test('같은 시드·같은 시각 → 같은 그림(결정성)', () => {
  const run = () => { const g = mockG(); auraBeginFrame(); drawAura(g, { k: 'r', w: 96, h: 128, rad: 4 }, 100, 100, { rarity: 'rare', t: 321, seed: seedOf('RAR_x'), scale: 2 }); return g.calls; };
  assert.deepEqual(run(), run());
});
