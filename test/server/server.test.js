// 계약 §17 서버 HTTP 전체 — 실제 프로세스를 띄워 시험한다(§17.5 하네스 규약).
// 엔드포인트 표(§17.3), 공통 HTTP 규칙(§17.2), 정적 서빙(§17.4), 저장소 파일 흔적, 재시작·손상 복구.
// rlyeh 셸에서 바뀐 것(§17 머리말·§20#35): 쿠키 tf_sid, 저장 파일 tripflip.json, serviceName "TRIPFLIP",
// 세이브 = 계약 §16 블롭(새 save.js), 정적 루트 `/` → src/client/index.html, 허용 접두 /palette/ 추가·/web/ 제거, MIME ttf.
// scrypt 가 비싸므로 계정 생성 수를 아낀다. 오류는 code 로만 단언하고 한국어 문구는 단언하지 않는다(§19.1-4).
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SERVER = path.join(REPO, 'src', 'server', 'server.js');
const STORE_FILE = 'tripflip.json';
const COOKIE = 'tf_sid';
const PW = 'heads-or-tails-9';
const CONFIRM_RESET = '진행을 초기화할게요';
const CONFIRM_DELETE = '모든 데이터를 지울게요';
const CODE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}(-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}){3}$/;
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; media-src 'self' blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const SEC_HEADERS = {
  'content-security-policy': CSP,
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'cross-origin-opener-policy': 'same-origin',
};

// ───────────────────────── 하네스(§17.5) ─────────────────────────
const made = [];
function tmp(prefix) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  made.push(d);
  return d;
}
const running = new Set();
after(async () => {
  for (const s of running) await s.stop();
  for (const d of made) fs.rmSync(d, { recursive: true, force: true });
});

function startServer(env) {
  const proc = spawn(process.execPath, [SERVER], {
    cwd: REPO,
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1', COOKIE_SECURE: 'false', DEV_MODE: '0', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  let err = '';
  proc.stderr.on('data', (c) => { err += c; });
  const exited = new Promise((r) => proc.on('exit', (code, sig) => r({ code, sig })));
  const ready = new Promise((resolve, reject) => {
    proc.stdout.on('data', (c) => {
      out += c;
      for (const line of out.split('\n')) {
        try {
          const o = JSON.parse(line);
          if (o && o.msg === 'start' && Number.isInteger(o.port)) resolve(o.port);
        } catch { /* 아직 한 줄이 덜 옴 */ }
      }
    });
    exited.then((e) => reject(new Error(`서버가 종료됨 code=${e.code} out=${out} err=${err}`)));
  });
  ready.catch(() => {});
  const s = {
    proc,
    ready,
    exited,
    logs: () => out,
    errs: () => err,
    async stop() {
      running.delete(s);
      if (proc.exitCode === null && proc.signalCode === null) proc.kill('SIGTERM');
      return exited;
    },
  };
  running.add(s);
  return s;
}

function request(port, method, p, { headers = {}, body, json, cookie, ip } = {}) {
  return new Promise((resolve, reject) => {
    const h = { ...headers };
    let payload = body;
    if (json !== undefined) {
      payload = JSON.stringify(json);
      if (!Object.keys(h).some((k) => k.toLowerCase() === 'content-type')) h['Content-Type'] = 'application/json';
    }
    if (cookie) h.Cookie = cookie;
    if (ip) h['X-Forwarded-For'] = ip;
    if (payload !== undefined) h['Content-Length'] = Buffer.byteLength(payload);
    const r = http.request({ host: '127.0.0.1', port, method, path: p, headers: h, agent: false }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        const text = buf.toString('utf8');
        let j = null;
        try { j = JSON.parse(text); } catch { /* JSON 아님 */ }
        resolve({ status: res.statusCode, headers: res.headers, text, json: j, buf });
      });
    });
    r.on('error', reject);
    if (payload !== undefined) r.write(payload);
    r.end();
  });
}

const rawCookie = (res) => [].concat(res.headers['set-cookie'] || []).find((c) => c.startsWith(`${COOKIE}=`));
const isCleared = (c) => !!c && (/Max-Age=0(;|$)/i.test(c) || /Expires=Thu, 01 Jan 1970/i.test(c) || new RegExp(`^${COOKIE}=;`).test(c));
function sidOf(res) {
  const c = rawCookie(res);
  if (!c || isCleared(c)) return null;
  return c.split(';')[0];
}
const tokenOf = (cookie) => cookie.split('=').slice(1).join('=');

let ipSeq = 1;
const newIp = () => {
  const n = ipSeq++;
  return `10.${(n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}`;
};

// 정적 루트(ROOT_DIR): 허용 접두(§17.4) 안팎의 파일을 모두 만든다.
const INDEX_HTML = '<!doctype html><title>TRIPFLIP</title>';
function makeRoot() {
  const root = tmp('tripflip-root-');
  const files = {
    'src/client/index.html': INDEX_HTML,
    'src/client/style.css': 'body{margin:0}',
    'src/client/main.js': 'export {};\n',
    'src/client/favicon.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>',
    'src/client/note.txt': 'note',
    'src/client/evil.exe': 'MZ',
    'src/client/.hidden.js': 'hidden',
    'src/client/a b.css': 'space',
    'src/shared/mod.js': 'export const a = 1;\n',
    'src/server/server.js': '// SERVER_SOURCE_SECRET',
    'data/coins.json': '{"coins":[]}',
    'palette/trip32_ramps.json': '{"ramps":{}}',
    'palette/trip32.hex': '05030f',
    'assets/coins/a.png': '\x89PNG\r\n',
    'assets/bg/e.webp': 'RIFF',
    'assets/audio/b.ogg': 'OggS',
    'assets/audio/c.mp3': 'ID3',
    'assets/audio/d.wav': 'RIFF',
    'assets/fonts/f.woff2': 'wOF2',
    'assets/fonts/g.ttf': 'TTF0',
    'web/index.html': '<!doctype html><title>WEB_LEGACY</title>', // rlyeh 시절 경로 — 이제 서빙하지 않는다
    'test/x.test.js': 'test',
    'docs/GDD.md': 'doc',
    'package.json': '{}',
    '.env': 'SECRET=1',
  };
  for (const [rel, content] of Object.entries(files)) {
    const f = path.join(root, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, content);
  }
  return root;
}

// 계약 §16 createSave({nick, now:0, ageConfirmed:true}) 의 기대값(손으로 작성)
const ZERO_STATS = { runs: 0, wins: 0, tosses: 0, heads: 0, tails: 0, edges: 0, busts: 0, calls: 0, callHits: 0, maxStreak: 0, maxTrip: 0, kills: 0, gold: 0, playSec: 0 };
const DEFAULT_SETTINGS = { bgm: 0.6, sfx: 0.8, fastAnim: false, animSpeed: 1, reduceFx: false, fullscreen: false, scale: 'auto', colorAssist: false, showProb: true };
const DEFAULT_UNLOCKS = { species: ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi'], coins: [], relics: [], avatars: ['AV_default'], titles: [], doseMax: 0, daily: false };
const EMPTY_CODEX = { coins: [], relics: [], items: [], enemies: [], species: [] };
const TOP_KEYS = ['achievements', 'codex', 'daily', 'profile', 'records', 'run', 'settings', 'stats', 'story', 'unlocks', 'updatedAt', 'version'];
function initialSave(nick) {
  return {
    version: 2,
    updatedAt: 0,
    story: { stage: 0, clears: { major: 0, challenge: 0 } },
    profile: { nick, avatar: 'AV_default', createdAt: 0, ageConfirmed: true, title: null },
    unlocks: structuredClone(DEFAULT_UNLOCKS),
    codex: structuredClone(EMPTY_CODEX),
    achievements: {},
    records: {},
    stats: { ...ZERO_STATS },
    daily: {},
    run: null,
    settings: { ...DEFAULT_SETTINGS },
  };
}

// 계약 §16 예시 모양의 유효 세이브(진행이 조금 있는 상태)
function blob(updatedAt, patch = {}) {
  return {
    version: 2,
    updatedAt,
    story: { stage: 0, clears: { major: 1, challenge: 0 } },
    profile: { nick: '플리퍼', avatar: 'AV_default', createdAt: 1766400000000, ageConfirmed: true, title: null },
    unlocks: { species: ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi'], coins: ['RAR_golden_edge'], relics: [], avatars: ['AV_default'], titles: [], doseMax: 1, daily: false },
    codex: { coins: ['BAS_jab'], relics: ['REL_lucky_antenna'], items: [], enemies: ['EN_slime_slot'], species: ['SP_glim'] },
    achievements: { ACH_first_flip: 1766400000000 },
    records: { SP_glim: { 0: { runs: 3, wins: 1, bestScore: 2310, bestTimeSec: 1890, bestFloor: 33 } } },
    stats: { ...ZERO_STATS, runs: 3, wins: 1, tosses: 120, heads: 60, tails: 58, edges: 2 },
    daily: { '2026-12-26': { score: 1200, outcome: 'defeat', floor: 12 } },
    run: null,
    settings: { ...DEFAULT_SETTINGS },
    ...patch,
  };
}

async function waitFor(fn, ms = 3000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() > end) return v;
    await new Promise((r) => setTimeout(r, 25));
  }
}

function uidOf(storeDir, nick) {
  try {
    const st = JSON.parse(fs.readFileSync(path.join(storeDir, STORE_FILE), 'utf8'));
    const u = Object.values(st.users).find((x) => x.nickKey === nick.normalize('NFC').toLowerCase());
    return u ? u.id : null;
  } catch {
    return null;
  }
}

function checkSecurityHeaders(r, label) {
  for (const [k, v] of Object.entries(SEC_HEADERS)) assert.equal(r.headers[k], v, `${label}: ${k}`);
  assert.equal(r.headers['access-control-allow-origin'], undefined, `${label}: CORS 헤더 없어야 함`);
}

