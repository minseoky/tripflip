// 규칙 버전 디스패처 — API_CONTRACT_V2 §13. 런 스냅샷의 `rulesVersion`(없으면 1)으로 v1/v2 엔진을 고른다.
// v1 엔진(src/shared/*.js)은 동결 — 여기서는 함수 객체를 그대로 위임만 한다.
import * as v1run from './run.js';
import { createContent as createContentV1 } from './content.js';
import { dailySetup as v1DailySetup } from './daily.js';
import * as v2 from './v2/index.js';

export const RULES_VERSIONS = Object.freeze([1, 2]);
// 새 런의 기본 규칙. 2026-12-28 사용자 결정으로 2 로 전환(롤백 = 1 로 되돌림). 스냅샷에 rulesVersion 이 없으면 항상 1(구세이브) — `rulesVersionOf` 참고.
export const DEFAULT_RULES_VERSION = 2;
// v2 일일 도전 시작 날짜 "YYYY-MM-DD". null = 항상 v1.
export const DAILY_V2_FROM = '2026-12-28';

function err(code, msg) {
  const e = new Error(msg);
  e.code = code;
  return e;
}

export function rulesVersionOf(runOrSnapshot) {
  const v = runOrSnapshot ? runOrSnapshot.rulesVersion : undefined;
  if (v === undefined) return 1;
  if (v === 1 || v === 2) return v;
  throw err('BAD_STATE', `알 수 없는 rulesVersion: ${String(v)}`);
}

const ENGINE_V1 = Object.freeze({
  createRun: v1run.createRun, dispatchRun: v1run.dispatchRun, legalRunActions: v1run.legalRunActions, summarizeRun: v1run.summarizeRun,
  serializeRun: v1run.serializeRun, restoreRun: v1run.restoreRun, validateRunSnapshot: v1run.validateRunSnapshot,
});
const ENGINE_V2 = Object.freeze({
  createRun: v2.createRun, dispatchRun: v2.dispatchRun, legalRunActions: v2.legalRunActions, summarizeRun: v2.summarizeRun,
  serializeRun: v2.serializeRun, restoreRun: v2.restoreRun, validateRunSnapshot: v2.validateRunSnapshot,
});

export function engineFor(version) {
  if (version === 1) return ENGINE_V1;
  if (version === 2) return ENGINE_V2;
  throw err('BAD_ARG', `알 수 없는 rulesVersion: ${String(version)}`);
}

// v1 RawContent 하나에서 v1 콘텐츠와 (메모리 이전한) v2 콘텐츠를 함께 만든다.
export function createRulesContent(raw, { validate = true } = {}) {
  const v1 = createContentV1(raw, { validate });
  const m = v2.migrateContentV2(raw);
  const c2 = v2.createContent(m.content, { validate });
  return { v1, v2: c2, migration: { manual: m.manual, warnings: m.warnings, counts: m.counts } };
}

const contentFor = (rc, version) => {
  if (version === 1) return rc.v1;
  if (!rc.v2) throw err('BAD_ARG', 'v2 런에는 v2 콘텐츠가 필요하다');
  return rc.v2;
};

export function createRun(rc, opts = {}) {
  const { rulesVersion, ...rest } = opts;
  const version = rulesVersion ?? DEFAULT_RULES_VERSION;
  return engineFor(version).createRun(contentFor(rc, version), rest);
}

export function dispatchRun(rc, run, action) {
  const version = rulesVersionOf(run);
  return engineFor(version).dispatchRun(contentFor(rc, version), run, action);
}

export function legalRunActions(rc, run) {
  const version = rulesVersionOf(run);
  return engineFor(version).legalRunActions(contentFor(rc, version), run);
}

export function summarizeRun(rc, run) {
  const version = rulesVersionOf(run);
  return engineFor(version).summarizeRun(contentFor(rc, version), run);
}

export function serializeRun(run) {
  return engineFor(rulesVersionOf(run)).serializeRun(run);
}

function snapshotVersion(data) {
  let obj = data;
  if (typeof data === 'string') {
    try {
      obj = JSON.parse(data);
    } catch {
      throw err('BAD_STATE', 'restoreRun: JSON 이 아니다');
    }
  }
  if (!obj || typeof obj !== 'object') throw err('BAD_STATE', 'restoreRun: 객체가 아니다');
  return rulesVersionOf(obj);
}

export function restoreRun(rc, data) {
  const version = snapshotVersion(data);
  return engineFor(version).restoreRun(contentFor(rc, version), data);
}

export function validateRunSnapshot(rc, data) {
  let version;
  try {
    version = snapshotVersion(data);
  } catch (e) {
    return { ok: false, errors: [{ code: e.code ?? 'BAD_STATE', msg: String(e.message) }] };
  }
  return engineFor(version).validateRunSnapshot(contentFor(rc, version), data);
}

// ── 일일 도전 ──
export function dailyRulesVersion(date, { v2From = DAILY_V2_FROM } = {}) {
  return v2From != null && date >= v2From ? 2 : 1;
}

export function dailySetup(rc, date, { v2From = DAILY_V2_FROM } = {}) {
  return { ...v1DailySetup(rc.v1, date), rulesVersion: dailyRulesVersion(date, { v2From }) };
}
