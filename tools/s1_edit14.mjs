import fs from 'node:fs';
let s = fs.readFileSync('tools/smoke_k6.py', 'utf8');
const a = s.indexOf("        q.shot('k6_help_1')");
const b = s.indexOf("        q.click('닫기')\n        time.sleep(0.4)\n        check('도움말 닫기 → 허브'");
if (a < 0 || b < 0) throw new Error('missing');
s = s.slice(0, a) + `        q.shot('k6_help_1')
        # S1: 규칙은 1화면 「이것만 알면 돼요」 — 넘김 버튼 없이 닫기만
        lbls = modal_labels(q)
        ws = page.evaluate('() => window.__tf.widgets()')
        check('도움말: 1화면(넘김 버튼 없음)·닫기 있음', '닫기' in lbls and not any(w['label'] in ('다음 ▶', '◀ 이전') for w in ws))
` + s.slice(b);
fs.writeFileSync('tools/smoke_k6.py', s);
