// VER2: layoutKeywordText 가 낱말 중간("복제해/요.")에서 줄을 바꾸는지 폭별로 본다.
import { layoutKeywordText } from '../src/client/keywords/draw.js';

const text = process.argv[2] || '판 위의 마지막 코인을 복제해요.';
for (let w = 90; w <= 150; w += 2) {
  const kl = layoutKeywordText(text, w, 'sm');
  console.log(w, JSON.stringify(kl.lines));
}
