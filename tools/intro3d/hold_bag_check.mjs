// INTRO3A: 현재 BAG_HOLD(bag_held.js) 를 hold_bag_solve 의 평가식으로 다시 잰다(풀이 결과를 옮긴 뒤 확인용).
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/hold_bag_check.mjs
import { BAG_HOLD, buildHeldBag } from '../../assets/intro3d/scene/bag_held.js';
import { evaluateHold } from './hold_bag_solve.mjs';

const { s, rep } = evaluateHold({ thumb: BAG_HOLD.pose.thumb, c: BAG_HOLD.grip.c, e: BAG_HOLD.grip.euler }, true);
console.log(JSON.stringify({ score: +s.toFixed(4), tris: buildHeldBag().tris, ...Object.fromEntries(Object.entries(rep).map(([k, v]) => [k, +v.toFixed(3)])) }));
