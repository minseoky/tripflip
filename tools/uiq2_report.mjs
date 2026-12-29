// UIQ2: 보라·마젠타 비율 전/후 표 → out/uiq2/palette_before_after.md   usage: node tools/uiq2_report.mjs
// 바탕 제외 비율(= 보라+마젠타 ÷ 바탕(T00~02) 아닌 픽셀)이 설계서 §5.2 의 목표 지표다. 두 층위로 잰다:
//  A. 화면 캡처(out/uiq2/before_*·after_*, 전투는 하늘 y52~240 상자) — 스프라이트·HUD·UI 크롬 포함(UIQ1·UIQ4 영역이 섞인다)
//  B. 배경 에셋 합성(out/uiq2/comp_before·comp_after, UIQ2 가 직접 만드는 면만)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const o = (f) => path.join(root, 'out/uiq2', f);
const R = '_1280x720.png';
const SKY = [0, 52, 640, 240];
// uiq0_palette 의 최근접 캐시는 8×8×8 버킷이라 같은 프로세스에서 이미지를 섞으면 경계색 분류가 순서에 따라 달라진다 → 파일마다 새 프로세스로 잰다
const nb = (f, box) => (fs.existsSync(f)
  ? JSON.parse(execFileSync('node', [path.join(root, 'tools/uiq0_palette.mjs'), '--json', ...(box ? [`--box=${box.join(',')}`] : []), f], { encoding: 'utf8' }))[0].pct.purpleMagentaNonBg
  : null);
const fmt = (v) => (v === null ? '—' : `${v}%`);
const ok = (v, t) => (v === null || t === null ? '' : v <= t ? '✅' : '❌');

const SCREEN = [
  ['1막 일반 전투', 'battle_a1_normal_r2_heat0', SKY, 55], ['2막 일반 전투', 'battle_a2_normal_r2_heat0', SKY, 20], ['3막 일반 전투', 'battle_a3_normal_r2_heat0', SKY, 25],
  ['1막 보스', 'battle_a1_boss_heat0', SKY, 60], ['2막 보스', 'battle_a2_boss_heat0', SKY, 25], ['3막 보스', 'battle_a3_boss_heat0', SKY, 30], ['최종막 보스', 'battle_a4_boss_heat0', SKY, 35],
  ['1막 정예', 'battle_a1_elite_heat0', SKY, null], ['3막 정예', 'battle_a3_elite_heat0', SKY, null],
  ['1막 지도', 'map_act1_s4', null, 55], ['2막 지도', 'map_act2_s3', null, 20], ['3막 지도', 'map_act3_s5', null, 25], ['최종막 지도', 'map_act4_s2', null, 30],
  ['휴식(라운지)', 'rest_idle', null, 35], ['허브', 'hub_idle', null, 35],
];
const ASSET = [
  ['1막 배경', 'act1', 'act1', SKY, 55], ['2막 배경', 'act2', 'act2', SKY, 20], ['3막 배경', 'act3', 'act3', SKY, 25], ['최종막 배경', 'final', 'final', SKY, 30],
  ['1막 보스 far', null, 'act1_boss', SKY, 60], ['2막 보스 far', null, 'act2_boss', SKY, 25], ['3막 보스 far', null, 'act3_boss', SKY, 30], ['최종막 보스 far', null, 'act4_boss', SKY, 35],
  ['1막 지도', 'map_act1', 'map_act1', null, 55], ['2막 지도', 'map_act2', 'map_act2', null, 20], ['3막 지도', 'map_act3', 'map_act3', null, 25], ['최종막 지도', 'map_final', 'map_final', null, 30],
  ['휴식 라운지', 'lounge', 'lounge', null, 35], ['허브(bg_title → bg_hub, dim .35)', 'title', 'hub', null, 35],
];

const out = ['# UIQ2 보라·마젠타 비율 전/후', '', '지표 = 바탕(T00~02) 제외 픽셀 중 보라+마젠타 비율(`tools/uiq0_palette.mjs`, trip32 최근접). 목표는 설계서 §5.2. 재현: `node tools/uiq2_report.mjs`.', ''];
out.push('## A. 화면 캡처(스프라이트·HUD·UI 크롬 포함)', '', '전투는 하늘 상자(y 52~240), 나머지는 전체 화면. 전 = UIQ0 캡처(작업 전), 후 = 이 패키지 적용 후. 크롬(버튼·프레임)·스프라이트·HUD 글자는 UIQ1·UIQ4 소유라 이 표에서 줄지 않는다.', '');
out.push('| 화면 | 전 | 후 | 목표 | 판정 |', '|---|---|---|---|---|');
for (const [name, key, box, t] of SCREEN) {
  const b = nb(o(`before_${key}${R}`), box);
  const a = nb(o(`after_${key}${R}`), box);
  out.push(`| ${name} | ${fmt(b)} | ${fmt(a)} | ${t === null ? '—' : `≤ ${t}%`} | ${ok(a, t)} |`);
}
out.push('', '## B. 배경 에셋만(UIQ2 가 직접 만드는 면)', '', '`tools/uiq2_bgcomp.py` 로 far→mid→near 합성(보스는 막 기본 mid/near 위), 전투는 y 52~240 상자. 허브 후는 bg_hub(dim .35), 전은 bg_title(dim .35).', '');
out.push('| 배경 | 전 | 후 | 목표 | 판정 |', '|---|---|---|---|---|');
for (const [name, before, after, box, t] of ASSET) {
  const b = before ? nb(o(`comp_before/${before}.png`), box) : null;
  const a = nb(o(`comp_after/${after}.png`), box);
  out.push(`| ${name} | ${fmt(b)} | ${fmt(a)} | ≤ ${t}% | ${ok(a, t)} |`);
}
fs.writeFileSync(o('palette_before_after.md'), out.join('\n') + '\n');
console.log(out.join('\n'));
