// FX24-1 재현: 코인을 고른 뒤 보상 화면을 다시 열면(확인 창·이어하기·pending 복귀) 클라이언트의 지역 변수 chosen 이 사라지고,
// 옛 문구 조건 `taken.coins && coins.length` 만 남아 "건너뛰고 별빛 조각을 받았어요" 가 떴다. 지금은 엔진 coinResult 가 정본.
import * as V from '../src/shared/v2/index.js';
import { contentV2 } from '../test/helpers/c1_v2.js';
import { coinResultText } from '../src/client/scenes/reward.js';

const C = contentV2();
const { run } = V.createRun(C, { seed: 5, speciesId: 'SP_glim', dose: 0 });
const rw0 = V.debugReward(C, run, 'normal').run;
const picked = V.dispatchRun(C, rw0, { type: 'takeCoin', index: 0 }).run;
const back = V.restoreRun(C, JSON.parse(JSON.stringify(V.serializeRun(picked))));
const r = (back.run ?? back).reward;
console.log('재진입 상태: taken.coins =', r.taken.coins, ', coins.length =', r.coins.length, ', coinResult =', JSON.stringify(r.coinResult));
console.log('옛 조건이면 건너뜀 문구:', r.taken.coins && r.coins.length > 0);
console.log('지금 문구:', coinResultText(r));
