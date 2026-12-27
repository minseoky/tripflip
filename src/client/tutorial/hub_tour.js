// 허브 미니 가이드(전투 밖 런 요소 개요): 튜토리얼 전투를 끝낸 직후 허브에서 보여 준다.
// v2(Rules v2): 개요 카드 없이 「새 런」 한 장 + 「다시 보기」 한 장, 문장마다 짧게(설명 화면 금지).
import { createSpotlight } from './spotlight.js';
import { drawNodeRow } from './diagrams.js';

export const HUB_TOUR_V2 = Object.freeze({
  newRun: { title: '이제 새 런이에요', body: '「새 런」을 눌러 종족을 고르고 출발해요.' },
  again: { title: '다시 보고 싶다면', body: '튜토리얼과 도움말은 여기서 다시 볼 수 있어요.' },
});

/** R = { newRun, tutorial, help } 사각형. v2 = Rules v2 문구. */
export function buildHubTourSteps(R, { v2 = false } = {}) {
  if (v2) {
    const steps = [];
    if (R.newRun) steps.push({ id: 'tour_new', ch: 'tour', kind: 'info', title: HUB_TOUR_V2.newRun.title, body: HUB_TOUR_V2.newRun.body, targets: [R.newRun], prefer: 'right' });
    const again = [R.tutorial, R.help].filter(Boolean);
    if (again.length) steps.push({ id: 'tour_again', ch: 'tour', kind: 'info', title: HUB_TOUR_V2.again.title, body: HUB_TOUR_V2.again.body, targets: again, prefer: 'left', nextLabel: '끝내기' });
    return steps;
  }
  const steps = [
    {
      id: 'tour_flow', ch: 'tour', kind: 'info', title: '튜토리얼 끝! 이제 진짜 런이에요',
      body: '런은 맵에서 길을 고르며 올라가요. 전투에서 코인을 얻고, 상점·휴식·이벤트로 주머니를 다듬어 보스를 넘어요. 새로운 일이 처음 생길 때마다 「방금 일어난 일」 카드로 알려 드려요.',
      targets: [], extraH: 34, draw: (g, r) => drawNodeRow(g, r),
    },
  ];
  if (R.newRun) steps.push({ id: 'tour_new', ch: 'tour', kind: 'info', title: '새 런', body: '「새 런」에서 종족을 고르고 출발해요. 처음에는 방금 연습한 글림처럼 확률을 만지는 종족이 다루기 쉬워요.', targets: [R.newRun], prefer: 'right' });
  const again = [R.tutorial, R.help].filter(Boolean);
  if (again.length) steps.push({ id: 'tour_again', ch: 'tour', kind: 'info', title: '다시 보고 싶다면', body: '튜토리얼은 「튜토리얼」 버튼에서 언제든 다시 할 수 있고, 규칙 요약은 「도움말」 카드로 볼 수 있어요. 상황 해설 카드는 설정에서 끌 수 있어요.', targets: again, prefer: 'left', nextLabel: '끝내기' });
  return steps;
}

export function startHubTour(ctx, R, { onFinish = () => {}, v2 = false } = {}) {
  return createSpotlight(ctx, { steps: buildHubTourSteps(R, { v2 }), onFinish, ...(v2 ? { keywordPanel: false } : {}) });
}
