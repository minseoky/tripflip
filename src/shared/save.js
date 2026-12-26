// 세이브 블롭 — 계약 §13, GDD §10.1. 서버·클라이언트 공용, 모든 함수 순수.
import { SAVE_VERSION, MAX_SAVE_BYTES, ID_RE, FLAG_RE, DEFAULT_CONSTANTS } from './constants.js';
import { validateChip } from './chip.js';

const TOP_KEYS = ['version', 'updatedAt', 'profile', 'flags', 'unlocks', 'codex', 'records', 'run', 'settings', 'archive'];
const ARCHIVE_KEYS = ['v', 'capBonus', 'chips', 'challenges', 'titles', 'title'];
const BOSS_KEY_RE = /^BOSS_[a-z0-9_]+$/;
const TIER_KEY_RE = /^[0-3]$/;
const TITLE_RE = /^TITLE_[a-z0-9_]+$/;
const CHIP_SLOTS = DEFAULT_CONSTANTS.CHIP.ARCHIVE_SLOTS;
const RECORD_KEY_RE = /^(ch[1-5]|final)$/;
const PACK_RE = /^[A-Z]+$/;

function deepFreeze(o) {
  for (const v of Object.values(o)) if (v && typeof v === 'object') deepFreeze(v);
  return Object.freeze(o);
}

export const DEFAULT_UNLOCKS = deepFreeze({
  packs: ['CORE'],
  decks: ['DECK_tinfoil', 'DECK_flat'],
  avatars: ['AV_default'],
});

const clone = (v) => structuredClone(v);

function err(code, msg) {
  const e = new Error(msg);
  e.code = code;
  return e;
}

function defaultSettings() {
  return { bgm: 0.6, sfx: 0.8, fastAnim: false, fullscreen: false, scale: 'auto' };
}

export function defaultArchive() {
  return { v: 1, capBonus: 0, chips: [], challenges: {}, titles: [], title: null };
}

function emptyCodex() {
  return { cards: [], enemies: [], relics: [], gags: [] };
}

export function createSave({ nick = '', now = 0, ageConfirmed = false, unlocks = DEFAULT_UNLOCKS } = {}) {
  return {
    version: SAVE_VERSION,
    updatedAt: now,
    profile: { nick, avatar: 'AV_default', createdAt: now, ageConfirmed },
    flags: [],
    unlocks: clone(unlocks),
    codex: emptyCodex(),
    records: {},
    run: null,
    settings: defaultSettings(),
    archive: defaultArchive(),
  };
}

export function saveSize(blob) {
  return new TextEncoder().encode(JSON.stringify(blob)).length;
}

// ---------------------------------------------------------------- 검증

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isUint = (v) => Number.isInteger(v) && v >= 0;

// 문자열 배열 검증: 최대 길이, 각 원소 정규식, 선택적 중복 금지.
function checkList(errors, list, path, { max, re, unique = false }) {
  if (!Array.isArray(list)) {
    errors.push({ path, code: 'BAD_TYPE' });
    return;
  }
  if (list.length > max) errors.push({ path, code: 'TOO_MANY' });
  const seen = new Set();
  list.forEach((v, i) => {
    const p = path + '[' + i + ']';
    if (typeof v !== 'string' || !re.test(v)) {
      errors.push({ path: p, code: 'BAD_VALUE' });
    } else if (unique && seen.has(v)) {
      errors.push({ path: p, code: 'BAD_VALUE' });
    }
    seen.add(v);
  });
}

function checkProfile(errors, p) {
  if (!isObj(p)) return errors.push({ path: 'profile', code: 'BAD_TYPE' });
  if (typeof p.nick !== 'string' || [...p.nick].length > 24) errors.push({ path: 'profile.nick', code: 'BAD_VALUE' });
  if (typeof p.avatar !== 'string' || !ID_RE.test(p.avatar)) errors.push({ path: 'profile.avatar', code: 'BAD_VALUE' });
  if (!isUint(p.createdAt)) errors.push({ path: 'profile.createdAt', code: 'BAD_TYPE' });
  if (typeof p.ageConfirmed !== 'boolean') errors.push({ path: 'profile.ageConfirmed', code: 'BAD_TYPE' });
}

