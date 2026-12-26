// QA2: savesync 의 만료·오프라인 알림(onEvent), safeStorage 폴백.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createSaveSync, safeStorage } from '../../src/client/savesync.js';
import { createSave } from '../../src/shared/save.js';

async function settle() {
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
}

function makeClock(start = 0) {
  let t = start;
  let seq = 0;
  let q = [];
  return {
    now: () => t,
    timers: {
      setTimeout(fn, ms) { const id = ++seq; q.push({ id, fn, at: t + Math.max(0, Number(ms) || 0) }); return id; },
      clearTimeout(id) { q = q.filter((e) => e.id !== id); },
    },
    async advance(ms) {
      const end = t + ms;
      for (;;) {
        await settle();
        q.sort((a, b) => a.at - b.at || a.id - b.id);
        const next = q[0];
        if (!next || next.at > end) break;
        q.shift();
        t = next.at;
        next.fn();
      }
      t = end;
      await settle();
    },
  };
}

function makeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } };
}

const OK = (save) => ({ ok: true, status: 200, data: { ok: true, updatedAt: save.updatedAt } });
const NETWORK = { ok: false, status: 0, code: 'NETWORK', message: 'm', data: null };
const E401 = { ok: false, status: 401, code: 'UNAUTHORIZED', message: 'm', data: null };

function makeApi(put) {
  const queue = [...put];
  return { putSave: (s) => Promise.resolve(queue.length ? queue.shift() : OK(s)), getSave: () => Promise.resolve(null) };
}

const save = (n) => ({ ...createSave({ now: 1 }), achievements: { ACH_first_flip: n } });

describe('QA2 onEvent·safeStorage', () => {
  test('401(로그인 만료) → onEvent("expired") 한 번, 이후는 게스트 모드', async () => {
    const events = [];
    const clock = makeClock(0);
    const sync = createSaveSync({ api: makeApi([E401]), storage: makeStorage(), now: clock.now, timers: clock.timers, onEvent: (k) => events.push(k) });
    sync.set(save(1));
    await clock.advance(2000);
    assert.deepEqual(events, ['expired']);
    assert.equal(sync.status(), 'guest');
    sync.set(save(2));
    await clock.advance(5000);
    assert.deepEqual(events, ['expired']);
  });

  test('네트워크 오류 → onEvent("offline") 는 상태가 바뀔 때만(재시도 실패는 중복 없음)', async () => {
    const events = [];
    const clock = makeClock(0);
    const sync = createSaveSync({ api: makeApi([NETWORK, NETWORK]), storage: makeStorage(), now: clock.now, timers: clock.timers, onEvent: (k) => events.push(k) });
    sync.set(save(1));
    await clock.advance(2000);
    assert.deepEqual(events, ['offline']);
    await clock.advance(30000);
    assert.deepEqual(events, ['offline']);
  });

  test('safeStorage: setItem 이 던져도 메모리로 폴백하고 onFail 은 한 번만', () => {
    const fails = [];
    const raw = { getItem: () => null, setItem: () => { throw new Error('quota'); }, removeItem: () => {} };
    const st = safeStorage(raw, (k) => fails.push(k));
    st.setItem('a', '1');
    st.setItem('b', '2');
    assert.equal(st.getItem('a'), '1');
    assert.equal(st.getItem('b'), '2');
    assert.deepEqual(fails, ['write']);
    assert.equal(st.failed, true);
  });

  test('safeStorage: 저장소 없음·getItem 예외는 null, 정상이면 그대로 통과', () => {
    assert.equal(safeStorage(null).getItem('x'), null);
    const bad = { getItem: () => { throw new Error('SecurityError'); }, setItem() {}, removeItem() {} };
    assert.equal(safeStorage(bad).getItem('x'), null);
    const ok = makeStorage();
    const st = safeStorage(ok);
    st.setItem('k', 'v');
    assert.equal(ok.getItem('k'), 'v');
    assert.equal(st.failed, false);
  });
});
