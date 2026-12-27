// C1(Rules v2 클라이언트) 테스트 공용: 실제 data/v2/*.json 으로 v2 콘텐츠·전투를 만든다(결정론).
import { readFileSync } from 'node:fs';
import { before, after } from 'node:test';
import * as V2 from '../../src/shared/v2/index.js';
import { setMeasure, getMeasure } from '../../src/client/text.js';

const FILES = ['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts', 'achievements', 'constants'];
let cached = null;

export function loadRawV2() {
  const raw = {};
  for (const n of FILES) raw[n] = JSON.parse(readFileSync(new URL(`../../data/v2/${n}.json`, import.meta.url), 'utf8'));
  return raw;
}

export function contentV2() {
  if (!cached) cached = V2.createContent(loadRawV2());
  return cached;
}

/** 전투 중인 v2 런 하나(첫 전투 노드). 반환 { content, run, battle }. */
export function battleRun({ seed = 7, kind = 'combat', species = 'SP_glim' } = {}) {
  const content = contentV2();
  const { run } = V2.createRun(content, { seed, speciesId: species, dose: 0 });
  const node = run.map.nodes.find((n) => n.type === kind);
  run.map.start.push(node.id);
  const r = V2.dispatchRun(content, run, { type: 'selectNode', node: node.id });
  return { content, run: r.run, battle: r.run.battle, events: r.battleEvents };
}

/** 행동 하나를 런에 적용: 반환 { run, events }. */
export function act(content, run, action) {
  const r = V2.dispatchRun(content, run, { type: 'battle', action });
  return { run: r.run, events: r.battleEvents };
}

/** describe 안에서 호출: 이 describe 동안만 글자 폭 측정 함수를 건다(단일 프로세스 테스트라 다른 파일의 측정을 되돌려 놓는다). */
export function useMeasure(fn) {
  let prev = null;
  before(() => { prev = getMeasure(); setMeasure(fn); });
  after(() => { setMeasure(prev); });
}

export { V2 };
