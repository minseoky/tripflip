// TRIPFLIP 서버(계약 §17): HTTP·라우팅·정적 서빙·보안 헤더. 의존성 0.
// 서버는 세이브 블롭을 저장·검증·반환만 하고, 진행 계산은 클라이언트가 한다.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

import { openStore } from './store.js';
import { createLimits } from './limits.js';
import * as A from './auth.js';
import { createSave, validateSave, migrateSave, carryStory, checkMonotonic, saveSize } from '../shared/save.js';
import { MAX_SAVE_BYTES } from '../shared/constants.js';

const fsp = fs.promises;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..', '..');

const PORT = Number(process.env.PORT === undefined ? 8080 : process.env.PORT);
const HOST = process.env.HOST || '0.0.0.0';
const STORE_DIR = process.env.STORE_DIR || '/data';
const ROOT_DIR = path.resolve(process.env.ROOT_DIR || REPO_ROOT);
const DEV_MODE = process.env.DEV_MODE === '1';
const COOKIE_SECURE = process.env.COOKIE_SECURE !== 'false';
const TICK_MS = Number(process.env.TICK_MS) || 60000;
const LOCK_MS = Number(process.env.LOCK_MS) || 900000;

const SERVICE_NAME = 'TRIPFLIP';
const MAX_BODY_AUTH = 16 * 1024;
const MAX_BODY_SAVE = 300 * 1024;
const MAX_DRAIN = 8 * 1024 * 1024;
const FUTURE_SKEW_MS = 300000;
const CONFIRM_DELETE = '모든 데이터를 지울게요';
const CONFIRM_RESET = '진행을 초기화할게요';
const COOKIE_NAME = 'tf_sid';
const MAX_BODY_DIAG = 20 * 1024;
const DIAG_ROTATE_BYTES = 2 * 1024 * 1024;
const DIAG_MAX_ITEMS = 100;
const BUILD_SHA = String(process.env.BUILD_SHA || '').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 40);

const SEC_HEADERS = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; media-src 'self' blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

// §17.4 허용 접두와 MIME
const STATIC_PREFIXES = ['/src/shared/', '/src/client/', '/data/', '/assets/', '/palette/'];
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
};
const NO_CACHE_EXT = new Set(['.html', '.js', '.json']);
const SEGMENT_RE = /^[A-Za-z0-9._-]+$/;

function log(obj) {
  process.stdout.write(JSON.stringify({ time: new Date().toISOString(), ...obj }) + '\n');
}

class HttpError extends Error {
  constructor(status, code, message, extra) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra || {};
  }
}
const E = {
  badRequest: (m) => new HttpError(400, 'BAD_REQUEST', m || '입력값을 다시 확인해 주세요.'),
  unauthorized: () => new HttpError(401, 'UNAUTHORIZED', '로그인이 필요해요.'),
  notFound: () => new HttpError(404, 'NOT_FOUND', '찾을 수 없어요.'),
  badCreds: () => new HttpError(401, 'BAD_CREDENTIALS', '닉네임 또는 비밀번호가 맞지 않아요.'),
  locked: (sec) => new HttpError(429, 'LOCKED', '잠시 후 다시 시도해 주세요.', { retryAfter: sec }),
  rate: (sec) => new HttpError(429, 'RATE_LIMITED', '요청이 많아요. 잠시 후 다시 시도해 주세요.', { retryAfter: sec }),
  badSave: (details) => new HttpError(400, 'BAD_SAVE', '세이브 데이터가 올바르지 않아요.', { body: { details: details.slice(0, 20) } }),
};

function readVersion() {
  try {
    return JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8')).version || '0';
  } catch (e) {
    return '0';
  }
}
const VERSION = readVersion();

// ---------- 시작 검증 ----------
let store;
try {
  fs.mkdirSync(STORE_DIR, { recursive: true });
  const probe = path.join(STORE_DIR, `.write-test.${process.pid}`);
  fs.writeFileSync(probe, 'x', { mode: 0o600 });
  fs.unlinkSync(probe);
  store = openStore(STORE_DIR);
} catch (e) {
  log({ msg: 'fatal', reason: String(e && (e.code || e.message)).slice(0, 200) });
  process.exit(1);
}
const S = store.state;
const limits = createLimits({ secret: store.secret, lockMs: LOCK_MS });
const auth = A.createAuth(store);

