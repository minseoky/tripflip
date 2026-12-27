p = 'src/client/scenes/settings.js'
s = open(p).read()

old = "      ui.tipRegion({ x: rf.x, y: rf.y, w: 160, h: 24 }, '번쩍임·글리치·화면 흔들림·팔레트 순환을 끄거나 줄여요.', 'rf');"
new = "      ui.tipRegion({ x: rf.x, y: rf.y, w: 160, h: 24 }, '켜면: 화면 흔들림·글리치·색수차가 사라지고, 피격 흰 번쩍임은 테두리 링으로 바뀌어요. 배경 색 순환·물결·별 깜빡임은 멈추고, 코인 흐림 구간과 사망 연출은 단순해져요. 연출 속도와는 별개예요.', 'rf');"
assert old in s
s = s.replace(old, new)

old = "      cap('번쩍임·글리치·흔들림·색 순환을 줄여요', 168);"
new = """      cap('번쩍임·글리치·흔들림·색 순환을 줄여요', 168);
      drawRfPreview(g);"""
assert old in s
s = s.replace(old, new)

old = "  return {\n    enter(_c, p) {"
new = """  /** 효과 줄이기 미리보기(DY-35): 꺼져 있으면 색 띠가 흐르고 글리치 조각이 가끔 어긋나며, 켜면 같은 그림이 멈춘다. 번쩍임 없음(≤1.5Hz 이동만). */
  function drawRfPreview(g) {
    const bx = 452;
    const by = 164;
    const on = s().reduceFx;
    drawPanel(g, 'ui_frame_dark', bx, by, 88, 26, { slice: 5 });
    const cyc = [9, 24, 27, 17, 13, 20];
    const k = on ? 0 : Math.floor(t / 8);
    for (let i = 0; i < 10; i++) { g.fillStyle = PAL[cyc[(i + k) % 6]]; g.fillRect(bx + 4 + i * 6, by + 5, 6, 4); }
    const jit = !on && t % 60 < 3 ? 3 : 0;
    g.fillStyle = PAL[13]; g.fillRect(bx + 4 + jit, by + 12, 18, 4);
    g.fillStyle = PAL[9]; g.fillRect(bx + 4 - jit, by + 16, 18, 3);
    drawText(g, on ? '정지' : '미리보기', bx + 84, by + 12, { font: 'sm', align: 'right', color: on ? C.lime_3 : C.mauve_2, shadow: true });
  }

  return {
    enter(_c, p) {"""
assert old in s
s = s.replace(old, new, 1)
open(p, 'w').write(s)
print('ok')
