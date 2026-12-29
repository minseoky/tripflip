// Rules v2 — 옛 세이브 마이그레이션(INT1, 배포 v7 → v8). 순수 함수: 입력 불변·결정론.
// v7 시점의 진행 중 런(RUN_VERSION 1·BATTLE_VERSION 그대로)을 현재 데이터로 이어 가게 한다.
//  1) 폐기된 코인 9종(COIN_POOL_V2 §3.1) → 치환표의 코인. 스냅샷 안의 모든 문자열 값(주머니·손·판·더미·보상·상점·선택 대기; 해금 목록 제외)을 바꾼다.
//  2) 알 수 없는 코인 ID 는 안전한 대체(기본 코인 BAS_jab 또는 BAS_shell — 막기 코인은 방어 쪽)로 바꾼다.
//  3) 새로 생긴 수정자 키(heatCap·curse*)·전투 통계(cursesFired·cursesHeld)·턴 통계를 채운다. 저장된 modifiers 는 유물에서 파생되므로 현재 데이터로 다시 계산한다.
// 멱등: 이미 현재 형식인 스냅샷은 그대로 돌려준다(복사본).
import { MODIFIER_DEFAULTS } from './constants.js';

// 폐기 ID → 대체 ID (docs/COIN_POOL_V2.md §3.1 의 구세이브 치환표)
export const RETIRED_COIN_MAP = Object.freeze({
  COM_neon_dart: 'BAS_jab',
  COM_heads_hammer: 'GLM_fortune_dart',
  UNC_heads_up: 'GLM_sunspot',
  UNC_tails_tax: 'NUL_moth',
  UNC_jackpot_lever: 'MOG_ember_cap',
  COM_flipflop: 'UNC_mirror',
  UNC_chill_pill: 'COM_cool_breeze',
  UNC_marked_card: 'COM_dizzy_disc',
  COM_hype_horn: 'COM_match_box',
});

// FX70: 종족 패시브 트리거가 시작 유물로 옮겨 갔다(유물의 기존 트리거 뒤에 이어 붙음). 전투 중 저장에 든 "전투당/턴당 1회" 카운터 키를 새 소유자·번호로 옮겨
// 이미 쓴 once 가 되살아나지 않게 한다. 키 형식은 battle.js useCounter: `${s|r}:${id}#${트리거 번호}`.
export const FX70_TRIGGER_KEYS = Object.freeze({
  's:SP_carapace#0': 'r:REL_chitin_plate#1',
  's:SP_zizi#0': 'r:REL_eel_coil#1',
  's:SP_null#0': 'r:REL_void_pupil#1',
  's:SP_echo#0': 'r:REL_twin_bell#1',
  's:SP_echo#1': 'r:REL_twin_bell#2',
});
function remapTriggerKeys(x) {
  if (!x || typeof x !== 'object') return;
  for (const bucket of ['trigOnce', 'trigTurn']) {
    const o = x[bucket];
    if (!o || typeof o !== 'object') continue;
    for (const [from, to] of Object.entries(FX70_TRIGGER_KEYS)) {
      if (!(from in o)) continue;
      o[to] = o[from];
      delete o[from];
    }
  }
}

const COIN_ID_RE = /^[A-Z]{3}_[a-z0-9_]+$/;

function mapStrings(v, f) {
  if (typeof v === 'string') return f(v);
  if (Array.isArray(v)) return v.map((x) => mapStrings(x, f));
  if (v && typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v)) o[k] = mapStrings(v[k], f);
    return o;
  }
  return v;
}

// 알 수 없는 코인 ID(데이터에서 사라진 것)의 대체: 같은 접두어 종족 기본기 대신 가장 안전한 기본 코인.
function fallbackCoin(content) {
  for (const id of ['BAS_shell', 'BAS_jab']) {
    try { content.getCoin(id); return id; } catch { /* 다음 후보 */ }
  }
  return null;
}

/** 현재 데이터로 이어 갈 수 있게 스냅샷을 고친다. 새 객체를 돌려주며 입력은 바꾸지 않는다. report 가 있으면 치환 내역을 채운다. */
export function migrateRunSnapshot(content, data, { report = null, modifiersFor = null } = {}) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return data;
  const known = (id) => { try { content.getCoin(id); return true; } catch { return false; } };
  const fb = fallbackCoin(content);
  const sub = (s) => {
    if (RETIRED_COIN_MAP[s] && known(RETIRED_COIN_MAP[s])) { if (report) report.renamed = (report.renamed ?? 0) + 1; return RETIRED_COIN_MAP[s]; }
    if (fb && COIN_ID_RE.test(s) && !known(s) && /^(BAS|COM|UNC|RAR|GLM|MOG|CAR|ZIZ|NUL|ECH|CUR)_/.test(s)) {
      if (report) (report.unknown ??= []).push(s);
      return fb;
    }
    return s;
  };
  // 해금 목록(unlocks)은 건드리지 않는다: 폐기 ID 가 남아 있어도 풀 계산이 무시하고, 치환하면 잠긴 코인이 풀리거나 서버의 UNLOCK_REMOVED 검사에 걸린다.
  const { unlocks, ...rest } = data;
  const out = mapStrings(rest, sub);
  if (unlocks !== undefined) out.unlocks = structuredClone(unlocks);

  // 수정자: 런 수정자는 유물·종족에서 파생되는 값이라 현재 데이터로 다시 계산하고(modifiersFor), 전투 쪽은 빠진 키만 채운다
  if (modifiersFor && out.modifiers && typeof out.modifiers === 'object') {
    try { out.modifiers = structuredClone(modifiersFor(out)); } catch { /* 검증이 알려 준다 */ }
  }
  if (out.modifiers && typeof out.modifiers === 'object') {
    for (const k of Object.keys(MODIFIER_DEFAULTS)) if (!(k in out.modifiers)) out.modifiers[k] = structuredClone(MODIFIER_DEFAULTS[k]);
  }
  if (out.battle && typeof out.battle === 'object') {
    const b = out.battle;
    if (b.modifiers && typeof b.modifiers === 'object') {
      for (const k of Object.keys(MODIFIER_DEFAULTS)) if (!(k in b.modifiers)) b.modifiers[k] = structuredClone(out.modifiers?.[k] ?? MODIFIER_DEFAULTS[k]);
    }
    remapTriggerKeys(b.x);
    if (b.stats && typeof b.stats === 'object') {
      for (const k of ['cursesFired', 'cursesHeld']) if (!Number.isFinite(b.stats[k])) b.stats[k] = 0;
    }
    if (b.turnStats && typeof b.turnStats === 'object') {
      if (!Number.isFinite(b.turnStats.curseAuto)) b.turnStats.curseAuto = 0;
    }
  }
  return out;
}
