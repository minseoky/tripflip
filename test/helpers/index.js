// 공용 테스트 헬퍼 모음 (계약서 §17). 테스트 파일에서: import { ... } from '../helpers/index.js';
export { fixtureRaw, FIXTURE_IDS } from './fixtures.js';
export { fixtureContent, loadRealRaw, loadRealContent, hasRealContent } from './content_loader.js';
export {
  stableStringify, hashState, assertDeterministic, assertNotMutated, assertJsonRoundTrip, eventsOf, eventTypes,
} from './assert.js';
export { scriptedRng } from './rng_stub.js';
export { makeSetup, makeDeckInstances } from './battle_setup.js';

import { readFileSync } from 'node:fs';

// test/fixtures/<name>.json 을 읽는다(rng_vectors, shuffle_12345).
export function loadFixtureJson(name) {
  return JSON.parse(readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), 'utf8'));
}