function checkUnlocks(errors, u) {
  if (!isObj(u)) return errors.push({ path: 'unlocks', code: 'BAD_TYPE' });
  checkList(errors, u.packs, 'unlocks.packs', { max: 64, re: PACK_RE });
  checkList(errors, u.decks, 'unlocks.decks', { max: 64, re: ID_RE });
  checkList(errors, u.avatars, 'unlocks.avatars', { max: 64, re: ID_RE });
}

function checkCodex(errors, c) {
  if (!isObj(c)) return errors.push({ path: 'codex', code: 'BAD_TYPE' });
  for (const k of ['cards', 'enemies', 'relics']) checkList(errors, c[k], 'codex.' + k, { max: 512, re: ID_RE });
  checkList(errors, c.gags, 'codex.gags', { max: 256, re: FLAG_RE });
}

function checkRecords(errors, r) {
  if (!isObj(r)) return errors.push({ path: 'records', code: 'BAD_TYPE' });
  for (const [key, rec] of Object.entries(r)) {
    const p = 'records.' + key;
    if (!RECORD_KEY_RE.test(key)) {
      errors.push({ path: p, code: 'UNKNOWN_KEY' });
    } else if (!isObj(rec)) {
      errors.push({ path: p, code: 'BAD_TYPE' });
    } else {
      if (!isUint(rec.clears)) errors.push({ path: p + '.clears', code: 'BAD_TYPE' });
      if (rec.bestTimeSec !== null && !isUint(rec.bestTimeSec)) errors.push({ path: p + '.bestTimeSec', code: 'BAD_TYPE' });
      if (!isUint(rec.bestScore)) errors.push({ path: p + '.bestScore', code: 'BAD_TYPE' });
    }
  }
}

function checkSettings(errors, s) {
  if (!isObj(s)) return errors.push({ path: 'settings', code: 'BAD_TYPE' });
  for (const k of ['bgm', 'sfx']) {
    if (typeof s[k] !== 'number' || !(s[k] >= 0 && s[k] <= 1)) errors.push({ path: 'settings.' + k, code: 'BAD_RANGE' });
  }
  for (const k of ['fastAnim', 'fullscreen']) {
    if (typeof s[k] !== 'boolean') errors.push({ path: 'settings.' + k, code: 'BAD_TYPE' });
  }
  if (s.scale !== undefined && s.scale !== 'auto' && s.scale !== 2 && s.scale !== 3) {
    errors.push({ path: 'settings.scale', code: 'BAD_VALUE' });
  }
}

function checkInt(errors, v, path, min, max) {
  if (!Number.isInteger(v)) errors.push({ path, code: 'BAD_TYPE' });
  else if (v < min || v > max) errors.push({ path, code: 'BAD_RANGE' });
}

const REC_KEYS = ['attempts', 'wins', 'bestTurns', 'bestHp', 'bestScore', 'firstWinAt'];

function checkChallengeRecord(errors, r, p) {
  if (!isObj(r)) return errors.push({ path: p, code: 'BAD_TYPE' });
  for (const k of REC_KEYS) if (!(k in r)) errors.push({ path: `${p}.${k}`, code: 'MISSING_KEY' });
  for (const k of Object.keys(r)) if (!REC_KEYS.includes(k)) errors.push({ path: `${p}.${k}`, code: 'UNKNOWN_KEY' });
  const INF = Number.MAX_SAFE_INTEGER;
  const before = errors.length;
  if ('attempts' in r) checkInt(errors, r.attempts, `${p}.attempts`, 0, INF);
  if ('wins' in r) {
    checkInt(errors, r.wins, `${p}.wins`, 0, INF);
    if (Number.isInteger(r.wins) && Number.isInteger(r.attempts) && r.wins > r.attempts) {
      errors.push({ path: `${p}.wins`, code: 'BAD_RANGE' });
    }
  }
  for (const [k, min] of [['bestTurns', 1], ['bestHp', 0], ['firstWinAt', 0]]) {
    if (k in r && r[k] !== null) checkInt(errors, r[k], `${p}.${k}`, min, INF);
  }
  if ('bestScore' in r) checkInt(errors, r.bestScore, `${p}.bestScore`, 0, INF);
  if (errors.length === before) {
    const won = r.wins > 0;
    for (const k of ['bestTurns', 'bestHp', 'firstWinAt']) {
      if (won !== (r[k] !== null)) errors.push({ path: `${p}.${k}`, code: 'BAD_VALUE' });
    }
  }
  return undefined;
}

