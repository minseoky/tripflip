import json
SPR_END=" The figure is centred and fills most of the frame height. The whole figure is visible with a clear margin on every side and nothing cut off. The background is transparent."
BUST_END=" The view is from the front, showing the head and shoulders only, and the head fills most of the frame. The whole bust is visible with a clear margin on every side and nothing cut off. The background is transparent."
def rend(cols): return " A thick dark navy outline surrounds the figure, with flat cel shading, light from the upper left, and a saturated palette of %s." % cols
def sprite(noun,app,pose,cols):
    return "%s stands facing three-quarters to the right, drawn in a chibi style with a large head and a small body. %s %s" % (noun[0].upper()+noun[1:],app,pose)+SPR_END+rend(cols)
def bust(noun,app,pose,cols):
    return "A close-up bust portrait of %s looking straight at the viewer, drawn in a chibi style. %s %s" % (noun,app,pose)+BUST_END+rend(cols)

out={}
def add(id_,cap,pal,note): out[id_]=dict(caption=cap,palette=pal,note=note)

PH="The hair is a light violet bob with uneven short bangs. The face is round and pale peach, with two big yellow eyes with small dark pupils and a small nervous smile. "
HOOD=" The body wears an oversized medium violet hoodie with darker purple folds and a front pocket."
BOWL="a small round glass fishbowl with a single orange goldfish"
BASE=["#0b0a1a","#16163a","#4b2a7a","#7e3fcf","#c15eff","#ffe34d","#ffe9b0","#ffc27a","#fff8e8","#a8f0ff","#ff8a5c"]
decks={
 "tinfoil":dict(
  hat="On top of the head sits a tall pointed dome hat of crumpled silver aluminium foil, in light grey with white highlights.",
  prop="One hand carries %s." % BOWL,
  spose="The legs are short and dark navy, with small dark shoes.",
  bpose="The fishbowl is held up in front of the chest.",
  pal=BASE+["#9a9ab0","#d0d0dc","#5a5a6e"],cols="violet, purple, yellow, silver, orange and pale blue",
  note="은박 호일 모자+보라 후드+금붕어 어항"),
 "flat":dict(
  hat="On top of the head sits a round white sailor cap with a navy band.",
  prop="One hand carries %s, and the other arm holds a round silver-grey tray shield with a yellow spirit level tube across it." % BOWL,
  spose="The legs are short and dark navy, with small dark shoes.",
  bpose="The fishbowl is held up in front of the chest, with the edge of the shield beside it.",
  pal=BASE+["#9a9ab0","#d0d0dc","#2b4a8c"],cols="violet, purple, yellow, white, silver, navy and pale blue",
  note="세일러 모자+수평계 달린 쟁반 방패+어항"),
 "clerk":dict(
  hat="The head is bare with no hat.",
  prop="A grey shirt collar shows at the neck with a white name tag on the chest. One hand carries %s, and the other holds a small rubber stamp with a wooden handle and a red base." % BOWL,
  spose="The legs are short and dark navy, with small dark shoes.",
  bpose="The fishbowl is held up in front of the chest, with the stamp raised beside it.",
  pal=BASE+["#9a9ab0","#d0d0dc","#ff4d5e"],cols="violet, purple, yellow, grey, red, orange and pale blue",
  note="모자 없음, 사무 셔츠 칼라·이름표·도장+어항"),
 "nurse":dict(
  hat="On top of the head sits a small white nurse cap with a red cross.",
  prop="One hand carries %s, and the other holds a big syringe full of green liquid with a silver needle." % BOWL,
  spose="The legs are short and dark navy, with small dark shoes.",
  bpose="The fishbowl is held up in front of the chest, with the syringe raised beside it.",
  pal=BASE+["#d0d0dc","#ff4d5e","#8dffc9"],cols="violet, purple, yellow, white, green, orange and pale blue",
  note="간호모자+주사기+어항"),
}
for k,d in decks.items():
    app=PH+d["hat"]+HOOD+" "+d["prop"]
    add("player_"+k,sprite("a young person",app,d["spose"],d["cols"]),d["pal"],d["note"]+" 전신")
    if k=="tinfoil":
        add("portrait_haeseok",bust("a young person",app,d["bpose"],d["cols"]),d["pal"],"오해석 흉상(은박 모자)")

N={}
N["dr_bowl"]=("a small orange goldfish doctor",
 "The goldfish floats upright inside a large round glass bowl. It has a round orange body with a lighter pale orange belly, big round white eyes with black pupils behind tiny round glasses with thin gold frames, a small smug smile, and flowing translucent orange fins on both sides. Around its neck sits a white laboratory coat collar with two pale grey lapels. The glass bowl is a perfect circle of pale blue-white with a bright white highlight on the upper left, a flat water line near the top and a few small bubbles.",
 "The bowl sits on a short dark grey stand, and the fish faces slightly to the right.",
 "The bowl fills the frame behind the fish, and the fish faces forward.",
 ["#0b0a1a","#16163a","#ff8a5c","#ffc27a","#fff8e8","#d0d0dc","#9a9ab0","#a8f0ff","#5ec8f2","#ffe34d","#2e2e3a"],"orange, pale blue, white, grey and gold","어항 속 금붕어 의사(안경·흰 가운 칼라)")
