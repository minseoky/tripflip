// 계약 §17(rlyeh 셸 재사용) limits.js — 고정 윈도우 레이트리밋, 실패 잠금, X-Forwarded-For 최우측 IP, IP 는 HMAC 키로만.
// §17.3 의 한도(전역 120/분, 가입 5/시간, 로그인·복구 10/10분, 닉별 5회 실패 → 15분)는 이 모듈의 hit/fail 로 구현된다.
// 시간은 `now` 주입으로만 흐른다(실제 대기 없음).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { createLimits } from '../../src/server/limits.js';

const T0 = 1_766_700_000_000;
const SECRET = Buffer.alloc(32, 9);

function clock(start = T0) {
  let t = start;
  const now = () => t;
  now.set = (v) => { t = v; };
  now.advance = (ms) => { t += ms; };
  return now;
}

function mk(opts = {}) {
  const now = clock();
  return { L: createLimits({ secret: SECRET, now, ...opts }), now };
}

const req = (xff, remote = '127.0.0.1') => ({
  headers: xff === undefined ? {} : { 'x-forwarded-for': xff },
  socket: { remoteAddress: remote },
});

describe('§17.5 clientIp (X-Forwarded-For 로 IP 분리)', () => {
  test('§17 X-Forwarded-For 의 가장 오른쪽 값이 키(왼쪽 값은 클라이언트가 조작 가능)', () => {
    const { L } = mk();
    const k = L.clientIp(req('203.0.113.5'));
    assert.equal(L.clientIp(req('1.1.1.1, 203.0.113.5')), k);
    assert.equal(L.clientIp(req('9.9.9.9,8.8.8.8,  203.0.113.5 ')), k);
    assert.notEqual(L.clientIp(req('203.0.113.5, 1.1.1.1')), k);
  });

  test('§17 X-Forwarded-For 가 없으면 소켓 주소를 쓴다', () => {
    const { L } = mk();
    assert.equal(L.clientIp(req(undefined, '198.51.100.7')), L.clientIp(req('198.51.100.7', '10.0.0.1')));
    assert.notEqual(L.clientIp(req(undefined, '198.51.100.7')), L.clientIp(req(undefined, '198.51.100.8')));
  });

  test('§17 IP 는 HMAC 키로만 보관: 결과에 원 IP 문자열이 없고 hex 이다', () => {
    const { L } = mk();
    const k = L.clientIp(req('203.0.113.5'));
    assert.equal(typeof k, 'string');
    assert.match(k, /^[0-9a-f]{16,64}$/);
    assert.ok(!k.includes('203.0.113.5'));
  });

  test('§17 같은 secret → 같은 키(결정적), 다른 secret → 다른 키', () => {
    const a = createLimits({ secret: SECRET, now: clock() });
    const b = createLimits({ secret: SECRET, now: clock() });
    const c = createLimits({ secret: Buffer.alloc(32, 1), now: clock() });
    const r = req('203.0.113.5');
    assert.equal(a.clientIp(r), b.clientIp(r));
    assert.notEqual(a.clientIp(r), c.clientIp(r));
  });
});

describe('§17.2 hit — 고정 윈도우 레이트리밋', () => {
  test('§17 max 3: 1~3번째 ok(retryAfter 0), 4번째 거부', () => {
    const { L } = mk();
    for (let i = 0; i < 3; i++) assert.deepEqual(L.hit('k', 3, 60000), { ok: true, retryAfter: 0 });
    assert.equal(L.hit('k', 3, 60000).ok, false);
  });

  test('§17.2 전역 120회/분: 120번째까지 ok, 121번째 거부', () => {
    const { L } = mk();
    for (let i = 0; i < 120; i++) assert.equal(L.hit('g:ip', 120, 60e3).ok, true, `요청 ${i + 1}`);
    assert.equal(L.hit('g:ip', 120, 60e3).ok, false);
  });

  test('§17 retryAfter = ceil((윈도우 끝 - now)/1000) 초', () => {
    const { L, now } = mk();
    L.hit('k', 2, 60000); // 윈도우 [T0, T0+60000)
    L.hit('k', 2, 60000);
    now.advance(1500);
    // ceil((60000 - 1500) / 1000) = ceil(58.5) = 59
    assert.deepEqual(L.hit('k', 2, 60000), { ok: false, retryAfter: 59 });
  });

  test('§17 retryAfter 는 최소 1초(윈도우 끝 1ms 전)', () => {
    const { L, now } = mk();
    L.hit('k', 1, 10000);
    now.advance(9999);
    assert.deepEqual(L.hit('k', 1, 10000), { ok: false, retryAfter: 1 }); // ceil(1/1000) = 1
  });

  test('§17 가입 IP 5회/시간: 6번째 거부, retryAfter = 3600 − 경과초', () => {
    const { L, now } = mk();
    for (let i = 0; i < 5; i++) assert.equal(L.hit('s:ip', 5, 3600e3).ok, true);
    now.advance(600e3); // 10분 경과 → 남은 50분 = 3000초
    assert.deepEqual(L.hit('s:ip', 5, 3600e3), { ok: false, retryAfter: 3000 });
  });

  test('§17 윈도우가 끝나면(now >= 시작 + windowMs) 카운터 초기화', () => {
    const { L, now } = mk();
    L.hit('k', 1, 10000);
    now.advance(9999);
    assert.equal(L.hit('k', 1, 10000).ok, false);
    now.set(T0 + 10000);
    assert.equal(L.hit('k', 1, 10000).ok, true);
    assert.equal(L.hit('k', 1, 10000).ok, false);
  });

  test('§17 고정 윈도우: 윈도우 안 어느 시점에 시도했든 한 윈도우의 총 시도 수로 센다', () => {
    const { L, now } = mk();
    L.hit('k', 2, 10000); // T0
    now.advance(9000);
    L.hit('k', 2, 10000); // T0+9000, 같은 윈도우
    now.advance(500);
    assert.equal(L.hit('k', 2, 10000).ok, false); // T0+9500
  });

  test('§17 키는 서로 독립', () => {
    const { L } = mk();
    L.hit('a', 1, 60000);
    assert.equal(L.hit('a', 1, 60000).ok, false);
    assert.equal(L.hit('b', 1, 60000).ok, true);
  });

  test('§17 sweep() 후에도 진행 중 윈도우의 카운트는 유지된다', () => {
    const { L, now } = mk();
    L.hit('live', 1, 60000);
    L.hit('old', 1, 1000);
    now.advance(2000);
    L.sweep();
    assert.equal(L.hit('live', 1, 60000).ok, false);
    assert.equal(L.hit('old', 1, 1000).ok, true);
  });
});

