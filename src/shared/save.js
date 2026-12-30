// 세이브 블롭 — 계약 §16, DATA_SCHEMA §11. 서버·클라이언트 공용 순수 모듈.
import { ID_RE, SAVE_STAT_KEYS, SAVE_VERSION, MAX_SAVE_BYTES } from './constants.js';

export const STAT_KEYS = Object.freeze([...SAVE_STAT_KEYS]);

export const DEFAULT_UNLOCKS = Object.freeze({
  species: Object.freeze(['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi']),
  coins: Object.freeze([]),
  relics: Object.freeze([]),
  avatars: Object.freeze(['AV_default']),
  titles: Object.freeze([]),
  doseMax: 0,
  daily: false,
});

const TOP_KEYS = ['version', 'updatedAt', 'profile', 'unlocks', 'codex', 'achievements', 'records', 'stats', 'story', 'daily', 'run', 'settings'];
const UNLOCK_LISTS = ['species', 'coins', 'relics', 'avatars', 'titles'];
const UNLOCK_LIMITS = { species: 16, coins: 256, relics: 256, avatars: 64, titles: 64 };
const CODEX_KEYS = ['coins', 'relics', 'items', 'enemies', 'species'];
const CODEX_MAX = 512;
// CX1: 이벤트 도감 — events = 방문한 이벤트 ID 집합, evPick = { 이벤트ID: 고른 선택지 번호 0~9 }(방문한 ID 만). 선택 키: 없어도 유효(옛 세이브 호환)
const EV_PICK_MAX = 9;
const validEvPick = (p, events) => isObj(p) && Object.entries(p).every(([id, n]) => ID_RE.test(id) && Number.isInteger(n) && n >= 0 && n <= EV_PICK_MAX && events.includes(id));
const ACH_MAX = 128;
const DAILY_MAX = 400;
// SAVE1: 스토리/도전 분리 메타(세이브 v2). clears.major = 스토리 모드 승리 수(진엔딩 게이트), clears.challenge = 도전 모드 승리 수(게이트에 안 셈).
//  stage = 스토리 진행 단계(정의는 ST4), lastWinKey = 마지막으로 센 런의 식별자(같은 런 이중 증가 방지, 선택 키).
export const STORY_GATE_CLEARS = 3;
const STORY_STAGE_MAX = 9;
const STORY_KEY_MAX = 96;
const REC_KEYS = ['runs', 'wins', 'bestScore', 'bestTimeSec', 'bestFloor'];
const SP_RE = /^SP_[a-z0-9_]+$/;
const DOSE_KEY_RE = /^(?:[0-9]|10)$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const DEFAULT_SETTINGS = Object.freeze({
  bgm: 0.6, sfx: 0.8, fastAnim: false, animSpeed: 1, reduceFx: false, fullscreen: false, scale: 'auto', colorAssist: false, showProb: true,
});
// 선택지가 정해진 설정의 허용값 — 설정 화면(scenes/settings.js)과 validateSave 가 같은 상수를 쓴다(FX49: 연출 속도 '즉시'=3 이 검증에 없어 저장 때마다 풀리던 버그).
export const ANIM_SPEEDS = Object.freeze([1, 1.5, 2, 3]);
export const SETTING_SCALES = Object.freeze(['auto', 2, 3, 4]);
export const SETTING_TIP_SIZES = Object.freeze(['normal', 'large']);
export const SETTING_FONT_MODES = Object.freeze(['pixel', 'clean']);
const SETTING_BOOLS = ['fastAnim', 'reduceFx', 'fullscreen', 'colorAssist', 'showProb'];
// 선택 키: 없어도 유효(옛 세이브 호환).
//  tutorialDone  = 튜토리얼 전투를 끝냈거나 건너뜀(없으면 false → 허브가 첫 접속 안내 모달을 띄운다)
//  tutorialHints = 상황 해설(처음 일어났을 때 한 번 뜨는 카드) 켜기(없으면 true; 설정 「상황 해설」 끄기 = false)
//  diagLog       = 오류 진단 로그 서버 전송(없으면 true; 설정 「오류 진단 로그 보내기」 끄기 = false)
//  rulesVersion  = 새 런의 규칙 버전 1|2(없으면 기본 규칙 = 2 — 설정 「새 규칙」 끄기 = 1; 진행 중인 런의 규칙은 런 스냅샷의 rulesVersion 이 정한다, API_CONTRACT_V2 §13.2)
//  tutorialV2Seen = 새 규칙(v2) 튜토리얼 안내를 이미 봄/답함(없으면 false → v1 튜토리얼을 본 사용자에게 첫 v2 전투 직전 한 번 묻는다)
//  tipSize       = 툴팁 글자 크기 'normal'(보통, 없으면 이것)|'large'(크게) — FX36
//  fontMode      = 본문·긴 설명·수치 글꼴 'pixel'(픽셀, 없으면 이것)|'clean'(또렷, 비픽셀 Pretendard) — UIQ5. 제목·버튼·배너는 항상 픽셀
//  tutorialSeen  = 상황 해설(개념 ID)·화면 해설을 본 기록 { bust:true, map:true, … }(값은 true 만, 키 ≤ 64개; 옛 화면 키 map·reward·shop·rest·event 를 그대로 재사용)
const OPTIONAL_SETTING_BOOLS = ['tutorialDone', 'tutorialHints', 'diagLog', 'tutorialV2Seen'];
const OPTIONAL_SETTING_KEYS = [...OPTIONAL_SETTING_BOOLS, 'tutorialSeen', 'rulesVersion', 'tipSize', 'fontMode'];
const SEEN_KEY_RE = /^[A-Za-z][A-Za-z0-9]{0,23}$/;
const SEEN_MAX = 64;
const validSeen = (v) => isObj(v) && Object.keys(v).length <= SEEN_MAX && Object.entries(v).every(([k, x]) => SEEN_KEY_RE.test(k) && x === true);

