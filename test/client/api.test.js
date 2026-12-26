// 계약 §18.6 api.js(rlyeh 그대로) — 가짜 fetch 주입으로 경로·메서드·본문·오류 코드 매핑·네트워크 예외를 검증한다.
// 경로·본문 키는 §17.3 엔드포인트 표 그대로(서버는 알 수 없는 본문 키를 400 BAD_REQUEST 로 거부하므로 정확히 일치해야 한다).
// 결과 모양: 성공 {ok:true, status, data}, 실패 {ok:false, status, code, message, data} — throw 없음.
// 구현 모듈: src/client/api.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../../src/client/api.js';
import { assertJsonRoundTrip, assertNotMutated } from '../helpers/index.js';

function jsonRes(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
}
function errRes(status, code, extra = {}) {
  return jsonRes(status, { error: { code, message: `m-${code}` }, ...extra });
}

// responder(url, init) → Response | Promise<Response> | throw
function fakeFetch(responder = () => jsonRes(200, { ok: true })) {
  const calls = [];
  const fetch = (url, init = {}) => {
    calls.push({ url: String(url), init });
    return responder(String(url), init);
  };
  return { fetch, calls };
}

function header(init, name) {
  const h = init && init.headers;
  if (!h) return undefined;
  if (typeof h.get === 'function') return h.get(name) ?? undefined;
  const k = Object.keys(h).find((key) => key.toLowerCase() === name.toLowerCase());
  return k === undefined ? undefined : h[k];
}
const method = (init) => String((init && init.method) || 'GET').toUpperCase();
function bodyJson(init) {
  assert.equal(typeof init.body, 'string', '본문은 JSON 문자열이어야 한다');
  return JSON.parse(init.body);
}
function assertJsonRequest(call, expectedMethod, expectedPath, expectedBody) {
  assert.equal(call.url, expectedPath);
  assert.equal(method(call.init), expectedMethod);
  assert.equal(call.init.credentials, 'same-origin');
  assert.match(String(header(call.init, 'content-type')), /^application\/json/i);
  assert.deepStrictEqual(bodyJson(call.init), expectedBody);
}
function assertGetRequest(call, expectedPath) {
  assert.equal(call.url, expectedPath);
  assert.equal(method(call.init), 'GET');
  assert.equal(call.init.credentials, 'same-origin');
  assert.ok(call.init.body === undefined || call.init.body === null, 'GET 은 본문 없음');
}

