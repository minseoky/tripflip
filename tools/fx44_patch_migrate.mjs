// FX44 일회성: migrate.js 에 잭팟 줄 함수 추가(멱등 아님 — 이미 적용되면 건너뜀).
import fs from 'node:fs';
const p = 'src/shared/v2/migrate.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('resolveJackpot')) { console.log('이미 적용'); process.exit(0); }
const a = "  segs.push(...listSegs([...(f.instant || []), ...(f.payout || [])], names));\n  const lines = faceLines";
const b = "  // FX44: 잭팟 분기(if face==잭팟)는 면 문구에서 빼고(일반 결과만) 잭팟 줄(jackpotSegs)이 따로 말한다.\n  segs.push(...listSegs(resolveJackpot([...(f.instant || []), ...(f.payout || [])], false), names));\n  const lines = faceLines";
if (!s.includes(a)) throw new Error('앵커 a 없음');
s = s.replace(a, b);
const c = '/** faceText 의 문자열 형태';
const d = `// FX44: 잭팟 분기 = 조건이 정확히 face==잭팟(3)인 if. 엔진은 잭팟(face J)일 때 H·T 두 면의 효과를 다 실행하고 이 분기는 then 쪽이 된다.
const isJackpotIf = (e) => !!e && e.op === 'if' && !!e.cond && e.cond.var === 'face' && e.cond.op === '==' && e.cond.value === 3;
/** 효과 리스트에서 잭팟 분기를 풀어 낸다: jackpot=true 면 then 을 채택, false 면 else(없으면 제거). 순수. */
function resolveJackpot(list, jackpot) {
  const out = [];
  for (const e of list || []) {
    if (isJackpotIf(e)) out.push(...resolveJackpot(jackpot ? e.then : e.else, jackpot));
    else out.push(e);
  }
  return out;
}
// 엔진 faceLists(battle.js)와 같은 순서: 즉시(H·T) → 정산(H·T).
const jackpotLists = (coin) => {
  const H = (coin && coin.faces && coin.faces.H) || {};
  const T = (coin && coin.faces && coin.faces.T) || {};
  return [...(H.instant || []), ...(T.instant || []), ...(H.payout || []), ...(T.payout || [])];
};
/** 잭팟 분기가 있는 코인인가(= 잭팟 줄을 가지는 코인). coin 은 {faces:{H,T}} 모양이면 된다(데이터·coinView 둘 다). */
export function hasJackpotBranch(coin) {
  return jackpotLists(coin).some(isJackpotIf);
}
/** 잭팟 줄 세그먼트: 엔진이 잭팟 때 실제로 하는 일(분기는 then 채택, 열기 0). 분기가 없으면 []. */
export function jackpotSegs(coin, { names = {} } = {}) {
  if (!hasJackpotBranch(coin)) return [];
  const segs = listSegs(resolveJackpot(jackpotLists(coin), true), names);
  return [...joinSegs(segs)].length > FACE_LINE_MAX ? segs.map((x) => ({ ...x, s: x.s.replaceAll('모든 적 ', '전체 ') })) : segs;
}
/** 잭팟 줄 문구(없으면 ''). */
export function jackpotLine(coin, opts) {
  return joinSegs(jackpotSegs(coin, opts));
}

`;
if (!s.includes(c)) throw new Error('앵커 c 없음');
s = s.replace(c, d + c);
fs.writeFileSync(p, s);
const q = 'src/shared/v2/index.js';
let t = fs.readFileSync(q, 'utf8');
t = t.replace('export const faceTextPlain = M.faceTextPlain;', 'export const faceTextPlain = M.faceTextPlain;\nexport const jackpotLine = M.jackpotLine;\nexport const jackpotSegs = M.jackpotSegs;\nexport const hasJackpotBranch = M.hasJackpotBranch;');
fs.writeFileSync(q, t);
console.log('적용');
