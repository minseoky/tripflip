// 공용 테스트 헬퍼 모음 (계약서 §19). 테스트 파일에서: import { ... } from '../helpers/index.js';
// 이 디렉터리의 모듈은 src 를 정적 import 하지 않는다(구현 전에도 로드되어야 하므로).
import { readFileSync } from 'node:fs';

export { fixtureRaw, FIXTURE_IDS } from './fixtures.js';
export {
  fixtureContent, loadRealRaw, loadRealContent, hasRealContent, missingRealFiles, REQUIRED_FILES,
} from './content_loader.js';
export {
  stableStringify, hashState, assertDeterministic, assertNotMutated, assertJsonRoundTrip, assertRejected,
  eventsOf, eventTypes, firstEvent, checkBattleInvariants,
} from './assert.js';
export { scriptedRng, pctRng, rngStateFor, mulberryNext } from './rng_stub.js';
export { makePouch, makeSetup, makeRunOptions } from './battle_setup.js';

// test/fixtures/<name>.json 을 읽는다("rng_vectors", "shuffle_12345").
export function loadFixtureJson(name) {
  return JSON.parse(readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), 'utf8'));
}
