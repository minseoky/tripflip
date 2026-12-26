// K6 탐색용: 튜토리얼 시나리오의 기본 수치 확인(글림 modifiers·콜·배드 트립 자해).
import { loadRealContent } from '../test/helpers/content_loader.js';
import { createBattle } from '../src/shared/battle.js';

const content = await loadRealContent();
const mods = content.modifiersFor({ speciesId: 'SP_glim', relics: [] });
console.log(JSON.stringify(mods));
console.log(JSON.stringify(content.getSpecies('SP_glim')).slice(0, 600));
const K = content.constants;
console.log(K.BASE_MOJO, K.BASE_DRAW, K.CALLS_PER_TURN, K.TRIP_SAFE, K.BUST_STEP, K.STREAK_BONUS, K.EDGE_BASE, K.CALL_MUL_PCT, K.TABLE_MAX);
const pouch = ['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_shell', 'BAS_shell', 'GLM_star_chart', 'GLM_fortune_dart', 'GLM_fortune_dart', 'UNC_mirror', 'BAS_jab'].map((id, i) => ({ inst: `c${i}`, id, up: null }));
const r = createBattle(content, { rng: { toss: 11, bust: 22, combat: 33 }, speciesId: 'SP_glim', relics: [], pouch, enemies: ['EN_slime_slot'], player: { hp: 80, maxHp: 80 } });
console.log(JSON.stringify(r.state.hand.map((c) => c.id)), r.state.player);