const nickIndex = new Map(); // nickKey -> uid
for (const u of Object.values(S.users)) nickIndex.set(u.nickKey, u.id);

// ---------- 유틸 ----------
const isPlainObject = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

function checkFields(body, required, optional) {
  if (!isPlainObject(body)) throw E.badRequest();
  const allowed = new Set([...required, ...(optional || [])]);
  for (const k of Object.keys(body)) if (!allowed.has(k)) throw E.badRequest('알 수 없는 항목이 있어요.');
  for (const k of required) if (!(k in body)) throw E.badRequest();
}

function parseNick(v) {
  if (typeof v !== 'string') throw E.badRequest();
  const n = v.normalize('NFC');
  if (!/^[가-힣A-Za-z0-9_-]{2,12}$/.test(n)) {
    throw new HttpError(400, 'BAD_NICKNAME', '닉네임은 2~12자의 한글, 영문, 숫자, _, - 만 쓸 수 있어요.');
  }
  return n;
}
function parsePassword(v) {
  if (typeof v !== 'string') throw E.badRequest();
  if (v.length < 8) throw new HttpError(400, 'WEAK_PASSWORD', '8자 이상으로 만들어 주세요.');
  if (v.length > 64) throw new HttpError(400, 'WEAK_PASSWORD', '64자 이하로 만들어 주세요.');
  return v;
}
// ---------- 진단 로그(POST /api/diag): 개인정보 의심 키는 버리고 STORE_DIR/diag.ndjson 에 한 줄씩 append ----------
const DIAG_FILE = path.join(STORE_DIR, 'diag.ndjson');
const DIAG_BAD_KEY = /pass|nick|recover/i;
function diagClean(v, depth = 0) {
  if (v === null || typeof v === 'number' || typeof v === 'boolean') return v;
  if (typeof v === 'string') return v.slice(0, 200);
  if (depth >= 4 || typeof v !== 'object') return null;
  if (Array.isArray(v)) return v.slice(0, 20).map((x) => diagClean(x, depth + 1));
  const out = {};
  let n = 0;
  for (const k of Object.keys(v)) {
    if (DIAG_BAD_KEY.test(k)) continue;
    if (n++ >= 20) break;
    out[k.slice(0, 40)] = diagClean(v[k], depth + 1);
  }
  return out;
}
let diagQueue = Promise.resolve();
function diagAppend(line) {
  diagQueue = diagQueue.then(async () => {
    try {
      let size = 0;
      try { size = (await fsp.stat(DIAG_FILE)).size; } catch { /* 아직 없음 */ }
      if (size > DIAG_ROTATE_BYTES) await fsp.rename(DIAG_FILE, path.join(STORE_DIR, 'diag.1.ndjson'));
      await fsp.appendFile(DIAG_FILE, line, { mode: 0o600 });
    } catch (e) { log({ msg: 'diag-write-failed', code: e && e.code }); }
  });
  return diagQueue;
}
function handleDiag(ctx, b) {
  const r = limits.hit('d:' + ctx.ip, 30, 60e3);
  if (!r.ok) throw E.rate(r.retryAfter);
  if (!isPlainObject(b) || !Array.isArray(b.items) || b.items.length > DIAG_MAX_ITEMS) throw E.badRequest();
  const sid = typeof b.sid === 'string' && /^[0-9a-f]{8,32}$/.test(b.sid) ? b.sid : null;
  if (!sid) throw E.badRequest();
  const items = [];
  for (const it of b.items) {
    if (!isPlainObject(it) || typeof it.tag !== 'string') throw E.badRequest();
    items.push({ n: Number.isInteger(it.n) ? it.n : null, t: Number.isFinite(it.t) ? Math.round(it.t) : null, tag: it.tag.slice(0, 40), d: diagClean(it.d === undefined ? null : it.d) });
  }
  const meta = isPlainObject(b.meta) ? diagClean(b.meta) : {};
  const ua = typeof meta.ua === 'string' ? meta.ua : null;
  const ipHash = crypto.createHash('sha256').update(ctx.ip).digest('hex').slice(0, 8);
  return diagAppend(JSON.stringify({ at: new Date().toISOString(), ip: ipHash, sid, ua, meta, items }) + '\n').then(() => send(ctx.res, 204));
}

