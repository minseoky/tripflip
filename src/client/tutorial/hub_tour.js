// 허브 미니 가이드(전투 밖 런 요소 개요): 튜토리얼 전투를 끝낸 직후 허브에서 보여 준다.
import { createSpotlight } from './spotlight.js';
import { drawNodeRow } from './diagrams.js';

/** R = { newRun, tutorial, help } 사각형. */
export function buildHubTourSteps(R) {
  const steps = [
    {
      id: 'tour_flow', ch: 'tour', kind: 'info', title: '튜토리얼 끝! 이제 진짜 런이에요',
      body: '런은 맵에서 길을 고르며 올라가요. 전투에서 코인을 얻고, 상점·휴식·이벤트로 주머니를 다듬어 보스를 넘어요. 각 화면에는 처음 들어갈 때 짧은 안내가 나와요.',
      targets: [], extraH: 34, draw: (g, r) => drawNodeRow(g, r),
    },
  ];
  if (R.newRun) steps.push({ id: 'tour_new', ch: 'tour', kind: 'info', title: '새 런', body: '「새 런」에서 종족을 고르고 출발해요. 처음에는 방금 연습한 글림처럼 확률을 만지는 종족이 다루기 쉬워요.', targets: [R.newRun], prefer: 'right' });
  const again = [R.tutorial, R.help].filter(Boolean);
  if (again.length) steps.push({ id: 'tour_again', ch: 'tour', kind: 'info', title: '다시 보고 싶다면', body: '튜토리얼은 「튜토리얼」 버튼에서 언제든 다시 할 수 있고, 규칙 요약은 「도움말」 카드로 볼 수 있어요. 안내 말풍선은 설정에서 끌 수 있어요.', targets: again, prefer: 'left', nextLabel: '끝내기' });
  return steps;
}

export function startHubTour(ctx, R, { onFinish = () => {} } = {}) {
  return createSpotlight(ctx, { steps: buildHubTourSteps(R), onFinish });
}
