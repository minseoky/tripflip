// FX33 점검: 면 문구 → 세그먼트·풀어쓰기 출력
import { parseFaceText, faceSentence, breakFaceText } from '../src/client/gfx/facetone.js';
for (const t of process.argv.slice(2)) {
  console.log(JSON.stringify(parseFaceText(t).map((x) => `${x.t}:${x.s}`)));
  console.log(JSON.stringify(breakFaceText(t)));
  console.log(faceSentence(t));
}