function checkArchive(errors, a) {
  if (!isObj(a)) return errors.push({ path: 'archive', code: 'BAD_TYPE' });
  for (const k of ARCHIVE_KEYS) if (!(k in a)) errors.push({ path: 'archive.' + k, code: 'MISSING_KEY' });
  for (const k of Object.keys(a)) if (!ARCHIVE_KEYS.includes(k)) errors.push({ path: 'archive.' + k, code: 'UNKNOWN_KEY' });
  if ('v' in a && a.v !== 1) errors.push({ path: 'archive.v', code: 'BAD_VALUE' });
  if ('capBonus' in a) checkInt(errors, a.capBonus, 'archive.capBonus', 0, 64);
  if ('chips' in a) {
    if (!Array.isArray(a.chips)) errors.push({ path: 'archive.chips', code: 'BAD_TYPE' });
    else {
      if (a.chips.length > CHIP_SLOTS) errors.push({ path: 'archive.chips', code: 'TOO_MANY' });
      const seen = new Set();
      a.chips.forEach((chip, i) => {
        const p = `archive.chips[${i}]`;
        for (const e of validateChip(chip).errors) errors.push({ path: e.path ? `${p}.${e.path}` : p, code: e.code });
        if (isObj(chip) && typeof chip.id === 'string') {
          if (seen.has(chip.id)) errors.push({ path: `${p}.id`, code: 'BAD_VALUE' });
          seen.add(chip.id);
        }
      });
    }
  }
  if ('challenges' in a) {
    if (!isObj(a.challenges)) errors.push({ path: 'archive.challenges', code: 'BAD_TYPE' });
    else {
      for (const [boss, tiers] of Object.entries(a.challenges)) {
        const bp = 'archive.challenges.' + boss;
        if (!BOSS_KEY_RE.test(boss)) errors.push({ path: bp, code: 'UNKNOWN_KEY' });
        else if (!isObj(tiers)) errors.push({ path: bp, code: 'BAD_TYPE' });
        else {
          for (const [tier, rec] of Object.entries(tiers)) {
            const tp = `${bp}.${tier}`;
            if (!TIER_KEY_RE.test(tier)) errors.push({ path: tp, code: 'UNKNOWN_KEY' });
            else checkChallengeRecord(errors, rec, tp);
          }
        }
      }
    }
  }
  if ('titles' in a) checkList(errors, a.titles, 'archive.titles', { max: 16, re: TITLE_RE, unique: true });
  if ('title' in a && a.title !== null) {
    if (typeof a.title !== 'string' || !Array.isArray(a.titles) || !a.titles.includes(a.title)) errors.push({ path: 'archive.title', code: 'BAD_VALUE' });
  }
  return undefined;
}

export function validateSave(blob) {
  const errors = [];
  if (!isObj(blob)) return { ok: false, errors: [{ path: '', code: 'BAD_TYPE' }] };
  for (const k of TOP_KEYS) if (!(k in blob)) errors.push({ path: k, code: 'MISSING_KEY' });
  for (const k of Object.keys(blob)) if (!TOP_KEYS.includes(k)) errors.push({ path: k, code: 'UNKNOWN_KEY' });
  const has = (k) => k in blob;

  if (has('version') && blob.version !== SAVE_VERSION) errors.push({ path: 'version', code: 'BAD_VERSION' });
  if (has('updatedAt') && !isUint(blob.updatedAt)) errors.push({ path: 'updatedAt', code: 'BAD_TYPE' });
  if (has('profile')) checkProfile(errors, blob.profile);
  if (has('flags')) checkList(errors, blob.flags, 'flags', { max: 256, re: FLAG_RE, unique: true });
  if (has('unlocks')) checkUnlocks(errors, blob.unlocks);
  if (has('codex')) checkCodex(errors, blob.codex);
  if (has('records')) checkRecords(errors, blob.records);
  if (has('run') && blob.run !== null && !(isObj(blob.run) && typeof blob.run.v === 'number')) {
    errors.push({ path: 'run', code: 'BAD_TYPE' });
  }
  if (has('settings')) checkSettings(errors, blob.settings);
  if (has('archive')) checkArchive(errors, blob.archive);

  if (saveSize(blob) > MAX_SAVE_BYTES) errors.push({ path: '', code: 'TOO_LARGE' });
  return { ok: errors.length === 0, errors };
}

// ---------------------------------------------------------------- 마이그레이션

