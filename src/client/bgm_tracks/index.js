// BGM 트랙 레지스트리(id → 데이터). constants.BGM_IDS 10곡 전부.
import title from './bgm_title.js';
import hub from './bgm_hub.js';
import act1 from './bgm_act1.js';
import act2 from './bgm_act2.js';
import act3 from './bgm_act3.js';
import boss from './bgm_boss.js';
import house from './bgm_house.js';
import victory from './bgm_victory.js';
import defeat from './bgm_defeat.js';
import result from './bgm_result.js';

export const TRACKS = Object.freeze({
  bgm_title: title, bgm_hub: hub, bgm_act1: act1, bgm_act2: act2, bgm_act3: act3,
  bgm_boss: boss, bgm_house: house, bgm_victory: victory, bgm_defeat: defeat, bgm_result: result,
});
