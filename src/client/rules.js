// 클라이언트 규칙 버전 어댑터(Rules v2 · C1). 런 스냅샷의 `rulesVersion`(없으면 1)으로 v1/v2 엔진을 고른다.
// 화면 코드는 src/shared/run.js 대신 이 모듈에서 dispatchRun·createRun 등을 가져오면 v1/v2 런을 모두 다룬다.
// v2 콘텐츠는 부팅 때 setRulesContent 로 한 번 등록한다(ctx.content 는 진행 중인 런의 버전에 맞는 콘텐츠를 돌려준다 — main.js).
import * as V1 from '../shared/run.js';
import { engineFor, rulesVersionOf, DEFAULT_RULES_VERSION } from '../shared/rules.js';

export { rulesVersionOf, DEFAULT_RULES_VERSION };

const REG = { v1: null, v2: null };

/** 부팅 때 한 번: 두 규칙의 콘텐츠 등록(v2 가 없으면 null — v2 런은 만들 수 없다). */
export function setRulesContent({ v1 = null, v2 = null } = {}) {
  if (v1) REG.v1 = v1;
  REG.v2 = v2;
}
export const hasV2 = () => !!REG.v2;
export const contentV2 = () => REG.v2;
export const contentV1 = () => REG.v1;

/** 런(또는 스냅샷)에 맞는 콘텐츠. */
export const contentOf = (run) => (rulesVersionOf(run) === 2 ? REG.v2 : REG.v1);
/** 이 런이 v2 규칙인가(null·옛 런은 false). */
export const isV2 = (run) => !!run && run.rulesVersion === 2;

const pick = (content, run) => (rulesVersionOf(run) === 2 ? REG.v2 : content);

export function dispatchRun(content, run, action) { return engineFor(rulesVersionOf(run)).dispatchRun(pick(content, run), run, action); }
export function legalRunActions(content, run) { return engineFor(rulesVersionOf(run)).legalRunActions(pick(content, run), run); }
export function summarizeRun(content, run) { return engineFor(rulesVersionOf(run)).summarizeRun(pick(content, run), run); }
export function restoreRun(content, data) {
  const v = data && typeof data === 'object' ? rulesVersionOf(data) : 1;
  return engineFor(v).restoreRun(v === 2 ? REG.v2 : content, data);
}
export const doseEffects = (content, dose) => V1.doseEffects(content, dose);

/** 새 런의 규칙 버전: opts.rulesVersion > URL ?rules=1|2 > settings.rulesVersion > 기본값(2). v2 콘텐츠가 없으면 1. 일일 도전은 날짜로 고정(opts.rulesVersion 을 넘긴다). */
export function pickRulesVersion(ctx, opts = {}) {
  if (!REG.v2) return 1;
  if (opts.rulesVersion === 1 || opts.rulesVersion === 2) return opts.rulesVersion;
  if (ctx && (ctx.rulesFlag === 2 || ctx.rulesFlag === 1)) return ctx.rulesFlag;
  const s = ctx && ctx.state && ctx.state.settings;
  if (s && (s.rulesVersion === 1 || s.rulesVersion === 2)) return s.rulesVersion;
  return DEFAULT_RULES_VERSION;
}

/** 새 런. opts 에 rulesVersion 을 넣지 않으면 pickRulesVersion(ctx) 로 정한다(ctx 생략 시 기본값). */
export function createRun(content, opts = {}, ctx = null) {
  const { rulesVersion: _ignore, ...rest } = opts;
  void _ignore;
  const version = pickRulesVersion(ctx, opts);
  if (version === 2) return engineFor(2).createRun(REG.v2, rest);
  return V1.createRun(content, rest);
}
