// [FX9] 배드 트립 확률 문구(순수): 게이지 툴팁의 산식·면별 값, 배드 트립 배너의 "n% 확률에 걸렸어요", 통계 한 줄.
// 입력 bust = session.bustView() 결과 { pct, min, exact, uncertain?, detail?: {H|T|E: {pBust, trip, safe}} }.

const FACE_NAME = { H: '앞면', T: '뒷면', E: '가장자리' };

/** "트립 6 − 안전선 4 = 2단계 × 20% = 40%" (상한이면 "= 95%(상한)") */
export function bustFormula(trip, safe, K = { BUST_STEP: 20, BUST_CAP: 95 }) {
  const over = trip - safe;
  if (over <= 0) return `트립 ${trip}, 안전선 ${safe} 이하 — 판정 없음`;
  const raw = over * K.BUST_STEP;
  const p = Math.min(K.BUST_CAP, raw);
  return `트립 ${trip} − 안전선 ${safe} = ${over}단계 × ${K.BUST_STEP}% = ${p}%${raw > K.BUST_CAP ? '(상한)' : ''}`;
}

/** 게이지 툴팁 줄들([{text, color}] 의 text 만; 색은 호출부). */
export function bustTipLines(bust, K) {
  if (!bust || !(bust.pct > 0)) {
    // 즉시 효과(냉정·트립 감소)가 판정을 없앤 경우: 그 이유를 같이(예전 식이면 n% 로 보였을 값)
    if (bust && bust.detail && bust.base > 0) return ['다음 토스는 안전해요.', `이 코인의 효과(냉정·트립 감소) 덕분이에요 — 효과가 없었다면 ${bust.base}%.`];
    return ['다음 토스는 안전해요.'];
  }
  const out = [];
  const det = bust.detail;
  if (det) {
    const faces = Object.keys(det);
    const worst = faces.reduce((a, f) => (det[f].pBust > det[a].pBust ? f : a), faces[0]);
    if (bust.exact) out.push(`다음 토스 ${bust.pct}%: ${bustFormula(det[worst].trip, det[worst].safe, K)}`);
    else {
      out.push(`다음 토스 최대 ${bust.pct}% — 나온 면에 따라 달라요.`);
      out.push(faces.map((f) => `${FACE_NAME[f]} ${det[f].pBust}%`).join(' · '));
      out.push(`${FACE_NAME[worst]}: ${bustFormula(det[worst].trip, det[worst].safe, K)}`);
    }
    out.push('이 코인의 즉시 효과·냉정·틸트까지 넣어 계산했어요.');
  } else if (bust.exact) out.push(`다음 토스 ${bust.pct}% (어떤 코인을 던져도 같아요)`);
  else out.push(`던질 코인에 따라 ${bust.min}~${bust.pct}%. 코인을 고르면 정확한 값이 나와요.`);
  if (bust.uncertain) out.push('고르기·다시 던지기가 끼면 달라질 수 있어요.');
  return out;
}

/** S1: 판정 결과 한 단어. 굴린 숫자(31/20)는 화면에 올리지 않는다. */
export const rollVerdict = (bust) => (bust ? '배드 트립!' : '안전!');
/** S1: 방금 판정 호버 한 줄(원시 수치는 여기에만). roll = { r, pBust, bust } */
export function rollDetailLine(roll) {
  if (!roll) return null;
  return `방금 판정: ${roll.bust ? '배드 트립' : '안전'} (굴림 ${roll.r}, 위험 ${roll.pBust}% 미만이면 걸려요)`;
}

/** 배드 트립 배너 아래 한 줄: 판정 확률을 일반 사용자 말로. */
export function bustHitLine(pBust) {
  if (!(pBust > 0)) return null;
  return `${pBust}% 확률에 걸렸어요`;
}

/** 진행 중 런의 배드 트립 집계: 런 누적(전투 종료 때 합산) + 지금 전투. 런이 없으면 null. */
export function liveBustStats(run) {
  if (!run || !run.stats) return null;
  const b = run.battle && run.battle.stats ? run.battle.stats : {};
  const k = (o, key) => o[key] ?? 0;
  return {
    busts: k(run.stats, 'busts') + k(b, 'busts'),
    bustChecks: k(run.stats, 'bustChecks') + k(b, 'bustChecks'),
    bustOdds: k(run.stats, 'bustOdds') + k(b, 'bustOdds'),
  };
}

/** 통계 한 줄: "이번 런 배드 트립 3회 / 기대 2.4회(판정 12번)". stats = run.stats(+진행 중 전투). */
export function bustRunLine(stats) {
  if (!stats) return null;
  const n = stats.busts ?? 0;
  const checks = stats.bustChecks ?? 0;
  const exp = (stats.bustOdds ?? 0) / 100;
  if (checks === 0 && n === 0) return '이번 런 배드 트립 0회 (아직 판정 없음)';
  return `이번 런 배드 트립 ${n}회 / 기대 ${exp.toFixed(1)}회 (판정 ${checks}번)`;
}
