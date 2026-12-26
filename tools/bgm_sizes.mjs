// BGM 트랙별 길이·메모리 추정: node tools/bgm_sizes.mjs
import { BGM_RATE, trackSeconds } from '../src/client/bgm.js';
import { TRACKS } from '../src/client/bgm_tracks/index.js';

console.log('rate', BGM_RATE);
for (const [id, tr] of Object.entries(TRACKS)) {
  const sec = trackSeconds(tr);
  const stems = tr.adaptive ? tr.stages : 1;
  console.log(id.padEnd(12), `${sec.toFixed(1)}s`, `${stems} stems`, `${((sec * BGM_RATE * 2 * 4 * stems) / 1e6).toFixed(1)} MB`);
}
