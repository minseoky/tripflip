import * as V from '../src/shared/v2/index.js';
import { contentV2 } from '../test/helpers/c1_v2.js';
import { startV2, makePouchV2, arrangeHand } from '../test/helpers/v2.js';
const C = contentV2();
const ids = ['CUR_mimic_mold', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_shell'];
const s = startV2(V, C, { seed: 7, pouch: makePouchV2(ids), enemies: ['EN_slime_slot'] }, (x) => arrangeHand(x, ids));
console.log(V.canToss(C, s, s.hand[0].inst), s.hand.map((c) => c.id));
