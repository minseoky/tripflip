// ART1 로더: 개별 타임아웃·동시 요청 상한·우선순위·중복 제거·백오프 재시도·늦게 도착한 이미지 자동 반영.
// 캔버스 없는 Node 에서 플레이스홀더를 그릴 수 있도록 최소 스텁을 설치한다.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createAssets } from '../../src/client/assets.js';

function makeCtx() {
  return new Proxy({}, { get(t, k) { if (k in t) return t[k]; if (typeof k === 'symbol') return undefined; return () => ({ width: 0 }); }, set(t, k, v) { t[k] = v; return true; } });
}
class FakeCanvas {
  constructor(w = 300, h = 150) { this.width = w; this.height = h; }
  getContext() { return makeCtx(); }
}

/** 수동 시계: set(f, ms) → 핸들, advance(ms) 로 만기 타이머 실행. */
function clock() {
  let now = 0; let id = 0; const q = new Map();
  return {
    timers: { set: (f, ms) => { q.set(++id, { f, at: now + ms }); return id; }, clear: (h) => { q.delete(h); } },
    async advance(ms) {
      const end = now + ms;
      for (;;) {
        let next = null;
        for (const [k, t] of q) if (t.at <= end && (!next || t.at < next[1].at)) next = [k, t];
        if (!next) break;
        q.delete(next[0]); now = next[1].at; next[1].f();
        await flush();
      }
      now = end;
    },
  };
}
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

const mk = (n) => ({ palette: [], assets: Array.from({ length: n }, (_, i) => ({ id: `relic_t${i}`, kind: 'relic', w: 24, h: 24, file: `assets/relics/relic_t${i}.png` })) });

describe('ART1 assets 로더', () => {
  const installed = [];
  before(() => { if (globalThis.OffscreenCanvas === undefined) { globalThis.OffscreenCanvas = FakeCanvas; installed.push('OffscreenCanvas'); } });
  after(() => { for (const k of installed) delete globalThis[k]; });

  test('끝나지 않는 요청은 timeoutMs 뒤 실패 처리되고 load() 는 계속 진행한다(전체가 한 에셋에 멈추지 않음)', async () => {
    const c = clock();
    const man = mk(3);
    const loadImage = (url) => (url.endsWith('t1.png') ? new Promise(() => {}) : Promise.resolve({ url, width: 24, height: 24 }));
    const a = createAssets(man, { loadImage, timers: c.timers, timeoutMs: 8000, retries: 0 });
    let done = false;
    const p = a.load().then((r) => { done = true; return r; });
    await flush();
    assert.equal(done, false, '타임아웃 전에는 대기');
    await c.advance(8000);
    const res = await p;
    assert.deepEqual(res.loaded.sort(), ['relic_t0', 'relic_t2']);
    assert.deepEqual(res.placeholders, ['relic_t1']);
    assert.equal(a.status('relic_t1'), 'placeholder');
    assert.equal(a.stats().timedOut, 1);
  });

  test('동시 요청은 maxConcurrent 를 넘지 않는다', async () => {
    const c = clock();
    let live = 0; let peak = 0; const pending = [];
    const loadImage = (url) => new Promise((res) => { live++; peak = Math.max(peak, live); pending.push(() => { live--; res({ url }); }); });
    const a = createAssets(mk(20), { loadImage, timers: c.timers, maxConcurrent: 4 });
    const p = a.load();
    for (let i = 0; i < 40 && pending.length; i++) { await flush(); pending.splice(0).forEach((f) => f()); await flush(); }
    await p;
    assert.ok(peak <= 4, `peak ${peak}`);
    assert.equal(a.stats().loaded, 20);
  });

  test('대기 중인 에셋을 더 높은 priority 로 다시 요청하면 먼저 시작한다', async () => {
    const c = clock();
    const order = []; const pending = [];
    const loadImage = (url) => new Promise((res) => { order.push(url); pending.push(() => res({ url })); });
    const a = createAssets(mk(6), { loadImage, timers: c.timers, maxConcurrent: 1 });
    const bg = a.load(); // 0 번이 즉시 시작, 나머지 대기
    await flush();
    const urgent = a.load((x) => x.id === 'relic_t5', { priority: 9 });
    await flush();
    for (let i = 0; i < 20; i++) { pending.splice(0).forEach((f) => f()); await flush(); }
    await Promise.all([bg, urgent]);
    assert.ok(order[0].endsWith('t0.png'));
    assert.ok(order[1].endsWith('t5.png'), order.join(','));
  });

  test('같은 에셋을 동시에 두 번 load 해도 요청은 한 번, 이미 받은 에셋은 다시 요청하지 않는다', async () => {
    const calls = [];
    const a = createAssets(mk(2), { loadImage: (u) => { calls.push(u); return Promise.resolve({ u }); }, timers: clock().timers });
    await Promise.all([a.load(), a.load()]);
    await a.load();
    assert.equal(calls.length, 2);
  });

  test('실패한 에셋은 백오프(retryDelayMs·2^n)로 다시 받고, 성공하면 get() 이 실물을 주며 onChange 가 불린다', async () => {
    const c = clock();
    let attempts = 0; const changed = [];
    const img = { real: true, width: 24, height: 24 };
    const loadImage = () => { attempts++; return attempts < 3 ? Promise.reject(new Error('net')) : Promise.resolve(img); };
    const a = createAssets(mk(1), { loadImage, timers: c.timers, retries: 2, retryDelayMs: 1000, onChange: (id) => changed.push(id) });
    const res = await a.load();
    assert.deepEqual(res.placeholders, ['relic_t0']);
    assert.notEqual(a.get('relic_t0'), img);
    await c.advance(999); assert.equal(attempts, 1, '1 초 전엔 재시도 없음');
    await c.advance(1); await flush(); assert.equal(attempts, 2);
    await c.advance(1999); assert.equal(attempts, 2, '두 번째 대기는 2 초');
    await c.advance(1); await flush();
    assert.equal(attempts, 3);
    assert.equal(a.get('relic_t0'), img);
    assert.equal(a.status('relic_t0'), 'loaded');
    assert.deepEqual(changed, ['relic_t0']);
  });

  test('재시도는 retries 횟수까지만', async () => {
    const c = clock(); let attempts = 0;
    const a = createAssets(mk(1), { loadImage: () => { attempts++; return Promise.reject(new Error('x')); }, timers: c.timers, retries: 2, retryDelayMs: 10 });
    await a.load();
    await c.advance(10_000);
    assert.equal(attempts, 3);
    assert.equal(a.status('relic_t0'), 'placeholder');
  });

  test('타임아웃 뒤 늦게 도착한 이미지도 반영된다', async () => {
    const c = clock(); let resolveLate; const img = { late: true, width: 24, height: 24 };
    const a = createAssets(mk(1), { loadImage: () => new Promise((r) => { resolveLate = r; }), timers: c.timers, timeoutMs: 100, retries: 0 });
    const p = a.load();
    await flush();
    await c.advance(100);
    await p;
    assert.equal(a.status('relic_t0'), 'placeholder');
    resolveLate(img);
    await flush();
    assert.equal(a.get('relic_t0'), img);
  });

  test('pending 에셋은 요청하지 않는다', async () => {
    const calls = [];
    const man = mk(2); man.assets[1].pending = true;
    const a = createAssets(man, { loadImage: (u) => { calls.push(u); return Promise.resolve({}); }, timers: clock().timers });
    const res = await a.load();
    assert.equal(calls.length, 1);
    assert.deepEqual(res.placeholders, ['relic_t1']);
  });
});
