// 레이트리밋·잠금(계약 §15.4). 메모리 전용 — IP 는 HMAC 키로만 보관한다.
import crypto from 'node:crypto';

const MAX_BUCKETS = 100000;
const MAX_LOCKS = 50000;

export function createLimits({ secret, lockFails = 5, lockMs = 900000, now = Date.now }) {
  const buckets = new Map(); // key -> {n, reset}
  const locks = new Map(); // key -> {fails, until, exp}

  // 게이트웨이가 덧붙이는 값은 X-Forwarded-For 의 가장 오른쪽. 왼쪽은 클라이언트가 조작할 수 있다.
  function clientIp(req) {
    const xff = req.headers['x-forwarded-for'];
    let ip = '';
    if (typeof xff === 'string') {
      const parts = xff.split(',');
      ip = parts[parts.length - 1].trim();
    }
    if (!ip) ip = (req.socket && req.socket.remoteAddress) || '';
    return crypto.createHmac('sha256', secret).update(ip.slice(0, 100)).digest('hex').slice(0, 24);
  }

  function evict(map, cap) {
    if (map.size < cap) return;
    const t = now();
    for (const [k, v] of map) {
      if ((v.reset || v.exp) <= t) map.delete(k);
    }
    while (map.size >= cap) map.delete(map.keys().next().value);
  }

  // 고정 윈도우 카운터. 시도 횟수를 센다.
  function hit(key, max, windowMs) {
    const t = now();
    let b = buckets.get(key);
    if (!b || b.reset <= t) {
      evict(buckets, MAX_BUCKETS);
      b = { n: 0, reset: t + windowMs };
      buckets.set(key, b);
    }
    b.n++;
    if (b.n > max) return { ok: false, retryAfter: Math.max(1, Math.ceil((b.reset - t) / 1000)) };
    return { ok: true, retryAfter: 0 };
  }

  // 남은 잠금 초(0 이면 잠겨 있지 않음)
  function lockedFor(key) {
    const l = locks.get(key);
    if (!l) return 0;
    const t = now();
    if (l.until > t) return Math.ceil((l.until - t) / 1000);
    if (l.exp <= t) locks.delete(key);
    return 0;
  }

  function fail(key) {
    const t = now();
    let l = locks.get(key);
    if (!l || (l.until <= t && l.exp <= t)) {
      evict(locks, MAX_LOCKS);
      l = { fails: 0, until: 0, exp: 0 };
      locks.set(key, l);
    }
    if (l.until > t) return; // 잠금 중 추가 실패는 연장하지 않음
    l.fails++;
    l.exp = t + lockMs;
    if (l.fails >= lockFails) {
      l.until = t + lockMs;
      l.fails = 0;
      l.exp = l.until;
    }
  }

  function clear(key) {
    locks.delete(key);
  }

  function sweep() {
    const t = now();
    for (const [k, v] of buckets) if (v.reset <= t) buckets.delete(k);
    for (const [k, v] of locks) if (v.exp <= t && v.until <= t) locks.delete(k);
  }

  return { clientIp, hit, lockedFor, fail, clear, sweep };
}