const nickKeyOf = (s) => s.normalize('NFC').toLowerCase();

function cookieHeader(token) {
  return `${COOKIE_NAME}=${token}; HttpOnly; ${COOKIE_SECURE ? 'Secure; ' : ''}SameSite=Lax; Path=/; Max-Age=${30 * 24 * 3600}`;
}
const clearCookie = () => `${COOKIE_NAME}=; HttpOnly; ${COOKIE_SECURE ? 'Secure; ' : ''}SameSite=Lax; Path=/; Max-Age=0`;

function getCookie(req, name) {
  const h = req.headers.cookie;
  if (typeof h !== 'string') return null;
  for (const part of h.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

function send(res, status, obj, headers) {
  const body = obj === undefined ? '' : JSON.stringify(obj);
  res.statusCode = status;
  if (status !== 204) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Length', Buffer.byteLength(body));
  }
  if (headers) for (const k of Object.keys(headers)) res.setHeader(k, headers[k]);
  res.end(status === 204 ? undefined : body);
}

function sendError(res, e) {
  const headers = {};
  if (e.extra.retryAfter) headers['Retry-After'] = String(e.extra.retryAfter);
  if (e.extra.allow) headers.Allow = e.extra.allow;
  send(res, e.status, { error: { code: e.code, message: e.message }, ...(e.extra.body || {}) }, headers);
}

function plain(res, status, text, headers) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Length', Buffer.byteLength(text));
  if (headers) for (const k of Object.keys(headers)) res.setHeader(k, headers[k]);
  res.end(res.req.method === 'HEAD' ? undefined : text);
}

// 본문 ≤ max. 초과하면 소켓을 끊지 않고 나머지를 버린 뒤 413 으로 응답한다.
function readBody(req, max) {
  return new Promise((resolve) => {
    const chunks = [];
    let size = 0;
    let total = 0;
    let over = false;
    let done = false;
    const finish = (r) => {
      if (!done) {
        done = true;
        resolve(r);
      }
    };
    req.on('data', (c) => {
      total += c.length;
      if (total > MAX_DRAIN) {
        finish({ aborted: true });
        req.destroy();
        return;
      }
      if (over) return;
      size += c.length;
      if (size > max) {
        over = true;
        chunks.length = 0;
      } else chunks.push(c);
    });
    req.on('end', () => finish({ over, buf: Buffer.concat(chunks) }));
    req.on('error', () => finish({ aborted: true }));
    req.on('close', () => finish({ aborted: true }));
  });
}

// 같은 사용자의 세이브 읽기-검사-쓰기를 직렬화(동시 PUT 경합 방지)
const userLocks = new Map();
function withUserLock(uid, fn) {
  const run = (userLocks.get(uid) || Promise.resolve()).then(fn);
  const tail = run.catch(() => {});
  userLocks.set(uid, tail);
  tail.then(() => { if (userLocks.get(uid) === tail) userLocks.delete(uid); });
  return run;
}

// ---------- 핸들러 ----------
const newSave = (user, now) => createSave({ nick: user.nick, now, ageConfirmed: true });

async function reauth(ctx, password) {
  const bad = () => new HttpError(401, 'BAD_PASSWORD', '비밀번호가 맞지 않아요.');
  if (typeof password !== 'string' || password.length > 200) throw bad();
  const key = 'l:' + ctx.user.nickKey;
  const lock = limits.lockedFor(key);
  if (lock) throw E.locked(lock);
  if (!(await A.verifySecret(password, ctx.user.pw))) {
    limits.fail(key);
    throw bad();
  }
  limits.clear(key);
}

function startSession(ctx, uid) {
  if (ctx.sid) auth.destroy(ctx.sid);
  ctx.res.setHeader('Set-Cookie', cookieHeader(auth.createSession(uid)));
}

function userLimit(ctx, name, max, windowMs) {
  const r = limits.hit(`${name}:${ctx.user.id}`, max, windowMs);
  if (!r.ok) throw E.rate(r.retryAfter);
}

// 디스크에 남은 옛(v1) 세이브는 v2 로 올려 내려 준다(신 클라가 story 없는 서버본을 병합하다 깨지지 않게). 못 올리면 그대로.
function upgradeStored(stored) {
  try { return migrateSave(stored); } catch { return stored; }
}