// 계약 §16 세이브 예시
const SAVE = {
  version: 1, updatedAt: 1766700000000,
  profile: { nick: '플리퍼', avatar: 'AV_default', createdAt: 0, ageConfirmed: true, title: null },
  unlocks: { species: ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi'], coins: [], relics: [], avatars: ['AV_default'], titles: [], doseMax: 0, daily: false },
  codex: { coins: [], relics: [], items: [], enemies: [], species: [] },
  achievements: {},
  records: { SP_glim: { 0: { runs: 3, wins: 1, bestScore: 2310, bestTimeSec: 1890, bestFloor: 33 } } },
  stats: { runs: 0, wins: 0, tosses: 0, heads: 0, tails: 0, edges: 0, busts: 0, calls: 0, callHits: 0, maxStreak: 0, maxTrip: 0, kills: 0, gold: 0, playSec: 0 },
  daily: {},
  run: null,
  settings: { bgm: 0.6, sfx: 0.8, fastAnim: false, animSpeed: 1, reduceFx: false, fullscreen: false, scale: 'auto', colorAssist: false, showProb: true },
};

describe('계약 §18.6 / §17.3 요청 형식(경로·메서드·본문)', () => {
  test('§18.6 me() → GET /api/me, credentials same-origin, 본문 없음', async () => {
    const f = fakeFetch(() => jsonRes(200, { user: { nick: '플리퍼', createdAt: 1 } }));
    await createApi({ fetch: f.fetch }).me();
    assert.equal(f.calls.length, 1);
    assertGetRequest(f.calls[0], '/api/me');
  });

  test('§18.6 getSave() → GET /api/save', async () => {
    const f = fakeFetch(() => jsonRes(200, { save: SAVE }));
    await createApi({ fetch: f.fetch }).getSave();
    assertGetRequest(f.calls[0], '/api/save');
  });

  test('§18.6 health() → GET /api/health', async () => {
    const f = fakeFetch(() => jsonRes(200, { ok: true }));
    await createApi({ fetch: f.fetch }).health();
    assertGetRequest(f.calls[0], '/api/health');
  });

  test('§17.3 register() → POST /api/auth/register 본문 {nick,password,ageConfirmed} 정확히', async () => {
    const f = fakeFetch(() => jsonRes(201, { user: { nick: '플리퍼' }, recoveryCode: 'ABCD-EFGH-JKMN-PQRS' }));
    await createApi({ fetch: f.fetch }).register({ nick: '플리퍼', password: 'pw-12345678', ageConfirmed: true });
    assertJsonRequest(f.calls[0], 'POST', '/api/auth/register', { nick: '플리퍼', password: 'pw-12345678', ageConfirmed: true });
  });

  test('§17.3 register() 는 넘긴 객체의 추가 키를 보내지 않는다(서버 BAD_REQUEST 회피)', async () => {
    const f = fakeFetch(() => jsonRes(201, {}));
    await createApi({ fetch: f.fetch }).register({ nick: 'a1', password: 'p'.repeat(8), ageConfirmed: true, remember: true });
    assert.deepStrictEqual(Object.keys(bodyJson(f.calls[0].init)).sort(), ['ageConfirmed', 'nick', 'password']);
  });

  test('§17.3 login() → POST /api/auth/login 본문 {nick,password}', async () => {
    const f = fakeFetch(() => jsonRes(200, { user: { nick: '플리퍼' } }));
    await createApi({ fetch: f.fetch }).login({ nick: '플리퍼', password: 'pw-12345678' });
    assertJsonRequest(f.calls[0], 'POST', '/api/auth/login', { nick: '플리퍼', password: 'pw-12345678' });
  });

  test('§17.3 logout() → POST /api/auth/logout, 본문 {} + JSON Content-Type(서버 415 회피)', async () => {
    const f = fakeFetch(() => new Response(null, { status: 204 }));
    await createApi({ fetch: f.fetch }).logout();
    assertJsonRequest(f.calls[0], 'POST', '/api/auth/logout', {});
  });

  test('§17.3 recover() → POST /api/auth/recover 본문 {nick,recoveryCode,newPassword}', async () => {
    const f = fakeFetch(() => jsonRes(200, { recoveryCode: 'WXYZ-WXYZ-WXYZ-WXYZ' }));
    await createApi({ fetch: f.fetch }).recover({ nick: '플리퍼', recoveryCode: 'ABCD-EFGH-JKMN-PQRS', newPassword: 'new-pw-123' });
    assertJsonRequest(f.calls[0], 'POST', '/api/auth/recover', { nick: '플리퍼', recoveryCode: 'ABCD-EFGH-JKMN-PQRS', newPassword: 'new-pw-123' });
  });

  test('§17.3 putSave(save) → PUT /api/save 본문 {save}', async () => {
    const f = fakeFetch(() => jsonRes(200, { ok: true, updatedAt: SAVE.updatedAt }));
    await createApi({ fetch: f.fetch }).putSave(SAVE);
    assertJsonRequest(f.calls[0], 'PUT', '/api/save', { save: SAVE });
  });

  test('§17.3 deleteSave(confirm) → DELETE /api/save 본문 {confirm}', async () => {
    const f = fakeFetch(() => jsonRes(200, { save: SAVE }));
    await createApi({ fetch: f.fetch }).deleteSave('진행을 초기화할게요');
    assertJsonRequest(f.calls[0], 'DELETE', '/api/save', { confirm: '진행을 초기화할게요' });
  });

  test('§17.3 deleteAccount() → DELETE /api/account 본문 {password,confirm}', async () => {
    const f = fakeFetch(() => jsonRes(200, { deleted: { user: 1, sessions: 2, save: 1 } }));
    await createApi({ fetch: f.fetch }).deleteAccount({ password: 'pw-12345678', confirm: '모든 데이터를 지울게요' });
    assertJsonRequest(f.calls[0], 'DELETE', '/api/account', { password: 'pw-12345678', confirm: '모든 데이터를 지울게요' });
  });

  test('§18.6 base 접두어: base="https://tripflip.minseoky.me" → 절대 URL', async () => {
    const f = fakeFetch(() => jsonRes(200, { ok: true }));
    const api = createApi({ fetch: f.fetch, base: 'https://tripflip.minseoky.me' });
    await api.health();
    await api.putSave(SAVE);
    assert.deepStrictEqual(f.calls.map((c) => c.url), ['https://tripflip.minseoky.me/api/health', 'https://tripflip.minseoky.me/api/save']);
  });

  test('§18.6 모든 메서드: credentials same-origin, 경로는 /api/ 로 시작(기본 base "")', async () => {
    const f = fakeFetch(() => jsonRes(200, { ok: true }));
    const api = createApi({ fetch: f.fetch });
    await api.register({ nick: 'a1', password: 'p'.repeat(8), ageConfirmed: true });
    await api.login({ nick: 'a1', password: 'p'.repeat(8) });
    await api.logout();
    await api.recover({ nick: 'a1', recoveryCode: 'x', newPassword: 'q'.repeat(8) });
    await api.me();
    await api.getSave();
    await api.putSave(SAVE);
    await api.deleteSave('c');
    await api.deleteAccount({ password: 'p', confirm: 'c' });
    await api.health();
    assert.equal(f.calls.length, 10);
    for (const c of f.calls) {
      assert.equal(c.init.credentials, 'same-origin', c.url);
      assert.ok(c.url.startsWith('/api/'), c.url);
    }
  });

  test('§18.6 외부 URL 요청 0(§17.2): 기본 base 에서 모든 요청은 같은 출처 상대 경로', async () => {
    const f = fakeFetch(() => jsonRes(200, { ok: true }));
    const api = createApi({ fetch: f.fetch });
    await api.me();
    await api.putSave(SAVE);
    for (const c of f.calls) assert.ok(!/^[a-z]+:\/\//i.test(c.url), c.url);
  });

  test('§0.5 putSave 는 넘긴 세이브 객체를 변경하지 않는다', async () => {
    const f = fakeFetch(() => jsonRes(200, { ok: true, updatedAt: 1 }));
    const api = createApi({ fetch: f.fetch });
    await assertNotMutated(SAVE, (s) => api.putSave(s));
  });
});

describe('계약 §18.6 응답 매핑(성공)', () => {
  test('§18.6 200 → {ok:true, status:200, data: 파싱된 본문}', async () => {
    const body = { user: { nick: '플리퍼', createdAt: 1766400000000 } };
    const res = await createApi({ fetch: fakeFetch(() => jsonRes(200, body)).fetch }).me();
    assert.deepStrictEqual(res, { ok: true, status: 200, data: body });
  });

  test('§18.6 201(register) 도 성공 — data.recoveryCode 전달', async () => {
    const body = { user: { nick: '플리퍼' }, recoveryCode: 'ABCD-EFGH-JKMN-PQRS' };
    const res = await createApi({ fetch: fakeFetch(() => jsonRes(201, body)).fetch }).register({ nick: '플리퍼', password: 'pw-12345678', ageConfirmed: true });
    assert.deepStrictEqual(res, { ok: true, status: 201, data: body });
  });

  test('§18.6 204(logout) → data null', async () => {
    const res = await createApi({ fetch: fakeFetch(() => new Response(null, { status: 204 })).fetch }).logout();
    assert.deepStrictEqual(res, { ok: true, status: 204, data: null });
  });

  test('§17.3 PUT 성공 {ok:true, updatedAt} 그대로 data 로', async () => {
    const res = await createApi({ fetch: fakeFetch(() => jsonRes(200, { ok: true, updatedAt: 5 })).fetch }).putSave(SAVE);
    assert.deepStrictEqual(res, { ok: true, status: 200, data: { ok: true, updatedAt: 5 } });
  });

  test('§0.5 성공 결과는 JSON 직렬화 가능', async () => {
    const res = await createApi({ fetch: fakeFetch(() => jsonRes(200, { save: SAVE })).fetch }).getSave();
    assert.equal(res.ok, true);
    assert.deepStrictEqual(res.data.save, SAVE);
    assertJsonRoundTrip(res);
  });
});

describe('계약 §18.6 응답 매핑(오류) — 절대 throw 하지 않음', () => {
  test('§18.6 세션 만료: 401 UNAUTHORIZED → {ok:false, status:401, code, message, data:본문}', async () => {
    const res = await createApi({ fetch: fakeFetch(() => errRes(401, 'UNAUTHORIZED')).fetch }).getSave();
    assert.deepStrictEqual(res, {
      ok: false, status: 401, code: 'UNAUTHORIZED', message: 'm-UNAUTHORIZED',
      data: { error: { code: 'UNAUTHORIZED', message: 'm-UNAUTHORIZED' } },
    });
    assertJsonRoundTrip(res);
  });

  test('§18.6 api 는 상태를 갖지 않는다 — 401 다음 호출도 다시 fetch 한다', async () => {
    let n = 0;
    const f = fakeFetch(() => (++n === 1 ? errRes(401, 'UNAUTHORIZED') : jsonRes(200, { user: { nick: '플리퍼', createdAt: 1 } })));
    const api = createApi({ fetch: f.fetch });
    assert.equal((await api.me()).code, 'UNAUTHORIZED');
    assert.equal((await api.me()).ok, true);
    assert.equal(f.calls.length, 2);
  });

  test('§18.6 / §17.3 409 CONFLICT → code CONFLICT, data.save 에 서버본 보존(savesync 병합용)', async () => {
    const server = { ...SAVE, updatedAt: SAVE.updatedAt + 10 };
    const res = await createApi({ fetch: fakeFetch(() => errRes(409, 'CONFLICT', { save: server })).fetch }).putSave(SAVE);
    assert.deepStrictEqual([res.ok, res.status, res.code], [false, 409, 'CONFLICT']);
    assert.deepStrictEqual(res.data.save, server);
  });

  test('§18.6 / §17.3 400 BAD_SAVE → 최상위 details 보존(data.details)', async () => {
    const details = [{ path: 'unlocks.coins[3]', code: 'BAD_VALUE' }];
    const res = await createApi({ fetch: fakeFetch(() => errRes(400, 'BAD_SAVE', { details })).fetch }).putSave(SAVE);
    assert.deepStrictEqual([res.status, res.code], [400, 'BAD_SAVE']);
    assert.deepStrictEqual(res.data.details, details);
  });

  test('§18.6 / §17.3 413 SAVE_TOO_LARGE·PAYLOAD_TOO_LARGE 코드 그대로', async () => {
    for (const code of ['SAVE_TOO_LARGE', 'PAYLOAD_TOO_LARGE']) {
      const r = await createApi({ fetch: fakeFetch(() => errRes(413, code)).fetch }).putSave(SAVE);
      assert.deepStrictEqual([r.ok, r.status, r.code], [false, 413, code]);
    }
  });

  test('§18.6 / §17.3 429 LOCKED(로그인 잠금)·RATE_LIMITED 코드 그대로', async () => {
    const r1 = await createApi({ fetch: fakeFetch(() => errRes(429, 'LOCKED')).fetch }).login({ nick: '플리퍼', password: 'x' });
    assert.deepStrictEqual([r1.ok, r1.status, r1.code], [false, 429, 'LOCKED']);
    const r2 = await createApi({ fetch: fakeFetch(() => errRes(429, 'RATE_LIMITED')).fetch }).register({ nick: '플리퍼', password: 'x', ageConfirmed: true });
    assert.deepStrictEqual([r2.ok, r2.status, r2.code], [false, 429, 'RATE_LIMITED']);
  });

  test('§18.6 / §17.3 가입 오류 코드 전달: UNDER14·BAD_NICKNAME·WEAK_PASSWORD·NICKNAME_TAKEN', async () => {
    for (const [status, code] of [[400, 'UNDER14'], [400, 'BAD_NICKNAME'], [400, 'WEAK_PASSWORD'], [409, 'NICKNAME_TAKEN']]) {
      const r = await createApi({ fetch: fakeFetch(() => errRes(status, code)).fetch }).register({ nick: '플리퍼', password: 'x', ageConfirmed: false });
      assert.deepStrictEqual([r.ok, r.status, r.code], [false, status, code]);
    }
  });

  test('§18.6 / §17.3 계정 삭제 오류: BAD_CONFIRM·BAD_PASSWORD', async () => {
    for (const [status, code] of [[400, 'BAD_CONFIRM'], [401, 'BAD_PASSWORD']]) {
      const r = await createApi({ fetch: fakeFetch(() => errRes(status, code)).fetch }).deleteAccount({ password: 'x', confirm: 'y' });
      assert.deepStrictEqual([r.status, r.code], [status, code]);
    }
  });

  test('§18.6 본문이 JSON 이 아님(502 HTML) → code "HTTP_502"', async () => {
    const res = await createApi({ fetch: fakeFetch(() => new Response('<html>Bad Gateway</html>', { status: 502, headers: { 'content-type': 'text/html' } })).fetch }).me();
    assert.deepStrictEqual([res.ok, res.status, res.code], [false, 502, 'HTTP_502']);
  });

  test('§18.6 Content-Type 은 JSON 인데 본문이 깨짐(500) → code "HTTP_500", throw 없음', async () => {
    const res = await createApi({ fetch: fakeFetch(() => new Response('{not json', { status: 500, headers: { 'content-type': 'application/json' } })).fetch }).getSave();
    assert.deepStrictEqual([res.ok, res.status, res.code], [false, 500, 'HTTP_500']);
  });

  test('§18.6 빈 본문 오류(503) → code "HTTP_503"', async () => {
    const res = await createApi({ fetch: fakeFetch(() => new Response(null, { status: 503 })).fetch }).health();
    assert.deepStrictEqual([res.ok, res.status, res.code], [false, 503, 'HTTP_503']);
  });

  test('§18.6 JSON 이지만 error.code 가 없음(404 {}) → code "HTTP_404"', async () => {
    const res = await createApi({ fetch: fakeFetch(() => jsonRes(404, {})).fetch }).me();
    assert.deepStrictEqual([res.ok, res.status, res.code], [false, 404, 'HTTP_404']);
  });

  test('§18.6 네트워크 예외(fetch reject) → {ok:false, status:0, code:"NETWORK"}', async () => {
    const res = await createApi({ fetch: fakeFetch(() => Promise.reject(new TypeError('Failed to fetch'))).fetch }).putSave(SAVE);
    assert.deepStrictEqual([res.ok, res.status, res.code], [false, 0, 'NETWORK']);
  });

  test('§18.6 fetch 가 동기적으로 throw 해도 NETWORK 로 변환(메서드는 throw 하지 않음)', async () => {
    const api = createApi({ fetch: fakeFetch(() => { throw new TypeError('boom'); }).fetch });
    let p;
    assert.doesNotThrow(() => { p = api.login({ nick: '플리퍼', password: 'x' }); });
    const res = await p;
    assert.deepStrictEqual([res.ok, res.status, res.code], [false, 0, 'NETWORK']);
  });

  test('§18.6 재시도는 api 의 일이 아니다(savesync 몫): 500·네트워크 오류에도 fetch 는 정확히 1회', async () => {
    const f1 = fakeFetch(() => errRes(500, 'INTERNAL'));
    await createApi({ fetch: f1.fetch }).putSave(SAVE);
    assert.equal(f1.calls.length, 1);
    const f2 = fakeFetch(() => Promise.reject(new TypeError('offline')));
    await createApi({ fetch: f2.fetch }).putSave(SAVE);
    assert.equal(f2.calls.length, 1);
  });

  test('§18.6 동시 호출은 서로 독립(각자 자기 응답을 받는다)', async () => {
    const f = fakeFetch(async (url) => {
      await new Promise((r) => setImmediate(r));
      return url.endsWith('/api/me') ? errRes(401, 'UNAUTHORIZED') : jsonRes(200, { ok: true });
    });
    const api = createApi({ fetch: f.fetch });
    const [me, health] = await Promise.all([api.me(), api.health()]);
    assert.equal(me.code, 'UNAUTHORIZED');
    assert.deepStrictEqual(health, { ok: true, status: 200, data: { ok: true } });
  });
});