function assertError(r, status, code, label = '') {
  assert.equal(r.status, status, `${label} ${r.text}`);
  assert.ok(r.json && r.json.error, `${label} 오류 본문 형식: ${r.text}`);
  assert.equal(r.json.error.code, code, `${label} ${r.text}`);
  assert.equal(typeof r.json.error.message, 'string');
  assert.ok(r.json.error.message.length > 0);
}

// ───────────────────────── 메인 서버 ─────────────────────────
describe('§17 서버(메인 인스턴스)', () => {
  let srv;
  let port;
  let storeDir;
  let root;
  const R = (m, p, o = {}) => request(port, m, p, { ...o, ip: o.ip === undefined ? newIp() : o.ip });

  async function register(nick, { password = PW, ip } = {}) {
    const res = await R('POST', '/api/auth/register', { json: { nick, password, ageConfirmed: true }, ip });
    assert.equal(res.status, 201, `register ${nick}: ${res.text}`);
    const cookie = sidOf(res);
    assert.ok(cookie, `Set-Cookie ${COOKIE}`);
    return { nick, cookie, code: res.json.recoveryCode, res };
  }
  const login = (nick, password = PW, ip) => R('POST', '/api/auth/login', { json: { nick, password }, ip });

  before(async () => {
    root = makeRoot();
    storeDir = tmp('tripflip-store-');
    srv = startServer({ STORE_DIR: storeDir, ROOT_DIR: root });
    port = await srv.ready;
  });

  // ── 가입 ──
  describe('§17.3 POST /api/auth/register', () => {
    let alpha;

    test('§17.3 가입 성공: 201 {user:{nick}, recoveryCode}, 복구 코드 형식', async () => {
      alpha = await register('Alpha_1');
      assert.deepEqual(Object.keys(alpha.res.json).sort(), ['recoveryCode', 'user']);
      assert.deepEqual(alpha.res.json.user, { nick: 'Alpha_1' });
      assert.match(alpha.code, CODE_RE);
    });

    test('§17.2 세션 쿠키 속성: tf_sid, HttpOnly, SameSite=Lax, Path=/, Max-Age=2592000, (COOKIE_SECURE=false 라) Secure 없음', () => {
      const c = rawCookie(alpha.res);
      assert.match(c, new RegExp(`^${COOKIE}=[^;]{20,}`));
      assert.match(c, /;\s*HttpOnly(;|$)/i);
      assert.match(c, /;\s*SameSite=Lax(;|$)/i);
      assert.match(c, /;\s*Path=\/(;|$)/);
      assert.match(c, /;\s*Max-Age=2592000(;|$)/);
      assert.doesNotMatch(c, /;\s*Secure(;|$)/i);
    });

    test('§20#35 rlyeh 쿠키 이름 dsr_sid 는 발급하지 않는다', () => {
      const all = [].concat(alpha.res.headers['set-cookie'] || []);
      assert.ok(!all.some((c) => c.startsWith('dsr_sid=')), all.join(' | '));
    });

    test('§17.3 GET /api/me: {user:{nick, createdAt}}', async () => {
      const t0 = Date.now();
      const me = await R('GET', '/api/me', { cookie: alpha.cookie });
      assert.equal(me.status, 200);
      assert.deepEqual(Object.keys(me.json), ['user']);
      assert.deepEqual(Object.keys(me.json.user).sort(), ['createdAt', 'nick']);
      assert.equal(me.json.user.nick, 'Alpha_1');
      assert.ok(Number.isInteger(me.json.user.createdAt));
      assert.ok(me.json.user.createdAt <= t0 && me.json.user.createdAt > t0 - 60000);
    });

    test('§17.2 유효 세션으로 요청할 때마다 쿠키 재발급(슬라이딩 30일, 그 쿠키로 계속 인증)', async () => {
      const me = await R('GET', '/api/me', { cookie: alpha.cookie });
      const c = rawCookie(me);
      assert.ok(c, 'Set-Cookie 재발급');
      assert.match(c, /;\s*Max-Age=2592000(;|$)/);
      assert.match(c, /;\s*HttpOnly(;|$)/i);
      assert.equal((await R('GET', '/api/me', { cookie: sidOf(me) })).status, 200);
    });

    test('§17.3 / §16 가입 직후 초기 세이브 = createSave({nick, now:0, ageConfirmed:true}) — v1, 11키, updatedAt 0', async () => {
      const r = await R('GET', '/api/save', { cookie: alpha.cookie });
      assert.equal(r.status, 200);
      assert.deepEqual(Object.keys(r.json), ['save']);
      assert.deepEqual(Object.keys(r.json.save).sort(), TOP_KEYS);
      assert.deepEqual(r.json.save, initialSave('Alpha_1'));
    });

    for (const [label, ageConfirmed] of [['false', false], ['문자열 "true"', 'true'], ['1', 1], ['누락', undefined]]) {
      test(`§17.3 14세 확인: ageConfirmed ${label} → 400 UNDER14`, async () => {
        const json = { nick: 'Kid_1', password: PW };
        if (ageConfirmed !== undefined) json.ageConfirmed = ageConfirmed;
        assertError(await R('POST', '/api/auth/register', { json }), 400, 'UNDER14');
      });
    }

    for (const nick of ['가', 'a', 'abcdefghijklm', '<script>x', '<img onerror=1>', 'a b', 'ab"cd', "a'b'c", 'nick😀', '닉네임!', 'ㄱㄴㄷ', '', 'a/b', 'a.b']) {
      test(`§17.2 닉네임 규칙 위반 ${JSON.stringify(nick)} → 400 BAD_NICKNAME (XSS 문자 포함)`, async () => {
        const r = await R('POST', '/api/auth/register', { json: { nick, password: PW, ageConfirmed: true } });
        assertError(r, 400, 'BAD_NICKNAME', nick);
        assert.equal(sidOf(r), null);
      });
    }

    for (const [label, pw] of [['7자', 'abcdefg'], ['65자', 'p'.repeat(65)]]) {
      test(`§17.2 비밀번호 ${label} → 400 WEAK_PASSWORD`, async () => {
        assertError(await R('POST', '/api/auth/register', { json: { nick: 'PwTest', password: pw, ageConfirmed: true } }), 400, 'WEAK_PASSWORD');
      });
    }

    test('§17.2 경계: 닉네임 2자·비밀번호 8자, 닉네임 한글 12자·비밀번호 64자 → 201', async () => {
      const a = await R('POST', '/api/auth/register', { json: { nick: 'ab', password: '12345678', ageConfirmed: true } });
      assert.equal(a.status, 201, a.text);
      const b = await R('POST', '/api/auth/register', { json: { nick: '동전던지기외계인코인토스', password: 'q'.repeat(64), ageConfirmed: true } });
      assert.equal(b.status, 201, b.text);
      assert.equal((await login('ab', '12345678')).status, 200);
    });

    test('§17.2 알 수 없는 본문 키 → 400 BAD_REQUEST', async () => {
      assertError(await R('POST', '/api/auth/register', { json: { nick: 'Extra1', password: PW, ageConfirmed: true, admin: true } }), 400, 'BAD_REQUEST');
    });

    test('§17.2 닉네임은 대소문자 무시 유일 → 409 NICKNAME_TAKEN', async () => {
      assertError(await R('POST', '/api/auth/register', { json: { nick: 'alpha_1', password: PW, ageConfirmed: true } }), 409, 'NICKNAME_TAKEN');
      assertError(await R('POST', '/api/auth/register', { json: { nick: 'ALPHA_1', password: PW, ageConfirmed: true } }), 409, 'NICKNAME_TAKEN');
    });

    test('§17.2 닉네임 NFC 정규화: NFD 한글로 가입 → 표시 닉은 NFC, 같은 NFC 닉 재가입은 409', async () => {
      const nfc = '트립플립'.normalize('NFC');
      const nfd = nfc.normalize('NFD');
      assert.notEqual(nfc, nfd);
      const r = await R('POST', '/api/auth/register', { json: { nick: nfd, password: PW, ageConfirmed: true } });
      assert.equal(r.status, 201, r.text);
      assert.equal(r.json.user.nick, nfc);
      assertError(await R('POST', '/api/auth/register', { json: { nick: nfc, password: PW, ageConfirmed: true } }), 409, 'NICKNAME_TAKEN');
    });
  });

  // ── 로그인·로그아웃 ──
  describe('§17.3 로그인·로그아웃', () => {
    let u;
    before(async () => { u = await register('LoginA'); });

    test('§17.3 로그인: 대소문자 무시, 200 {user:{nick: 가입 표기}} + 새 세션 쿠키, 기존 세션도 유효', async () => {
      const r = await login('logina');
      assert.equal(r.status, 200, r.text);
      assert.deepEqual(r.json, { user: { nick: 'LoginA' } });
      const c = sidOf(r);
      assert.ok(c);
      assert.notEqual(c, u.cookie);
      assert.equal((await R('GET', '/api/me', { cookie: c })).status, 200);
      assert.equal((await R('GET', '/api/me', { cookie: u.cookie })).status, 200);
    });

    test('§17.3 없는 닉네임과 틀린 비밀번호는 같은 401 BAD_CREDENTIALS 본문(계정 존재 노출 없음)', async () => {
      const a = await login('nobody_77', 'wrong-password');
      const b = await login('LoginA', 'wrong-password');
      assertError(a, 401, 'BAD_CREDENTIALS');
      assert.deepEqual(a.json, b.json);
      assert.equal(sidOf(a), null);
    });

    test('§17.3 로그아웃: 204 + 쿠키 삭제, 그 세션만 무효', async () => {
      const other = sidOf(await login('LoginA'));
      const r = await R('POST', '/api/auth/logout', { json: {}, cookie: u.cookie });
      assert.equal(r.status, 204);
      assert.ok(isCleared(rawCookie(r)), `쿠키 삭제: ${rawCookie(r)}`);
      assertError(await R('GET', '/api/me', { cookie: u.cookie }), 401, 'UNAUTHORIZED');
      assert.equal((await R('GET', '/api/me', { cookie: other })).status, 200);
    });

    test('§17.3 세션 없이 로그아웃해도 204', async () => {
      assert.equal((await R('POST', '/api/auth/logout', { json: {} })).status, 204);
    });

    for (const [label, cookie] of [['없음', undefined], ['쓰레기 값', `${COOKIE}=garbage`], ['위조 43자', `${COOKIE}=${'A'.repeat(43)}`], ['다른 이름', 'sid=abc']]) {
      test(`§17.2 인증 필요 경로에 세션 ${label} → 401 UNAUTHORIZED`, async () => {
        assertError(await R('GET', '/api/me', { cookie }), 401, 'UNAUTHORIZED');
        assertError(await R('GET', '/api/save', { cookie }), 401, 'UNAUTHORIZED');
        assertError(await R('PUT', '/api/save', { json: { save: blob(1) }, cookie }), 401, 'UNAUTHORIZED');
        assertError(await R('DELETE', '/api/save', { json: { confirm: CONFIRM_RESET }, cookie }), 401, 'UNAUTHORIZED');
        assertError(await R('DELETE', '/api/account', { json: { password: PW, confirm: CONFIRM_DELETE }, cookie }), 401, 'UNAUTHORIZED');
      });
    }

    test('§20#35 rlyeh 쿠키 이름(dsr_sid)에 유효 토큰을 담아도 인증되지 않는다', async () => {
      const c = sidOf(await login('LoginA'));
      assertError(await R('GET', '/api/me', { cookie: `dsr_sid=${tokenOf(c)}` }), 401, 'UNAUTHORIZED');
    });
  });

  // ── 레이트리밋·잠금 ──
  describe('§17.2·§17.3 레이트리밋과 잠금', () => {
    test('§17.3 로그인 닉네임별 5회 실패 → 6번째 429 LOCKED(+Retry-After), 옳은 비밀번호도 잠김, IP·대소문자 바꿔도 같은 잠금', async () => {
      await register('Locky1');
      const st = [];
      const nicks = ['Locky1', 'locky1', 'LOCKY1', 'lOcKy1', 'Locky1', 'locky1'];
      for (let i = 0; i < 6; i++) {
        const r = await login(nicks[i], 'wrong-pass-' + i, `${i}.${i}.${i}.${i}, ${newIp()}`);
        st.push(r.status);
        if (i === 5) {
          assertError(r, 429, 'LOCKED');
          assert.match(String(r.headers['retry-after']), /^[1-9]\d*$/);
        }
      }
      assert.deepEqual(st, [401, 401, 401, 401, 401, 429]);
      assertError(await login('Locky1', PW), 429, 'LOCKED');
    });

    test('§17.3 존재하지 않는 닉네임도 같은 방식으로 잠긴다(계정 존재 노출 없음)', async () => {
      const st = [];
      for (let i = 0; i < 6; i++) st.push((await login('ghost_12', 'wrong-pass')).status);
      assert.deepEqual(st, [401, 401, 401, 401, 401, 429]);
    });

    test('§17.3 로그인 IP당 10회/10분 → 11번째 429 RATE_LIMITED, X-Forwarded-For 왼쪽 위조로 우회 불가', async () => {
      const real = newIp();
      for (let i = 0; i < 10; i++) {
        assert.equal((await login(`nick${i}x`, 'wrong-pass', `9.9.9.${i}, ${real}`)).status, 401, `시도 ${i + 1}`);
      }
      const r = await login('another_9', 'wrong-pass', `1.2.3.4, ${real}`);
      assertError(r, 429, 'RATE_LIMITED');
      assert.match(String(r.headers['retry-after']), /^[1-9]\d*$/);
      assert.equal((await login('another_9', 'wrong-pass', `1.2.3.4, ${newIp()}`)).status, 401); // 오른쪽 값이 다르면 다른 IP
    });

    test('§17.3 가입 IP당 5회/시간 → 6번째 429 RATE_LIMITED', async () => {
      const real = newIp();
      const st = [];
      for (let i = 0; i < 6; i++) {
        const r = await R('POST', '/api/auth/register', { json: { nick: 'Burst' + i, password: PW, ageConfirmed: true }, ip: `7.7.7.${i}, ${real}` });
        st.push(r.status);
        if (i === 5) assertError(r, 429, 'RATE_LIMITED');
      }
      assert.deepEqual(st, [201, 201, 201, 201, 201, 429]);
    });

    test('§17.2 전역 IP당 120회/분 → 121번째 429 RATE_LIMITED(+Retry-After), /healthz 는 레이트리밋 없음', async () => {
      const ip = newIp();
      for (let i = 0; i < 120; i++) assert.equal((await R('GET', '/api/health', { ip })).status, 200, `요청 ${i + 1}`);
      const r = await R('GET', '/api/health', { ip });
      assertError(r, 429, 'RATE_LIMITED');
      assert.match(String(r.headers['retry-after']), /^[1-9]\d*$/);
      const hz = await R('GET', '/healthz', { ip });
      assert.equal(hz.status, 200);
      assert.equal(hz.json.ok, true);
    });

    test('§17.3 GET /api/save 사용자당 60회/분(IP 를 바꿔도 사용자 기준) → 61번째 429 RATE_LIMITED', async () => {
      const u = await register('SaveRate');
      for (let i = 0; i < 60; i++) assert.equal((await R('GET', '/api/save', { cookie: u.cookie })).status, 200, `요청 ${i + 1}`);
      assertError(await R('GET', '/api/save', { cookie: u.cookie }), 429, 'RATE_LIMITED');
    });

    test('§17.3 DELETE /api/save 사용자당 10회/시간 → 11번째 429 RATE_LIMITED', async () => {
      const u = await register('DelRate');
      for (let i = 0; i < 10; i++) {
        const r = await R('DELETE', '/api/save', { json: { confirm: CONFIRM_RESET }, cookie: u.cookie });
        assert.equal(r.status, 200, `요청 ${i + 1}: ${r.text}`);
      }
      assertError(await R('DELETE', '/api/save', { json: { confirm: CONFIRM_RESET }, cookie: u.cookie }), 429, 'RATE_LIMITED');
    });

    test('§17.3 복구 닉네임별 5회 실패 → 6번째는 옳은 코드여도 429 LOCKED, 세션은 폐기되지 않음', async () => {
      const u = await register('RecLock1');
      const st = [];
      for (let i = 0; i < 5; i++) {
        st.push((await R('POST', '/api/auth/recover', { json: { nick: 'RecLock1', recoveryCode: 'AAAA-AAAA-AAAA-AAA' + 'BCDEFGHJK'[i], newPassword: 'new-pass-123' } })).status);
      }
      assert.deepEqual(st, [401, 401, 401, 401, 401]);
      assertError(await R('POST', '/api/auth/recover', { json: { nick: 'RecLock1', recoveryCode: u.code, newPassword: 'new-pass-123' } }), 429, 'LOCKED');
      assert.equal((await R('GET', '/api/me', { cookie: u.cookie })).status, 200);
    });

    test('§17.3 복구 IP당 10회/10분 → 11번째 429 RATE_LIMITED', async () => {
      const real = newIp();
      for (let i = 0; i < 10; i++) {
        const r = await R('POST', '/api/auth/recover', { json: { nick: `ghostrec${i}`, recoveryCode: 'AAAA-AAAA-AAAA-AAAA', newPassword: 'new-pass-123' }, ip: real });
        assert.equal(r.status, 401, `시도 ${i + 1}`);
      }
      assertError(await R('POST', '/api/auth/recover', { json: { nick: 'ghostrec_x', recoveryCode: 'AAAA-AAAA-AAAA-AAAA', newPassword: 'new-pass-123' }, ip: real }), 429, 'RATE_LIMITED');
    });

    test('§17.3 계정 삭제 비밀번호 5회 실패 → 6번째 429 LOCKED(옳은 비밀번호도), 계정은 남는다', async () => {
      const u = await register('DelLock1');
      for (let i = 0; i < 5; i++) {
        assertError(await R('DELETE', '/api/account', { json: { password: 'wrong-pass-' + i, confirm: CONFIRM_DELETE }, cookie: u.cookie }), 401, 'BAD_PASSWORD');
      }
      assertError(await R('DELETE', '/api/account', { json: { password: PW, confirm: CONFIRM_DELETE }, cookie: u.cookie }), 429, 'LOCKED');
      assert.equal((await R('GET', '/api/me', { cookie: u.cookie })).status, 200);
    });
  });

  // ── 복구 ──
  describe('§17.3 POST /api/auth/recover', () => {
    let u;
    let c2;
    let newCode;
    before(async () => {
      u = await register('Recover1');
      c2 = sidOf(await login('Recover1'));
    });

    test('§17.3 틀린 복구 코드 → 401 BAD_RECOVERY, 없는 닉네임도 같은 401 BAD_RECOVERY', async () => {
      assertError(await R('POST', '/api/auth/recover', { json: { nick: 'Recover1', recoveryCode: 'AAAA-AAAA-AAAA-AAAA', newPassword: 'brand-new-pw1' } }), 401, 'BAD_RECOVERY');
      assertError(await R('POST', '/api/auth/recover', { json: { nick: 'NoSuchUser', recoveryCode: u.code, newPassword: 'brand-new-pw1' } }), 401, 'BAD_RECOVERY');
    });

    test('§17.3 새 비밀번호가 짧으면 400 WEAK_PASSWORD(코드는 소모되지 않음)', async () => {
      assertError(await R('POST', '/api/auth/recover', { json: { nick: 'Recover1', recoveryCode: u.code, newPassword: 'short' } }), 400, 'WEAK_PASSWORD');
      assert.equal((await R('GET', '/api/me', { cookie: c2 })).status, 200);
    });

    test('§17.3 복구 성공(소문자·공백 표기 허용): 200 {recoveryCode: 새 코드}, 세션 발급 없음 + 쿠키 삭제', async () => {
      const r = await R('POST', '/api/auth/recover', { json: { nick: 'recover1', recoveryCode: u.code.toLowerCase().replace(/-/g, ' '), newPassword: 'brand-new-pw1' } });
      assert.equal(r.status, 200, r.text);
      assert.deepEqual(Object.keys(r.json), ['recoveryCode']);
      newCode = r.json.recoveryCode;
      assert.match(newCode, CODE_RE);
      assert.notEqual(newCode, u.code);
      assert.equal(sidOf(r), null);
      const c = rawCookie(r);
      assert.ok(c && isCleared(c), `쿠키 삭제: ${c}`);
    });

    test('§17.3 복구 후 그 사용자의 모든 세션 폐기', async () => {
      assertError(await R('GET', '/api/me', { cookie: u.cookie }), 401, 'UNAUTHORIZED');
      assertError(await R('GET', '/api/me', { cookie: c2 }), 401, 'UNAUTHORIZED');
    });

    test('§17.3 복구 후 옛 비밀번호 401, 새 비밀번호 200', async () => {
      assertError(await login('Recover1', PW), 401, 'BAD_CREDENTIALS');
      assert.equal((await login('Recover1', 'brand-new-pw1')).status, 200);
    });

    test('§17.3 옛 복구 코드는 무효, 새 코드는 유효', async () => {
      assertError(await R('POST', '/api/auth/recover', { json: { nick: 'Recover1', recoveryCode: u.code, newPassword: 'another-pw-22' } }), 401, 'BAD_RECOVERY');
      assert.equal((await R('POST', '/api/auth/recover', { json: { nick: 'Recover1', recoveryCode: newCode, newPassword: 'third-pass-333' } })).status, 200);
    });

    test('§17.3 복구 성공은 로그인 잠금을 해제한다', async () => {
      const v = await register('RecUnlock');
      for (let i = 0; i < 5; i++) await login('RecUnlock', 'wrong-pass-' + i);
      assertError(await login('RecUnlock', PW), 429, 'LOCKED');
      const r = await R('POST', '/api/auth/recover', { json: { nick: 'RecUnlock', recoveryCode: v.code, newPassword: 'unlocked-pw-1' } });
      assert.equal(r.status, 200, r.text);
      assert.equal((await login('RecUnlock', 'unlocked-pw-1')).status, 200);
    });
  });

  // ── 세이브 ──
  describe('§17.3 /api/save GET·PUT (처리 순서 ①~⑧)', () => {
    let u;
    let T; // 이 사용자의 기준 updatedAt
    let stored; // 서버에 저장돼 있어야 하는 값(손으로 계산)
    const put = (save, cookie = u.cookie) => R('PUT', '/api/save', { json: { save }, cookie });
    const getSave = async () => (await R('GET', '/api/save', { cookie: u.cookie })).json.save;

    before(async () => {
      u = await register('SaveA');
      T = Date.now() - 60000;
    });

    test('§17.3 초기 세이브 updatedAt 0 → 게스트 업로드(updatedAt 1)가 이긴다', async () => {
      const r = await put(blob(1));
      assert.equal(r.status, 200, r.text);
      assert.deepEqual(r.json, { ok: true, updatedAt: 1 });
    });

    test('§17.3 ⑧ PUT 성공: 200 {ok:true, updatedAt}, profile.nick 은 계정 닉, ageConfirmed 는 true 로 덮어씀', async () => {
      const sent = blob(T);
      sent.profile.nick = '사칭닉';
      sent.profile.ageConfirmed = false;
      const r = await put(sent);
      assert.equal(r.status, 200, r.text);
      assert.deepEqual(r.json, { ok: true, updatedAt: T });
      stored = blob(T);
      stored.profile.nick = 'SaveA';
      stored.profile.ageConfirmed = true;
      assert.deepEqual(await getSave(), stored);
    });

    test('§17.3 ⑥ 같은 updatedAt → 409 CONFLICT + save(서버본, 최상위 추가 키)', async () => {
      const r = await put(blob(T, { codex: { ...blob(0).codex, coins: ['BAS_jab', 'BAS_shell'] } }));
      assertError(r, 409, 'CONFLICT');
      assert.deepEqual(r.json.save, stored);
    });

    test('§17.3 ⑥ 더 오래된 updatedAt → 409 CONFLICT, 저장본 불변', async () => {
      assertError(await put(blob(T - 1)), 409, 'CONFLICT');
      assert.deepEqual(await getSave(), stored);
    });

    test('§17.3 ⑦ / §16 UNLOCK_REMOVED: 더 새롭지만 해금 코인 제거·doseMax 감소 → 409', async () => {
      assertError(await put(blob(T + 1, { unlocks: { ...blob(0).unlocks, coins: [] } })), 409, 'CONFLICT');
      assertError(await put(blob(T + 2, { unlocks: { ...blob(0).unlocks, doseMax: 0 } })), 409, 'CONFLICT');
    });

    test('§17.3 ⑦ / §16 CODEX_REMOVED·ACH_REMOVED·DAILY_REMOVED → 409', async () => {
      assertError(await put(blob(T + 3, { codex: { ...blob(0).codex, enemies: [] } })), 409, 'CONFLICT');
      assertError(await put(blob(T + 4, { achievements: {} })), 409, 'CONFLICT');
      assertError(await put(blob(T + 5, { daily: {} })), 409, 'CONFLICT');
    });

    test('§17.3 ⑦ / §16 RECORD_DECREASED: wins 1→0, bestTimeSec 1890→1900, bestScore 감소, bestTimeSec → null 은 409', async () => {
      const rec = (o) => ({ SP_glim: { 0: { runs: 3, wins: 1, bestScore: 2310, bestTimeSec: 1890, bestFloor: 33, ...o } } });
      assertError(await put(blob(T + 6, { records: rec({ wins: 0 }) })), 409, 'CONFLICT');
      assertError(await put(blob(T + 7, { records: rec({ bestTimeSec: 1900 }) })), 409, 'CONFLICT');
      assertError(await put(blob(T + 8, { records: rec({ bestScore: 2000 }) })), 409, 'CONFLICT');
      assertError(await put(blob(T + 9, { records: rec({ bestTimeSec: null }) })), 409, 'CONFLICT');
    });

    test('§17.3 ⑦ / §16 STAT_DECREASED: stats.tosses 120 → 100 → 409, 저장본 불변', async () => {
      assertError(await put(blob(T + 10, { stats: { ...blob(0).stats, tosses: 100 } })), 409, 'CONFLICT');
      assert.deepEqual(await getSave(), stored);
    });

    test('§17.3 409 후 클라이언트 병합 재시도(상위집합, updatedAt = max+1) → 200, GET 은 보낸 그대로(닉만 계정 닉)', async () => {
      const next = blob(T + 11, {
        unlocks: { ...blob(0).unlocks, coins: ['RAR_golden_edge', 'UNC_mirror'], doseMax: 2 },
        records: { SP_glim: { 0: { runs: 4, wins: 2, bestScore: 2500, bestTimeSec: 1700, bestFloor: 33 } } },
        stats: { ...blob(0).stats, runs: 4, wins: 2, tosses: 160 },
        run: { v: 1, seed: '12345', speciesId: 'SP_glim', screen: 'map' },
      });
      const r = await put(next);
      assert.equal(r.status, 200, r.text);
      stored = structuredClone(next);
      stored.profile.nick = 'SaveA';
      assert.deepEqual(await getSave(), stored);
    });

    test('§17.3 ⑤ updatedAt > 서버 now + 300000 → 400 BAD_SAVE(detail FUTURE_TIMESTAMP), 저장 안 됨', async () => {
      const r = await put({ ...stored, updatedAt: Date.now() + 3600000 });
      assertError(r, 400, 'BAD_SAVE');
      assert.ok(Array.isArray(r.json.details) && r.json.details.some((d) => d.code === 'FUTURE_TIMESTAMP'), r.text);
      assert.deepEqual(await getSave(), stored);
    });

    test('§17.3 ⑤ 시계 오차 허용: updatedAt = now + 200000 은 받아들인다', async () => {
      const ts = Date.now() + 200000;
      const r = await put({ ...stored, updatedAt: ts });
      assert.equal(r.status, 200, r.text);
      assert.equal(r.json.updatedAt, ts);
    });
  });

  describe('SAVE1 세이브 v2 story · 구 클라 호환', () => {
    let u;
    before(async () => { u = await register('Save1Compat'); });
    const put = (json, cookie) => R('PUT', '/api/save', { json, cookie: cookie || u.cookie });

    test('SAVE1 구 클라(v1·story 없음) 업로드 → v2 로 올려 저장(wins → story.clears.major), GET 은 v2', async () => {
      const base = (await R('GET', '/api/save', { cookie: u.cookie })).json.save;
      const old = blob(base.updatedAt + 10, { version: 1 });
      delete old.story;
      old.stats = { ...old.stats, wins: 4 };
      const r = await put({ save: old });
      assert.equal(r.status, 200, r.text);
      const s = (await R('GET', '/api/save', { cookie: u.cookie })).json.save;
      assert.equal(s.version, 2);
      assert.deepEqual(s.story, { stage: 0, clears: { major: 4, challenge: 0 } });
    });

    test('SAVE1 구 클라가 서버의 story 보다 낮은 v1 을 올려도 거부(409)가 아니라 story 를 보존해 받는다', async () => {
      let cur = (await R('GET', '/api/save', { cookie: u.cookie })).json.save;
      const v2 = structuredClone(cur); // 도전 승리가 따로 센 뒤라 story.major(6) > stats.wins(4) 인 서버본
      v2.story.clears.major = 6;
      v2.updatedAt = cur.updatedAt + 5;
      assert.equal((await put({ save: v2 })).status, 200);
      cur = v2;
      const next = structuredClone(cur);
      next.version = 1;
      delete next.story;
      next.updatedAt = cur.updatedAt + 10;
      const r = await put({ save: next });
      assert.equal(r.status, 200, r.text);
      const s = (await R('GET', '/api/save', { cookie: u.cookie })).json.save;
      assert.equal(s.story.clears.major, 6);
    });

    test('SAVE1 v2 클라가 story 카운터를 줄여 올리면 409 CONFLICT, 서버 저장분 불변', async () => {
      const cur = (await R('GET', '/api/save', { cookie: u.cookie })).json.save;
      const next = structuredClone(cur);
      next.story.clears.major -= 1;
      next.updatedAt = cur.updatedAt + 10;
      const r = await put({ save: next });
      assert.equal(r.status, 409, r.text);
      assert.deepEqual((await R('GET', '/api/save', { cookie: u.cookie })).json.save, cur);
    });

    test('SAVE1 story 키만 빠진 v1 업로드(신규 계정)도 v2 로 올려 저장한다', async () => {
      const w = await register('SaveV1Disk');
      const r = await R('PUT', '/api/save', { json: { save: Object.assign(blob(Date.now() - 500, { version: 1 }), { story: undefined }) }, cookie: w.cookie });
      assert.equal(r.status, 200, r.text);
      const s = (await R('GET', '/api/save', { cookie: w.cookie })).json.save;
      assert.equal(s.version, 2);
      assert.equal(s.story.clears.major, 1);
    });
  });

  describe('§17.3 PUT /api/save 검증 오류', () => {
    let u;
    before(async () => { u = await register('SaveMig'); });
    const put = (json, cookie) => R('PUT', '/api/save', { json, cookie: cookie || u.cookie });

    test('§17.3 ③ validateSave 실패(알 수 없는 최상위 키) → 400 BAD_SAVE + details:[{path, code}] ≤ 20', async () => {
      const r = await put({ save: { ...blob(Date.now()), cheat: true } });
      assertError(r, 400, 'BAD_SAVE');
      const d = r.json.details;
      assert.ok(Array.isArray(d) && d.length >= 1 && d.length <= 20, r.text);
      for (const x of d) {
        assert.equal(typeof x.path, 'string');
        assert.equal(typeof x.code, 'string');
      }
      assert.ok(d.some((x) => x.code === 'UNKNOWN_KEY'), r.text);
    });

    test('§17.3 ③ rlyeh 세이브 모양(flags·archive 키, version 1) → 400 BAD_SAVE(UNKNOWN_KEY/MISSING_KEY)', async () => {
      const rlyeh = {
        version: 1, updatedAt: Date.now() - 1000,
        profile: { nick: 'x', avatar: 'AV_default', createdAt: 0, ageConfirmed: true },
        flags: ['intro_done'], unlocks: { packs: ['CORE'], decks: ['DECK_tinfoil'], avatars: ['AV_default'] },
        codex: { cards: [], enemies: [], relics: [], gags: [] }, records: {}, run: null,
        settings: { bgm: 0.6, sfx: 0.8, fastAnim: false, fullscreen: false, scale: 'auto' },
      };
      const r = await put({ save: rlyeh });
      assertError(r, 400, 'BAD_SAVE');
      assert.ok(r.json.details.some((x) => x.code === 'UNKNOWN_KEY' || x.code === 'MISSING_KEY'), r.text);
    });

    test('§17.3 ③ 오류가 300개 넘어도 details 는 20개로 자른다(unlocks.coins 300개 잘못된 ID)', async () => {
      const coins = Array.from({ length: 300 }, (_, i) => `Bad Coin ${i}`); // TOO_MANY 1 + BAD_VALUE 300
      const r = await put({ save: blob(Date.now(), { unlocks: { ...blob(0).unlocks, coins } }) });
      assertError(r, 400, 'BAD_SAVE');
      assert.equal(r.json.details.length, 20);
    });

    test('§17.3 ③ / §16 run 은 {v:숫자, seed:문자열, speciesId:문자열, …} — seed 가 숫자면 400 BAD_SAVE', async () => {
      assertError(await put({ save: blob(Date.now() - 5000, { run: { v: 1, seed: 42, speciesId: 'SP_glim' } }) }), 400, 'BAD_SAVE');
    });

    test('§17.3 ③ / §16 settings.animSpeed ∉ {1,1.5,2,3} → 400 BAD_SAVE', async () => {
      assertError(await put({ save: blob(Date.now() - 5000, { settings: { ...DEFAULT_SETTINGS, animSpeed: 7 } }) }), 400, 'BAD_SAVE');
    });

    test('§17.3 ② migrateSave throw(미래 버전 3 > SAVE_VERSION 2) → 400 BAD_SAVE', async () => {
      assertError(await put({ save: blob(Date.now(), { version: 3 }) }), 400, 'BAD_SAVE');
    });

    for (const [label, save] of [['문자열', 'save'], ['null', null], ['배열', [1, 2]], ['숫자', 7]]) {
      test(`§17.3 ② save 가 객체가 아님(${label}) → 400 BAD_SAVE`, async () => {
        assertError(await put({ save }), 400, 'BAD_SAVE');
      });
    }

    test('§17.3 ① 본문에 save 외 키 → 400 BAD_REQUEST', async () => {
      assertError(await put({ save: blob(Date.now()), uid: '0123456789abcdef' }), 400, 'BAD_REQUEST');
    });

    test('§17.3 ① 본문에 save 없음({}) → 400', async () => {
      const r = await put({});
      assert.equal(r.status, 400, r.text);
      assert.ok(['BAD_REQUEST', 'BAD_SAVE'].includes(r.json.error.code), r.text);
    });

    test('§17.3 ② / §16 version 없는 옛 블롭 → 누락 키·하위 키 기본값으로 채워 v1 저장, 알 수 없는 최상위 키는 버림', async () => {
      const ts = Date.now() - 1000;
      const r = await put({ save: { updatedAt: ts, codex: { coins: ['BAS_jab'] }, flags: ['legacy_flag'] } });
      assert.equal(r.status, 200, r.text);
      const s = (await R('GET', '/api/save', { cookie: u.cookie })).json.save;
      assert.equal(s.version, 2);
      assert.equal(s.updatedAt, ts);
      assert.deepEqual(Object.keys(s).sort(), TOP_KEYS);
      assert.deepEqual(s.codex, { ...EMPTY_CODEX, coins: ['BAS_jab'] });
      assert.deepEqual(s.unlocks, DEFAULT_UNLOCKS);
      assert.deepEqual(s.stats, ZERO_STATS);
      assert.deepEqual(s.settings, DEFAULT_SETTINGS);
      assert.equal(s.profile.nick, 'SaveMig');
      assert.equal(s.profile.ageConfirmed, true);
      assert.ok(!('flags' in s));
    });

    test('§17.3 ② / §16 v1 블롭에 settings.animSpeed 가 없으면 마이그레이션이 1 로 채워 저장', async () => {
      const settings = { ...DEFAULT_SETTINGS };
      delete settings.animSpeed;
      const ts = Date.now() - 500;
      const r = await put({ save: { ...initialSave('x'), updatedAt: ts, codex: { ...EMPTY_CODEX, coins: ['BAS_jab'] }, settings } });
      assert.equal(r.status, 200, r.text);
      assert.equal((await R('GET', '/api/save', { cookie: u.cookie })).json.save.settings.animSpeed, 1);
    });

    test('§17.3 ④ 세이브가 MAX_SAVE_BYTES(262144) 초과·본문 300KB 이하 → 413 SAVE_TOO_LARGE', async () => {
      // JSON 크기 ≈ 265000 + 약 900 > 262144, 본문 ≈ 266KB < 300KB
      const r = await put({ save: blob(Date.now() - 100, { run: { v: 1, seed: '1', speciesId: 'SP_glim', pad: 'x'.repeat(265000) } }) });
      assertError(r, 413, 'SAVE_TOO_LARGE');
    });

    test('§17.2 PUT 본문 300KB 초과 → 413 PAYLOAD_TOO_LARGE(소켓 유지, 응답 수신), 이후 정상 동작', async () => {
      const r = await put({ save: blob(Date.now(), { run: { v: 1, seed: '1', speciesId: 'SP_glim', pad: 'x'.repeat(320000) } }) });
      assertError(r, 413, 'PAYLOAD_TOO_LARGE');
      assert.equal((await R('GET', '/api/save', { cookie: u.cookie })).status, 200);
    });
  });

  describe('§17.3 IDOR — 다른 사용자의 세이브·계정에 접근 불가', () => {
    let a;
    let b;
    before(async () => {
      a = await register('IdorA');
      b = await register('IdorB');
      const r = await R('PUT', '/api/save', { json: { save: blob(Date.now() - 5000, { achievements: { ACH_secret_a: 1 } }) }, cookie: a.cookie });
      assert.equal(r.status, 200, r.text);
    });

    test('§17.3 B 의 GET /api/save 는 B 의 세이브만(A 의 업적 안 보임)', async () => {
      assert.deepEqual((await R('GET', '/api/save', { cookie: b.cookie })).json.save, initialSave('IdorB'));
    });

    test('§17.3 B 의 PUT 은 A 의 세이브에 영향 없음', async () => {
      assert.equal((await R('PUT', '/api/save', { json: { save: blob(Date.now() - 1000, { achievements: { ACH_b_only: 2 } }) }, cookie: b.cookie })).status, 200);
      const sa = (await R('GET', '/api/save', { cookie: a.cookie })).json.save;
      assert.deepEqual(sa.achievements, { ACH_secret_a: 1 });
      assert.equal(sa.profile.nick, 'IdorA');
    });

    test('§17.3 B 세션 + 틀린 비밀번호로 계정 삭제 → 401 BAD_PASSWORD, A·B 모두 남음', async () => {
      assertError(await R('DELETE', '/api/account', { json: { password: 'not-b-password', confirm: CONFIRM_DELETE }, cookie: b.cookie }), 401, 'BAD_PASSWORD');
      assert.equal((await R('GET', '/api/me', { cookie: a.cookie })).status, 200);
      assert.equal((await R('GET', '/api/me', { cookie: b.cookie })).status, 200);
    });

    test('§17 저장소의 세션 키(sha256 해시)를 쿠키로 써도 인증되지 않는다', async () => {
      await waitFor(() => uidOf(storeDir, 'IdorA'));
      const st = JSON.parse(fs.readFileSync(path.join(storeDir, STORE_FILE), 'utf8'));
      const hashes = Object.keys(st.sessions);
      assert.ok(hashes.length > 0);
      for (const h of hashes.slice(0, 3)) assertError(await R('GET', '/api/me', { cookie: `${COOKIE}=${h}` }), 401, 'UNAUTHORIZED');
    });
  });

  describe('§17.3 DELETE /api/save (진행 초기화)', () => {
    let u;
    let resetSave;
    before(async () => {
      u = await register('Reset1');
      assert.equal((await R('PUT', '/api/save', { json: { save: blob(Date.now() - 10000) }, cookie: u.cookie })).status, 200);
    });

    for (const [label, json] of [['틀린 문구', { confirm: '초기화' }], ['문구 공백 차이', { confirm: CONFIRM_RESET + ' ' }], ['계정 삭제 문구', { confirm: CONFIRM_DELETE }]]) {
      test(`§17.3 확인 문구 ${label} → 400 BAD_CONFIRM, 세이브 불변`, async () => {
        assertError(await R('DELETE', '/api/save', { json, cookie: u.cookie }), 400, 'BAD_CONFIRM');
        assert.deepEqual((await R('GET', '/api/save', { cookie: u.cookie })).json.save.unlocks.coins, ['RAR_golden_edge']);
      });
    }

    test('§17.3 초기화 성공: 200 {save: 새 기본 세이브(§16 기본값), updatedAt = 서버 now}, 이후 GET 도 같음', async () => {
      const t0 = Date.now();
      const r = await R('DELETE', '/api/save', { json: { confirm: CONFIRM_RESET }, cookie: u.cookie });
      const t1 = Date.now();
      assert.equal(r.status, 200, r.text);
      const s = r.json.save;
      assert.ok(s.updatedAt >= t0 && s.updatedAt <= t1, `updatedAt=${s.updatedAt}`);
      assert.deepEqual(Object.keys(s).sort(), TOP_KEYS);
      assert.deepEqual(s.unlocks, DEFAULT_UNLOCKS);
      assert.deepEqual(s.codex, EMPTY_CODEX);
      assert.deepEqual(s.achievements, {});
      assert.deepEqual(s.records, {});
      assert.deepEqual(s.stats, ZERO_STATS);
      assert.deepEqual(s.daily, {});
      assert.equal(s.run, null);
      assert.equal(s.profile.nick, 'Reset1');
      assert.equal(s.profile.ageConfirmed, true);
      assert.deepEqual((await R('GET', '/api/save', { cookie: u.cookie })).json.save, s);
      resetSave = s;
    });

    test('§17.3 초기화 이전 시각의 옛 세이브 업로드는 409 CONFLICT(초기화가 되돌려지지 않음)', async () => {
      assert.ok(resetSave, '앞 테스트 선행 필요');
      assertError(await R('PUT', '/api/save', { json: { save: blob(resetSave.updatedAt - 1) }, cookie: u.cookie }), 409, 'CONFLICT');
    });
  });

  describe('§17.2 500 INTERNAL', () => {
    test('§17.3 세이브 파일 손상(주·.prev) → GET 500 INTERNAL, 내부 정보 노출 없음, 서버는 계속 동작', async () => {
      await register('Corrupt1');
      const uid = await waitFor(() => uidOf(storeDir, 'Corrupt1'));
      assert.ok(uid, 'uid 를 저장소 파일에서 찾지 못함');
      const f = path.join(storeDir, 'saves', `${uid}.json`);
      assert.ok(await waitFor(() => fs.existsSync(f)), '초기 세이브 파일이 없음');
      fs.writeFileSync(f, '{broken');
      fs.writeFileSync(`${f}.prev`, 'broken too');
      const cookie = sidOf(await login('Corrupt1'));
      const r = await R('GET', '/api/save', { cookie });
      assertError(r, 500, 'INTERNAL');
      for (const s of [storeDir, uid, 'SAVE_CORRUPT', 'at ', 'Error:', '.json']) assert.ok(!r.text.includes(s), `응답에 ${s} 노출`);
      assert.equal((await R('GET', '/api/health')).status, 200);
    });
  });

  // ── 계정 삭제 ──
  describe('§17.3 DELETE /api/account — 하드 삭제, 흔적 0', () => {
    let del;
    let keep;
    let uid;
    before(async () => {
      keep = await register('KeepB');
      assert.equal((await R('PUT', '/api/save', { json: { save: blob(Date.now() - 5000, { achievements: { ACH_keep_mark: 1 } }) }, cookie: keep.cookie })).status, 200);
      del = await register('DelA');
      assert.equal((await R('PUT', '/api/save', { json: { save: blob(Date.now() - 5000, { achievements: { ACH_delete_me: 1 } }) }, cookie: del.cookie })).status, 200);
      assert.equal((await R('PUT', '/api/save', { json: { save: blob(Date.now() - 4000, { achievements: { ACH_delete_me: 1 } }) }, cookie: del.cookie })).status, 200); // .prev 생성
      del.cookie2 = sidOf(await login('DelA'));
      uid = await waitFor(() => uidOf(storeDir, 'DelA'));
      assert.ok(uid);
    });

    test('§17.3 틀린 비밀번호 → 401 BAD_PASSWORD', async () => {
      assertError(await R('DELETE', '/api/account', { json: { password: 'wrong-password', confirm: CONFIRM_DELETE }, cookie: del.cookie }), 401, 'BAD_PASSWORD');
    });

    test('§17.3 틀린 확인 문구 → 400 BAD_CONFIRM', async () => {
      assertError(await R('DELETE', '/api/account', { json: { password: PW, confirm: '지울게' }, cookie: del.cookie }), 400, 'BAD_CONFIRM');
      assertError(await R('DELETE', '/api/account', { json: { password: PW, confirm: CONFIRM_RESET }, cookie: del.cookie }), 400, 'BAD_CONFIRM');
    });

    test('§17.3 삭제 성공: 200 {deleted:{user:1, sessions:2, save:1}} + 쿠키 삭제', async () => {
      const r = await R('DELETE', '/api/account', { json: { password: PW, confirm: CONFIRM_DELETE }, cookie: del.cookie });
      assert.equal(r.status, 200, r.text);
      assert.deepEqual(r.json, { deleted: { user: 1, sessions: 2, save: 1 } });
      assert.ok(isCleared(rawCookie(r)), `쿠키 삭제: ${rawCookie(r)}`);
    });

    test('§17 삭제 후 tripflip.json·.prev 에 닉네임·uid 흔적 0(purge 커밋), 다른 사용자는 남음', async () => {
      await new Promise((r) => setTimeout(r, 50));
      for (const f of [STORE_FILE, `${STORE_FILE}.prev`]) {
        const p = path.join(storeDir, f);
        assert.ok(fs.existsSync(p), `${f} 없음`);
        const t = fs.readFileSync(p, 'utf8');
        for (const s of ['DelA', '"dela"', uid]) assert.ok(!t.includes(s), `${f} 에 ${s} 남음`);
      }
      assert.ok(fs.readFileSync(path.join(storeDir, STORE_FILE), 'utf8').includes('KeepB'));
    });

    test('§17 삭제 후 saves/ 에 그 사용자의 세이브·.prev 없음, 다른 사용자 세이브 유지', () => {
      const names = fs.readdirSync(path.join(storeDir, 'saves'));
      assert.deepEqual(names.filter((n) => n.includes(uid)), []);
      for (const n of names) assert.ok(!fs.readFileSync(path.join(storeDir, 'saves', n), 'utf8').includes('ACH_delete_me'), `${n} 에 삭제 데이터`);
    });

    test('§17.3 삭제 후 모든 세션 무효, 로그인 불가', async () => {
      assertError(await R('GET', '/api/me', { cookie: del.cookie }), 401, 'UNAUTHORIZED');
      assertError(await R('GET', '/api/me', { cookie: del.cookie2 }), 401, 'UNAUTHORIZED');
      assertError(await login('DelA'), 401, 'BAD_CREDENTIALS');
    });

    test('§17.3 삭제 후 다른 사용자의 세이브는 그대로', async () => {
      assert.deepEqual((await R('GET', '/api/save', { cookie: keep.cookie })).json.save.achievements, { ACH_keep_mark: 1 });
    });

    test('§17.3 같은 닉네임으로 재가입 가능, 새 계정은 초기 세이브', async () => {
      const again = await register('DelA');
      assert.deepEqual((await R('GET', '/api/save', { cookie: again.cookie })).json.save, initialSave('DelA'));
    });
  });

  // ── 공통 HTTP 규칙 ──
  describe('§17.2 공통 HTTP 규칙', () => {
    let u;
    before(async () => { u = await register('Http1'); });
    const putRaw = (body, headers) => R('PUT', '/api/save', { body, headers, cookie: u.cookie });
    const okBody = () => JSON.stringify({ save: blob(Date.now() - 100000) });

    for (const [label, ct] of [['text/plain', 'text/plain'], ['form-urlencoded', 'application/x-www-form-urlencoded'], ['Content-Type 없음', undefined]]) {
      test(`§17.2 변경 요청 Content-Type ${label} → 415 UNSUPPORTED_MEDIA_TYPE`, async () => {
        assertError(await putRaw(okBody(), ct ? { 'Content-Type': ct } : {}), 415, 'UNSUPPORTED_MEDIA_TYPE');
      });
    }

    test('§17.2 Content-Type: application/json; charset=utf-8 는 허용', async () => {
      const r = await putRaw(okBody(), { 'Content-Type': 'application/json; charset=utf-8' });
      assert.equal(r.status, 200, r.text);
    });

    test('§17.2 깨진 JSON → 400 BAD_JSON', async () => {
      assertError(await putRaw('{not json', { 'Content-Type': 'application/json' }), 400, 'BAD_JSON');
    });

    test('§17.2 JSON 이지만 객체가 아님(배열) → 400', async () => {
      const r = await R('POST', '/api/auth/login', { body: '[1,2]', headers: { 'Content-Type': 'application/json' } });
      assert.equal(r.status, 400, r.text);
    });

    test('§17.2 빈 본문은 {} 로 취급(로그아웃 204)', async () => {
      assert.equal((await R('POST', '/api/auth/logout', { body: '', headers: { 'Content-Type': 'application/json' } })).status, 204);
    });

    test('§17.2 인증 계열 본문 16KB 초과 → 413 PAYLOAD_TOO_LARGE(응답을 끝까지 받음), 서버 정상', async () => {
      assertError(await R('POST', '/api/auth/login', { json: { nick: 'Http1', password: 'x'.repeat(20000) } }), 413, 'PAYLOAD_TOO_LARGE');
      assert.equal((await R('GET', '/api/me', { cookie: u.cookie })).status, 200);
    });

    test('§17.2 다른 Origin 의 변경 요청 → 403 BAD_ORIGIN, Origin "null"·다른 포트도 403, 세션은 지워지지 않음', async () => {
      assertError(await R('POST', '/api/auth/logout', { json: {}, cookie: u.cookie, headers: { Origin: 'https://evil.example' } }), 403, 'BAD_ORIGIN');
      assertError(await R('PUT', '/api/save', { json: { save: blob(Date.now() - 90000) }, cookie: u.cookie, headers: { Origin: 'null' } }), 403, 'BAD_ORIGIN');
      assertError(await R('POST', '/api/auth/logout', { json: {}, cookie: u.cookie, headers: { Origin: `http://127.0.0.1:${port + 1}` } }), 403, 'BAD_ORIGIN');
      assert.equal((await R('GET', '/api/me', { cookie: u.cookie })).status, 200);
    });

    test('§17.2 같은 Origin(host 일치) 변경 요청은 허용, GET 은 Origin 검사 대상 아님', async () => {
      const r = await R('PUT', '/api/save', { json: { save: blob(Date.now() - 80000) }, cookie: u.cookie, headers: { Origin: `http://127.0.0.1:${port}` } });
      assert.equal(r.status, 200, r.text);
      assert.equal((await R('GET', '/api/me', { cookie: u.cookie, headers: { Origin: 'https://evil.example' } })).status, 200);
    });

    test('§17.2 알 수 없는 /api/* → 404 NOT_FOUND (JSON 오류 본문)', async () => {
      assertError(await R('GET', '/api/nope'), 404, 'NOT_FOUND');
      assertError(await R('GET', '/api/auth'), 404, 'NOT_FOUND');
    });

    test('§17.2 메서드 불일치 → 405 METHOD_NOT_ALLOWED + Allow 헤더', async () => {
      const a = await R('POST', '/api/me', { json: {} });
      assertError(a, 405, 'METHOD_NOT_ALLOWED');
      assert.match(a.headers.allow || '', /GET/);
      const b = await R('GET', '/api/auth/login');
      assertError(b, 405, 'METHOD_NOT_ALLOWED');
      assert.match(b.headers.allow || '', /POST/);
      const c = await R('PATCH', '/api/save', { json: {}, cookie: u.cookie });
      assertError(c, 405, 'METHOD_NOT_ALLOWED');
      for (const m of ['GET', 'PUT', 'DELETE']) assert.match(c.headers.allow || '', new RegExp(m));
    });

    test('§17.3 GET /api/health → 200 {ok:true}', async () => {
      const r = await R('GET', '/api/health');
      assert.equal(r.status, 200);
      assert.deepEqual(r.json, { ok: true });
    });

    test('§17.3 / §20#35 GET /api/config → {serviceName:"TRIPFLIP", version, dev:false}', async () => {
      const r = await R('GET', '/api/config');
      assert.equal(r.status, 200);
      assert.deepEqual(Object.keys(r.json).sort(), ['dev', 'serviceName', 'version']);
      assert.equal(r.json.serviceName, 'TRIPFLIP');
      assert.equal(r.json.dev, false);
      assert.ok(['string', 'number'].includes(typeof r.json.version));
    });

    test('§17.3 GET /healthz → 200 {ok:true, users: 정수 ≥ 1}', async () => {
      const r = await R('GET', '/healthz');
      assert.equal(r.status, 200);
      assert.deepEqual(Object.keys(r.json).sort(), ['ok', 'users']);
      assert.equal(r.json.ok, true);
      assert.ok(Number.isInteger(r.json.users) && r.json.users >= 1);
    });

    test('§17.2 모든 응답에 보안 헤더(CSP·nosniff·Referrer-Policy·Permissions-Policy·COOP), CORS 없음, API 는 no-store', async () => {
      const cases = [
        ['GET', '/api/config'], ['GET', '/api/health'], ['GET', '/api/me'], ['GET', '/api/nope'],
        ['GET', '/healthz'], ['GET', '/'], ['GET', '/src/client/style.css'], ['GET', '/nope'], ['GET', '/src/server/server.js'],
        ['POST', '/api/auth/login', { json: { nick: 'x', password: 'y' } }],
        ['POST', '/api/auth/login', { body: 'x', headers: { 'Content-Type': 'application/json' } }],
        ['POST', '/api/auth/logout', { json: {}, headers: { Origin: 'https://evil.example' } }],
        ['OPTIONS', '/api/me'],
        ['POST', '/src/client/index.html', { json: {} }],
      ];
      for (const [m, p, o] of cases) {
        const r = await R(m, p, o);
        checkSecurityHeaders(r, `${m} ${p}`);
        if (p.startsWith('/api/')) assert.equal(r.headers['cache-control'], 'no-store', `${m} ${p} Cache-Control`);
      }
    });

    test('§17.2 JSON 응답 Content-Type 은 application/json, XSS 닉네임 문자열은 저장되지 않음', async () => {
      const r = await R('GET', '/api/me', { cookie: u.cookie });
      assert.match(r.headers['content-type'], /^application\/json/);
      assertError(await R('POST', '/api/auth/register', { json: { nick: '<script>alert(1)</script>', password: PW, ageConfirmed: true } }), 400, 'BAD_NICKNAME');
      assert.ok(!fs.readFileSync(path.join(storeDir, STORE_FILE), 'utf8').includes('<script>'));
    });
  });

  // ── 정적 서빙 ──
  describe('§17.4 정적 서빙', () => {
    const ok = {
      '/': ['text/html; charset=utf-8', 'no-cache', INDEX_HTML],
      '/src/client/index.html': ['text/html; charset=utf-8', 'no-cache', INDEX_HTML],
      '/src/client/style.css': ['text/css; charset=utf-8', 'public, max-age=3600', 'body{margin:0}'],
      '/src/client/favicon.svg': ['image/svg+xml', 'public, max-age=3600'],
      '/src/client/note.txt': ['text/plain; charset=utf-8', 'public, max-age=3600', 'note'],
      '/src/client/main.js': ['text/javascript; charset=utf-8', 'no-cache', 'export {};\n'],
      '/src/shared/mod.js': ['text/javascript; charset=utf-8', 'no-cache', 'export const a = 1;\n'],
      '/data/coins.json': ['application/json; charset=utf-8', 'no-cache', '{"coins":[]}'],
      '/palette/trip32_ramps.json': ['application/json; charset=utf-8', 'no-cache', '{"ramps":{}}'],
      '/assets/coins/a.png': ['image/png', 'public, max-age=3600'],
      '/assets/bg/e.webp': ['image/webp', 'public, max-age=3600'],
      '/assets/audio/b.ogg': ['audio/ogg', 'public, max-age=3600'],
      '/assets/audio/c.mp3': ['audio/mpeg', 'public, max-age=3600'],
      '/assets/audio/d.wav': ['audio/wav', 'public, max-age=3600'],
      '/assets/fonts/f.woff2': ['font/woff2', 'public, max-age=3600'],
      '/assets/fonts/g.ttf': ['font/ttf', 'public, max-age=3600'],
    };
    for (const [p, [mime, cache, body]] of Object.entries(ok)) {
      test(`§17.4 GET ${p} → 200 ${mime}, Cache-Control ${cache}`, async () => {
        const r = await R('GET', p);
        assert.equal(r.status, 200, p);
        assert.equal(r.headers['content-type'], mime);
        assert.equal(r.headers['cache-control'], cache);
        if (body !== undefined) assert.equal(r.text, body);
      });
    }

    test('§17.4 / §20#35 `/` 는 web/index.html 이 있어도 src/client/index.html 을 준다', async () => {
      const r = await R('GET', '/');
      assert.ok(!r.text.includes('WEB_LEGACY'), r.text);
    });

    test('§17.4 쿼리 문자열은 무시(/src/client/style.css?v=3 → 200)', async () => {
      const r = await R('GET', '/src/client/style.css?v=3');
      assert.equal(r.status, 200);
      assert.equal(r.text, 'body{margin:0}');
    });

    test('§17.4 HEAD → 200, 본문 없음, GET 과 같은 Content-Type', async () => {
      const r = await R('HEAD', '/src/client/style.css');
      assert.equal(r.status, 200);
      assert.equal(r.buf.length, 0);
      assert.equal(r.headers['content-type'], 'text/css; charset=utf-8');
    });

    const notFound = [
      '/web/index.html', '/web/', '/palette/trip32.hex',
      '/src/server/server.js', '/test/x.test.js', '/docs/GDD.md', '/package.json', '/.env', '/src/client/.hidden.js',
      '/src/client/evil.exe', '/src/client/a%20b.css', '/src/client/nofile.js', '/src/client/', '/src/client', '/src/client/index.html/', '/src/client//index.html',
      '/src/client/../server/server.js', '/src/client/%2e%2e/server/server.js', '/src/client/..%2fserver%2fserver.js',
      '/assets/coins/../../src/server/server.js', '/assets/%2E%2E/%2E%2E/etc/passwd', '/src/client/%E0%A4%A', '/src/client/style.css%00',
      '/src/shared/', '/assets/coins', '/__proto__', '/constructor', '/data/__proto__', '//etc/passwd', '/nope',
    ];
    test(`§17.4 허용 목록 밖(/web/ 포함)·MIME 밖·경로 우회·잘못된 인코딩 → 404 (${notFound.length}개), 보안 헤더 유지, 비공개 내용 노출 없음`, async () => {
      for (const p of notFound) {
        const r = await R('GET', p);
        assert.equal(r.status, 404, p);
        checkSecurityHeaders(r, p);
        assert.ok(!r.text.includes('SERVER_SOURCE_SECRET') && !r.text.includes('SECRET=1') && !r.text.includes('WEB_LEGACY'), `${p} 내용 노출`);
      }
    });

    test('§17.4 정적 경로에 GET/HEAD 외 메서드 → 405 (plain text)', async () => {
      for (const m of ['POST', 'PUT', 'DELETE']) {
        const r = await R(m, '/src/client/index.html', { json: {} });
        assert.equal(r.status, 405, m);
        assert.match(r.headers['content-type'] || '', /^text\/plain/);
      }
    });
  });

  // ── 저장 파일·로그 ──
  describe('§17 저장 파일과 로그에 비밀 없음', () => {
    test('§17 tripflip.json 에 평문 비밀번호·복구 코드·토큰 없음, scrypt "s1$" 해시, 파일 권한 0600', async () => {
      const u = await register('FileChk1', { password: 'plain-text-pw-77' });
      const file = path.join(storeDir, STORE_FILE);
      await waitFor(() => fs.existsSync(file) && fs.readFileSync(file, 'utf8').includes('FileChk1'));
      const t = fs.readFileSync(file, 'utf8');
      assert.ok(t.includes('FileChk1'));
      for (const s of ['plain-text-pw-77', u.code, u.code.replace(/-/g, ''), tokenOf(u.cookie)]) assert.ok(!t.includes(s), `파일에 ${s}`);
      const user = Object.values(JSON.parse(t).users).find((x) => x.nickKey === 'filechk1');
      assert.equal(user.nick, 'FileChk1');
      assert.match(user.pw, /^s1\$[^$]+\$[^$]+$/);
      assert.match(user.rec, /^s1\$[^$]+\$[^$]+$/);
      assert.notEqual(user.pw, user.rec);
      assert.equal(fs.statSync(file).mode & 0o777, 0o600);
      assert.equal(fs.statSync(path.join(storeDir, 'secret.key')).mode & 0o777, 0o600);
      const sf = path.join(storeDir, 'saves', `${user.id}.json`);
      assert.ok(await waitFor(() => fs.existsSync(sf)), '초기 세이브 파일');
      assert.equal(fs.statSync(sf).mode & 0o777, 0o600);
      assert.match(user.id, /^[0-9a-f]{16}$/);
      assert.equal(fs.existsSync(path.join(storeDir, 'rlyeh.json')), false);
    });

    test('§17.1 로그는 줄 단위 JSON, 비밀번호·쿠키 토큰·복구 코드·IP·닉네임·쿠키 이름 없음', async () => {
      const nick = 'LogNick_X';
      const ip = '203.0.113.77';
      const u = await register(nick, { ip });
      await R('GET', '/api/me', { cookie: u.cookie, ip });
      await R('POST', '/api/auth/login', { json: { nick, password: 'log-pw-secret' }, ip });
      await R('POST', '/api/auth/recover', { json: { nick, recoveryCode: u.code, newPassword: 'log-new-secret' }, ip });
      await new Promise((r) => setTimeout(r, 100));
      const out = srv.logs();
      const lines = out.split('\n').filter((l) => l.trim());
      assert.ok(lines.length > 1);
      for (const line of lines) {
        const o = JSON.parse(line);
        assert.ok(o !== null && typeof o === 'object' && !Array.isArray(o));
      }
      const all = out + srv.errs();
      for (const s of [PW, 'log-pw-secret', 'log-new-secret', tokenOf(u.cookie), u.code, u.code.replace(/-/g, ''), ip, nick, COOKIE]) {
        assert.ok(!all.includes(s), `로그에 ${s}`);
      }
    });
  });
});

