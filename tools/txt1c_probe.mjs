// 사용: node tools/txt1c_probe.mjs <log> — 실패한 서브테스트의 error 본문만 뽑는다.
import fs from 'fs';
const L = fs.readFileSync(process.argv[2], 'utf8').split('\n');
for (let i = 0; i < L.length; i++) {
  if (/^\s*not ok/.test(L[i]) && /^\s{4}/.test(L[i])) {
    let j = i; const out = [L[i].trim()];
    while (++j < L.length && !/^\s*(ok|not ok|# Subtest)/.test(L[j]) && out.length < 22) { if (/error:|\+ |- |expected|actual|Error|message/.test(L[j]) || /^\s{8}/.test(L[j])) out.push(L[j].slice(0, 220)); }
    console.log(out.join('\n'), '\n-----');
  }
}