function err(code, msg) {
  const e = new Error(msg);
  e.code = code;
  return e;
}

const clone = (v) => JSON.parse(JSON.stringify(v));
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isUInt = (v) => Number.isInteger(v) && v >= 0;

function defaults(now, nick, ageConfirmed) {
  return {
    version: SAVE_VERSION,
    updatedAt: now,
    profile: { nick, avatar: 'AV_default', createdAt: now, ageConfirmed, title: null },
    unlocks: clone(DEFAULT_UNLOCKS),
    codex: { coins: [], relics: [], items: [], enemies: [], species: [] },
    achievements: {},
    records: {},
    stats: Object.fromEntries(STAT_KEYS.map((k) => [k, 0])),
    story: { stage: 0, clears: { major: 0, challenge: 0 } },
    daily: {},
    run: null,
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function createSave({ nick = '', now = 0, ageConfirmed = false } = {}) {
  return defaults(now, nick, ageConfirmed);
}

export function saveSize(blob) {
  return new TextEncoder().encode(JSON.stringify(blob)).length;
}

export function validateSave(blob) {
  const errors = [];
  const add = (path, code) => errors.push({ path, code });
  if (!isObj(blob)) return { ok: false, errors: [{ path: '', code: 'BAD_TYPE' }] };

  for (const k of TOP_KEYS) if (!(k in blob)) add(k, 'MISSING_KEY');
  for (const k of Object.keys(blob)) if (!TOP_KEYS.includes(k)) add(k, 'UNKNOWN_KEY');

  if (blob.version !== SAVE_VERSION) add('version', 'BAD_VERSION');
  if ('updatedAt' in blob && !isUInt(blob.updatedAt)) add('updatedAt', 'BAD_VALUE');

  const p = blob.profile;
  if ('profile' in blob) {
    if (!isObj(p)) add('profile', 'BAD_TYPE');
    else {
      if (typeof p.nick !== 'string' || [...p.nick].length > 24) add('profile.nick', 'BAD_VALUE');
      if (typeof p.avatar !== 'string' || !ID_RE.test(p.avatar)) add('profile.avatar', 'BAD_VALUE');
      if (!isUInt(p.createdAt)) add('profile.createdAt', 'BAD_VALUE');
      if (typeof p.ageConfirmed !== 'boolean') add('profile.ageConfirmed', 'BAD_VALUE');
      if (p.title !== null && (typeof p.title !== 'string' || !ID_RE.test(p.title))) add('profile.title', 'BAD_VALUE');
    }
  }

  const checkIdList = (list, path, max) => {
    if (!Array.isArray(list)) { add(path, 'BAD_TYPE'); return; }
    if (list.length > max) add(path, 'TOO_MANY');
    const seen = new Set();
    list.forEach((id, i) => {
      if (typeof id !== 'string' || !ID_RE.test(id) || seen.has(id)) add(`${path}[${i}]`, 'BAD_VALUE');
      seen.add(id);
    });
  };

  const u = blob.unlocks;
  if ('unlocks' in blob) {
    if (!isObj(u)) add('unlocks', 'BAD_TYPE');
    else {
      for (const k of UNLOCK_LISTS) checkIdList(u[k], `unlocks.${k}`, UNLOCK_LIMITS[k]);
      if (!Number.isInteger(u.doseMax) || u.doseMax < 0 || u.doseMax > 10) add('unlocks.doseMax', 'BAD_RANGE');
      if (typeof u.daily !== 'boolean') add('unlocks.daily', 'BAD_VALUE');
    }
  }

  if ('codex' in blob) {
    if (!isObj(blob.codex)) add('codex', 'BAD_TYPE');
    else {
      for (const k of CODEX_KEYS) checkIdList(blob.codex[k], `codex.${k}`, CODEX_MAX);
      if ('events' in blob.codex) checkIdList(blob.codex.events, 'codex.events', CODEX_MAX);
      if ('evPick' in blob.codex && !validEvPick(blob.codex.evPick, Array.isArray(blob.codex.events) ? blob.codex.events : [])) add('codex.evPick', 'BAD_VALUE');
    }
  }

  if ('achievements' in blob) {
    const a = blob.achievements;
    if (!isObj(a)) add('achievements', 'BAD_TYPE');
    else {
      const keys = Object.keys(a);
      if (keys.length > ACH_MAX) add('achievements', 'TOO_MANY');
      for (const k of keys) {
        if (!ID_RE.test(k) || !isUInt(a[k])) add(`achievements.${k}`, 'BAD_VALUE');
      }
    }
  }

  if ('records' in blob) {
    const r = blob.records;
    if (!isObj(r)) add('records', 'BAD_TYPE');
    else {
      for (const sp of Object.keys(r)) {
        if (!SP_RE.test(sp) || !isObj(r[sp])) { add(`records.${sp}`, 'BAD_VALUE'); continue; }
        for (const d of Object.keys(r[sp])) {
          const path = `records.${sp}.${d}`;
          const rec = r[sp][d];
          if (!DOSE_KEY_RE.test(d) || !isObj(rec)) { add(path, 'BAD_VALUE'); continue; }
          for (const k of REC_KEYS) {
            const ok = k === 'bestTimeSec' ? rec[k] === null || isUInt(rec[k]) : isUInt(rec[k]);
            if (!ok) add(`${path}.${k}`, 'BAD_VALUE');
          }
          if (isUInt(rec.wins) && isUInt(rec.runs) && rec.wins > rec.runs) add(`${path}.wins`, 'BAD_VALUE');
        }
      }
    }
  }

  if ('stats' in blob) {
    const s = blob.stats;
    if (!isObj(s)) add('stats', 'BAD_TYPE');
    else {
      for (const k of STAT_KEYS) {
        if (!(k in s)) add(`stats.${k}`, 'MISSING_KEY');
        else if (!isUInt(s[k])) add(`stats.${k}`, 'BAD_VALUE');
      }
      for (const k of Object.keys(s)) if (!STAT_KEYS.includes(k)) add(`stats.${k}`, 'UNKNOWN_KEY');
    }
  }

  if ('story' in blob) {
    const st = blob.story;
    if (!isObj(st)) add('story', 'BAD_TYPE');
    else {
      for (const k of Object.keys(st)) if (!['stage', 'clears', 'lastWinKey'].includes(k)) add(`story.${k}`, 'UNKNOWN_KEY');
      if (!isUInt(st.stage) || st.stage > STORY_STAGE_MAX) add('story.stage', 'BAD_VALUE');
      if ('lastWinKey' in st && (typeof st.lastWinKey !== 'string' || st.lastWinKey.length > STORY_KEY_MAX)) add('story.lastWinKey', 'BAD_VALUE');
      if (!isObj(st.clears)) add('story.clears', 'BAD_TYPE');
      else {
        for (const k of ['major', 'challenge']) if (!isUInt(st.clears[k])) add(`story.clears.${k}`, 'BAD_VALUE');
        for (const k of Object.keys(st.clears)) if (k !== 'major' && k !== 'challenge') add(`story.clears.${k}`, 'UNKNOWN_KEY');
      }
    }
  }

  if ('daily' in blob) {
    const d = blob.daily;
    if (!isObj(d)) add('daily', 'BAD_TYPE');
    else {
      const keys = Object.keys(d);
      if (keys.length > DAILY_MAX) add('daily', 'TOO_MANY');
      for (const k of keys) {
        const v = d[k];
        const ok = DATE_RE.test(k) && isObj(v) && isUInt(v.score) && (v.outcome === 'victory' || v.outcome === 'defeat') && isUInt(v.floor);
        if (!ok) add(`daily.${k}`, 'BAD_VALUE');
      }
    }
  }

  if ('run' in blob && blob.run !== null) {
    const r = blob.run;
    if (!isObj(r) || typeof r.v !== 'number' || typeof r.seed !== 'string' || typeof r.speciesId !== 'string') add('run', 'BAD_VALUE');
  }

  if ('settings' in blob) {
    const s = blob.settings;
    if (!isObj(s)) add('settings', 'BAD_TYPE');
    else {
      for (const k of Object.keys(DEFAULT_SETTINGS)) if (!(k in s)) add(`settings.${k}`, 'MISSING_KEY');
      for (const k of Object.keys(s)) if (!(k in DEFAULT_SETTINGS) && !OPTIONAL_SETTING_KEYS.includes(k)) add(`settings.${k}`, 'UNKNOWN_KEY');
      for (const k of OPTIONAL_SETTING_BOOLS) if (k in s && typeof s[k] !== 'boolean') add(`settings.${k}`, 'BAD_VALUE');
      if ('tutorialSeen' in s && !validSeen(s.tutorialSeen)) add('settings.tutorialSeen', 'BAD_VALUE');
      if ('rulesVersion' in s && s.rulesVersion !== 1 && s.rulesVersion !== 2) add('settings.rulesVersion', 'BAD_VALUE');
      if ('tipSize' in s && !SETTING_TIP_SIZES.includes(s.tipSize)) add('settings.tipSize', 'BAD_VALUE');
      if ('fontMode' in s && !SETTING_FONT_MODES.includes(s.fontMode)) add('settings.fontMode', 'BAD_VALUE');
      for (const k of ['bgm', 'sfx']) {
        if (k in s && !(typeof s[k] === 'number' && s[k] >= 0 && s[k] <= 1)) add(`settings.${k}`, 'BAD_VALUE');
      }
      for (const k of SETTING_BOOLS) if (k in s && typeof s[k] !== 'boolean') add(`settings.${k}`, 'BAD_VALUE');
      if ('animSpeed' in s && !ANIM_SPEEDS.includes(s.animSpeed)) add('settings.animSpeed', 'BAD_VALUE');
      if ('scale' in s && !SETTING_SCALES.includes(s.scale)) add('settings.scale', 'BAD_VALUE');
    }
  }

  let size = 0;
  try { size = saveSize(blob); } catch { add('', 'BAD_TYPE'); }
  if (size > MAX_SAVE_BYTES) add('', 'TOO_LARGE');

  return { ok: errors.length === 0, errors };
}

// story 가 없거나 깨진 세이브용: v1 의 모든 기존 승리(stats.wins)를 스토리 승리로 간주하고 도전은 0(보수적 이관).
function storyFromV1(copy) {
  const w = isObj(copy.stats) ? copy.stats.wins : 0;
  return { stage: 0, clears: { major: isUInt(w) ? w : 0, challenge: 0 } };
}

export function migrateSave(blob) {
  if (!isObj(blob)) throw err('BAD_SAVE', 'migrateSave: 객체가 아니다');
  const v = blob.version;
  if (typeof v === 'number' && v > SAVE_VERSION) throw err('FUTURE_VERSION', 'migrateSave: 더 새로운 버전');
  const copy = clone(blob);
  if (typeof v !== 'number' || v < 1) {
    const base = defaults(0, '', false);
    const out = {};
    for (const k of TOP_KEYS) {
      if (!(k in copy)) out[k] = base[k];
      else if (isObj(base[k]) && ['profile', 'unlocks', 'codex', 'stats', 'settings'].includes(k) && isObj(copy[k])) out[k] = { ...base[k], ...copy[k] };
      else out[k] = copy[k];
    }
    if (!('story' in copy)) out.story = storyFromV1(out);
    out.version = SAVE_VERSION;
    return out;
  }
  if (isObj(copy.settings) && copy.settings.animSpeed === undefined) copy.settings.animSpeed = 1;
  if (v < 2) { // v1 → v2: story 메타 추가
    copy.story = storyFromV1(copy);
    copy.version = 2;
  }
  return copy;
}

// 게이트: 스토리 모드 승리 3회(도전 승리 제외). 깨진 입력은 false. UI 노출은 ST4.
export function storyGate(save) {
  const m = save && save.story && save.story.clears && save.story.clears.major;
  return isUInt(m) && m >= STORY_GATE_CLEARS;
}

const storyOf = (s) => (isObj(s.story) && isObj(s.story.clears) ? s.story : storyFromV1(s));
const uint = (v) => (isUInt(v) ? v : 0);

// 구 클라(v1)가 올린 세이브는 story 를 모른다 → 이관값(stats.wins)이 서버 저장분보다 낮아도 저장분의 카운터를 지키도록 항목별 max 로 올린다.
export function carryStory(prev, next) {
  const out = clone(next);
  if (prev == null) return out;
  const p = storyOf(prev);
  const n = storyOf(next);
  out.story = {
    stage: Math.max(uint(p.stage), uint(n.stage)),
    clears: { major: Math.max(uint(p.clears.major), uint(n.clears.major)), challenge: Math.max(uint(p.clears.challenge), uint(n.clears.challenge)) },
  };
  const key = n.lastWinKey ?? p.lastWinKey;
  if (key !== undefined) out.story.lastWinKey = key;
  return out;
}

const union = (base, other) => {
  const out = [...base];
  for (const x of other) if (!out.includes(x)) out.push(x);
  return out;
};

export function mergeSaves(a, b) {
  const [base, other] = b.updatedAt > a.updatedAt ? [b, a] : [a, b];
  const out = clone(base);

  for (const k of UNLOCK_LISTS) out.unlocks[k] = union(base.unlocks[k], other.unlocks[k]);
  out.unlocks.doseMax = Math.max(a.unlocks.doseMax, b.unlocks.doseMax);
  out.unlocks.daily = a.unlocks.daily || b.unlocks.daily;

  for (const k of CODEX_KEYS) out.codex[k] = union(base.codex[k], other.codex[k]);
  const evs = union(base.codex.events ?? [], other.codex.events ?? []);
  if (evs.length) { // 이벤트 도감을 한 번도 안 쓴 세이브끼리는 키를 만들지 않는다(옛 모양 유지)
    out.codex.events = evs;
    out.codex.evPick = { ...(other.codex.evPick ?? {}), ...(base.codex.evPick ?? {}) }; // 같은 이벤트면 더 새 세이브의 선택
    for (const id of Object.keys(out.codex.evPick)) if (!evs.includes(id)) delete out.codex.evPick[id];
  }

  out.achievements = { ...clone(other.achievements), ...clone(base.achievements) };
  for (const id of Object.keys(out.achievements)) {
    const ts = [a.achievements[id], b.achievements[id]].filter((t) => t !== undefined);
    out.achievements[id] = Math.min(...ts);
  }

  out.records = {};
  for (const src of [base, other]) {
    for (const sp of Object.keys(src.records)) {
      out.records[sp] ??= {};
      for (const d of Object.keys(src.records[sp])) {
        const rec = src.records[sp][d];
        const cur = out.records[sp][d];
        if (!cur) { out.records[sp][d] = { ...rec }; continue; }
        cur.runs = Math.max(cur.runs, rec.runs);
        cur.wins = Math.max(cur.wins, rec.wins);
        cur.bestScore = Math.max(cur.bestScore, rec.bestScore);
        cur.bestFloor = Math.max(cur.bestFloor, rec.bestFloor);
        const ts = [cur.bestTimeSec, rec.bestTimeSec].filter((t) => t !== null);
        cur.bestTimeSec = ts.length ? Math.min(...ts) : null;
      }
    }
  }

  for (const k of STAT_KEYS) out.stats[k] = Math.max(a.stats[k], b.stats[k]);

  // 두 기기가 서로 모르는 승리를 했다면 합이 아니라 max(승리를 부풀려 게이트를 앞당기지 않는 쪽)
  const sa = storyOf(a);
  const sb = storyOf(b);
  out.story = {
    stage: Math.max(uint(sa.stage), uint(sb.stage)),
    clears: { major: Math.max(uint(sa.clears.major), uint(sb.clears.major)), challenge: Math.max(uint(sa.clears.challenge), uint(sb.clears.challenge)) },
  };
  const wk = storyOf(base).lastWinKey;
  if (wk !== undefined) out.story.lastWinKey = wk;

  out.daily = {};
  for (const src of [other, base]) {
    for (const date of Object.keys(src.daily)) {
      const cur = out.daily[date];
      if (!cur || src.daily[date].score > cur.score) out.daily[date] = { ...src.daily[date] };
    }
  }

  out.profile.ageConfirmed = a.profile.ageConfirmed || b.profile.ageConfirmed;
  const created = [a.profile.createdAt, b.profile.createdAt].filter((t) => t !== 0);
  out.profile.createdAt = created.length ? Math.min(...created) : 0;
  out.updatedAt = Math.max(a.updatedAt, b.updatedAt);
  return out;
}

export function checkMonotonic(prev, next) {
  const errors = [];
  if (prev == null) return { ok: true, errors };
  const add = (code, path) => errors.push({ code, path });

  for (const k of UNLOCK_LISTS) {
    for (const id of prev.unlocks[k]) if (!next.unlocks[k].includes(id)) add('UNLOCK_REMOVED', `unlocks.${k}`);
  }
  if (next.unlocks.doseMax < prev.unlocks.doseMax) add('UNLOCK_REMOVED', 'unlocks.doseMax');
  if (prev.unlocks.daily && !next.unlocks.daily) add('UNLOCK_REMOVED', 'unlocks.daily');

  for (const k of CODEX_KEYS) {
    for (const id of prev.codex[k]) if (!next.codex[k].includes(id)) add('CODEX_REMOVED', `codex.${k}`);
  }
  for (const id of prev.codex.events ?? []) if (!(next.codex.events ?? []).includes(id)) add('CODEX_REMOVED', 'codex.events');
  for (const id of Object.keys(prev.achievements)) if (!(id in next.achievements)) add('ACH_REMOVED', `achievements.${id}`);

  for (const sp of Object.keys(prev.records)) {
    for (const d of Object.keys(prev.records[sp])) {
      const p = prev.records[sp][d];
      const n = next.records[sp]?.[d];
      const path = `records.${sp}.${d}`;
      if (!n) { add('RECORD_DECREASED', path); continue; }
      for (const k of ['runs', 'wins', 'bestScore', 'bestFloor']) if (n[k] < p[k]) add('RECORD_DECREASED', `${path}.${k}`);
      if (p.bestTimeSec !== null && (n.bestTimeSec === null || n.bestTimeSec > p.bestTimeSec)) add('RECORD_DECREASED', `${path}.bestTimeSec`);
    }
  }

  for (const k of STAT_KEYS) if (next.stats[k] < prev.stats[k]) add('STAT_DECREASED', `stats.${k}`);
  if (prev.story) {
    const ns = next.story;
    if (!ns || !ns.clears) add('STORY_DECREASED', 'story');
    else {
      if (ns.stage < prev.story.stage) add('STORY_DECREASED', 'story.stage');
      for (const k of ['major', 'challenge']) if (ns.clears[k] < prev.story.clears[k]) add('STORY_DECREASED', `story.clears.${k}`);
    }
  }
  for (const date of Object.keys(prev.daily)) if (!(date in next.daily)) add('DAILY_REMOVED', `daily.${date}`);

  return { ok: errors.length === 0, errors };
}

export function withRun(save, run, now) {
  return { ...clone(save), run: clone(run), updatedAt: now };
}

export function clearRun(save, now) {
  return { ...clone(save), run: null, updatedAt: now };
}

export function touch(save, now) {
  return { ...clone(save), updatedAt: now };
}

export function addCodex(save, add = {}) {
  const out = clone(save);
  for (const k of CODEX_KEYS) out.codex[k] = union(out.codex[k], add[k] ?? []);
  if (add.events) out.codex.events = union(out.codex.events ?? [], add.events);
  if (add.evPick) {
    out.codex.evPick = { ...(out.codex.evPick ?? {}) };
    for (const [id, n] of Object.entries(add.evPick)) if (out.codex.events.includes(id)) out.codex.evPick[id] = n;
  }
  return out;
}

export function setSettings(save, patch, now) {
  for (const k of Object.keys(patch)) if (!(k in DEFAULT_SETTINGS) && !OPTIONAL_SETTING_KEYS.includes(k)) throw err('BAD_ARG', `setSettings: 알 수 없는 키 ${k}`);
  if ('tutorialSeen' in patch && !validSeen(patch.tutorialSeen)) throw err('BAD_ARG', 'setSettings: tutorialSeen 은 { 이름: true } 객체(최대 64개)');
  if ('rulesVersion' in patch && patch.rulesVersion !== 1 && patch.rulesVersion !== 2) throw err('BAD_ARG', 'setSettings: rulesVersion 은 1 또는 2');
  if ('tipSize' in patch && patch.tipSize !== 'normal' && patch.tipSize !== 'large') throw err('BAD_ARG', 'setSettings: tipSize 는 normal 또는 large');
  if ('fontMode' in patch && !SETTING_FONT_MODES.includes(patch.fontMode)) throw err('BAD_ARG', 'setSettings: fontMode 는 pixel 또는 clean');
  const out = clone(save);
  out.settings = { ...out.settings, ...patch };
  out.updatedAt = now;
  return out;
}

/**
 * 부분적으로 깨진 세이브를 가능한 만큼 살려 유효한 블롭으로 만든다(손상·옛 버전·수동 편집 복구용).
 * 기본값에서 시작해 최상위 섹션 → (객체면) 하위 키 순으로, 그 값을 넣어도 validateSave 가 통과할 때만 채택한다.
 * 객체가 아니거나 미래 버전이면 null(호출 쪽이 새 세이브로 대체). 반환 { save, dropped:[경로] } | null.
 */
export function repairSave(blob, now = 0) {
  if (!isObj(blob)) return null;
  let src;
  try { src = migrateSave(blob); } catch { return null; }
  const stamp = isUInt(src.updatedAt) ? src.updatedAt : now;
  let cur = defaults(stamp, '', false);
  const dropped = [];
  const tryPut = (path, setter) => {
    const next = clone(cur);
    try { setter(next); } catch { dropped.push(path); return false; }
    if (validateSave(next).ok) { cur = next; return true; }
    dropped.push(path);
    return false;
  };
  for (const k of TOP_KEYS) {
    if (k === 'version' || k === 'updatedAt' || !(k in src)) continue;
    const v = clone(src[k]);
    const before = dropped.length;
    if (tryPut(k, (n) => { n[k] = v; })) continue;
    dropped.length = before; // 섹션 통째로는 안 되니 하위 키 단위로 다시 시도
    if (!isObj(v)) { dropped.push(k); continue; }
    for (const sub of Object.keys(v)) {
      if (k === 'records' && isObj(v[sub])) {
        for (const d of Object.keys(v[sub])) tryPut(`${k}.${sub}.${d}`, (n) => { n[k][sub] ??= {}; n[k][sub][d] = v[sub][d]; });
      } else {
        // ID 목록은 깨진 원소만 걸러 낸다(해금·도감을 통째로 잃지 않게)
        const val = Array.isArray(v[sub]) ? [...new Set(v[sub].filter((id) => typeof id === 'string' && ID_RE.test(id)))] : v[sub];
        tryPut(`${k}.${sub}`, (n) => { n[k][sub] = val; });
      }
    }
  }
  return { save: cur, dropped };
}
