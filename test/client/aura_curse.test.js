// FX23: 저주 4단 오라(링 4·금 간 링·아래로 흐르는 입자·느린 맥동·reduceFx 정적).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  auraTier, auraParams, auraColor, auraPulse, auraParticles, auraPixels, coinFlicker, seedOf, drawAura, setAuraCanvasFactory,
  MAX_PARTICLES_PER_COIN, ringCount, crackGap,
} from '../../src/client/gfx/aura.js';

setAuraCanvasFactory(() => null);
const mockG = () => {
  const calls = [];
  return { calls, globalAlpha: 1, fillStyle: '', fillRect(...a) { calls.push(a); }, drawImage() { calls.push(['img']); } };
};

test('저주 4단: 링 개수 common1·uncommon2·rare3·curse4, 폴백 1', () => {
  assert.deepEqual(['common', 'uncommon', 'rare', 'curse'].map(ringCount), [1, 2, 3, 4]);
  assert.equal(ringCount(undefined), 1);
  assert.equal(auraTier('curse'), 4);
  const p = auraParams(4);
  assert.equal(p.rings.length, 4);
  assert.ok(p.rings.length > auraParams(3).rings.length);
  assert.equal(auraParams(9).tier, 4, '상한 4');
  assert.ok(p.broken && p.down && !p.cycle && !p.flicker && p.stepTicks >= 30);
  assert.ok(p.particles > 0 && p.particles <= MAX_PARTICLES_PER_COIN);
  for (let i = 0; i < 4; i++) assert.ok([20, 19, 7].includes(auraColor(p, i, 0)), '보라 계열 링');
  for (const c of p.pColors) assert.ok([22, 7, 19, 23].includes(c), '암적·보라 입자');
});

test('저주 입자는 아래로 흐른다', () => {
  const p = auraParams(4);
  const seed = seedOf('CUR_x');
  let down = 0;
  for (let t = 0; t < 60; t += 6) {
    const a = auraParticles(seed, 1, t, { k: 'c', r: 16 }, p, 1)[0];
    const b = auraParticles(seed, 1, t + 6, { k: 'c', r: 16 }, p, 1)[0];
    if (b.y > a.y) down++;
    assert.ok(a.drip);
  }
  assert.ok(down >= 8, `내려감 ${down}/10`);
});

test('금 간 링: 일부가 비어 있고(점선 아님) 균열 칸이 2~5/12', () => {
  const p = auraParams(4);
  const near = (r) => ([x, y]) => Math.abs(Math.hypot(x + 0.5, y + 0.5) - r) < 0.6;
  const cur = auraPixels({ k: 'c', r: 32 }, p, 0, 0).ring.filter(near(34));
  const full = auraPixels({ k: 'c', r: 32 }, { ...p, broken: false }, 0, 0).ring.filter(near(34));
  assert.ok(cur.length > 0 && cur.length < full.length);
  let gaps = 0;
  for (let b = 0; b < 12; b++) if (crackGap(-Math.PI + ((b + 0.5) * Math.PI) / 6, 0, 0)) gaps++;
  assert.ok(gaps >= 2 && gaps <= 5, `gaps ${gaps}`);
});

test('reduceFx: 입자·맥동 정지, 금 간 링 4개 모양 유지, 시간 불변. subtle/compact', () => {
  const p = auraParams(4, { reduceFx: true });
  assert.equal(p.particles, 0);
  assert.equal(p.rings.length, 4);
  assert.ok(p.broken && !p.animated);
  assert.equal(auraPulse(p, 55), 1);
  const a = mockG();
  const b = mockG();
  drawAura(a, { k: 'c', r: 32 }, 50, 50, { rarity: 'curse', reduceFx: true, t: 3, seed: 5 });
  drawAura(b, { k: 'c', r: 32 }, 50, 50, { rarity: 'curse', reduceFx: true, t: 999, seed: 5 });
  assert.deepEqual(a.calls, b.calls);
  assert.ok(a.calls.length > 50);
  const s = auraParams(4, { subtle: true });
  assert.ok(s.rings.length === 2 && s.particles <= 3 && s.broken && s.rings.length < p.rings.length);
  assert.equal(auraParams(4, { subtle: true, reduceFx: true }).particles, 0);
  const c = auraParams(4, { compact: true });
  assert.equal(c.rings.length, 4);
  assert.ok(c.broken && c.particles <= 4);
  assert.equal(coinFlicker('curse', { t: 3 }), 1);
  let changes = 0;
  let prev = auraPulse(auraParams(4), 0);
  for (let t = 1; t <= 600; t++) { const v = auraPulse(auraParams(4), t); if (v !== prev) changes++; prev = v; }
  assert.ok(changes <= 3 * 10, `맥동 변화 ${changes}`);
});
