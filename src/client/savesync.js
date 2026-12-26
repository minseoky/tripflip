// 계약 §18.6 — 로컬 우선 세이브 동기화(디바운스·오프라인 재시도·409 병합·401 게스트 전환).
import { createSave, migrateSave, validateSave, mergeSaves } from '../shared/save.js';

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

export function createSaveSync({ api, storage, now, timers = { setTimeout, clearTimeout }, key = 'tripflip.save' }) {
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

  function readLocal() {
    try {
      const raw = storage.getItem(key);
      if (raw === null || raw === undefined) return null;
      const save = migrateSave(JSON.parse(raw));
      return validateSave(save).ok ? save : null;
    } catch {
      return null; // 깨진 JSON·미래 버전 → 새 세이브로 대체
    }
  }

  const writeLocal = (save) => storage.setItem(key, JSON.stringify(save));

  function load() {
    return readLocal() ?? createSave({ now: now() });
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
    const merged = mergeSaves(load(), server);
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

  return { load, set, flush, onLogin, status: () => status, setGuest };
}
