// SV2: 새 기기(빈 localStorage)에서 로그인하면 서버의 진행 중 런(선택 대기 포함)을 이어받는다.
// 빈 로컬이 만든 기본 세이브(updatedAt = 지금)가 병합 기준이 돼 서버 런을 지우고 서버까지 덮어쓰던 버그의 회귀 테스트.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createSaveSync } from '../../src/client/savesync.js';
import { createSave, withRun } from '../../src/shared/save.js';

const KEY = 'tripflip.save';
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
function makeStorage(initial = {}) {
  const m = new Map(Object.entries(initial));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, json: () => (m.has(KEY) ? JSON.parse(m.get(KEY)) : null) };
}
function setup({ storage, server, start }) {
  const puts = [];
  const api = {
    putSave: (s) => { puts.push(structuredClone(s)); return Promise.resolve({ ok: true, status: 200, data: { ok: true, updatedAt: s.updatedAt } }); },
    getSave: () => Promise.resolve({ ok: true, status: 200, data: { save: server } }),
  };
  const timers = { setTimeout: () => 1, clearTimeout: () => {} };
  return { sync: createSaveSync({ api, storage, now: () => start, timers }), puts };
}
const RUN = { v: 1, rulesVersion: 2, seed: '7', speciesId: 'SP_glim', screen: 'battle', battle: { pending: { kind: 'flip', options: ['a', 'b'] } } };

describe('SV2 onLogin — 새 기기에서 서버 런 이어받기', () => {
  test('빈 로컬 + 서버에 런 → 런이 남고 서버는 덮어쓰이지 않는다', async () => {
    const server = withRun(createSave({ now: 1000, nick: 'tester', ageConfirmed: true }), RUN, 2000);
    const storage = makeStorage();
    const { sync, puts } = setup({ storage, server, start: 9000 });
    sync.setGuest(true);
    await sync.onLogin();
    await settle();
    assert.deepStrictEqual(storage.json().run, RUN);
    assert.equal(puts.length, 0);
    assert.equal(sync.status(), 'synced');
  });

  test('게스트가 아무 진행 없이(기본 세이브) 로그인 → 서버 런 유지', async () => {
    const server = withRun(createSave({ now: 1000, nick: 'tester', ageConfirmed: true }), RUN, 2000);
    const storage = makeStorage({ [KEY]: JSON.stringify(createSave({ now: 8000 })) });
    const { sync } = setup({ storage, server, start: 9000 });
    sync.setGuest(true);
    await sync.onLogin();
    await settle();
    assert.deepStrictEqual(storage.json().run, RUN);
  });

  test('로컬에서 런을 끝낸 기록(stats.runs>0)이 있으면 서버의 옛 런을 되살리지 않는다', async () => {
    const server = withRun(createSave({ now: 1000, nick: 'tester', ageConfirmed: true }), RUN, 2000);
    const local = createSave({ now: 8000 });
    local.stats.runs = 1;
    const storage = makeStorage({ [KEY]: JSON.stringify(local) });
    const { sync } = setup({ storage, server, start: 9000 });
    sync.setGuest(true);
    await sync.onLogin();
    await settle();
    assert.equal(storage.json().run, null);
  });
});
