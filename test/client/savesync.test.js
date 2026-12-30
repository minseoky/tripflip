// 계약 §18.6 savesync.js(rlyeh 그대로 + 기본 key "tripflip.save" + 새 save.js 의 migrateSave/validateSave/mergeSaves) —
// 가짜 api·storage·타이머로 로컬 우선 저장, 2000ms 디바운스, 오프라인 30초 재시도, 409 병합(§17.3: mergeSaves + updatedAt = max+1),
// 401 게스트 전환, 로그인 병합을 검증한다. 병합 기대값은 계약 §16 mergeSaves 규칙으로 손계산했다.
// 구현 모듈: src/client/savesync.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createSaveSync } from '../../src/client/savesync.js';
import { assertNotMutated } from '../helpers/index.js';

const KEY = 'tripflip.save';

async function settle() {
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
}

// 수동 시계 + 타이머. advance(ms) 는 만기된 타이머를 시간 순으로 실행하고 사이사이 마이크로태스크를 비운다.
function makeClock(start = 0) {
  let t = start;
  let seq = 0;
  let q = [];
  return {
    now: () => t,
    timers: {
      setTimeout(fn, ms) {
        const id = ++seq;
        q.push({ id, fn, at: t + Math.max(0, Number(ms) || 0) });
        return id;
      },
      clearTimeout(id) {
        q = q.filter((e) => e.id !== id);
      },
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

function makeStorage(initial = {}) {
  const m = new Map(Object.entries(initial));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    json: (k = KEY) => (m.has(k) ? JSON.parse(m.get(k)) : null),
  };
}

const OK_PUT = (save) => ({ ok: true, status: 200, data: { ok: true, updatedAt: save.updatedAt } });
const NETWORK = { ok: false, status: 0, code: 'NETWORK', message: 'm', data: null };
const E500 = { ok: false, status: 500, code: 'INTERNAL', message: 'm', data: { error: { code: 'INTERNAL', message: 'm' } } };
const E401 = { ok: false, status: 401, code: 'UNAUTHORIZED', message: 'm', data: { error: { code: 'UNAUTHORIZED', message: 'm' } } };
const E400 = { ok: false, status: 400, code: 'BAD_SAVE', message: 'm', data: { error: { code: 'BAD_SAVE', message: 'm' }, details: [] } };
const conflict = (server) => ({ ok: false, status: 409, code: 'CONFLICT', message: 'm', data: { error: { code: 'CONFLICT', message: 'm' }, save: server } });

function makeApi({ put = [], putDefault = OK_PUT, get = null } = {}) {
  const queue = [...put];
  const calls = { putSave: [], getSave: 0 };
  const resolve = (r, save) => (typeof r === 'function' ? r(save) : r);
  return {
    calls,
    putSave(save) {
      calls.putSave.push(structuredClone(save));
      return Promise.resolve(resolve(queue.length ? queue.shift() : putDefault, save));
    },
    getSave() {
      calls.getSave++;
      return Promise.resolve(get);
    },
    me: () => Promise.resolve({ ok: true, status: 200, data: { user: { nick: 'tester', createdAt: 1 } } }),
    health: () => Promise.resolve({ ok: true, status: 200, data: { ok: true } }),
  };
}

// 계약 §16 기본 모양의 유효 세이브
const ZERO_STATS = { runs: 0, wins: 0, tosses: 0, heads: 0, tails: 0, edges: 0, busts: 0, calls: 0, callHits: 0, maxStreak: 0, maxTrip: 0, kills: 0, gold: 0, playSec: 0 };
const DEF_UNLOCKS = { species: ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi'], coins: [], relics: [], avatars: ['AV_default'], titles: [], doseMax: 0, daily: false };
const DEF_SETTINGS = { bgm: 0.6, sfx: 0.8, fastAnim: false, animSpeed: 1, reduceFx: false, fullscreen: false, scale: 'auto', colorAssist: false, showProb: true };
const EMPTY_CODEX = { coins: [], relics: [], items: [], enemies: [], species: [] };
function makeSave(over = {}) {
  const base = {
    version: 2, updatedAt: 0,
    story: { stage: 0, clears: { major: 0, challenge: 0 } },
    profile: { nick: '', avatar: 'AV_default', createdAt: 0, ageConfirmed: false, title: null },
    unlocks: structuredClone(DEF_UNLOCKS),
    codex: structuredClone(EMPTY_CODEX),
    achievements: {},
    records: {},
    stats: { ...ZERO_STATS },
    daily: {},
    run: null,
    settings: { ...DEF_SETTINGS },
  };
  return { ...base, ...structuredClone(over) };
}

function setup({ storage = makeStorage(), api = makeApi(), start = 0, key } = {}) {
  const clock = makeClock(start);
  const opts = { api, storage, now: clock.now, timers: clock.timers };
  if (key !== undefined) opts.key = key;
  return { sync: createSaveSync(opts), clock, api, storage };
}

// ── load ───────────────────────────────────────────────────
describe('계약 §18.6 load() — 로컬 세이브 읽기', () => {
  test('§18.6 load: storage 비어 있음 → createSave({now}) — v1, updatedAt = createdAt = now, 기본 해금', () => {
    const s = setup({ start: 4242 }).sync.load();
    assert.equal(s.version, 2);
    assert.equal(s.updatedAt, 4242);
    assert.equal(s.profile.createdAt, 4242);
    assert.equal(s.run, null);
    assert.deepStrictEqual(s.unlocks, DEF_UNLOCKS);
    assert.deepStrictEqual(s.stats, ZERO_STATS);
    assert.deepStrictEqual(s.settings, DEF_SETTINGS);
  });

  test('§18.6 load: 기본 키 "tripflip.save" 의 유효한 저장본은 그대로 반환', () => {
    const saved = makeSave({ updatedAt: 777, codex: { ...EMPTY_CODEX, coins: ['BAS_jab'] }, records: { SP_glim: { 0: { runs: 1, wins: 0, bestScore: 10, bestTimeSec: null, bestFloor: 2 } } } });
    const { sync } = setup({ storage: makeStorage({ [KEY]: JSON.stringify(saved) }), start: 9999 });
    assert.deepStrictEqual(sync.load(), saved);
  });

  test('§18.6 / §20#35 rlyeh 키 "dsr.save" 는 읽지 않는다(새 세이브)', () => {
    const saved = makeSave({ updatedAt: 777, codex: { ...EMPTY_CODEX, coins: ['BAS_jab'] } });
    const s = setup({ storage: makeStorage({ 'dsr.save': JSON.stringify(saved) }), start: 31 }).sync.load();
    assert.equal(s.updatedAt, 31);
    assert.deepStrictEqual(s.codex, EMPTY_CODEX);
  });

  test('§18.6 load: 깨진 JSON → throw 없이 새 세이브(updatedAt = now)', () => {
    const { sync } = setup({ storage: makeStorage({ [KEY]: '{"version":1,' }), start: 55 });
    let s;
    assert.doesNotThrow(() => { s = sync.load(); });
    assert.equal(s.updatedAt, 55);
  });

  test('§18.6 / §16 load: JSON 은 맞지만 validateSave 실패(잘못된 코인 ID) → 깨진 원소만 걸러 복구(원본은 .bak)', () => {
    const bad = makeSave({ updatedAt: 10, codex: { ...EMPTY_CODEX, coins: ['not an id', 'BAS_jab'] }, achievements: { ACH_first_flip: 5 } });
    const storage = makeStorage({ [KEY]: JSON.stringify(bad) });
    const { sync } = setup({ storage, start: 66 });
    const s = sync.load();
    assert.equal(s.updatedAt, 10);
    assert.deepStrictEqual(s.codex, { ...EMPTY_CODEX, coins: ['BAS_jab'] });
    assert.deepStrictEqual(s.achievements, { ACH_first_flip: 5 });
    assert.equal(sync.loadNote(), 'repaired');
    assert.equal(storage.getItem(`${KEY}.bak`), JSON.stringify(bad));
    assert.deepStrictEqual(storage.json(), s, '복구본이 로컬에 다시 저장된다');
  });

  test('§18.6 load: 깨진 JSON → 새 세이브 + 원본 .bak + loadNote=corrupt, 정상 세이브는 loadNote=null', () => {
    const storage = makeStorage({ [KEY]: '{"version":1,' });
    const { sync } = setup({ storage, start: 55 });
    sync.load();
    assert.equal(sync.loadNote(), 'corrupt');
    assert.equal(storage.getItem(`${KEY}.bak`), '{"version":1,');
    const ok = setup({ storage: makeStorage({ [KEY]: JSON.stringify(makeSave({ updatedAt: 3 })) }), start: 9 }).sync;
    ok.load();
    assert.equal(ok.loadNote(), null);
  });

  test('§18.6 / §16 load: version 없는 v0 블롭 → migrateSave 로 v2(누락 키 기본값), 기존 값 유지', () => {
    const v0 = { updatedAt: 321, codex: { coins: ['BAS_jab'] }, achievements: { ACH_first_flip: 5 } };
    const s = setup({ storage: makeStorage({ [KEY]: JSON.stringify(v0) }), start: 9000 }).sync.load();
    assert.equal(s.version, 2);
    assert.equal(s.updatedAt, 321);
    assert.deepStrictEqual(s.codex, { ...EMPTY_CODEX, coins: ['BAS_jab'] });
    assert.deepStrictEqual(s.achievements, { ACH_first_flip: 5 });
    assert.deepStrictEqual(s.settings, DEF_SETTINGS);
  });

  test('§18.6 / §16 load: v1 인데 settings.animSpeed 없음 → 마이그레이션이 1 로 채움', () => {
    const v1 = makeSave({ updatedAt: 400 });
    delete v1.settings.animSpeed;
    const s = setup({ storage: makeStorage({ [KEY]: JSON.stringify(v1) }), start: 9000 }).sync.load();
    assert.equal(s.updatedAt, 400);
    assert.equal(s.settings.animSpeed, 1);
  });

  test('§18.6 / §16 load: 미래 버전(version 3) → migrateSave 가 throw 해도 load 는 throw 하지 않고 새 세이브', () => {
    const { sync } = setup({ storage: makeStorage({ [KEY]: JSON.stringify(makeSave({ updatedAt: 10, version: 3 })) }), start: 77 });
    let s;
    assert.doesNotThrow(() => { s = sync.load(); });
    assert.equal(s.version, 2);
    assert.equal(s.updatedAt, 77);
  });

  test('§18.6 load: key 옵션 — 다른 키의 값은 읽지 않는다', () => {
    const saved = makeSave({ updatedAt: 5, achievements: { ACH_edge_10: 1 } });
    const storage = makeStorage({ [KEY]: JSON.stringify(makeSave({ updatedAt: 6 })), custom: JSON.stringify(saved) });
    assert.deepStrictEqual(setup({ storage, key: 'custom', start: 100 }).sync.load(), saved);
  });
});

// ── set / 디바운스 ─────────────────────────────────────────
describe('계약 §18.6 set() — 로컬 우선 + 2000ms 디바운스', () => {
  test('§18.6 set: 즉시(동기) storage 에 쓰고 updatedAt = now() 로 찍는다', () => {
    const { sync, storage } = setup({ start: 7777 });
    sync.setGuest(false);
    sync.set(makeSave({ updatedAt: 1, achievements: { ACH_first_flip: 3 } }));
    assert.deepStrictEqual(storage.json(), makeSave({ updatedAt: 7777, achievements: { ACH_first_flip: 3 } }));
  });

  test('§18.6 set: key 옵션의 키에 쓰고 기본 키는 건드리지 않음', () => {
    const { sync, storage } = setup({ key: 'k2', start: 3 });
    sync.setGuest(true);
    sync.set(makeSave());
    assert.equal(storage.json('k2').updatedAt, 3);
    assert.equal(storage.getItem(KEY), null);
  });

  test('§0.5 set: 넘긴 세이브 객체를 변경하지 않는다', () => {
    const { sync } = setup({ start: 500 });
    sync.setGuest(false);
    assertNotMutated(makeSave({ updatedAt: 1 }), (s) => sync.set(s));
  });

  test('§18.6 set(게스트): storage 만 쓰고 putSave 는 절대 호출하지 않음, status "guest"', async () => {
    const { sync, clock, api, storage } = setup();
    sync.setGuest(true);
    sync.set(makeSave({ achievements: { ACH_first_flip: 1 } }));
    await clock.advance(120000);
    assert.equal(api.calls.putSave.length, 0);
    assert.deepStrictEqual(storage.json().achievements, { ACH_first_flip: 1 });
    assert.equal(sync.status(), 'guest');
  });

  test('§18.6 set(로그인): 1999ms 에는 전송 없음, 2000ms 에 putSave 1회(저장된 블롭 그대로)', async () => {
    const { sync, clock, api, storage } = setup({ start: 1000 });
    sync.setGuest(false);
    sync.set(makeSave({ achievements: { ACH_first_flip: 1 } }));
    await clock.advance(1999);
    assert.equal(api.calls.putSave.length, 0);
    await clock.advance(1);
    assert.equal(api.calls.putSave.length, 1);
    assert.deepStrictEqual(api.calls.putSave[0], storage.json());
    assert.equal(api.calls.putSave[0].updatedAt, 1000);
  });

  test('§18.6 디바운스: 1500ms 뒤 다시 set → 첫 예약 취소, 3500ms 에 최신 블롭으로 1회만', async () => {
    const { sync, clock, api } = setup();
    sync.setGuest(false);
    sync.set(makeSave({ achievements: { ACH_first_flip: 1 } }));
    await clock.advance(1500);
    sync.set(makeSave({ achievements: { ACH_first_flip: 1, ACH_edge_10: 2 } }));
    await clock.advance(1999); // t = 3499
    assert.equal(api.calls.putSave.length, 0);
    await clock.advance(1); // t = 3500
    assert.equal(api.calls.putSave.length, 1);
    assert.deepStrictEqual(api.calls.putSave[0].achievements, { ACH_first_flip: 1, ACH_edge_10: 2 });
    assert.equal(api.calls.putSave[0].updatedAt, 1500);
    await clock.advance(10000);
    assert.equal(api.calls.putSave.length, 1);
  });

  test('§18.1 / §18.6 행동마다 set(전투 중 연속 저장 10회, 100ms 간격) → 마지막 set 2000ms 뒤 1회 전송', async () => {
    const { sync, clock, api } = setup();
    sync.setGuest(false);
    for (let i = 0; i < 10; i++) {
      sync.set(makeSave({ stats: { ...ZERO_STATS, tosses: i } }));
      await clock.advance(100);
    }
    // 마지막 set 시각 900 → 전송 2900
    await clock.advance(1899); // t = 2899
    assert.equal(api.calls.putSave.length, 0);
    await clock.advance(1);
    assert.equal(api.calls.putSave.length, 1);
    assert.equal(api.calls.putSave[0].stats.tosses, 9);
  });

  test('§18.6 status: set 직후 "pending", 전송 성공 후 "synced"', async () => {
    const { sync, clock } = setup();
    sync.setGuest(false);
    sync.set(makeSave());
    assert.equal(sync.status(), 'pending');
    await clock.advance(2000);
    assert.equal(sync.status(), 'synced');
  });

  test('§18.6 setGuest(true) → status "guest"', () => {
    const { sync } = setup();
    sync.setGuest(true);
    assert.equal(sync.status(), 'guest');
  });
});

// ── flush ─────────────────────────────────────────────────
describe('계약 §18.6 flush()', () => {
  test('§18.6 flush: 디바운스를 기다리지 않고 즉시 전송, 이후 예약 타이머는 중복 전송하지 않는다', async () => {
    const { sync, clock, api } = setup({ start: 100 });
    sync.setGuest(false);
    sync.set(makeSave({ achievements: { ACH_first_flip: 1 } }));
    await sync.flush();
    await settle();
    assert.equal(api.calls.putSave.length, 1);
    assert.equal(api.calls.putSave[0].updatedAt, 100);
    assert.equal(sync.status(), 'synced');
    await clock.advance(5000);
    assert.equal(api.calls.putSave.length, 1);
  });

  test('§18.6 flush: 보낼 것이 없으면(set 없음) putSave 호출 없음', async () => {
    const { sync, api } = setup();
    sync.setGuest(false);
    await sync.flush();
    await settle();
    assert.equal(api.calls.putSave.length, 0);
  });

  test('§18.6 flush(게스트): 전송하지 않는다', async () => {
    const { sync, api } = setup();
    sync.setGuest(true);
    sync.set(makeSave());
    await sync.flush();
    await settle();
    assert.equal(api.calls.putSave.length, 0);
  });
});

// ── 실패 처리 ─────────────────────────────────────────────
describe('계약 §18.6 실패 처리 — 오프라인 재시도·409·401', () => {
  test('§18.6 네트워크 오류 → status "offline", 실패 시점 + 30000ms 에 재시도(29999ms 에는 아님)', async () => {
    const api = makeApi({ put: [NETWORK] });
    const { sync, clock } = setup({ api });
    sync.setGuest(false);
    sync.set(makeSave({ achievements: { ACH_first_flip: 1 } }));
    await clock.advance(2000); // 첫 전송 실패 (t=2000)
    assert.equal(api.calls.putSave.length, 1);
    assert.equal(sync.status(), 'offline');
    await clock.advance(29999);
    assert.equal(api.calls.putSave.length, 1);
    await clock.advance(1); // t = 32000
    assert.equal(api.calls.putSave.length, 2);
    assert.deepStrictEqual(api.calls.putSave[1], api.calls.putSave[0]);
    assert.equal(sync.status(), 'synced');
  });

  test('§18.6 5xx(500 INTERNAL)도 오프라인 취급 → 30000ms 후 재시도', async () => {
    const api = makeApi({ put: [E500] });
    const { sync, clock } = setup({ api });
    sync.setGuest(false);
    sync.set(makeSave());
    await clock.advance(2000);
    assert.equal(sync.status(), 'offline');
    await clock.advance(30000);
    assert.equal(api.calls.putSave.length, 2);
    assert.equal(sync.status(), 'synced');
  });

  test('§18.6 계속 실패하면 30초마다 재시도(2000, 32000, 62000)', async () => {
    const api = makeApi({ put: [NETWORK, NETWORK, NETWORK] });
    const { sync, clock } = setup({ api });
    sync.setGuest(false);
    sync.set(makeSave());
    await clock.advance(2000);
    await clock.advance(30000);
    assert.equal(api.calls.putSave.length, 2);
    assert.equal(sync.status(), 'offline');
    await clock.advance(29999);
    assert.equal(api.calls.putSave.length, 2);
    await clock.advance(1);
    assert.equal(api.calls.putSave.length, 3);
  });

  test('§18.6 400 BAD_SAVE 같은 4xx 는 같은 블롭을 재시도하지 않는다(30초 뒤에도 1회)', async () => {
    const api = makeApi({ put: [E400] });
    const { sync, clock } = setup({ api });
    sync.setGuest(false);
    sync.set(makeSave());
    await clock.advance(2000);
    await clock.advance(120000);
    assert.equal(api.calls.putSave.length, 1);
    assert.notEqual(sync.status(), 'synced');
  });

  test('§18.6 오프라인 중 로컬 저장은 계속 즉시 반영되고, 복구 후 마지막 전송은 최신 블롭', async () => {
    const api = makeApi({ put: [NETWORK] });
    const { sync, clock, storage } = setup({ api });
    sync.setGuest(false);
    sync.set(makeSave({ achievements: { ACH_first_flip: 1 } }));
    await clock.advance(2000); // 실패
    await clock.advance(8000); // t = 10000
    sync.set(makeSave({ achievements: { ACH_first_flip: 1, ACH_edge_10: 9000 } }));
    assert.deepStrictEqual(storage.json().achievements, { ACH_first_flip: 1, ACH_edge_10: 9000 });
    assert.equal(storage.json().updatedAt, 10000);
    await clock.advance(60000);
    const last = api.calls.putSave[api.calls.putSave.length - 1];
    assert.deepStrictEqual(last, storage.json());
    assert.equal(sync.status(), 'synced');
  });

  test('§18.6 / §16 / §17.3 409: mergeSaves(local, 서버본) + updatedAt = max+1 → storage 저장 → 즉시 재전송', async () => {
    const server = makeSave({
      updatedAt: 20000,
      profile: { nick: 'tester', avatar: 'AV_default', createdAt: 0, ageConfirmed: true, title: null },
      unlocks: { ...DEF_UNLOCKS, coins: ['RAR_golden_edge'], doseMax: 2 },
      codex: { ...EMPTY_CODEX, coins: ['COM_streak_hammer'] },
      achievements: { ACH_first_flip: 3000 },
      records: {
        SP_glim: { 0: { runs: 2, wins: 1, bestScore: 800, bestTimeSec: 1500, bestFloor: 20 } },
        SP_moog: { 1: { runs: 1, wins: 0, bestScore: 100, bestTimeSec: null, bestFloor: 5 } },
      },
      stats: { ...ZERO_STATS, runs: 2, tosses: 50 },
      daily: { '2026-12-25': { score: 500, outcome: 'defeat', floor: 10 } },
    });
    const local = makeSave({
      profile: { nick: '', avatar: 'AV_default', createdAt: 500, ageConfirmed: true, title: null },
      unlocks: { ...DEF_UNLOCKS, coins: ['UNC_mirror'], doseMax: 1, daily: true },
      codex: { ...EMPTY_CODEX, coins: ['BAS_jab'] },
      achievements: { ACH_first_flip: 2000, ACH_edge_10: 4000 },
      records: { SP_glim: { 0: { runs: 1, wins: 1, bestScore: 900, bestTimeSec: 1400, bestFloor: 25 } } },
      stats: { ...ZERO_STATS, runs: 1, tosses: 80, edges: 3 },
      daily: { '2026-12-25': { score: 700, outcome: 'victory', floor: 33 }, '2026-12-26': { score: 100, outcome: 'defeat', floor: 3 } },
      run: { v: 1, seed: '7', speciesId: 'SP_glim' },
      settings: { ...DEF_SETTINGS, bgm: 0.2, animSpeed: 2 },
    });
    // 손계산: local.updatedAt = 10000(set 시각) < 20000 → 기준 = 서버본.
    //  unlocks: coins 서버 순서 + 나머지 [RAR_golden_edge, UNC_mirror], doseMax max(2,1)=2, daily OR = true
    //  codex.coins [COM_streak_hammer, BAS_jab]; achievements 키 합집합·작은 타임스탬프 {first_flip 2000, edge_10 4000}
    //  records.SP_glim.0 = {runs max 2, wins max 1, bestScore max 900, bestTimeSec min 1400, bestFloor max 25}, SP_moog 은 서버 것
    //  stats 키별 max {runs 2, tosses 80, edges 3}; daily 2026-12-25 는 score 큰 쪽(700, 로컬), 2026-12-26 은 로컬
    //  run·settings·profile = 기준(서버) — 단 ageConfirmed true∨true, createdAt = 0 아닌 값 중 min = 500
    //  updatedAt = max(10000, 20000) + 1 = 20001
    const expected = makeSave({
      updatedAt: 20001,
      profile: { nick: 'tester', avatar: 'AV_default', createdAt: 500, ageConfirmed: true, title: null },
      unlocks: { ...DEF_UNLOCKS, coins: ['RAR_golden_edge', 'UNC_mirror'], doseMax: 2, daily: true },
      codex: { ...EMPTY_CODEX, coins: ['COM_streak_hammer', 'BAS_jab'] },
      achievements: { ACH_first_flip: 2000, ACH_edge_10: 4000 },
      records: {
        SP_glim: { 0: { runs: 2, wins: 1, bestScore: 900, bestTimeSec: 1400, bestFloor: 25 } },
        SP_moog: { 1: { runs: 1, wins: 0, bestScore: 100, bestTimeSec: null, bestFloor: 5 } },
      },
      stats: { ...ZERO_STATS, runs: 2, tosses: 80, edges: 3 },
      daily: { '2026-12-25': { score: 700, outcome: 'victory', floor: 33 }, '2026-12-26': { score: 100, outcome: 'defeat', floor: 3 } },
      run: null,
      settings: { ...DEF_SETTINGS },
    });
    const api = makeApi({ put: [conflict(server)] });
    const { sync, clock, storage } = setup({ api, start: 10000 });
    sync.setGuest(false);
    sync.set(local);
    await clock.advance(2000); // t=12000 첫 전송 → 409 → 병합 → 즉시 재전송(타이머 대기 없이)
    assert.equal(api.calls.putSave.length, 2);
    assert.deepStrictEqual(api.calls.putSave[1], expected);
    assert.deepStrictEqual(storage.json(), expected);
    assert.equal(sync.status(), 'synced');
  });

  test('§18.6 409 가 계속되면 연속 재전송은 최대 3회(첫 전송 포함 총 4회)에서 멈춘다', async () => {
    const api = makeApi({ putDefault: conflict(makeSave({ updatedAt: 50000, achievements: { ACH_first_flip: 1 } })) });
    const { sync, clock } = setup({ api });
    sync.setGuest(false);
    sync.set(makeSave());
    await clock.advance(2000);
    assert.equal(api.calls.putSave.length, 4);
    assert.notEqual(sync.status(), 'synced');
  });

  test('§18.6 409 재전송본의 updatedAt 은 매번 (로컬, 서버) 최댓값 + 1', async () => {
    const server = makeSave({ updatedAt: 50000 });
    const api = makeApi({ put: [conflict(server), conflict(server)] });
    const { sync, clock } = setup({ api });
    sync.setGuest(false);
    sync.set(makeSave());
    await clock.advance(2000);
    // 1차: max(0, 50000)+1 = 50001 → 다시 409(서버 50000) → 2차: max(50001, 50000)+1 = 50002 → 성공
    assert.deepStrictEqual(api.calls.putSave.map((s) => s.updatedAt), [0, 50001, 50002]);
    assert.equal(sync.status(), 'synced');
  });

  test('§18.6 401 → 게스트 모드(status "guest"), 이후 set 은 전송하지 않음', async () => {
    const api = makeApi({ put: [E401] });
    const { sync, clock, storage } = setup({ api });
    sync.setGuest(false);
    sync.set(makeSave());
    await clock.advance(2000);
    assert.equal(sync.status(), 'guest');
    sync.set(makeSave({ achievements: { ACH_first_flip: 1 } }));
    await clock.advance(60000);
    assert.equal(api.calls.putSave.length, 1);
    assert.deepStrictEqual(storage.json().achievements, { ACH_first_flip: 1 });
  });

  test('§18.6 실패해도 로컬 저장본은 그대로(서버 실패가 storage 를 지우거나 되돌리지 않음)', async () => {
    const api = makeApi({ putDefault: NETWORK });
    const { sync, clock, storage } = setup({ api, start: 10 });
    sync.setGuest(false);
    sync.set(makeSave({ achievements: { ACH_first_flip: 1 } }));
    const before = storage.getItem(KEY);
    await clock.advance(100000);
    assert.equal(storage.getItem(KEY), before);
  });
});

// ── onLogin ───────────────────────────────────────────────
describe('계약 §18.6 onLogin() — 로그인 시 서버본 병합', () => {
  test('§18.6 / §17.3 게스트 진행 후 가입: 서버 초기본(updatedAt 0)과 병합 → 로컬 기준, 서버와 다르므로 putSave', async () => {
    const local = makeSave({
      updatedAt: 5000,
      profile: { nick: '', avatar: 'AV_default', createdAt: 1000, ageConfirmed: false, title: null },
      codex: { ...EMPTY_CODEX, coins: ['BAS_jab'], enemies: ['EN_slime_slot'] },
      achievements: { ACH_first_flip: 4000 },
      records: { SP_glim: { 0: { runs: 1, wins: 0, bestScore: 300, bestTimeSec: null, bestFloor: 7 } } },
      stats: { ...ZERO_STATS, runs: 1, tosses: 40 },
      run: { v: 1, seed: '12345', speciesId: 'SP_glim' },
      settings: { ...DEF_SETTINGS, bgm: 0.3, reduceFx: true },
    });
    const server = makeSave({ updatedAt: 0, profile: { nick: 'tester', avatar: 'AV_default', createdAt: 0, ageConfirmed: true, title: null } });
    // 손계산: 5000 > 0 → 기준 = local. 합집합은 local 그대로. profile = local 것 + ageConfirmed(false∨true)=true,
    // createdAt = 0 아닌 값 중 min = 1000. updatedAt = max(5000, 0) = 5000.
    const expected = structuredClone(local);
    expected.profile.ageConfirmed = true;
    const api = makeApi({ get: { ok: true, status: 200, data: { save: server } } });
    const { sync, storage } = setup({ api, storage: makeStorage({ [KEY]: JSON.stringify(local) }), start: 6000 });
    sync.setGuest(true);
    await sync.onLogin();
    await settle();
    assert.equal(api.calls.getSave, 1);
    assert.deepStrictEqual(storage.json(), expected);
    assert.equal(api.calls.putSave.length, 1);
    assert.deepStrictEqual(api.calls.putSave[0], expected);
    assert.equal(sync.status(), 'synced');
  });

  test('§18.6 onLogin: 서버본이 로컬을 모두 포함(병합 결과 = 서버본) → storage 는 서버본, putSave 없음', async () => {
    const local = makeSave({
      updatedAt: 3000,
      profile: { nick: '', avatar: 'AV_default', createdAt: 2000, ageConfirmed: false, title: null },
      codex: { ...EMPTY_CODEX, coins: ['BAS_jab'] },
      records: { SP_glim: { 0: { runs: 1, wins: 1, bestScore: 1000, bestTimeSec: 1500, bestFloor: 20 } } },
    });
    const server = makeSave({
      updatedAt: 9000,
      profile: { nick: 'tester', avatar: 'AV_default', createdAt: 1000, ageConfirmed: true, title: null },
      unlocks: { ...DEF_UNLOCKS, coins: ['RAR_golden_edge'], doseMax: 1 },
      codex: { ...EMPTY_CODEX, coins: ['BAS_jab', 'BAS_shell'], enemies: ['EN_slime_slot'] },
      records: { SP_glim: { 0: { runs: 2, wins: 1, bestScore: 1200, bestTimeSec: 1400, bestFloor: 22 } } },
      run: { v: 1, seed: '99', speciesId: 'SP_glim' },
    });
    // 손계산: 기준 = 서버(9000). codex 합집합 = 서버 순서 그대로(로컬 BAS_jab 포함). records = {2,1,1200,1400,22} = 서버.
    // createdAt min(2000,1000) = 1000 = 서버. ageConfirmed true. updatedAt max = 9000 → 병합 결과 = 서버본.
    const api = makeApi({ get: { ok: true, status: 200, data: { save: server } } });
    const { sync, storage } = setup({ api, storage: makeStorage({ [KEY]: JSON.stringify(local) }), start: 10000 });
    sync.setGuest(true);
    await sync.onLogin();
    await settle();
    assert.deepStrictEqual(storage.json(), server);
    assert.equal(api.calls.putSave.length, 0);
    assert.equal(sync.status(), 'synced');
  });

  test('§18.6 onLogin: 로컬 기록이 더 좋으면 병합값이 서버와 달라져 putSave(기록은 키별 max/min), updatedAt > 서버', async () => {
    const local = makeSave({ updatedAt: 100, records: { SP_glim: { 0: { runs: 5, wins: 3, bestScore: 3000, bestTimeSec: 900, bestFloor: 33 } } } });
    const server = makeSave({ updatedAt: 9000, achievements: { ACH_first_flip: 50 }, records: { SP_glim: { 0: { runs: 2, wins: 1, bestScore: 1200, bestTimeSec: 1400, bestFloor: 20 } } } });
    const api = makeApi({ get: { ok: true, status: 200, data: { save: server } } });
    const { sync, storage } = setup({ api, storage: makeStorage({ [KEY]: JSON.stringify(local) }), start: 10000 });
    sync.setGuest(true);
    await sync.onLogin();
    await settle();
    const merged = storage.json();
    assert.deepStrictEqual(merged.records.SP_glim['0'], { runs: 5, wins: 3, bestScore: 3000, bestTimeSec: 900, bestFloor: 33 });
    assert.deepStrictEqual(merged.achievements, { ACH_first_flip: 50 });
    // 서버는 updatedAt ≤ 저장본이면 409 → 병합본은 서버본보다 확실히 새로워야 한다(§17.3 ⑥)
    assert.ok(merged.updatedAt > 9000, String(merged.updatedAt));
    assert.equal(api.calls.putSave.length, 1);
    assert.deepStrictEqual(api.calls.putSave[0], merged);
  });

  test('§18.6 onLogin: getSave 네트워크 실패 → throw 하지 않고 로컬 저장본 유지, putSave 없음', async () => {
    const raw = JSON.stringify(makeSave({ updatedAt: 100, achievements: { ACH_first_flip: 1 } }));
    const api = makeApi({ get: NETWORK });
    const { sync, storage } = setup({ api, storage: makeStorage({ [KEY]: raw }), start: 200 });
    sync.setGuest(true);
    await assert.doesNotReject(() => sync.onLogin());
    await settle();
    assert.equal(storage.getItem(KEY), raw);
    assert.equal(api.calls.putSave.length, 0);
  });

  test('§18.6 onLogin: getSave 401 → 게스트 유지(status "guest")', async () => {
    const api = makeApi({ get: E401 });
    const { sync } = setup({ api });
    sync.setGuest(false);
    await sync.onLogin();
    await settle();
    assert.equal(sync.status(), 'guest');
  });

  test('§18.6 onLogin 뒤에는 게스트가 아니므로 set 이 전송된다', async () => {
    const server = makeSave({ updatedAt: 0 });
    const api = makeApi({ get: { ok: true, status: 200, data: { save: server } } });
    const { sync, clock } = setup({ api, start: 0 });
    sync.setGuest(true);
    await sync.onLogin();
    await settle();
    const before = api.calls.putSave.length;
    sync.set(makeSave({ achievements: { ACH_first_flip: 1 } }));
    await clock.advance(2000);
    assert.equal(api.calls.putSave.length, before + 1);
  });
});