describe('§17.3 fail / lockedFor / clear — 실패 잠금(닉별 5회 → 15분)', () => {
  test('§17 잠기지 않은 키 lockedFor → 0', () => {
    assert.equal(mk().L.lockedFor('nobody'), 0);
  });

  test('§17 기본 lockFails 5: 4회 실패는 잠금 없음, 5회째 실패로 잠금(6번째 시도부터 막힘)', () => {
    const { L } = mk();
    for (let i = 0; i < 4; i++) L.fail('l:alpha');
    assert.equal(L.lockedFor('l:alpha'), 0);
    L.fail('l:alpha');
    assert.ok(L.lockedFor('l:alpha') > 0);
  });

  test('§17.1 기본 lockMs 900000(LOCK_MS 기본, 15분): 잠금 직후 lockedFor = 900초', () => {
    const { L } = mk();
    for (let i = 0; i < 5; i++) L.fail('k');
    assert.equal(L.lockedFor('k'), 900);
  });

  test('§17 lockedFor 는 남은 초를 올림: +1ms → 900, +1000ms → 899, +899001ms → 1, +900000ms → 0', () => {
    const { L, now } = mk();
    for (let i = 0; i < 5; i++) L.fail('k');
    now.set(T0 + 1);
    assert.equal(L.lockedFor('k'), 900); // ceil(899.999)
    now.set(T0 + 1000);
    assert.equal(L.lockedFor('k'), 899);
    now.set(T0 + 899001);
    assert.equal(L.lockedFor('k'), 1); // ceil(0.999)
    now.set(T0 + 900000);
    assert.equal(L.lockedFor('k'), 0);
  });

  test('§17.1 lockFails·lockMs 옵션: 3회 실패, 2000ms 잠금', () => {
    const { L, now } = mk({ lockFails: 3, lockMs: 2000 });
    L.fail('k');
    L.fail('k');
    assert.equal(L.lockedFor('k'), 0);
    L.fail('k');
    assert.equal(L.lockedFor('k'), 2);
    now.advance(2000);
    assert.equal(L.lockedFor('k'), 0);
  });

  test('§17 잠금 중의 추가 실패는 잠금을 연장하지 않는다', () => {
    const { L, now } = mk();
    for (let i = 0; i < 5; i++) L.fail('k');
    now.advance(600000);
    for (let i = 0; i < 5; i++) L.fail('k');
    assert.equal(L.lockedFor('k'), 300); // (900000 - 600000)/1000
  });

  test('§17 잠금이 풀린 뒤 실패 1회로 다시 잠기지 않는다(카운터 초기화)', () => {
    const { L, now } = mk();
    for (let i = 0; i < 5; i++) L.fail('k');
    now.advance(900000);
    L.fail('k');
    assert.equal(L.lockedFor('k'), 0);
  });

  test('§17 실패 기록은 lockMs 동안 마지막 실패가 없으면 소멸(띄엄띄엄 실패는 누적 안 됨)', () => {
    const { L, now } = mk();
    for (let i = 0; i < 4; i++) L.fail('k');
    now.advance(900001);
    L.fail('k');
    assert.equal(L.lockedFor('k'), 0);
    for (let i = 0; i < 3; i++) L.fail('k');
    assert.equal(L.lockedFor('k'), 0); // 새 카운터 4회
    L.fail('k');
    assert.equal(L.lockedFor('k'), 900); // 5회
  });

  test('§17.3 clear(key) → 잠금·실패 기록 해제(복구 성공 시 잠금 해제)', () => {
    const { L } = mk();
    for (let i = 0; i < 5; i++) L.fail('k');
    L.clear('k');
    assert.equal(L.lockedFor('k'), 0);
    for (let i = 0; i < 4; i++) L.fail('k');
    assert.equal(L.lockedFor('k'), 0);
  });

  test('§17 잠금은 키별 독립', () => {
    const { L } = mk();
    for (let i = 0; i < 5; i++) L.fail('a');
    assert.ok(L.lockedFor('a') > 0);
    assert.equal(L.lockedFor('b'), 0);
  });

  test('§17 sweep() 은 진행 중 잠금을 지우지 않는다', () => {
    const { L, now } = mk();
    for (let i = 0; i < 5; i++) L.fail('k');
    now.advance(1000);
    L.sweep();
    assert.equal(L.lockedFor('k'), 899);
  });
});
