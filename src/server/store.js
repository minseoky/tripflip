// JSON 저장소(계약 §17). 계정·세션은 tripflip.json, 세이브는 saves/<uid>.json.
// 쓰기: 임시파일 → fsync → 이전본(.prev) → rename. 쓰기 큐로 직렬화·합치기.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const fsp = fs.promises;
const MAIN = 'tripflip.json';
const UID_RE = /^[0-9a-f]{16}$/;
let seq = 0;

function err(code, message) {
  const e = new Error(message || code);
  e.code = code;
  return e;
}

const emptyState = () => ({ v: 1, users: {}, sessions: {} });

const isPlainObject = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

function validShape(s) {
  return isPlainObject(s) && isPlainObject(s.users) && isPlainObject(s.sessions);
}

// 반환: {value, raw} 정상 / null 손상 / undefined 없음
function tryRead(file, valid) {
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (e) {
    return e.code === 'ENOENT' ? undefined : null;
  }
  try {
    const value = JSON.parse(raw);
    if (valid(value)) return { value, raw };
  } catch (e) { /* 손상 */ }
  return null;
}

const tmpName = (file) => `${file}.${process.pid}.${seq++}.tmp`;

function writeSync(file, data) {
  const tmp = tmpName(file);
  const fd = fs.openSync(tmp, 'w', 0o600);
  try {
    fs.writeSync(fd, data);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, file);
}

async function writeAtomic(file, data) {
  const tmp = tmpName(file);
  const fh = await fsp.open(tmp, 'w', 0o600);
  try {
    await fh.writeFile(data);
    await fh.sync();
  } finally {
    await fh.close();
  }
  try {
    await fsp.rename(tmp, file);
  } catch (e) {
    await fsp.unlink(tmp).catch(() => {});
    throw e;
  }
  try {
    const dh = await fsp.open(path.dirname(file), 'r');
    try { await dh.sync(); } finally { await dh.close(); }
  } catch (e) { /* 디렉터리 fsync 는 최선 노력 */ }
}

function loadSecret(dir) {
  const f = path.join(dir, 'secret.key');
  try {
    const hex = fs.readFileSync(f, 'utf8').trim();
    if (!/^[0-9a-f]{64}$/.test(hex)) throw err('STORE_CORRUPT', 'secret.key 형식 오류');
    return Buffer.from(hex, 'hex');
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  const key = crypto.randomBytes(32);
  try {
    fs.writeFileSync(f, key.toString('hex') + '\n', { mode: 0o600, flag: 'wx' });
  } catch (e) {
    if (e.code === 'EEXIST') return loadSecret(dir);
    throw e;
  }
  return key;
}

function cleanTmp(dir) {
  for (const n of fs.readdirSync(dir)) {
    if (n.endsWith('.tmp') && /\.\d+\.\d+\.tmp$/.test(n)) {
      try { fs.unlinkSync(path.join(dir, n)); } catch (e) { /* 무시 */ }
    }
  }
}

// 주 파일이 깨지면 .prev, 둘 다 깨지면 throw(빈 상태로 시작하지 않는다).
export function openStore(dir, { now = Date.now } = {}) { // eslint-disable-line no-unused-vars
  fs.mkdirSync(dir, { recursive: true });
  const savesDir = path.join(dir, 'saves');
  fs.mkdirSync(savesDir, { recursive: true });
  cleanTmp(dir);
  cleanTmp(savesDir);

  const file = path.join(dir, MAIN);
  const prevFile = file + '.prev';
  const a = tryRead(file, validShape);
  const b = tryRead(prevFile, validShape);
  let state;
  let lastData = null;
  if (a) {
    state = a.value;
    lastData = a.raw;
  } else if (b) {
    state = b.value;
    lastData = b.raw;
    writeSync(file, b.raw); // 이전본으로 주 파일 복원
  } else if (a === undefined && b === undefined) {
    state = emptyState();
  } else {
    throw err('STORE_CORRUPT', `${MAIN} 와 .prev 가 모두 손상`);
  }
  if (!state.v) state.v = 1;
  for (const f of [file, prevFile]) {
    try { fs.chmodSync(f, 0o600); } catch (e) { /* 파일 없음 */ }
  }
  const secret = loadSecret(dir);

  let queue = Promise.resolve();
  let pending = null;
  let purgeNext = false;

  async function doWrite() {
    const purge = purgeNext;
    purgeNext = false;
    const data = JSON.stringify(state);
    if (purge) await writeAtomic(prevFile, data); // 삭제 흔적이 이전본에 남지 않도록
    else if (lastData !== null) await writeAtomic(prevFile, lastData);
    await writeAtomic(file, data);
    lastData = data;
  }

  // 동시에 여러 번 불려도 쓰기는 직렬화·합쳐진다.
  function commit({ purge } = {}) {
    if (purge) purgeNext = true;
    if (!pending) {
      pending = queue.then(() => {
        pending = null;
        return doWrite();
      });
      queue = pending.catch(() => {});
    }
    return pending;
  }

  const flush = () => queue;

  // ---------- 사용자별 세이브 ----------
  const saveQueues = new Map(); // uid -> Promise

  function savePaths(uid) {
    if (typeof uid !== 'string' || !UID_RE.test(uid)) throw err('BAD_ARG', 'uid 형식 오류');
    const f = path.join(savesDir, `${uid}.json`);
    return [f, f + '.prev'];
  }

  const isObj = (v) => isPlainObject(v);

  function readSave(uid) {
    const [f, p] = savePaths(uid);
    const x = tryRead(f, isObj);
    if (x) return x.value;
    const y = tryRead(p, isObj);
    if (y) return y.value;
    if (x === undefined && y === undefined) return null;
    throw err('SAVE_CORRUPT', '세이브 손상');
  }

  function enqueue(uid, task) {
    const run = (saveQueues.get(uid) || Promise.resolve()).then(task);
    const tail = run.catch(() => {});
    saveQueues.set(uid, tail);
    tail.then(() => { if (saveQueues.get(uid) === tail) saveQueues.delete(uid); });
    return run;
  }

  function writeSave(uid, save) {
    let paths;
    try { paths = savePaths(uid); } catch (e) { return Promise.reject(e); }
    const [f, p] = paths;
    const data = JSON.stringify(save);
    return enqueue(uid, async () => {
      // 현재 본이 멀쩡할 때만 .prev 로 백업(손상본이 좋은 이전본을 덮지 않게)
      const cur = tryRead(f, isObj);
      if (cur) await writeAtomic(p, cur.raw);
      await writeAtomic(f, data);
    });
  }

  function deleteSave(uid) {
    let paths;
    try { paths = savePaths(uid); } catch (e) { return Promise.reject(e); }
    return enqueue(uid, async () => {
      for (const f of paths) await fsp.rm(f, { force: true });
    });
  }

  return { state, secret, commit, flush, readSave, writeSave, deleteSave };
}
