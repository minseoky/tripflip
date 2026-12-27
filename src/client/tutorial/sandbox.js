// 튜토리얼 전투 샌드박스: 진짜 세이브·런을 건드리지 않는 ctx 를 만든다.
// state 는 원본을 프로토타입으로 삼되 run·commitRun·endRun·codex 만 메모리 전용으로 덮는다 → 도감·통계·업적·세이브에 아무것도 남지 않는다.
import { tutorialContent, buildTutorialRun } from './scenario.js';

export function makeTutorialCtx(base) {
  const content = tutorialContent(base.contentV1 || base.content); // 진행 중인 런이 v2 여도 튜토리얼은 v1 규칙(T1 이 v2 5단계로 교체할 때까지)
  const run = buildTutorialRun(content);
  const state = Object.create(base.state);
  const own = (o, k, value) => Object.defineProperty(o, k, { value, writable: true, enumerable: true, configurable: true });
  own(state, 'run', run);
  own(state, 'commitRun', (r) => { state.run = r; return false; });
  own(state, 'endRun', () => { state.run = null; });
  own(state, 'codex', () => {});
  const ctx = Object.create(base);
  own(ctx, 'content', content);
  own(ctx, 'state', state);
  // main.js 가 읽는 커서 프레임은 원본 ctx 에 써야 한다.
  Object.defineProperty(ctx, 'cursorFrame', { get: () => base.cursorFrame, set: (v) => { base.cursorFrame = v; }, enumerable: true, configurable: true });
  return ctx;
}
