// K9: 진단 로거(링 버퍼·정제·전송 분할·디바운스·끄기) + SceneManager 재진입 분석.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDiag, sanitize, runSummary, summarizeUa, randomSessionId, dlog, installGlobalHooks } from '../../src/client/diag.js';
import { createSceneManager } from '../../src/client/scenemanager.js';

function mk(opts = {}) {
  let t = 1000;
  const timers = [];
  const sent = [];
  const d = createDiag({
    now: () => t,
    send: (body, o) => sent.push({ body: JSON.parse(body), beacon: o.beacon, raw: body }),
    setTimer: (f, ms) => { const h = { f, ms, on: true }; timers.push(h); return h; },
    clearTimer: (h) => { h.on = false; },
    sid: 'abcdef0123456789',
    ...opts,
  });
  const fire = () => { for (const h of timers.splice(0)) if (h.on) h.f(); };
  return { d, sent, advance: (ms) => { t += ms; }, fire, timers };
}

test('링 버퍼는 최근 300개만 남기고 일련번호는 계속 증가한다', () => {
  const { d } = mk({ send: null });
  for (let i = 0; i < 350; i++) d.log('x', { i });
  const e = d.entries();
  assert.equal(e.length, 300);
  assert.equal(e[0].d.i, 50);
  assert.equal(e[299].n, 350);
});

test('항목은 {t(경과 ms), tag, d}, 데이터는 작은 JSON 값으로 정제된다', () => {
  const { d, advance } = mk({ send: null });
  advance(250);
  d.log('a:b', { s: 'x'.repeat(500), deep: { a: { b: { c: 1 } } }, arr: new Array(40).fill(1), password: 'pw', nick: 'zed', nickname: 'q', saveBlob: { v: 1 }, f: () => 1, nan: NaN });
  const [e] = d.entries();
  assert.equal(e.t, 250);
  assert.equal(e.tag, 'a:b');
  assert.ok(e.d.s.length <= 81);
  assert.equal(e.d.arr.length, 12);
  assert.equal(e.d.deep.a, '[obj]');
  for (const k of ['password', 'nick', 'nickname', 'saveBlob']) assert.ok(!(k in e.d), k);
  assert.equal(e.d.nan, null);
  assert.doesNotThrow(() => JSON.stringify(e));
});

test('sanitize·runSummary: 런 요약에는 화면·막·층·체력·골드·주머니 수·노드만', () => {
  assert.equal(sanitize(undefined), null);
  assert.deepEqual(runSummary({ screen: 'rest', act: 2, stats: { floors: 7 }, hp: 20, gold: 5, pouch: { cards: [1, 2, 3] }, nodeId: 'n3', speciesId: 'SP_x', seed: 9 }), { screen: 'rest', act: 2, floor: 7, hp: 20, gold: 5, pouch: 3, node: 'n3' });
  assert.equal(runSummary(null), null);
});

test('UA 요약·세션 ID(난수 16자)', () => {
  assert.equal(summarizeUa('Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36'), 'Chrome 120 / Android');
  assert.equal(summarizeUa('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Version/17.0 Mobile Safari'), 'Safari 17 / iOS');
  assert.match(randomSessionId(), /^[0-9a-f]{16}$/);
  assert.notEqual(randomSessionId(), randomSessionId());
});

test('일반 로그는 5초 디바운스 후 한 번에 전송, 보낸 항목은 다시 보내지 않는다', () => {
  const { d, sent, fire } = mk();
  d.log('a'); d.log('b');
  assert.equal(sent.length, 0);
  fire();
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].body.items.map((i) => i.tag), ['a', 'b']);
  assert.equal(sent[0].body.sid, 'abcdef0123456789');
  d.log('c');
  fire();
  assert.deepEqual(sent[1].body.items.map((i) => i.tag), ['c']);
  fire();
  assert.equal(sent.length, 2);
});

test('urgent 는 바로(최소 간격 3초) 전송하고, 연속 urgent 는 간격을 둔다', () => {
  const { d, sent, fire, timers, advance } = mk();
  d.urgent('err');
  assert.equal(timers.at(-1).ms, 0);
  fire();
  assert.equal(sent.length, 1);
  advance(500);
  d.urgent('err2');
  assert.equal(timers.at(-1).ms, 2500);
});

test('한 번에 ≤ 100개·≤ 16KB 로 나눠 보낸다', () => {
  const { d, sent, fire } = mk({ cap: 1000 });
  for (let i = 0; i < 250; i++) d.log('x', { i });
  fire();
  assert.equal(sent[0].body.items.length, 100);
  fire();
  assert.ok(sent.length >= 2);
  const big = mk({ cap: 1000 });
  for (let i = 0; i < 100; i++) big.d.log('y', Object.fromEntries(Array.from({ length: 12 }, (_, k) => [`k${k}`, 'q'.repeat(80)])));
  big.fire();
  assert.ok(big.sent[0].raw.length <= 16 * 1024);
  assert.ok(big.sent[0].body.items.length < 100);
  while (big.d.pendingCount()) { big.fire(); if (big.sent.length > 50) break; }
  assert.ok(big.sent.every((s) => s.raw.length <= 16 * 1024));
  assert.equal(big.sent.reduce((n, s) => n + s.body.items.length, 0), 100);
});

