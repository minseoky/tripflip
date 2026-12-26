// 비밀번호·복구 코드 해시(scrypt), 세션(무작위 토큰 + 서버에는 sha256 만 저장). 계약 §15.3.
import crypto from 'node:crypto';

const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const SESSION_TTL_MS = 30 * 24 * 3600 * 1000;
const DAY_MS = 24 * 3600 * 1000;
const MAX_SESSIONS_PER_USER = 10;
// 혼동 문자(0 O 1 I L) 제외 31자. 16자 ≈ 79.3bit
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function scryptAsync(pw, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(pw.normalize('NFC'), salt, 64, SCRYPT, (e, k) => (e ? reject(e) : resolve(k)));
  });
}

const DUMMY_SALT = crypto.randomBytes(16);
const DUMMY_KEY = crypto.randomBytes(64);

export async function hashSecret(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scryptAsync(pw, salt);
  return `s1$${salt.toString('base64')}$${key.toString('base64')}`;
}

// stored 가 없어도(닉네임 없음) 같은 비용의 scrypt 를 수행해 시간 차를 없앤다.
export async function verifySecret(pw, stored) {
  let salt = DUMMY_SALT;
  let expected = DUMMY_KEY;
  let real = false;
  if (typeof stored === 'string') {
    const p = stored.split('$');
    if (p.length === 3 && p[0] === 's1') {
      const s = Buffer.from(p[1], 'base64');
      const k = Buffer.from(p[2], 'base64');
      if (s.length === 16 && k.length === 64) {
        salt = s;
        expected = k;
        real = true;
      }
    }
  }
  const key = await scryptAsync(String(pw), salt);
  const same = key.length === expected.length && crypto.timingSafeEqual(key, expected);
  return same && real;
}

export function makeRecoveryCode() {
  let out = '';
  while (out.length < 16) {
    for (const b of crypto.randomBytes(32)) {
      if (b < 248 && out.length < 16) out += ALPHABET[b % 31]; // 248 = 31*8, 편향 제거
    }
  }
  return out.replace(/(.{4})(?=.)/g, '$1-');
}

export function normalizeRecovery(code) {
  if (typeof code !== 'string') return null;
  const c = code.toUpperCase().replace(/[\s-]/g, '');
  return c.length === 16 && [...c].every((ch) => ALPHABET.includes(ch)) ? c : null;
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

export function createAuth(store, { now = Date.now } = {}) {
  const S = store.state;
  const secret = store.secret;

  // 복구 코드는 비밀 키로 HMAC 한 뒤 scrypt 로 해시한다. 형식이 틀리면 정상 코드와 겹치지 않는 값.
  const recoveryInput = (code) =>
    crypto.createHmac('sha256', secret).update(normalizeRecovery(code) || 'invalid:' + String(code).slice(0, 64)).digest('hex');

  function createSession(uid) {
    const mine = Object.entries(S.sessions).filter(([, s]) => s.uid === uid);
    if (mine.length >= MAX_SESSIONS_PER_USER) {
      mine.sort((x, y) => x[1].exp - y[1].exp);
      for (const [h] of mine.slice(0, mine.length - MAX_SESSIONS_PER_USER + 1)) delete S.sessions[h];
    }
    const token = crypto.randomBytes(32).toString('base64url');
    S.sessions[sha256(token)] = { uid, exp: now() + SESSION_TTL_MS };
    return token;
  }

  function find(token) {
    if (typeof token !== 'string' || token.length < 20 || token.length > 64) return null;
    const hash = sha256(token);
    const s = S.sessions[hash];
    if (!s) return null;
    const user = S.users[s.uid];
    if (s.exp <= now() || !user) {
      delete S.sessions[hash];
      return null;
    }
    return { hash, session: s, user };
  }

  // 슬라이딩 30일. 하루 이상 연장될 때만 true(디스크 반영 필요)
  function touch(found) {
    const next = now() + SESSION_TTL_MS;
    if (next - found.session.exp > DAY_MS) {
      found.session.exp = next;
      return true;
    }
    return false;
  }

  function destroy(hash) {
    delete S.sessions[hash];
  }

  function revokeUser(uid, exceptHash) {
    let n = 0;
    for (const h of Object.keys(S.sessions)) {
      if (S.sessions[h].uid === uid && h !== exceptHash) {
        delete S.sessions[h];
        n++;
      }
    }
    return n;
  }

  function sweep() {
    const t = now();
    let n = 0;
    for (const h of Object.keys(S.sessions)) {
      if (S.sessions[h].exp <= t) {
        delete S.sessions[h];
        n++;
      }
    }
    return n;
  }

  return { createSession, find, touch, destroy, revokeUser, sweep, recoveryInput };
}