// 버전 n → n+1 단계 함수(이후 버전 대비 체인).
const MIGRATIONS = {
  1: (b) => ({ ...b, version: 2, archive: isObj(b.archive) ? { ...defaultArchive(), ...b.archive } : defaultArchive() }),
};

export function migrateSave(blob) {
  if (!isObj(blob)) throw err('BAD_SAVE', '세이브가 객체가 아니다');
  const v = blob.version;
  if (typeof v === 'number' && v > SAVE_VERSION) throw err('FUTURE_VERSION', '더 새로운 세이브 버전: ' + v);
  if (v === SAVE_VERSION) return clone(blob);
  let out;
  if (v === 1) {
    out = clone(blob);
  } else {
    // version 없음/0: 누락 키를 기본값으로 채워 v1 로.
    const base = createSave();
    delete base.archive;
    const src = clone(blob);
    out = { ...base, ...src, version: 1 };
    for (const k of ['profile', 'unlocks', 'codex', 'settings']) {
      if (isObj(src[k])) out[k] = { ...base[k], ...src[k] };
    }
  }
  while (out.version < SAVE_VERSION) out = MIGRATIONS[out.version](out);
  return out;
}

// ---------------------------------------------------------------- 병합·단조성

// 기준 순서 뒤에 나머지를 추가하는 합집합.
function union(base = [], other = []) {
  return [...new Set([...base, ...other])];
}

function mergeUnlocks(a, b) {
  return { packs: union(a.packs, b.packs), decks: union(a.decks, b.decks), avatars: union(a.avatars, b.avatars) };
}

function mergeCodex(a, b) {
  const out = {};
  for (const k of ['cards', 'enemies', 'relics', 'gags']) out[k] = union(a[k], b[k]);
  return out;
}

function mergeRecord(x, y) {
  if (!x) return clone(y);
  if (!y) return clone(x);
  const times = [x.bestTimeSec, y.bestTimeSec].filter((t) => t !== null && t !== undefined);
  return {
    clears: Math.max(x.clears, y.clears),
    bestTimeSec: times.length ? Math.min(...times) : null,
    bestScore: Math.max(x.bestScore, y.bestScore),
  };
}

function mergeRecords(base, other) {
  const out = {};
  for (const k of union(Object.keys(base), Object.keys(other))) out[k] = mergeRecord(base[k], other[k]);
  return out;
}

const nonNull = (...xs) => xs.filter((x) => x !== null && x !== undefined);
const minOrNull = (a, b) => { const xs = nonNull(a, b); return xs.length ? Math.min(...xs) : null; };
const maxOrNull = (a, b) => { const xs = nonNull(a, b); return xs.length ? Math.max(...xs) : null; };

function mergeChallengeRecord(x, y) {
  if (!x) return clone(y);
  if (!y) return clone(x);
  return {
    attempts: Math.max(x.attempts, y.attempts), wins: Math.max(x.wins, y.wins),
    bestTurns: minOrNull(x.bestTurns, y.bestTurns), bestHp: maxOrNull(x.bestHp, y.bestHp),
    bestScore: Math.max(x.bestScore, y.bestScore), firstWinAt: minOrNull(x.firstWinAt, y.firstWinAt),
  };
}

function mergeChips(base, other) {
  const byId = new Map(other.map((c) => [c.id, c]));
  const merged = base.map((c) => {
    const o = byId.get(c.id);
    return clone(o && o.updatedAt > c.updatedAt ? o : c);
  });
  const baseIds = new Set(base.map((c) => c.id));
  for (const c of other) if (!baseIds.has(c.id)) merged.push(clone(c));
  if (merged.length <= CHIP_SLOTS) return merged;
  const keep = new Set([...merged]
    .sort((p, q) => Number(q.locked) - Number(p.locked) || q.updatedAt - p.updatedAt || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0))
    .slice(0, CHIP_SLOTS).map((c) => c.id));
  return merged.filter((c) => keep.has(c.id));
}

function mergeArchive(a0, b0) {
  const a = a0 ?? defaultArchive();
  const b = b0 ?? defaultArchive();
  const challenges = {};
  for (const boss of union(Object.keys(a.challenges), Object.keys(b.challenges))) {
    const ta = a.challenges[boss] ?? {};
    const tb = b.challenges[boss] ?? {};
    challenges[boss] = {};
    for (const t of union(Object.keys(ta), Object.keys(tb))) challenges[boss][t] = mergeChallengeRecord(ta[t], tb[t]);
  }
  const titles = union(a.titles, b.titles);
  const title = a.title !== null ? a.title : (b.title !== null && titles.includes(b.title) ? b.title : null);
  return { v: 1, capBonus: Math.max(a.capBonus, b.capBonus), chips: mergeChips(a.chips, b.chips), challenges, titles, title };
}

