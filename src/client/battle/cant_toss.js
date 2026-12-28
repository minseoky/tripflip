// S1(KID TOP 3): "던질 수 없음" 은 이유와 해결 방법을 한 줄로. 순수 문구 모듈(토스트·손패 정보 줄·코인 툴팁이 같이 쓴다).
// noPush = 모조가 모자란데 푸시 조건(손에 던질 만한 코인이 하나도 없음)이 아닌 경우 — 다른 코인이 있거나 푸시가 막힌 상태.

export const isAutoCurseReason = (r) => r === 'curseAuto' || r === 'curseCoin';
const CURSE_AUTO_LINE = {
  firstToss: '이 저주는 첫 코인을 던지면 저절로 따라 던져져요',
  cashoutEnd: '이 저주는 정산이 끝나면 저절로 발동해요',
  onBust: '이 저주는 판이 터지면 그 자리에서 발동해요',
};

/** reason → 한 줄("이유. 해결 방법"). ctx = { noTrip, timing } */
export function cantTossLine(reason, ctx = {}) {
  if (isAutoCurseReason(reason)) return CURSE_AUTO_LINE[ctx.timing] ?? '저주는 직접 던질 수 없어요. 때가 되면 저절로 발동해요';
  switch (reason) {
    case 'noPush': return ctx.noTrip ? '모조가 없고, 수도승 방석 때문에 푸시도 못 해요. 정산해요' : '모조가 부족해요. 모조가 덜 드는 코인을 던지거나 정산해요';
    case 'tableFull': return '판이 가득 찼어요. 정산해서 비워요';
    case 'pendingChoice': return '먼저 선택을 끝내 주세요';
    case 'noCalls': return '콜을 다 썼어요. 콜 없이 던져요';
    case 'notInHand': return '손에 없는 코인이에요';
    case 'battleOver': return '전투가 끝났어요';
    default: return '지금은 던질 수 없어요. 정산하거나 잠시 기다려요';
  }
}
