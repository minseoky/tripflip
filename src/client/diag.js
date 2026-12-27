// 클라이언트 진단 로그: 링 버퍼(최근 300개) + 서버 전송(POST /api/diag). DOM 에 의존하지 않는다(전역·전송은 주입).
// 항목 {n(일련번호), t(시작 후 ms), tag, d(작은 JSON 값)}. 닉네임·비밀번호·세이브 전체는 절대 담지 않는다.
const CAP = 300;
const MAX_ITEMS = 100;
const MAX_BYTES = 16 * 1024;
const DEBOUNCE_MS = 5000;
const MIN_GAP_MS = 3000; // 중요 전송 최소 간격(서버 한도 분당 30회 아래로)
const STR_MAX = 80;
const SKIP_KEYS = /pass|nick|recover|save|token|cookie/i;

function clip(s) { return s.length > STR_MAX ? s.slice(0, STR_MAX) + '…' : s; }

/** JSON 직렬화 가능한 작은 값으로 줄인다: 깊이 ≤ 2, 배열 ≤ 12, 키 ≤ 12, 문자열 ≤ 80자. */
export function sanitize(v, depth = 0) {
  if (v === null || v === undefined) return null;
  const ty = typeof v;
  if (ty === 'number') return Number.isFinite(v) ? v : null;
  if (ty === 'boolean') return v;
  if (ty === 'string') return clip(v);
  if (ty !== 'object' || depth >= 2) return ty === 'object' ? '[obj]' : null;
  if (Array.isArray(v)) return v.slice(0, 12).map((x) => sanitize(x, depth + 1));
  const out = {};
  let n = 0;
  for (const k of Object.keys(v)) {
    if (SKIP_KEYS.test(k)) continue;
    if (n++ >= 12) break;
    out[clip(k).slice(0, 24)] = sanitize(v[k], depth + 1);
  }
  return out;
}

/** 런 요약만(세이브·주머니 내용 없음). */
export function runSummary(run) {
  if (!run) return null;
  return { screen: run.screen, act: run.act, floor: run.stats ? run.stats.floors : null, hp: run.hp, gold: run.gold, pouch: run.pouch && run.pouch.cards ? run.pouch.cards.length : null, node: run.nodeId || null };
}

/** UA → "Chrome 120 / Android" 정도의 요약. */
export function summarizeUa(ua) {
  const s = String(ua || '');
  const os = /Android/.test(s) ? 'Android' : /iPhone|iPad|iPod/.test(s) ? 'iOS' : /Windows/.test(s) ? 'Windows' : /Mac OS X/.test(s) ? 'macOS' : /Linux/.test(s) ? 'Linux' : '?';
  const m = /(Edg|OPR|Firefox|CriOS|FxiOS|Chrome|Version)\/(\d+)/.exec(s);
  const name = !m ? '?' : m[1] === 'Edg' ? 'Edge' : m[1] === 'OPR' ? 'Opera' : m[1] === 'CriOS' ? 'Chrome' : m[1] === 'FxiOS' ? 'Firefox' : m[1] === 'Version' ? 'Safari' : m[1];
  return `${name} ${m ? m[2] : ''} / ${os}`.replace('  ', ' ');
}

export function randomSessionId(rand = Math.random) {
  let s = '';
  while (s.length < 16) s += Math.floor(rand() * 16).toString(16);
  return s;
}

/**
 * @param {object} o
 * @param {() => number} [o.now]
 * @param {(body: string, opts: {beacon: boolean}) => void} [o.send] 전송 함수(실패는 삼킨다)
 * @param {() => boolean} [o.enabled] 꺼져 있으면 기록도 전송도 하지 않는다
 * @param {object} [o.meta] 세션 메타(ua·vp·build)
 */