// ───────────────────────── 두 번째 인스턴스(환경 변수) ─────────────────────────
describe('§17.1 환경 변수: COOKIE_SECURE·DEV_MODE·LOCK_MS', () => {
  let s;
  let port;
  before(async () => {
    s = startServer({ STORE_DIR: tmp('tripflip-env-'), ROOT_DIR: makeRoot(), COOKIE_SECURE: 'true', DEV_MODE: '1', LOCK_MS: '1500' });
    port = await s.ready;
  });
  after(async () => { await s.stop(); });

  test('§17.1 COOKIE_SECURE=true → 세션 쿠키 tf_sid 에 Secure', async () => {
    const r = await request(port, 'POST', '/api/auth/register', { json: { nick: 'Secure1', password: PW, ageConfirmed: true }, ip: newIp() });
    assert.equal(r.status, 201, r.text);
    const c = rawCookie(r);
    assert.match(c, /;\s*Secure(;|$)/i);
    assert.match(c, /;\s*HttpOnly(;|$)/i);
    assert.match(c, /;\s*SameSite=Lax(;|$)/i);
  });

  test('§17.1 DEV_MODE=1 → /api/config dev:true (serviceName 은 그대로 TRIPFLIP)', async () => {
    const j = (await request(port, 'GET', '/api/config', { ip: newIp() })).json;
    assert.equal(j.dev, true);
    assert.equal(j.serviceName, 'TRIPFLIP');
  });

  test('§17.1 LOCK_MS 로 잠금 시간 설정: 1500ms 뒤 잠금 해제, 옳은 비밀번호 로그인 200', async () => {
    const L = (pw) => request(port, 'POST', '/api/auth/login', { json: { nick: 'Secure1', password: pw }, ip: newIp() });
    for (let i = 0; i < 5; i++) assert.equal((await L('wrong-pass-' + i)).status, 401);
    const locked = await L(PW);
    assertError(locked, 429, 'LOCKED');
    assert.ok(Number(locked.headers['retry-after']) >= 1 && Number(locked.headers['retry-after']) <= 2);
    await new Promise((r) => setTimeout(r, 1700));
    assert.equal((await L(PW)).status, 200);
  });
});

