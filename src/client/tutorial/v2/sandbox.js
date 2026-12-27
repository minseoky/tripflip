// v2 튜토리얼 전투 샌드박스: 진짜 세이브·런을 건드리지 않는 ctx(v1 sandbox.js 와 같은 방식). 콘텐츠는 v2 + 허수아비 적.
import { tutorialContentV2, buildTutorialRunV2 } from './scenario.js';

export function makeTutorialCtxV2(base) {
  void base.content; // 키워드 사전을 새 런 규칙(v2)에 맞춘다(main.js 의 content getter 가 맡는다)
  const content = tutorialContentV2(base.contentV2);
  const run = buildTutorialRunV2(content);
  const state = Object.create(base.state);
  const own = (o, k, value) => Object.defineProperty(o, k, { value, writable: true, enumerable: true, configurable: true });
  own(state, 'run', run);
  own(state, 'commitRun', (r) => { state.run = r; return false; });
  own(state, 'endRun', () => { state.run = null; });
  own(state, 'codex', () => {});
  const ctx = Object.create(base);
  own(ctx, 'content', content);
  own(ctx, 'state', state);
  Object.defineProperty(ctx, 'cursorFrame', { get: () => base.cursorFrame, set: (v) => { base.cursorFrame = v; }, enumerable: true, configurable: true });
  return ctx;
}