// §19#46: 기준(updatedAt 큰 쪽, 동률이면 a)의 run·settings·profile 을 쓰고 나머지는 합집합.
export function mergeSaves(a, b) {
  const [base, other] = b.updatedAt > a.updatedAt ? [b, a] : [a, b];
  const created = [a.profile.createdAt, b.profile.createdAt].filter((t) => t !== 0);
  const out = clone(base);
  out.updatedAt = Math.max(a.updatedAt, b.updatedAt);
  out.profile.ageConfirmed = !!(a.profile.ageConfirmed || b.profile.ageConfirmed);
  out.profile.createdAt = created.length ? Math.min(...created) : 0;
  out.flags = union(base.flags, other.flags);
  out.unlocks = mergeUnlocks(base.unlocks, other.unlocks);
  out.codex = mergeCodex(base.codex, other.codex);
  out.records = mergeRecords(base.records, other.records);
  out.archive = mergeArchive(base.archive, other.archive);
  return out;
}

function missingFrom(prevList = [], nextList = []) {
  const have = new Set(nextList);
  return prevList.some((v) => !have.has(v));
}

// 서버 409 판정용: 플래그·해금·도감·기록이 줄어들지 않았는지.
export function checkMonotonic(prev, next) {
  const errors = [];
  if (!prev) return { ok: true, errors };
  if (missingFrom(prev.flags, next.flags)) errors.push({ path: 'flags', code: 'FLAG_REMOVED' });
  for (const k of ['packs', 'decks', 'avatars']) {
    if (missingFrom(prev.unlocks[k], next.unlocks[k])) errors.push({ path: 'unlocks.' + k, code: 'UNLOCK_REMOVED' });
  }
  for (const k of ['cards', 'enemies', 'relics', 'gags']) {
    if (missingFrom(prev.codex[k], next.codex[k])) errors.push({ path: 'codex.' + k, code: 'CODEX_REMOVED' });
  }
  for (const [key, p] of Object.entries(prev.records)) {
    const n = next.records[key];
    const path = 'records.' + key;
    if (!n) {
      errors.push({ path, code: 'RECORD_DECREASED' });
      continue;
    }
    if (n.clears < p.clears) errors.push({ path: path + '.clears', code: 'RECORD_DECREASED' });
    if (n.bestScore < p.bestScore) errors.push({ path: path + '.bestScore', code: 'RECORD_DECREASED' });
    if (p.bestTimeSec !== null && (n.bestTimeSec === null || n.bestTimeSec > p.bestTimeSec)) {
      errors.push({ path: path + '.bestTimeSec', code: 'RECORD_DECREASED' });
    }
  }
  checkArchiveMonotonic(errors, prev.archive ?? defaultArchive(), next.archive ?? defaultArchive());
  return { ok: errors.length === 0, errors };
}

function checkArchiveMonotonic(errors, p, n) {
  if (n.capBonus < p.capBonus) errors.push({ path: 'archive.capBonus', code: 'RECORD_DECREASED' });
  for (const [boss, tiers] of Object.entries(p.challenges)) {
    for (const [tier, pr] of Object.entries(tiers)) {
      const path = `archive.challenges.${boss}.${tier}`;
      const nr = n.challenges[boss]?.[tier];
      if (!nr) {
        errors.push({ path, code: 'RECORD_DECREASED' });
        continue;
      }
      for (const k of ['attempts', 'wins', 'bestScore']) if (nr[k] < pr[k]) errors.push({ path: `${path}.${k}`, code: 'RECORD_DECREASED' });
      if (pr.bestTurns !== null && (nr.bestTurns === null || nr.bestTurns > pr.bestTurns)) errors.push({ path: `${path}.bestTurns`, code: 'RECORD_DECREASED' });
      if (pr.bestHp !== null && (nr.bestHp === null || nr.bestHp < pr.bestHp)) errors.push({ path: `${path}.bestHp`, code: 'RECORD_DECREASED' });
      if (pr.firstWinAt !== null && nr.firstWinAt === null) errors.push({ path: `${path}.firstWinAt`, code: 'RECORD_DECREASED' });
    }
  }
  if (missingFrom(p.titles, n.titles)) errors.push({ path: 'archive.titles', code: 'UNLOCK_REMOVED' });
}

