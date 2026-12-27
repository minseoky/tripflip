p = 'src/client/coinrender.js'
s = open(p).read()
add = """/** 호버·선택·미리보기에서 코인이 살짝 좌우로 흔들리는 프레임(옆면 3·9 와 세움 12 는 절대 지나지 않아 납작한 막대/타원이 보이지 않는다). */
const ROCK = Object.freeze([0, 0, 0, 0, 1, 2, 2, 1, 0, 0, 0, 0, 11, 10, 10, 11]);
export const idleSpinFrame = (t, unit = 4) => ROCK[Math.floor(Math.max(0, t) / unit) % ROCK.length];

export const frameSide"""
s = s.replace("export const frameSide", add, 1)
open(p, 'w').write(s)
reps = {
    'src/client/scenes/shop.js': [("Math.floor(t / 4) % 12 : 0, hover: hot", "idleSpinFrame(t) : 0, hover: hot")],
    'src/client/scenes/pouchview.js': [("hov && !ctx.cycle.reduceFx ? Math.floor(t / 4) % 12 : 0", "hov && !ctx.cycle.reduceFx ? idleSpinFrame(t) : 0")],
    'src/client/scenes/reward.js': [("Math.floor(chosen.t / 4) % 12, clock", "idleSpinFrame(chosen.t), clock")],
    'src/client/scenes/codex.js': [("ctx.cycle.reduceFx ? 0 : Math.floor(t / 6) % 12;", "ctx.cycle.reduceFx ? 0 : idleSpinFrame(t, 6);")],
    'src/client/scenes/event.js': [("Math.floor(t / 5) % 12, scale", "idleSpinFrame(t, 5), scale")],
    'src/client/scenes/rest.js': [("Math.floor(rs.t / 4) % 12, clock", "idleSpinFrame(rs.t), clock")],
    'src/client/runscreens/picker.js': [("Math.floor(tick / 4) % 12 : 0", "idleSpinFrame(tick) : 0")],
    'src/client/meta/draw.js': [("hover ? Math.floor(t / 4) % 12 : 0", "hover ? idleSpinFrame(t) : 0")],
    'src/client/meta/unlockcards.js': [("Math.floor(t / 5) % 12, clock", "idleSpinFrame(t, 5), clock")],
}
for f, rs in reps.items():
    s = open(f).read()
    for a, b in rs:
        assert a in s, (f, a)
        s = s.replace(a, b)
    imp = "import { idleSpinFrame } from '../coinrender.js';\n"
    i = s.index('\nimport ') + 1
    s = s[:i] + imp + s[i:]
    open(f, 'w').write(s)
print('ok')