test('flush({beacon}) 는 타이머 없이 바로 보낸다', () => {
  const { d, sent } = mk();
  d.log('a');
  d.flush({ beacon: true });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].beacon, true);
  assert.equal(d.flush({ beacon: true }), 0);
});

test('enabled() 가 false 면 기록도 전송도 하지 않는다', () => {
  let on = false;
  const { d, sent, fire } = mk({ enabled: () => on });
  d.log('a'); d.urgent('b');
  fire(); d.flush({ beacon: true });
  assert.equal(sent.length, 0);
  assert.equal(d.entries().length, 0);
  on = true;
  d.log('c');
  fire();
  assert.equal(sent.length, 1);
});

test('전송 함수가 던져도 게임 코드는 영향이 없다 / dlog 는 diag 가 없어도 안전', () => {
  const { d, fire } = mk({ send: () => { throw new Error('net'); } });
  d.log('a');
  assert.doesNotThrow(fire);
  assert.doesNotThrow(() => dlog({}, 'x', {}));
  assert.doesNotThrow(() => dlog(null, 'x', {}));
});

test('전역 훅: onerror·unhandledrejection·console.error 기록 + 원래 동작 유지, pagehide 에 beacon', () => {
  const { d, sent } = mk();
  const listeners = {};
  const win = { onerror: null, addEventListener: (n, f) => { (listeners[n] = listeners[n] || []).push(f); }, innerWidth: 800, innerHeight: 600 };
  let prevCalled = 0;
  win.onerror = () => { prevCalled++; return true; };
  const doc = { visibilityState: 'visible', addEventListener: (n, f) => { (listeners[`doc:${n}`] = listeners[`doc:${n}`] || []).push(f); } };
  const calls = [];
  const con = { error: (...a) => calls.push(a) };
  installGlobalHooks(d, { win, doc, con });
  assert.equal(win.onerror('boom', 'http://x/y/main.js', 3, 4), true);
  assert.equal(prevCalled, 1);
  listeners.unhandledrejection[0]({ reason: new Error('rej') });
  con.error('bad', { a: 1 });
  assert.deepEqual(calls, [['bad', { a: 1 }]]);
  assert.deepEqual(d.entries().map((e) => e.tag), ['error', 'unhandledrejection', 'console.error']);
  assert.equal(d.entries()[0].d.src, 'main.js');
  listeners.pagehide[0]();
  assert.equal(sent.at(-1).beacon, true);
  d.log('z');
  doc.visibilityState = 'hidden';
  listeners['doc:visibilitychange'][0]();
  assert.equal(sent.at(-1).beacon, true);
  assert.ok(sent.at(-1).body.items.some((i) => i.tag === 'visibility'));
});

// ---- SceneManager 분석: pop 은 아래 씬의 enter 를 다시 부르지 않고 onResume 만 부른다 ----
test('SceneManager.pop(result) 는 아래 씬에 onResume(result) 만 부르고 enter 를 재호출하지 않는다', () => {
  const log = [];
  const ev = [];
  const sm = createSceneManager({}, { fadeMs: 0, onEvent: (k, i) => ev.push([k, i.id]) });
  const mkScene = (name) => () => ({ enter: () => log.push(`${name}:enter`), exit: () => log.push(`${name}:exit`), onResume: (r) => log.push(`${name}:resume:${r && r.v}`) });
  sm.register('rest', mkScene('rest'));
  sm.register('pouchView', mkScene('pv'));
  sm.go('rest');
  sm.push('pouchView');
  sm.pop({ v: 1 });
  assert.deepEqual(log, ['rest:enter', 'pv:enter', 'pv:exit', 'rest:resume:1']);
  assert.deepEqual(ev.map((e) => e.join(' ')), ['scene:go rest', 'scene:enter rest', 'scene:push pouchView', 'scene:enter pouchView', 'scene:pop pouchView', 'scene:exit pouchView', 'scene:resume rest']);
  assert.deepEqual(sm.stack(), ['rest']);
});

test('SceneManager onEvent 의 예외는 전환을 막지 않는다', () => {
  const sm = createSceneManager({}, { fadeMs: 0, onEvent: () => { throw new Error('x'); } });
  sm.register('a', () => ({}));
  assert.doesNotThrow(() => sm.go('a'));
  assert.equal(sm.current().id, 'a');
});
