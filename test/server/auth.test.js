// 계약 §17(rlyeh 셸 재사용) auth.js — scrypt 해시 형식, 복구 코드, 세션 발급·조회·만료·폐기.
// createAuth 는 store 의 `state`·`secret` 만 쓴다. 그래서 store.js 없이 계약 모양의 가짜 store 객체로 시험한다.
// scrypt 는 비싸므로 해시 호출 수를 아낀다(전체 60초 예산, Q_common).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

import {
  hashSecret, verifySecret, makeRecoveryCode, normalizeRecovery, createAuth, SESSION_TTL_MS,
} from '../../src/server/auth.js';

// 혼동 문자(0 O 1 I L) 를 뺀 31자
const CODE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}(-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}){3}$/;
const DAY = 24 * 3600 * 1000;
const T0 = 1_766_700_000_000;
const UID = '0123456789abcdef';
const UID2 = 'fedcba9876543210';

const sha256hex = (s) => crypto.createHash('sha256').update(s).digest('hex');

function fakeStore(secretByte = 7) {
  const state = {
    v: 1,
    users: {
      [UID]: { id: UID, nick: 'Alpha', nickKey: 'alpha', pw: 's1$x$y', rec: 's1$x$y', createdAt: T0 },
      [UID2]: { id: UID2, nick: '플리퍼', nickKey: '플리퍼', pw: 's1$x$y', rec: 's1$x$y', createdAt: T0 },
    },
    sessions: {},
  };
  return { state, secret: Buffer.alloc(32, secretByte), commit: async () => {}, flush: async () => {} };
}

function clock(start = T0) {
  let t = start;
  const now = () => t;
  now.advance = (ms) => { t += ms; };
  return now;
}

describe('§17 hashSecret / verifySecret', () => {
  let stored; // 한 번만 해시해 재사용
  const PW = 'heads-or-tails-9';

  test('§17 해시 형식 "s1$salt$key": salt 16바이트, key 64바이트(base64), 평문 미포함', async () => {
    stored = await hashSecret(PW);
    const parts = stored.split('$');
    assert.equal(parts.length, 3);
    assert.equal(parts[0], 's1');
    assert.match(parts[1], /^[A-Za-z0-9+/]+=*$/);
    assert.match(parts[2], /^[A-Za-z0-9+/]+=*$/);
    assert.equal(Buffer.from(parts[1], 'base64').length, 16);
    assert.equal(Buffer.from(parts[2], 'base64').length, 64);
    assert.ok(!stored.includes(PW));
  });

  test('§17 같은 비밀번호도 매번 다른 salt → 다른 해시 문자열', async () => {
    const again = await hashSecret(PW);
    assert.notEqual(again, stored);
    assert.notEqual(again.split('$')[1], stored.split('$')[1]);
  });

  test('§17 verifySecret: 맞는 비밀번호 true', async () => {
    assert.equal(await verifySecret(PW, stored), true);
  });

  test('§17 verifySecret: 틀린 비밀번호(한 글자 차이·대소문자) false', async () => {
    assert.equal(await verifySecret('heads-or-tails-8', stored), false);
    assert.equal(await verifySecret('Heads-or-tails-9', stored), false);
  });

  for (const bad of [undefined, null, '', 'garbage', 's1$abc', 's2$AAAA$BBBB', 's1$AAAAAAAAAAAAAAAAAAAAAA==$AAAA']) {
    test(`§17 verifySecret: 잘못된 stored(${JSON.stringify(bad)}) → throw 없이 false`, async () => {
      assert.equal(await verifySecret(PW, bad), false);
    });
  }

  test('§17 verifySecret: stored 가 없어도 scrypt 비용을 치른다(시간 차로 닉네임 존재를 노출하지 않음)', async () => {
    const t = async (s) => {
      const a = process.hrtime.bigint();
      await verifySecret('whatever-pass', s);
      return Number(process.hrtime.bigint() - a);
    };
    await t(stored); // 워밍업
    const real = Math.min(await t(stored), await t(stored));
    const missing = Math.min(await t(undefined), await t(undefined));
    // 느슨한 하한: 실제 검증의 25% 이상. 즉시 false 를 돌려주는 구현(≈0)은 통과 못 한다.
    assert.ok(missing >= real * 0.25, `missing=${missing}ns real=${real}ns`);
  });

  test('§17 비밀번호는 NFC 정규화 후 해시(NFD 입력으로도 검증됨)', async () => {
    const nfc = '동전던지기비번'.normalize('NFC');
    const nfd = nfc.normalize('NFD');
    assert.notEqual(nfc, nfd);
    const h = await hashSecret(nfc);
    assert.equal(await verifySecret(nfd, h), true);
  });
});

