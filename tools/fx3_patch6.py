p = 'src/client/style.css'
s = open(p).read()
reps = [
    # 카드: 시안 평면 → 게임 UI 와 같은 보라 베벨(DY-27)
    ("background: var(--slate); color: var(--paper);\n  box-shadow: 0 0 0 calc(2px * var(--k)) var(--fog), 0 0 0 calc(4px * var(--k)) var(--ink),",
     "background: #261a66; color: var(--paper);\n  box-shadow: inset 0 0 0 calc(2px * var(--k)) #3b2d8f, 0 0 0 calc(2px * var(--k)) var(--neon), 0 0 0 calc(4px * var(--k)) var(--ink),"),
    (".tab[aria-selected=\"true\"] { color: var(--ink); background: var(--cyan); box-shadow: inset 0 0 0 2px var(--paper); }",
     ".tab[aria-selected=\"true\"] { color: var(--paper); background: #7a4fe0; box-shadow: inset 0 0 0 2px var(--neon), inset 0 calc(3px * var(--k)) 0 0 rgba(255, 255, 255, .18); }"),
    (".field span { display: block; margin-bottom: 4px; color: var(--cyan); }", ".field span { display: block; margin-bottom: 4px; color: #c8a8ff; }"),
    ("background: var(--deep); border: 0; box-shadow: inset 0 0 0 2px var(--cyan); border-radius: 0; -webkit-user-select: text;",
     "background: #140c33; border: 0; box-shadow: inset 0 0 0 2px var(--neon); border-radius: 0; -webkit-user-select: text;"),
    ("accent-color: var(--cyan); flex: none; }", "accent-color: var(--neon); flex: none; }"),
    ("color: var(--paper); background: #3b2d8f; border: 0; border-radius: 0; cursor: pointer;\n  box-shadow: inset 0 0 0 2px var(--cyan), 0 calc(3px * var(--k)) 0 0 var(--ink);",
     "color: var(--paper); background: #6a42d0; border: 0; border-radius: 0; cursor: pointer;\n  box-shadow: inset 0 0 0 2px var(--neon), inset 0 calc(3px * var(--k)) 0 0 rgba(255, 255, 255, .18), 0 calc(3px * var(--k)) 0 0 var(--ink);"),
    (".btn:hover { background: #7a4fe0;", ".btn:hover { background: #8a5ff0;"),
    (".btn:active { transform: translateY(2px); box-shadow: inset 0 0 0 2px var(--cyan), 0 1px 0 0 var(--ink); }", ".btn:active { transform: translateY(2px); box-shadow: inset 0 0 0 2px var(--neon), 0 1px 0 0 var(--ink); }"),
]
for a, b in reps:
    assert a in s, a[:50]
    s = s.replace(a, b)
open(p, 'w').write(s)
print('ok')