N["tinfoil_grandpa"]=("an old fisherman",
 "On top of the head sits a tall pointed hat of crumpled silver aluminium foil, light grey with white highlights and darker blue-grey creases. The face is small and warm tan with a suspicious squint of narrow eyes under bushy white eyebrows, and a huge fluffy white beard covers the lower half of the face and the chest. The body wears a bright yellow raincoat with darker golden fold lines and big dark buttons. The hands hold a fat ball of red yarn.",
 "The hands hold the ball of red yarn in front of the belly. The legs are short and dark navy, with black rubber boots.",
 "The red yarn ball is held up in front of the chest.",
 ["#0b0a1a","#16163a","#ffe34d","#c48a4a","#ffc27a","#fff8e8","#d0d0dc","#9a9ab0","#5a5a6e","#ff4d5e","#a83d4f","#8b5a2b"],"yellow, white, silver, red and tan","은박 모자·흰 수염·노란 우비·빨간 털실 노인")
N["tuna_merchant"]=("a tuna merchant",
 "Instead of a human head it has a large rounded tuna fish head, deep blue-grey on top with a silver belly and a pale pink lower jaw, a big round white eye with a black pupil, a small gill slit and a wide flat mouth with a friendly smile. The body wears a teal apron with thin vertical yellow and white stripes over a white shirt. The arms carry a flat grey tray stacked with three round silver tin cans.",
 "The tray is held out in front of the belly with both hands. The legs are short and dark blue, with black shoes.",
 "The tray of cans is held up in front of the chest.",
 ["#0b0a1a","#16163a","#2b4a8c","#5a5a6e","#9a9ab0","#d0d0dc","#fff8e8","#ff7bf5","#1a7a6e","#35c6a0","#ffe34d","#ff8a5c"],"blue-grey, silver, pink, teal and yellow","참치 머리·줄무늬 앞치마·통조림 쟁반 상인")
N["flat_chair"]=("a plump middle-aged man",
 "On top of the head sits a round white sailor cap with a navy blue band. The face is round and warm yellow with small proud eyes and a big perfectly horizontal black moustache. The body is wide and round and wears a navy and white striped sailor shirt with a navy collar. The hands hold a giant yellow spirit level, a long flat bar with a clear tube and a green bubble in the middle.",
 "The giant level is held flat across the belly with both hands, and the chest is puffed out proudly. The legs are short and navy, with black shoes.",
 "The giant level is held flat across the chest.",
 ["#0b0a1a","#16163a","#2b4a8c","#fff8e8","#d0d0dc","#ffe34d","#ffe9b0","#ffc27a","#7fbf3a","#c48a4a"],"white, navy, yellow and green","세일러 모자·수평 콧수염 뚱보 회장+수준기")
N["drift_turtle"]=("a small sleepy sea turtle",
 "The head is round and sky blue with half-closed sleepy white oval eyes and small dark pupils. On top of the head sits a tiny pointed hat of crumpled silver aluminium foil. The body is flat and light blue with four short flippers. On the back sits a round brown shell with a pale tan rim, covered in bright stickers in white, yellow and red.",
 "The turtle stands on all four flippers, with its head slightly lowered.",
 "The head rises over the top of the shell, which shows at the bottom of the frame.",
 ["#0b0a1a","#16163a","#5ec8f2","#3a7bd5","#a8f0ff","#fff8e8","#d0d0dc","#9a9ab0","#8b5a2b","#c48a4a","#ffe34d","#ff4d5e"],"sky blue, brown, silver, white and yellow","은박 모자 쓴 졸린 거북(스티커 붙은 등딱지)")
N["deep_one_clerk"]=("a teal fish-person office worker",
 "The head is a rounded teal mushroom-shaped cap of hair above a flat yellow face with a wide mouth, big round glasses with thin grey frames, large pale eyes with tiny black pupils and a bored flat expression. The body wears a light grey polo shirt with a white name tag clipped to the chest and teal trousers. One hand holds a small round rubber stamp with a wooden handle.",
 "The stamp is held at the side of the body in one hand. The legs are slim and teal, with small black shoes.",
 "The stamp is held up in front of the chest.",
 ["#0b0a1a","#16163a","#0f3d3e","#1a7a6e","#35c6a0","#ffe34d","#ffe9b0","#fff8e8","#9a9ab0","#d0d0dc","#ff4d5e","#8b5a2b"],"teal, yellow, grey, white and red","청록 버섯 머리·안경·이름표 딥원 주무관+도장")