// ---------------------------------------------------------------- 갱신 헬퍼

export function recordRun(save, summary, { now }) {
  const out = clone(save);
  if (summary.outcome === 'victory') {
    const key = summary.chapter === 6 ? 'final' : 'ch' + summary.chapter;
    const win = { clears: 1, bestTimeSec: summary.timeSec, bestScore: summary.score.total };
    out.records[key] = mergeRecord(out.records[key], win);
    if (save.records[key]) out.records[key].clears = save.records[key].clears + 1;
  }
  out.run = null;
  out.updatedAt = now;
  return out;
}

export function addCodex(save, add = {}) {
  const out = clone(save);
  for (const k of ['cards', 'enemies', 'relics', 'gags']) out.codex[k] = union(out.codex[k], add[k] || []);
  return out;
}

export function withRun(save, run, now) {
  const out = clone(save);
  out.run = clone(run);
  out.updatedAt = now;
  return out;
}

export function touch(save, now) {
  const out = clone(save);
  out.updatedAt = now;
  return out;
}

// ---------------------------------------------------------------- 기록 보관함 헬퍼 (BOSS_CHALLENGE §2.9.2)

const nameOk = (n) => {
  if (typeof n !== 'string') return false;
  const len = [...n].length;
  return len >= 1 && len <= DEFAULT_CONSTANTS.CHIP.NAME_MAX && !/[\u0000-\u001f\u007f-\u009f]/.test(n);
};

export function getChip(save, id) {
  return save.archive.chips.find((c) => c.id === id) ?? null;
}

export function oldestUnlockedChip(save) {
  let best = null;
  for (const c of save.archive.chips) if (!c.locked && (best === null || c.createdAt < best.createdAt)) best = c;
  return best;
}

export function addChip(save, chip, { now, replaceId = null } = {}) {
  const out = clone(save);
  const chips = out.archive.chips;
  const copy = clone(chip);
  copy.updatedAt = Math.max(now, copy.createdAt);
  const same = chips.findIndex((c) => c.id === chip.id);
  if (same >= 0) {
    chips[same] = copy;
  } else if (replaceId !== null) {
    const idx = chips.findIndex((c) => c.id === replaceId);
    if (idx < 0) throw err('UNKNOWN_ID', '없는 칩: ' + replaceId);
    if (chips[idx].locked) throw err('CHIP_LOCKED', '잠긴 칩은 교체할 수 없다');
    chips[idx] = copy;
  } else if (chips.length >= CHIP_SLOTS) {
    throw err('ARCHIVE_FULL', '보관함이 가득 찼다');
  } else {
    chips.push(copy);
  }
  out.updatedAt = now;
  return out;
}

export function removeChip(save, id, { now }) {
  const out = clone(save);
  const idx = out.archive.chips.findIndex((c) => c.id === id);
  if (idx < 0) throw err('UNKNOWN_ID', '없는 칩: ' + id);
  if (out.archive.chips[idx].locked) throw err('CHIP_LOCKED', '잠긴 칩은 삭제할 수 없다');
  out.archive.chips.splice(idx, 1);
  out.updatedAt = now;
  return out;
}

export function updateChip(save, id, patch, { now }) {
  const out = clone(save);
  const chip = out.archive.chips.find((c) => c.id === id);
  if (!chip) throw err('UNKNOWN_ID', '없는 칩: ' + id);
  if (patch.name !== undefined) {
    if (!nameOk(patch.name)) throw err('BAD_ARG', '칩 이름은 1~16자');
    chip.name = patch.name;
  }
  if (patch.locked !== undefined) {
    if (typeof patch.locked !== 'boolean') throw err('BAD_ARG', 'locked 는 boolean');
    chip.locked = patch.locked;
  }
  chip.updatedAt = Math.max(now, chip.createdAt);
  out.updatedAt = now;
  return out;
}

export function getChallengeRecord(save, bossId, tier) {
  const r = save.archive.challenges[bossId]?.[String(tier)];
  return r ? clone(r) : { attempts: 0, wins: 0, bestTurns: null, bestHp: null, bestScore: 0, firstWinAt: null };
}
