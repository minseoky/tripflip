// FX56: 범주 카드 문구를 슬롭 린트 --strings 입력(JSON)으로 내보낸다. 사용: node tools/fx56_lint_cards.mjs > out/fx56/cards.json && node tools/slop_lint.mjs --strings out/fx56/cards.json
import { catInfo } from '../src/client/runscreens/eventrefs.js';
const cats = ['coin_rare', 'coin_uncommon', 'coin_any', 'coin_curse', 'xform_rare', 'xform_uncommon', 'item_random', 'common_relic', 'uncommon_relic', 'boss_relic', 'curse_relic'];
const out = [];
for (const c of cats) for (const n of [1, 3]) { const ci = catInfo(c, n); for (const l of [ci.title, ...ci.lines]) out.push({ text: l, kind: 'system:tooltip' }); if (!/^coin_(rare|uncommon|any)$/.test(c)) break; }
console.log(JSON.stringify({ strings: out }, null, 1));