describe('§17 복구 코드', () => {
  test('§17 makeRecoveryCode: "XXXX-XXXX-XXXX-XXXX", 31자 알파벳만', () => {
    for (let i = 0; i < 50; i++) assert.match(makeRecoveryCode(), CODE_RE);
  });

  test('§17 makeRecoveryCode: 무작위(200개 중 중복 0)', () => {
    const set = new Set();
    for (let i = 0; i < 200; i++) set.add(makeRecoveryCode());
    assert.equal(set.size, 200);
  });

  test('§17 makeRecoveryCode: 혼동 문자 0 O 1 I L 은 나오지 않고 31종이 고루 쓰인다(2000자 표본)', () => {
    let all = '';
    for (let i = 0; i < 125; i++) all += makeRecoveryCode().replace(/-/g, '');
    assert.equal(all.length, 2000);
    assert.doesNotMatch(all, /[0O1IL]/);
    assert.equal(new Set(all).size, 31);
  });

  test('§17 normalizeRecovery: 대문자화·공백·하이픈 제거', () => {
    assert.equal(normalizeRecovery('ABCD-EFGH-JKMN-PQRS'), 'ABCDEFGHJKMNPQRS');
    assert.equal(normalizeRecovery('abcd efgh jkmn pqrs'), 'ABCDEFGHJKMNPQRS');
    assert.equal(normalizeRecovery(' abcd-EFGH-jkmn-PQRS '), 'ABCDEFGHJKMNPQRS');
    assert.equal(normalizeRecovery('ABCDEFGHJKMNPQRS'), 'ABCDEFGHJKMNPQRS');
  });

  for (const bad of ['', 'ABCD-EFGH-JKMN-PQR', 'ABCD-EFGH-JKMN-PQRST', 'ABCD-EFGH-JKMN-PQR0', 'ABCD-EFGH-JKMN-PQRO',
    'ABCD-EFGH-JKMN-PQR1', 'ABCD-EFGH-JKMN-PQRI', 'ABCD-EFGH-JKMN-PQRL', 'ABCD-EFGH-JKMN-PQR!', 'ÄBCD-EFGH-JKMN-PQRS', 12345]) {
    test(`§17 normalizeRecovery(${JSON.stringify(bad)}) → null`, () => {
      assert.equal(normalizeRecovery(bad), null);
    });
  }

  test('§17 normalizeRecovery 는 makeRecoveryCode 출력을 받아들인다(하이픈 제거 16자)', () => {
    const c = makeRecoveryCode();
    assert.equal(normalizeRecovery(c), c.replace(/-/g, ''));
  });

  test('§17 recoveryInput: 64자 hex, 같은 코드의 표기 변형(소문자·공백)은 같은 값', () => {
    const auth = createAuth(fakeStore());
    const a = auth.recoveryInput('ABCD-EFGH-JKMN-PQRS');
    assert.match(a, /^[0-9a-f]{64}$/);
    assert.equal(auth.recoveryInput('abcd efgh jkmn pqrs'), a);
    assert.notEqual(auth.recoveryInput('ABCD-EFGH-JKMN-PQRT'), a);
    assert.ok(!a.includes('ABCD'));
  });

  test('§17 recoveryInput 은 store.secret 에 묶인다(다른 secret → 다른 값)', () => {
    assert.notEqual(createAuth(fakeStore(1)).recoveryInput('ABCD-EFGH-JKMN-PQRS'), createAuth(fakeStore(2)).recoveryInput('ABCD-EFGH-JKMN-PQRS'));
  });

  test('§17 recoveryInput: 형식이 틀린 코드도 throw 없이 hex 를 주고, 어떤 정상 코드와도 다르다', () => {
    const auth = createAuth(fakeStore());
    const bad = auth.recoveryInput('nope');
    assert.match(bad, /^[0-9a-f]{64}$/);
    assert.notEqual(bad, auth.recoveryInput('ABCD-EFGH-JKMN-PQRS'));
  });

  test('§17 복구 코드 해시: hashSecret(recoveryInput(code)) 는 정규화 변형으로 검증되고 다른 코드로는 실패', async () => {
    const auth = createAuth(fakeStore());
    const code = makeRecoveryCode();
    const rec = await hashSecret(auth.recoveryInput(code));
    assert.ok(!rec.includes(code) && !rec.includes(code.replace(/-/g, '')));
    assert.equal(await verifySecret(auth.recoveryInput(code.toLowerCase().replace(/-/g, ' ')), rec), true);
    let other = makeRecoveryCode();
    while (other === code) other = makeRecoveryCode();
    assert.equal(await verifySecret(auth.recoveryInput(other), rec), false);
  });
});