function loadSave(user) {
  const stored = store.readSave(user.id);
  return stored ? upgradeStored(stored) : newSave(user, 0);
}

// §17.3 PUT /api/save 처리 순서 ①~⑧
function checkIncomingSave(raw) {
  if (!isPlainObject(raw)) throw E.badSave([{ path: '', code: 'BAD_TYPE' }]);
  let incoming;
  try {
    incoming = migrateSave(raw);
  } catch (e) {
    throw E.badSave([{ path: '', code: String((e && e.code) || 'BAD_SAVE') }]);
  }
  const v = validateSave(incoming);
  if (!v.ok) {
    if (v.errors.some((x) => x.code === 'TOO_LARGE')) {
      throw new HttpError(413, 'SAVE_TOO_LARGE', '세이브가 너무 커요.');
    }
    throw E.badSave(v.errors);
  }
  if (saveSize(incoming) > MAX_SAVE_BYTES) throw new HttpError(413, 'SAVE_TOO_LARGE', '세이브가 너무 커요.');
  if (incoming.updatedAt > Date.now() + FUTURE_SKEW_MS) {
    throw E.badSave([{ path: 'updatedAt', code: 'FUTURE_TIMESTAMP' }]);
  }
  return incoming;
}

const conflict = (stored) =>
  new HttpError(409, 'CONFLICT', '다른 기기의 진행과 충돌했어요.', { body: { save: upgradeStored(stored) } });