// ───────────────────────── 재시작·손상 복구 ─────────────────────────
describe('§17.1 재시작과 손상 복구', () => {
  let root;
  before(() => { root = makeRoot(); });

  test('§17.1 SIGTERM → 종료 코드 0, 재시작 후 계정·세션·세이브 유지, /healthz users 정확', async () => {
    const d = tmp('tripflip-restart-');
    let s = startServer({ STORE_DIR: d, ROOT_DIR: root });
    let port = await s.ready;
    let r = await request(port, 'POST', '/api/auth/register', { json: { nick: 'Persist1', password: PW, ageConfirmed: true } });
    assert.equal(r.status, 201, r.text);
    const cookie = sidOf(r);
    const sv = blob(Date.now() - 1000, { achievements: { ACH_persist: 7 } });
    assert.equal((await request(port, 'PUT', '/api/save', { json: { save: sv }, cookie })).status, 200);
    assert.equal((await s.stop()).code, 0);

    s = startServer({ STORE_DIR: d, ROOT_DIR: root });
    port = await s.ready;
    r = await request(port, 'GET', '/api/me', { cookie });
    assert.equal(r.status, 200);
    assert.equal(r.json.user.nick, 'Persist1');
    const expected = structuredClone(sv);
    expected.profile.nick = 'Persist1';
    assert.deepEqual((await request(port, 'GET', '/api/save', { cookie })).json.save, expected);
    assert.deepEqual((await request(port, 'GET', '/healthz')).json, { ok: true, users: 1 });
    await s.stop();
  });

  test('§17 tripflip.json 손상 → .prev 로 복구해 기동(로그인 가능), 주 파일 복원', async () => {
    const d = tmp('tripflip-corrupt-');
    let s = startServer({ STORE_DIR: d, ROOT_DIR: root });
    let port = await s.ready;
    assert.equal((await request(port, 'POST', '/api/auth/register', { json: { nick: 'Corr1', password: PW, ageConfirmed: true } })).status, 201);
    // .prev 가 Corr1 을 포함하도록 한 번 더 커밋을 유발(로그인 = 세션 추가)
    assert.equal((await request(port, 'POST', '/api/auth/login', { json: { nick: 'Corr1', password: PW } })).status, 200);
    await s.stop();
    const main = path.join(d, STORE_FILE);
    assert.ok(fs.existsSync(`${main}.prev`));
    fs.writeFileSync(main, '{"users": broken');
    s = startServer({ STORE_DIR: d, ROOT_DIR: root });
    port = await s.ready;
    assert.equal((await request(port, 'POST', '/api/auth/login', { json: { nick: 'Corr1', password: PW } })).status, 200);
    await s.stop();
    JSON.parse(fs.readFileSync(main, 'utf8'));
  });

  test('§17 tripflip.json·.prev 둘 다 손상 → 빈 상태로 시작하지 않고 비 0 종료, 파일 덮어쓰지 않음', async () => {
    const d = tmp('tripflip-dead-');
    fs.writeFileSync(path.join(d, STORE_FILE), 'garbage');
    fs.writeFileSync(path.join(d, `${STORE_FILE}.prev`), '');
    const s = startServer({ STORE_DIR: d, ROOT_DIR: root });
    const res = await s.exited;
    running.delete(s);
    assert.notEqual(res.code, 0);
    assert.equal(fs.readFileSync(path.join(d, STORE_FILE), 'utf8'), 'garbage');
  });

  test('§17.1 STORE_DIR 가 디렉터리가 아님(파일) → 비 0 종료', async () => {
    const f = path.join(tmp('tripflip-ro-'), 'file');
    fs.writeFileSync(f, 'x');
    const s = startServer({ STORE_DIR: f, ROOT_DIR: root });
    const res = await s.exited;
    running.delete(s);
    assert.notEqual(res.code, 0);
  });
});