N["coffee_shoggoth"]=("a teal blob monster",
 "The body is a round, glossy egg-shaped blob of teal goo with a lighter mint highlight on the upper left and a darker green shadow at the bottom. Two huge round yellow eyes with tiny black pupils sit in the middle of the face, above a small orange nose and a wide jittery grin. On top of the head sits a small cream and orange cap. Four short blobby arms stick out of the sides, and each hand holds a white paper coffee cup with a brown lid.",
 "The blob rests on a wide flat base, with the cups raised out to the sides.",
 "Two of the coffee cups are raised beside the face.",
 ["#0b0a1a","#16163a","#0f3d3e","#1a7a6e","#35c6a0","#8dffc9","#ffe34d","#ff8a5c","#fff8e8","#ffe9b0","#8b5a2b"],"teal, mint, yellow, orange and cream","청록 젤리 몸·노란 큰 눈·커피컵 든 쇼고스")
N["nurse_tentacle"]=("a cheerful nurse",
 "On top of the head sits a small white nurse cap with a tiny red cross. Instead of hair, golden-yellow octopus tentacles with small pale suckers hang from under the cap and curl around the shoulders. The face is round and pale peach with big bright eyes with black pupils, rosy cheeks and a wide happy smile. The body wears a white nurse dress with a light grey collar. One hand holds a big syringe with a pale glass barrel full of bright green liquid and a silver needle.",
 "The syringe is held upright in the right hand while the left hand waves. The legs are short and white, with small light grey shoes.",
 "The syringe is held up beside the face.",
 ["#0b0a1a","#16163a","#ffe34d","#ffc27a","#ffe9b0","#fff8e8","#d0d0dc","#9a9ab0","#ff4d5e","#8dffc9","#ff8a5c"],"gold, white, pale peach, red and green","금빛 촉수 머리·간호모자·주사기 간호조무사")
N["patient_tuna"]=("a happy tuna patient",
 "The head is a rounded salmon-orange fish head with small ear-like fins at the sides, a cream face with two big black shiny eyes and a happy open smile. The body wears a loose mint-green hospital gown. One arm is a small cute pink tentacle that holds a pink grocery bag with a tiny yellow fish poking out of the top. The other arm is a short pale hand.",
 "The pink tentacle arm is raised and holds the bag, with the other hand resting at the side. The legs are short and pale, with small grey slippers.",
 "The pink bag is held up beside the face.",
 ["#0b0a1a","#16163a","#ff8a5c","#ffc27a","#fff8e8","#ffe9b0","#8dffc9","#35c6a0","#ff7bf5","#c15eff","#ffe34d","#9a9ab0"],"salmon orange, cream, mint, pink and yellow","연어색 참치 머리·환자복·분홍 촉수 팔 장바구니")
N["mi_go_it"]=("a sweating alien computer-room manager",
 "On top of the head sits a round white helmet with a teal rim. Under it the face is small with an orange pig-like snout, orange ear muffs at the sides, big pale eyes with tiny black pupils and a few blue sweat drops. The body is small and round in warm tan with pink crab claws for hands. A headset with a small black microphone hangs on one side, and a white lanyard with a card hangs on the chest.",
 "The two pink claws are raised in a nervous gesture. The legs are thin and dark brown, with small dark feet.",
 "The two pink claws are raised on both sides of the chest.",
 ["#0b0a1a","#16163a","#fff8e8","#d0d0dc","#1a7a6e","#35c6a0","#ff8a5c","#ffc27a","#c48a4a","#ff7bf5","#8b5a2b","#5ec8f2"],"white, teal, orange, tan and pink","흰 헬멧·돼지코·헤드셋 땀 흘리는 미고 전산실장")
N["star_spawn_intern"]=("a small purple creature",
 "The head is a round purple egg shape in medium violet with a darker purple shadow, with tall white oval eyes with tiny dark pupils and heavy dark circles beneath them, and a small short bundle of tentacles hanging under the face like a beard. The body wears an oversized dark grey suit with a white shirt and a thin red tie. The arms hold a tall stack of white papers in one hand and a white paper coffee cup in the other.",
 "The papers are held against the chest and the cup is held out to the side, and the shoulders are slumped. The legs are short and dark grey, with small black shoes.",
 "The tall stack of papers is held up in front of the chest and the cup is held beside it.",
 ["#0b0a1a","#16163a","#4b2a7a","#7e3fcf","#c15eff","#fff8e8","#d0d0dc","#5a5a6e","#2e2e3a","#ff4d5e","#8b5a2b"],"violet, purple, white, grey and red","보라 달걀 몸·다크서클·서류 더미·커피 든 인턴")
for s,(noun,app,sp,bp,pal,cols,note) in N.items():
    add("master_"+s,sprite(noun,app,sp,cols),pal,note+" 전신")
    add("portrait_"+s,bust(noun,app,bp,cols),pal,note+" 흉상")
json.dump(out,open("/home/agent/work/rlyeh/data/rd/chars_npc.json","w"),ensure_ascii=False,indent=1)

pal32=set("#"+l.strip().lower() for l in open("/home/agent/work/tripflip/palette/trip32.hex") if l.strip())
print(len(out))
for k,v in out.items():
    n=len(v["caption"].split())
    b=[w for w in ["pixel","sprite","64x64","image","picture","possibly"] if w in v["caption"].lower()]
    p=[c for c in v["palette"] if c not in pal32]
    print("FAIL" if not 120<=n<=200 or b or p or len(v["palette"])>14 else "ok",k,n,b,p,len(v["palette"]))