const handlers = {
  'POST /api/auth/register': async (ctx, b) => {
    const r = limits.hit('s:' + ctx.ip, 5, 3600e3);
    if (!r.ok) throw E.rate(r.retryAfter);
    checkFields(b, ['nick', 'password'], ['ageConfirmed']);
    if (b.ageConfirmed !== true) throw new HttpError(400, 'UNDER14', '만 14세 이상만 이용할 수 있어요.');
    const nick = parseNick(b.nick);
    const password = parsePassword(b.password);
    const nickKey = nickKeyOf(nick);
    const taken = () => new HttpError(409, 'NICKNAME_TAKEN', '이미 쓰는 이름이에요. 다른 이름을 골라 주세요.');
    if (nickIndex.has(nickKey)) throw taken();
    const code = A.makeRecoveryCode();
    const [pw, rec] = await Promise.all([A.hashSecret(password), A.hashSecret(auth.recoveryInput(code))]);
    if (nickIndex.has(nickKey)) throw taken(); // 해시 계산 중 선점된 경우
    const id = crypto.randomBytes(8).toString('hex');
    const user = { id, nick, nickKey, pw, rec, createdAt: Date.now() };
    S.users[id] = user;
    nickIndex.set(nickKey, id);
    startSession(ctx, id);
    await store.writeSave(id, newSave(user, 0));
    await store.commit();
    send(ctx.res, 201, { user: { nick }, recoveryCode: code });
  },

  'POST /api/auth/login': async (ctx, b) => {
    const r = limits.hit('a:' + ctx.ip, 10, 600e3);
    if (!r.ok) throw E.rate(r.retryAfter);
    checkFields(b, ['nick', 'password']);
    if (typeof b.nick !== 'string' || typeof b.password !== 'string') throw E.badRequest();
    const nickKey = nickKeyOf(b.nick);
    const key = 'l:' + nickKey.slice(0, 40);
    const lock = limits.lockedFor(key);
    if (lock) throw E.locked(lock);
    const user = nickIndex.has(nickKey) ? S.users[nickIndex.get(nickKey)] : null;
    const ok = await A.verifySecret(b.password.slice(0, 200), user ? user.pw : null);
    if (!ok || !user) {
      limits.fail(key);
      throw E.badCreds();
    }
    limits.clear(key);
    startSession(ctx, user.id);
    await store.commit();
    send(ctx.res, 200, { user: { nick: user.nick } });
  },

  'POST /api/auth/logout': async (ctx, b) => {
    checkFields(b, []);
    if (ctx.sid) {
      auth.destroy(ctx.sid);
      await store.commit();
    }
    send(ctx.res, 204, undefined, { 'Set-Cookie': clearCookie() });
  },

  'POST /api/auth/recover': async (ctx, b) => {
    const r = limits.hit('a:' + ctx.ip, 10, 600e3);
    if (!r.ok) throw E.rate(r.retryAfter);
    checkFields(b, ['nick', 'recoveryCode', 'newPassword']);
    if (typeof b.nick !== 'string' || typeof b.recoveryCode !== 'string') throw E.badRequest();
    const newPassword = parsePassword(b.newPassword);
    const nickKey = nickKeyOf(b.nick).slice(0, 40);
    const key = 'r:' + nickKey;
    const lock = limits.lockedFor(key);
    if (lock) throw E.locked(lock);
    const user = nickIndex.has(nickKey) ? S.users[nickIndex.get(nickKey)] : null;
    const ok = await A.verifySecret(auth.recoveryInput(b.recoveryCode), user ? user.rec : null);
    if (!ok || !user) {
      limits.fail(key);
      throw new HttpError(401, 'BAD_RECOVERY', '복구 코드가 맞지 않아요. 띄어쓰기와 대소문자를 확인해 주세요.');
    }
    limits.clear(key);
    limits.clear('l:' + nickKey);
    const code = A.makeRecoveryCode();
    const [pw, rec] = await Promise.all([A.hashSecret(newPassword), A.hashSecret(auth.recoveryInput(code))]);
    user.pw = pw;
    user.rec = rec;
    auth.revokeUser(user.id);
    await store.commit();
    send(ctx.res, 200, { recoveryCode: code }, { 'Set-Cookie': clearCookie() });
  },

  'GET /api/me': async (ctx) => {
    send(ctx.res, 200, { user: { nick: ctx.user.nick, createdAt: ctx.user.createdAt } });
  },

  'GET /api/save': async (ctx) => {
    userLimit(ctx, 'sv', 60, 60e3);
    send(ctx.res, 200, { save: loadSave(ctx.user) });
  },

  'PUT /api/save': async (ctx, b) => {
    userLimit(ctx, 'sv', 60, 60e3);
    checkFields(b, ['save']);
    let incoming = checkIncomingSave(b.save);
    const fromV1 = b.save.version < 2; // 구 클라: story 를 모른다
    const user = ctx.user;
    await withUserLock(user.id, async () => {
      const stored = store.readSave(user.id);
      if (stored) {
        if (incoming.updatedAt <= stored.updatedAt) throw conflict(stored);
        if (fromV1) incoming = carryStory(upgradeStored(stored), incoming);
        if (!checkMonotonic(upgradeStored(stored), incoming).ok) throw conflict(stored);
      }
      incoming.profile.nick = user.nick;
      incoming.profile.ageConfirmed = true;
      await store.writeSave(user.id, incoming);
    });
    send(ctx.res, 200, { ok: true, updatedAt: incoming.updatedAt });
  },

  'DELETE /api/save': async (ctx, b) => {
    userLimit(ctx, 'sd', 10, 3600e3);
    checkFields(b, ['confirm']);
    if (b.confirm !== CONFIRM_RESET) throw new HttpError(400, 'BAD_CONFIRM', '확인 문구가 맞지 않아요.');
    const save = newSave(ctx.user, Date.now());
    await withUserLock(ctx.user.id, () => store.writeSave(ctx.user.id, save));
    send(ctx.res, 200, { save });
  },

  'DELETE /api/account': async (ctx, b) => {
    checkFields(b, ['password', 'confirm']);
    if (b.confirm !== CONFIRM_DELETE) throw new HttpError(400, 'BAD_CONFIRM', '확인 문구가 맞지 않아요.');
    await reauth(ctx, b.password);
    const u = ctx.user;
    let hadSave = 1;
    try { hadSave = store.readSave(u.id) ? 1 : 0; } catch (e) { /* 손상본도 지운다 */ }
    const deleted = { user: 1, sessions: auth.revokeUser(u.id), save: hadSave };
    nickIndex.delete(u.nickKey);
    delete S.users[u.id];
    limits.clear('l:' + u.nickKey);
    limits.clear('r:' + u.nickKey);
    await withUserLock(u.id, () => store.deleteSave(u.id));
    await store.commit({ purge: true });
    send(ctx.res, 200, { deleted }, { 'Set-Cookie': clearCookie() });
  },

  'POST /api/diag': async (ctx, b) => handleDiag(ctx, b),
  'GET /api/health': async (ctx) => send(ctx.res, 200, { ok: true }),
  'GET /api/config': async (ctx) => send(ctx.res, 200, { serviceName: SERVICE_NAME, version: VERSION, dev: DEV_MODE, ...(BUILD_SHA ? { build: BUILD_SHA } : {}) }),
};
const PUBLIC = new Set([
  'POST /api/auth/register', 'POST /api/auth/login', 'POST /api/auth/logout', 'POST /api/auth/recover',
  'GET /api/health', 'GET /api/config', 'POST /api/diag',
]);
const ROUTE_METHODS = {};
for (const k of Object.keys(handlers)) {
  const [m, p] = k.split(' ');
  (ROUTE_METHODS[p] = ROUTE_METHODS[p] || []).push(m);
}

