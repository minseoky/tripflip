// ST4: 진엔딩(스토리 승리 3회, storyGate) 전에는 진행률·단계·잠금 조건·도전 모드 존재를 화면에 내지 않는다. 해금 자체는 그대로, 표시만 가린다.
import { storyGate } from '../../shared/save.js';

/** 진엔딩 전이면 true — 사다리(난이도·잠금 조건·업적 조건) 표시를 가린다. */
export const ladderHidden = (save) => !storyGate(save);

/** 진엔딩 전 가려질 업적 표시: 이름 '???', 조건·보상·진행 없음. 달성한 업적은 그대로. */
export const maskAch = (save, achievement, done) => (ladderHidden(save) && !done ? { name: '???', text: '', masked: true } : { name: achievement.name, text: achievement.text, masked: false });

/** 결과·허브 부제 뒤에 붙는 ' · Trip Depth n'. 진엔딩 전이거나 도전이 아니면 ''. */
export const depthLabel = (summary, save) => (summary && summary.dose && !ladderHidden(save) ? ` · Trip Depth ${summary.dose}` : '');
