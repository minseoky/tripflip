import fs from 'node:fs';
let s = fs.readFileSync('tools/smoke_k3.py', 'utf8');
const rep = (a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a.slice(0, 50)); s = s.replace(a, () => b); };
rep("for label, name in (('코인 제거', '제거'), ('면 강화', '강화'), ('합성', '합성'), ('리포지', '리포지')):", "for label, name in (('코인 제거', '제거'), ('면 강화', '강화')):  # S1: 서비스 2종(합성·리포지 UI 숨김)");
rep("ws = [w for w in d.widgets() if w['w'] == 188 and w['h'] == 82]", "ws = [w for w in d.widgets() if w['w'] == 232 and w['h'] == 82]  # S1: 휴식 선택지 2장(회복·강화)");
rep("idx = {'heal': 0, 'upgrade': 1, 'merge': 2}[choice]", "idx = {'heal': 0, 'upgrade': 1}[choice]");
rep("rests = ['upgrade', 'merge', 'heal']", "rests = ['upgrade', 'heal']");
fs.writeFileSync('tools/smoke_k3.py', s);
