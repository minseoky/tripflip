// SW1: v1 회귀용 도구의 접속 URL 을 &rules=1 로 고정한다(v2 가 기본이 된 뒤에도 v1 경로 커버리지 유지). 멱등.
import fs from 'node:fs';
const files = [
  'auth_qa2.py', 'shots_k0.py', 'px3_title_shots.py', 'lab_k0.py', 'smoke_k0.py', 'ui_audit.py', 'rest_fuzz.py', 'lab_k2_fx.py',
  'k2_lib.py', 'smoke_k5.py', 'resume_audit.py', 'smoke_k9.py', 'smoke_k3.py', 'perf_qa2.py', 'smoke_fx1.py', 'touch_k0.py', 'fx12_repro.py',
];
let n = 0;
for (const f of files) {
  const p = `tools/${f}`;
  const s = fs.readFileSync(p, 'utf8');
  const t = s.replace(/\?debug=1(?!&rules)/g, '?debug=1&rules=1');
  if (t !== s) { fs.writeFileSync(p, t); n++; console.log('pinned', f); }
}
// 변수 기반 QS / url_extra
const edits = [
  ['tools/tooltip_audit.py', "'debug=1&noavoid=1' if '--noavoid' in FLAGS else 'debug=1'", "'debug=1&rules=1&noavoid=1' if '--noavoid' in FLAGS else 'debug=1&rules=1'"],
  ['tools/fx12_shop_shot.py', "'debug=1&noavoid=1' if '--noavoid' in sys.argv else 'debug=1'", "'debug=1&rules=1&noavoid=1' if '--noavoid' in sys.argv else 'debug=1&rules=1'"],
  ['tools/qa2_lib.py', "?debug=1{url_extra}", "?debug=1&rules=1{url_extra}"],
];
for (const [p, a, b] of edits) {
  const s = fs.readFileSync(p, 'utf8');
  if (s.includes(a)) { fs.writeFileSync(p, s.replace(a, b)); n++; console.log('edited', p); } else console.log('skip', p);
}
console.log('done', n);
