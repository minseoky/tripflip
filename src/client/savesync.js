// 계약 §18.6 — 로컬 우선 세이브 동기화(디바운스·오프라인 재시도·409 병합·401 게스트 전환).
import { createSave, migrateSave, validateSave, mergeSaves, repairSave } from '../shared/save.js';

const DEBOUNCE_MS = 2000;
const RETRY_MS = 30000;
const MAX_CONFLICT_RETRIES = 3;

function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => Object.hasOwn(b, k) && deepEqual(a[k], b[k]));
}

/**
 * localStorage 가 없거나(사생활 보호 모드) 꽉 차서 setItem 이 던져도 게임이 멈추지 않게 메모리로 폴백하는 저장소 래퍼.
 * onFail(kind) 는 처음 실패했을 때 한 번 호출된다.
 */
export function safeStorage(raw, onFail = () => {}) {
  const mem = new Map();
  let failed = false;
  const fail = (kind) => { if (!failed) { failed = true; onFail(kind); } };
  return {
    getItem(k) {
      if (mem.has(k)) return mem.get(k);
      try { return raw ? raw.getItem(k) : null; } catch { fail('read'); return null; }
    },
    setItem(k, v) {
      try {
        if (!raw) throw new Error('no storage');
        raw.setItem(k, v);
        mem.delete(k);
      } catch { mem.set(k, String(v)); fail('write'); }
    },
    removeItem(k) {
      mem.delete(k);
      try { if (raw) raw.removeItem(k); } catch { /* 무시 */ }
    },
    get failed() { return failed; },
  };
}

export function createSaveSync({ api, storage, now, timers = { setTimeout, clearTimeout }, key = 'tripflip.save', onEvent = () => {} }) {
  let guest = false;
  let status = 'synced';
  let timer = null;
  let dirty = false;
  let seq = 0; // set() 호출 횟수 — 전송 중 새 set 이 들어왔는지 판별

  const clearTimer = () => {
    if (timer !== null) timers.clearTimeout(timer);
    timer = null;
  };
  const schedule = (ms) => {
    clearTimer();
    timer = timers.setTimeout(() => {
      timer = null;
      send();
    }, ms);
  };

  let loadNote = null; // 마지막 load() 에서 일어난 일: 'repaired'(일부 복구) | 'corrupt'(새로 시작) | null

  function backup(raw) {
    try { storage.setItem(`${key}.bak`, raw); } catch { /* 저장 공간 부족 등: 백업은 최선 */ }
  }

  /** 로컬 세이브 읽기. 정상 → 그대로, 일부 손상 → 살릴 수 있는 만큼 복구(원본은 .bak 에 보관), 못 읽으면 null. */
  function readLocal(report = false) {
    let raw = null;
    try { raw = storage.getItem(key); } catch { return null; }
    if (raw === null || raw === undefined) return null;
    try {
      const save = migrateSave(JSON.parse(raw));
      if (validateSave(save).ok) return save;
    } catch { /* 아래에서 복구 시도 */ }
    let parsed = null;
    try { parsed = JSON.parse(raw); } catch { parsed = null; }
    const fixed = parsed ? repairSave(parsed, now()) : null;
    backup(raw);
    if (report) loadNote = fixed ? 'repaired' : 'corrupt';
    if (fixed) {
      try { storage.setItem(key, JSON.stringify(fixed.save)); } catch { /* 다음 저장 때 다시 */ }
      return fixed.save;
    }
    return null; // 깨진 JSON·미래 버전 → 새 세이브로 대체(원본은 .bak)
  }

  const writeLocal = (save) => storage.setItem(key, JSON.stringify(save));

  function load() {
    loadNote = null;
    return readLocal(true) ?? createSave({ now: now() });
  }

  // 현재 storage 의 블롭을 서버로 보낸다. 409 는 병합 후 즉시 재전송(연속 최대 3회).
  async function send(conflicts = 0) {
    if (guest) return;
    const local = readLocal();
    if (!local) return;
    const sentSeq = seq;
    const res = await api.putSave(local);
    if (res.ok) {
      if (sentSeq === seq) dirty = false;
      status = dirty ? 'pending' : 'synced';
    } else if (res.status === 401) {
      guest = true;
      status = 'guest';
      onEvent('expired'); // 로그인 만료: 이후는 이 기기에만 저장
    } else if (res.status === 409 && res.data && res.data.save) {
      if (conflicts >= MAX_CONFLICT_RETRIES) {
        status = 'pending';
        return;
      }
      const merged = mergeSaves(local, res.data.save);
      merged.updatedAt = Math.max(local.updatedAt, res.data.save.updatedAt) + 1;
      writeLocal(merged);
      await send(conflicts + 1);
    } else {
      if (status !== 'offline') onEvent('offline');
      status = 'offline';
      // 네트워크·5xx 만 재시도. 그 밖의 4xx 는 같은 블롭을 다시 보내도 소용없다
      if (res.status === 0 || res.status >= 500) schedule(RETRY_MS);
    }
  }

  function set(save) {
    writeLocal({ ...structuredClone(save), updatedAt: now() });
    seq++;
    if (guest) {
      status = 'guest';
      return;
    }
    dirty = true;
    status = 'pending';
    schedule(DEBOUNCE_MS);
  }

  async function flush() {
    if (guest || !dirty) return;
    clearTimer();
    await send();
  }

  async function onLogin() {
    guest = false;
    const res = await api.getSave();
    if (!res.ok || !res.data || !res.data.save) {
      if (res.status === 401) {
        guest = true;
        status = 'guest';
      }
      return;
    }
    const server = res.data.save;
    const hadLocal = readLocal() !== null;
    const local = load();
    // 빈 로컬이 만든 기본 세이브(updatedAt = 지금)가 병합 기준이 돼 서버의 진행 중 런을 지우지 않게 한다(SV2): 로컬이 없으면 서버본을 그대로 받고,
    // 아무 진행 없는 기본 세이브(런 없음 · 끝낸 런 0)면 서버 런을 이어받는다. 로컬에서 런을 끝낸 기록이 있으면 옛 서버 런을 되살리지 않는다.
    const merged = hadLocal ? mergeSaves(local, server) : structuredClone(server);
    if (hadLocal && !merged.run && server.run && !local.run && local.stats.runs === 0) merged.run = structuredClone(server.run);
    writeLocal(merged);
    if (deepEqual(merged, server)) {
      dirty = false;
      status = 'synced';
      return;
    }
    // 서버는 updatedAt 이 같거나 오래된 블롭을 409 로 거부한다 → 병합본이 서버본보다 확실히 새롭도록 올려서 보낸다(콘솔 409 방지)
    if (merged.updatedAt <= server.updatedAt) writeLocal({ ...merged, updatedAt: server.updatedAt + 1 });
    dirty = true;
    clearTimer();
    await send();
  }

  function setGuest(value) {
    guest = !!value;
    if (guest) {
      clearTimer();
      status = 'guest';
    } else if (status === 'guest') {
      status = dirty ? 'pending' : 'synced';
    }
  }

  return { load, set, flush, onLogin, status: () => status, setGuest, loadNote: () => loadNote };
}
