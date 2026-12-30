// FX77: 눌 코인 6종의 현재 ★ 잭팟 줄(없으면 빈 문자열) — JACKPOT_AUDIT.md 표 갱신용
import { readFileSync } from 'node:fs';
import * as V from '../../src/shared/v2/index.js';
import { loadRawV2 } from '../../test/helpers/c1_v2.js';

const raw = loadRawV2();
raw.tuning = JSON.parse(readFileSync(new URL('../../data/v2/tuning.json', import.meta.url), 'utf8'));
const C = V.createContent(raw);
for (const id of ['NUL_inverse_coin', 'NUL_black_cat', 'NUL_hush', 'NUL_midnight', 'NUL_shadow_tab', 'NUL_puppet']) {
  const v = C.coinView({ id, up: { H: 0, T: 0 }, merged: false });
  console.log(id, '|', v.jackpotText ? `★ 잭팟: ${v.jackpotText}` : '(앞+뒤 그대로)');
}