describe('§17 세션(쿠키 tf_sid 의 값)', () => {
  test('§17 SESSION_TTL_MS = 30일 = 2592000000ms (쿠키 Max-Age 2592000 과 일치)', () => {
    assert.equal(SESSION_TTL_MS, 2592000000);
  });

  test('§17 createSession: base64url 토큰, state.sessions 키는 sha256(token) hex, {uid, exp = now + 30일}', () => {
    const st = fakeStore();
    const token = createAuth(st, { now: clock() }).createSession(UID);
    assert.match(token, /^[A-Za-z0-9_-]{32,64}$/);
    assert.deepEqual(Object.keys(st.state.sessions), [sha256hex(token)]);
    assert.deepEqual(st.state.sessions[sha256hex(token)], { uid: UID, exp: T0 + 2592000000 });
  });

  test('§17 토큰 평문은 상태 어디에도 저장되지 않는다', () => {
    const st = fakeStore();
    const token = createAuth(st, { now: clock() }).createSession(UID);
    assert.ok(!JSON.stringify(st.state).includes(token));
  });

  test('§17 토큰은 매번 다르다(20개 중복 0)', () => {
    const auth = createAuth(fakeStore(), { now: clock() });
    const set = new Set();
    for (let i = 0; i < 20; i++) set.add(auth.createSession(i % 2 ? UID : UID2));
    assert.equal(set.size, 20);
  });

  test('§17 find(token) → {hash, session, user}', () => {
    const auth = createAuth(fakeStore(), { now: clock() });
    const token = auth.createSession(UID2);
    const f = auth.find(token);
    assert.equal(f.hash, sha256hex(token));
    assert.deepEqual(f.session, { uid: UID2, exp: T0 + SESSION_TTL_MS });
    assert.equal(f.user.id, UID2);
    assert.equal(f.user.nick, '플리퍼');
  });

  for (const bad of [undefined, null, 123, '', 'short', 'x'.repeat(200), 'A'.repeat(43)]) {
    test(`§17 find(${JSON.stringify(bad)?.slice(0, 20)}) → null (throw 없음)`, () => {
      const auth = createAuth(fakeStore(), { now: clock() });
      auth.createSession(UID);
      assert.equal(auth.find(bad), null);
    });
  }

  test('§17 만료: exp-1ms 까지 유효, exp 시각(exp <= now)부터 null 이고 상태에서도 제거', () => {
    const st = fakeStore();
    const now = clock();
    const auth = createAuth(st, { now });
    const token = auth.createSession(UID);
    now.advance(SESSION_TTL_MS - 1);
    assert.ok(auth.find(token));
    now.advance(1);
    assert.equal(auth.find(token), null);
    assert.equal(st.state.sessions[sha256hex(token)], undefined);
  });

  test('§17 세션 주인이 삭제된 사용자면 find → null', () => {
    const st = fakeStore();
    const auth = createAuth(st, { now: clock() });
    const token = auth.createSession(UID);
    delete st.state.users[UID];
    assert.equal(auth.find(token), null);
  });

  test('§17 touch: 2일 경과 후 → true, exp = 지금 + 30일 (슬라이딩 30일)', () => {
    const now = clock();
    const auth = createAuth(fakeStore(), { now });
    const token = auth.createSession(UID);
    now.advance(2 * DAY);
    assert.equal(auth.touch(auth.find(token)), true);
    assert.equal(auth.find(token).session.exp, T0 + 2 * DAY + SESSION_TTL_MS);
    now.advance(SESSION_TTL_MS - DAY); // 원래 만료 시각 이후에도 유효
    assert.ok(auth.find(token));
  });

  test('§17 touch: 연장 폭이 하루 이하면 false(디스크 쓰기 불필요), exp 그대로', () => {
    const now = clock();
    const auth = createAuth(fakeStore(), { now });
    const token = auth.createSession(UID);
    now.advance(60 * 1000);
    assert.equal(auth.touch(auth.find(token)), false);
    assert.equal(auth.find(token).session.exp, T0 + SESSION_TTL_MS);
  });

  test('§17 destroy(hash) → 그 세션만 무효', () => {
    const auth = createAuth(fakeStore(), { now: clock() });
    const a = auth.createSession(UID);
    const b = auth.createSession(UID);
    auth.destroy(sha256hex(a));
    assert.equal(auth.find(a), null);
    assert.ok(auth.find(b));
  });

  test('§17 revokeUser(uid, exceptHash) → 그 사용자의 다른 세션 수 반환, 예외 세션·타 사용자 유지', () => {
    const auth = createAuth(fakeStore(), { now: clock() });
    const a1 = auth.createSession(UID);
    const a2 = auth.createSession(UID);
    const a3 = auth.createSession(UID);
    const b1 = auth.createSession(UID2);
    assert.equal(auth.revokeUser(UID, sha256hex(a2)), 2);
    assert.equal(auth.find(a1), null);
    assert.equal(auth.find(a3), null);
    assert.ok(auth.find(a2));
    assert.ok(auth.find(b1));
    assert.equal(auth.revokeUser(UID), 1);
    assert.equal(auth.find(a2), null);
    assert.equal(auth.revokeUser(UID), 0);
  });

  test('§17 sweep() → 만료 세션 수 반환·제거, 유효 세션 유지', () => {
    const st = fakeStore();
    const now = clock();
    const auth = createAuth(st, { now });
    auth.createSession(UID);
    auth.createSession(UID2);
    now.advance(DAY);
    const fresh = auth.createSession(UID);
    now.advance(SESSION_TTL_MS - DAY); // 앞의 두 개만 만료(exp == now)
    assert.equal(auth.sweep(), 2);
    assert.deepEqual(Object.keys(st.state.sessions), [sha256hex(fresh)]);
    assert.equal(auth.sweep(), 0);
  });

  test('§17 사용자당 세션 최대 10: 11번째 발급 시 가장 먼저 만료되는 것 1개 제거', () => {
    const st = fakeStore();
    const now = clock();
    const auth = createAuth(st, { now });
    const tokens = [];
    for (let i = 0; i < 11; i++) {
      tokens.push(auth.createSession(UID));
      now.advance(1000); // exp 가 서로 다르게
    }
    const other = auth.createSession(UID2);
    assert.equal(Object.values(st.state.sessions).filter((s) => s.uid === UID).length, 10);
    assert.equal(auth.find(tokens[0]), null);
    for (const t of tokens.slice(1)) assert.ok(auth.find(t));
    assert.ok(auth.find(other));
  });
});