// ---------- 라우팅 ----------
function checkMutating(req) {
  const origin = req.headers.origin;
  if (origin !== undefined) {
    let ok = false;
    try {
      ok = typeof req.headers.host === 'string' && new URL(origin).host.toLowerCase() === req.headers.host.toLowerCase();
    } catch (e) { /* 잘못된 Origin */ }
    if (!ok) throw new HttpError(403, 'BAD_ORIGIN', '허용되지 않은 요청이에요.');
  }
  if (!/^application\/json\s*(;.*)?$/i.test(req.headers['content-type'] || '')) {
    throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', 'JSON 형식으로 보내 주세요.');
  }
}

async function parseBody(req, key) {
  const max = key === 'PUT /api/save' ? MAX_BODY_SAVE : key === 'POST /api/diag' ? MAX_BODY_DIAG : MAX_BODY_AUTH;
  const r = await readBody(req, max);
  if (r.aborted) return undefined;
  if (r.over) throw new HttpError(413, 'PAYLOAD_TOO_LARGE', '요청이 너무 커요.');
  if (r.buf.length === 0) return {};
  try {
    return JSON.parse(r.buf.toString('utf8'));
  } catch (e) {
    throw new HttpError(400, 'BAD_JSON', '요청을 읽지 못했어요.');
  }
}

async function api(ctx, pathname) {
  const { req, res } = ctx;
  const method = req.method;
  ctx.ip = limits.clientIp(req);
  const g = limits.hit('g:' + ctx.ip, 120, 60e3);
  if (!g.ok) throw E.rate(g.retryAfter);

  const allowed = Object.prototype.hasOwnProperty.call(ROUTE_METHODS, pathname) ? ROUTE_METHODS[pathname] : null;
  if (!allowed) throw E.notFound();
  if (!allowed.includes(method)) {
    throw new HttpError(405, 'METHOD_NOT_ALLOWED', '허용되지 않는 요청이에요.', { allow: allowed.join(', ') });
  }
  const mutating = method !== 'GET';
  if (mutating) checkMutating(req);

  const cookie = getCookie(req, COOKIE_NAME);
  const found = auth.find(cookie);
  if (found) {
    ctx.user = found.user;
    ctx.sid = found.hash;
    if (auth.touch(found)) store.commit().catch(() => {});
    res.setHeader('Set-Cookie', cookieHeader(cookie));
  }
  const key = `${method} ${pathname}`;
  if (!PUBLIC.has(key) && !ctx.user) throw E.unauthorized();

  let body;
  if (mutating) {
    body = await parseBody(req, key);
    if (body === undefined) return;
  }
  await handlers[key](ctx, body);
}

// ---------- 정적 서빙(§17.4) ----------
function resolveStatic(pathname) {
  if (pathname === '/') return path.join(ROOT_DIR, 'src', 'client', 'index.html');
  let p;
  try {
    p = decodeURIComponent(pathname);
  } catch (e) {
    return null;
  }
  if (!STATIC_PREFIXES.some((pre) => p.startsWith(pre))) return null;
  const segs = p.slice(1).split('/');
  for (const s of segs) if (!SEGMENT_RE.test(s) || s.startsWith('.')) return null;
  const abs = path.resolve(ROOT_DIR, ...segs);
  return abs.startsWith(ROOT_DIR + path.sep) ? abs : null;
}