export function createDiag({ now = Date.now, send = null, enabled = () => true, meta = {}, sid = randomSessionId(), setTimer = (f, ms) => setTimeout(f, ms), clearTimer = (id) => clearTimeout(id), cap = CAP } = {}) {
  const t0 = now();
  let buf = [];
  let seq = 0;
  let sentSeq = 0;
  let timer = null;
  let lastSend = -1e9;
  let m = { ...meta };

  function pending() { return buf.filter((e) => e.n > sentSeq); }

  /** 보낼 본문(JSON 문자열) 만들기: ≤ 100개, ≤ 16KB. 없으면 null. 보낸 것으로 표시한다. */
  function take() {
    const items = pending();
    if (!items.length) return null;
    let chunk = items.slice(0, MAX_ITEMS);
    let body = JSON.stringify({ sid, meta: m, items: chunk });
    while (body.length > MAX_BYTES && chunk.length > 1) {
      chunk = chunk.slice(0, Math.max(1, Math.floor(chunk.length / 2)));
      body = JSON.stringify({ sid, meta: m, items: chunk });
    }
    if (body.length > MAX_BYTES) { sentSeq = chunk[chunk.length - 1].n; return null; }
    sentSeq = chunk[chunk.length - 1].n;
    return body;
  }

  function flush({ beacon = false } = {}) {
    if (timer !== null) { clearTimer(timer); timer = null; }
    if (!send || !enabled()) return 0;
    let sent = 0;
    // 페이지가 숨겨질 때는 가능한 만큼 연달아 보낸다(최대 3덩이).
    for (let i = 0; i < (beacon ? 3 : 1); i++) {
      const body = take();
      if (!body) break;
      lastSend = now();
      sent++;
      try { send(body, { beacon }); } catch { /* 진단 전송 실패는 무시 */ }
    }
    if (!beacon && pending().length) schedule(DEBOUNCE_MS);
    return sent;
  }

  function schedule(ms) {
    if (!send) return;
    if (timer !== null) return;
    timer = setTimer(() => { timer = null; flush(); }, ms);
  }

  function log(tag, data, { urgent = false } = {}) {
    if (!enabled()) return;
    const e = { n: ++seq, t: Math.max(0, Math.round(now() - t0)), tag: clip(String(tag)).slice(0, 40), d: data === undefined ? null : sanitize(data) };
    buf.push(e);
    if (buf.length > cap) buf.splice(0, buf.length - cap);
    if (urgent) {
      // 중요 전송은 최소 간격을 둔다. 대기 중인 디바운스 타이머는 앞당긴다.
      const wait = Math.max(0, lastSend + MIN_GAP_MS - now());
      if (timer !== null) { clearTimer(timer); timer = null; }
      timer = setTimer(() => { timer = null; flush(); }, wait);
    } else schedule(DEBOUNCE_MS);
  }

  return {
    sid,
    log,
    /** 에러·거부·서비스 완료처럼 바로 보내고 싶은 항목. */
    urgent: (tag, data) => log(tag, data, { urgent: true }),
    flush,
    setMeta(patch) { m = { ...m, ...patch }; },
    entries: () => buf.slice(),
    pendingCount: () => pending().length,
  };
}

/** 컨텍스트에 진단기가 없어도(테스트) 안전하게 쓰는 헬퍼. */
export function dlog(ctx, tag, data, urgent = false) {
  const d = ctx && ctx.diag;
  if (!d) return;
  try { (urgent ? d.urgent : d.log)(tag, data); } catch { /* 진단은 게임을 막지 않는다 */ }
}

function argsText(args) {
  return args.map((a) => {
    if (a && typeof a === 'object' && (a.message || a.stack)) return `${a.name || 'Error'}: ${a.message || ''} @${String(a.stack || '').split('\n')[1] || ''}`.trim();
    if (typeof a === 'string') return a;
    try { return JSON.stringify(a); } catch { return String(a); }
  }).join(' ').slice(0, 200);
}

/** window.onerror · unhandledrejection · console.error 가로채기(원래 동작 유지) + 페이지 숨김 시 beacon 전송. */
export function installGlobalHooks(diag, { win, doc, con = (typeof console !== 'undefined' ? console : null) } = {}) {
  const prevOnError = win.onerror;
  win.onerror = function onerror(msg, src, line, col) {
    diag.urgent('error', { msg: String(msg).slice(0, 160), src: String(src || '').split('/').pop(), line, col });
    return typeof prevOnError === 'function' ? prevOnError.apply(this, arguments) : false;
  };
  win.addEventListener('unhandledrejection', (ev) => {
    diag.urgent('unhandledrejection', { msg: argsText([ev && ev.reason]) });
  });
  if (con && typeof con.error === 'function') {
    const orig = con.error;
    let busy = false;
    con.error = function error(...args) {
      if (!busy) { busy = true; try { diag.urgent('console.error', { msg: argsText(args) }); } finally { busy = false; } }
      return orig.apply(this, args);
    };
  }
  const hide = () => diag.flush({ beacon: true });
  win.addEventListener('pagehide', hide);
  if (doc) doc.addEventListener('visibilitychange', () => {
    diag.log('visibility', { state: doc.visibilityState });
    if (doc.visibilityState === 'hidden') hide();
  });
  win.addEventListener('resize', () => diag.log('resize', { w: win.innerWidth, h: win.innerHeight }));
}
