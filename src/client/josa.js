// 한국어 조사 유틸(순수): 마지막 글자의 받침 유무로 을/를·이/가·은/는·과/와·으로/로 를 정한다(DY-12).
const hasBatchim = (w) => {
  const s = String(w).replace(/[」』”’)\]\s.!?…]+$/u, '');
  const c = s.charCodeAt(s.length - 1);
  if (c >= 0xac00 && c <= 0xd7a3) return (c - 0xac00) % 28 !== 0;
  return /[0-9]/.test(s.at(-1) || '') ? '013678'.includes(s.at(-1)) : false; // 영·0·1·3·6·7·8 은 받침 읽기(영·일·삼·육·칠·팔)
};
const isRieul = (w) => {
  const s = String(w).replace(/[」』”’)\]\s.!?…]+$/u, '');
  const c = s.charCodeAt(s.length - 1);
  return c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 === 8 : false;
};
/** josa('코인', '을/를') → '코인을'. 쌍: '을/를' '이/가' '은/는' '과/와' '으로/로'. */
export function josa(word, pair) {
  const [withB, noB] = pair.split('/');
  const b = hasBatchim(word);
  let j = b ? withB : noB;
  if (withB === '으로' && isRieul(word)) j = '로';
  return `${word}${j}`;
}
/** 「이름」을 처럼 따옴표 안 이름 뒤에 조사를 붙인다(받침은 이름 기준). */
export const josaQ = (name, pair) => `「${name}」${josa(name, pair).slice(String(name).length)}`;