// ART1: 텍스트 계열은 gzip(메모리 캐시) + ETag/304 — 재방문에서 no-cache 파일이 통째로 다시 내려오지 않게 한다.
const GZIP_EXT = new Set(['.html', '.js', '.json', '.svg', '.css', '.txt', '.hex']);
const gzCache = new Map(); // abs → { etag, gz }
async function serveStatic(res, pathname) {
  const abs = resolveStatic(pathname);
  const ext = abs ? path.extname(abs).toLowerCase() : '';
  if (!abs || !Object.prototype.hasOwnProperty.call(MIME, ext)) return plain(res, 404, 'Not found');
  let st;
  let buf;
  try {
    st = await fsp.stat(abs);
    if (!st.isFile()) return plain(res, 404, 'Not found');
    const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
    const inm = res.req.headers['if-none-match'];
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', NO_CACHE_EXT.has(ext) ? 'no-cache' : 'public, max-age=3600');
    res.setHeader('Vary', 'Accept-Encoding');
    if (inm && inm.split(',').some((t) => t.trim() === etag)) {
      res.statusCode = 304;
      return res.end();
    }
    const wantGz = GZIP_EXT.has(ext) && st.size > 512 && /\bgzip\b/.test(String(res.req.headers['accept-encoding'] || ''));
    if (wantGz) {
      let hit = gzCache.get(abs);
      if (!hit || hit.etag !== etag) {
        hit = { etag, gz: zlib.gzipSync(await fsp.readFile(abs), { level: 6 }) };
        if (gzCache.size > 400) gzCache.delete(gzCache.keys().next().value);
        gzCache.set(abs, hit);
      }
      res.statusCode = 200;
      res.setHeader('Content-Type', MIME[ext]);
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Content-Length', hit.gz.length);
      return res.end(res.req.method === 'HEAD' ? undefined : hit.gz);
    }
    buf = await fsp.readFile(abs);
  } catch (e) {
    return plain(res, 404, 'Not found');
  }
  res.statusCode = 200;
  res.setHeader('Content-Type', MIME[ext]);
  res.setHeader('Content-Length', buf.length);
  res.end(res.req.method === 'HEAD' ? undefined : buf);
}

async function route(req, res) {
  const url = req.url || '/';
  const qi = url.indexOf('?');
  const pathname = qi < 0 ? url : url.slice(0, qi);

  if (pathname === '/healthz') return send(res, 200, { ok: true, users: Object.keys(S.users).length });
  if (pathname.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
    return api({ req, res, user: null, sid: null }, pathname);
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return plain(res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
  return serveStatic(res, pathname);
}

const server = http.createServer(async (req, res) => {
  const t0 = process.hrtime.bigint();
  const url = req.url || '/';
  const logPath = (url.indexOf('?') < 0 ? url : url.slice(0, url.indexOf('?'))).slice(0, 100);
  res.req = req;
  res.on('finish', () => {
    log({ method: String(req.method).slice(0, 10), path: logPath, status: res.statusCode, ms: Math.round(Number(process.hrtime.bigint() - t0) / 1e4) / 100 });
  });
  for (const k of Object.keys(SEC_HEADERS)) res.setHeader(k, SEC_HEADERS[k]);
  try {
    await route(req, res);
  } catch (e) {
    if (res.headersSent) return res.destroy();
    if (e instanceof HttpError) return sendError(res, e);
    log({ msg: 'error', name: e && e.name, code: e && e.code });
    sendError(res, new HttpError(500, 'INTERNAL', '잠시 후 다시 시도해 주세요.'));
  }
});
server.requestTimeout = 30000;
server.headersTimeout = 15000;

const tick = setInterval(() => {
  limits.sweep();
  if (auth.sweep() > 0) store.commit().catch(() => {});
}, TICK_MS);
tick.unref();

let closing = false;
async function shutdown() {
  if (closing) return;
  closing = true;
  const force = setTimeout(() => process.exit(1), 8000);
  force.unref();
  server.close();
  server.closeIdleConnections();
  try {
    await store.flush();
  } catch (e) { /* 이미 로그됨 */ }
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

server.listen(PORT, HOST, () => {
  log({ msg: 'start', port: server.address().port, host: HOST, dev: DEV_MODE, users: Object.keys(S.users).length });
});
