"""Plan de tournage ultra-réaliste de l'épisode 4 (Higgsfield / Seedance 2.5).
Chaque plan : [début, fin] en images (30 i/s) dans le film Ep4, texte du plan, références, synchro labiale éventuelle."""
import json, math
STYLE = ("Ultra-realistic cinematic film still motion, ancient Near East around 1700 BC, natural light, "
         "35mm film look, shallow depth of field, highly detailed skin and fabric, no text, no subtitles, no modern objects.")
RACHI_STYLE = ("Ultra-realistic cinematic film, medieval France around 1090 AD, candlelit stone study in Troyes, "
               "35mm film look, warm candle light, highly detailed, no text overlay, no subtitles.")
C = {
 'yossef': "Yossef, 39, handsome Hebrew man serving as viceroy of Egypt, clean-shaven, short black hair, white pleated linen robe, broad gold and turquoise collar necklace, gold armbands",
 'yaakov': "Yaakov, a very old patriarch with a long white beard, white head cloth, purple wool robe with cream stripes, kind tired eyes",
 'binyamin': "Binyamin, the youngest brother, a beardless young man with brown hair, sky-blue robe",
 'yehouda': "Yehouda, strong broad-shouldered man about 45 with a full dark beard, ochre robe with dark red stripes, cream head cloth",
 'reouven': "Reouven, the eldest brother, about 47, full brown beard, no head cloth, deep red robe with a gold stripe",
 'chimon': "Chimon, about 46, full black beard, dark green robe, dark head cloth",
 'levi': "Levi, about 45, short black beard, navy blue robe, dark grey head cloth",
 'menache': "Menache, Yossef's son, a young Egyptian-dressed man about 20, white linen kilt and tunic with a blue sash, short black hair",
 'rachi': "Rachi, an 11th-century French Jewish scholar about 60, grey-white beard, dark red cap, dark blue wool robe, writing with a goose quill on parchment",
 'brothers': "the ten Hebrew brothers, bearded shepherds in long wool robes of clearly different colours (red, dark green, navy blue, ochre, light blue, teal, purple, olive green, orange-red, golden yellow) with simple head cloths",
}
P = []
def shot(a, b, text, refs=(), lips=None, rachi=False, reuse=None):
    P.append(dict(a=a, b=b, text=text, refs=list(refs), lips=lips, rachi=rachi, reuse=reuse))
R = lambda a, b, text, refs=('rachi',), lips=None: shot(a, b, text, refs, lips, True)

# --- Scène 0 : le rappel
shot(0, 300, 'intro', reuse='a03b21db-aecc-46ed-abab-a7e51e85c8b1')
shot(300, 467, "Inside a vast Egyptian palace hall with painted columns, the ten brothers bow down to the ground before the governor standing on a raised dais. Slow push-in on the governor's face: he recognises them, a flicker of emotion; they do not recognise him.", ('yossef', 'brothers'))
shot(467, 709, "A dark stone prison cell lit by a single beam of light from a small barred window. The ten brothers sit on the floor, exhausted and worried, as time passes; on the third day the heavy wooden door opens and an Egyptian guard calls them out.", ('brothers',))
# --- Scène 1 : le marché de Yossef
shot(709, 1023, "Palace hall. Over-the-shoulder shot from behind the kneeling brothers: the governor on his dais speaks to them with authority, an interpreter beside him; the brothers listen anxiously.", ('yossef', 'menache', 'brothers'))
R(1023, 1247, "Rachi sits at his wooden desk by candlelight, reading a Hebrew scroll and writing a commentary with a goose quill, thoughtful.")
shot(1247, 1471, "Two quick images: the heavy door of an Egyptian prison, then Hebrew brothers carrying grain sacks home to a hungry family in a tent in Canaan, children running to meet them.", ('brothers',))
shot(1471, 1661, "Close-up of the governor of Egypt speaking firmly to the brothers in the palace hall.", ('yossef',), lips='e4s01_03_yossef')
R(1661, 1850, "Rachi at his desk looks up from his book and explains, raising one finger, candlelight on his face.", lips='e4s01_04_rachi')
R(1850, 2039, "Extreme close-up: a goose quill writes three Hebrew letters on parchment by candlelight, then Rachi smiles softly.")
shot(2039, 2156, "The kneeling brothers nod together in agreement, heads bowed, in the palace hall.", ('brothers',))
# --- Scène 2 : nous sommes coupables
shot(2156, 2514, "In a corner of the palace hall the ten brothers huddle together whispering with remorse, heads low, one of them speaking sadly to the others; the governor watches from his dais in the background.", ('brothers', 'yossef'))
R(2514, 2794, "Rachi opens a large old book next to a scroll, compares two texts, nodding.")
R(2794, 3042, "Rachi taps the parchment with his quill while explaining; then a cut to dark storm clouds gathering over a desert, a calamity already arriving.")
shot(3042, 3280, "Medium close-up of Reouven reproaching his brothers with anger and pain in the palace hall.", ('reouven',), lips='e4s02_04_reouven')
shot(3280, 3588, "Night in a tent in Canaan: old Yaakov sits alone by an oil lamp, weeping silently, holding a torn coloured tunic.", ('yaakov',))
shot(3588, 3764, "The governor on his dais listens to the brothers, his eyes glistening with tears he hides; the young interpreter stands between them.", ('yossef', 'menache'))
R(3764, 3986, "Rachi writes by candlelight, then pauses and looks into the flame, smiling at a revelation.")
shot(3986, 4208, "The young interpreter Menache translates between the brothers and the governor; close on the governor, who understands every Hebrew word without showing it.", ('menache', 'yossef'))
# --- Scène 3 : les larmes de Yossef
shot(4208, 4546, "The governor turns away from the brothers, walks into a quiet side chamber of the palace and weeps alone, his back to the hall, hand over his face.", ('yossef',))
shot(4546, 4777, "The governor returns composed. Egyptian guards take Chimon by the arms and tie his wrists with a rope in front of his worried brothers, without violence.", ('yossef', 'chimon', 'brothers'))
R(4777, 5000, "Rachi reads attentively, frowning, then writes a long note.")
shot(5000, 5246, "An empty dry well in the desert at dusk with a torn coloured tunic lying beside it; then two brothers, Chimon and Levi, standing apart, separated by Egyptian guards.", ('chimon', 'levi'))
shot(5246, 5396, "The brothers leave the palace looking back sadly; behind them Chimon stands alone behind prison bars.", ('brothers', 'chimon'))
shot(5396, 5696, "As soon as the brothers are gone, a guard unlocks Chimon's cell, frees him and brings him bread and water; Chimon eats, surprised.", ('chimon',))
# --- Scène 4 : l'argent dans le sac
shot(5696, 6057, "A royal Egyptian granary full of golden wheat: servants fill the brothers' sacks with grain and secretly slip a small leather money pouch into each sack; the brothers load the sacks on donkeys and leave.", ('brothers',))
shot(6057, 6380, "Night at a desert inn by a fire. Levi opens his grain sack to feed his donkey and discovers a leather money pouch on top of the grain; shock on his face.", ('levi',))
R(6380, 6678, "Rachi turns the pages of a book, explains calmly with an open hand, candles flickering.", lips='e4s04_02_rachi')
shot(6678, 6800, "Close-up of Levi holding up the money pouch, shouting to his brothers by the fire at night.", ('levi',), lips='e4s04_03_levi')
shot(6800, 6932, "Close-up of silver pieces spilling from a leather pouch onto golden wheat inside a sack, firelight.", ())
shot(6932, 7058, "The brothers' terrified faces by firelight at night, looking at each other in silence.", ('brothers',))
R(7058, 7360, "Rachi at his desk, serious, then a cut to an imagined scene: Egyptian soldiers pointing at the brothers as thieves.")
# --- Scène 5 : le retour chez Yaakov
shot(7360, 7510, "A caravan of nine brothers with loaded donkeys arrives at a tent camp in the hills of Canaan; old Yaakov and young Binyamin come out of the tent to meet them.", ('yaakov', 'binyamin', 'brothers'))
shot(7510, 7825, "Outside the tent, Yehouda tells old Yaakov what happened in Egypt, seen partly from behind; Yaakov listens worried, Binyamin at his side.", ('yehouda', 'yaakov', 'binyamin'))
shot(7825, 8011, "Over-the-shoulder shot: Reouven continues the account to his father, gesturing; Yaakov's face darkens.", ('reouven', 'yaakov'))
R(8011, 8348, "Rachi writes a word, then a cut to an ancient bustling caravan market with merchants travelling with goods on camels.")
shot(8348, 8610, "In front of the tent the brothers empty their sacks of grain: in each pile of wheat lies a tied money purse; they freeze.", ('brothers',))
shot(8610, 8742, "Yaakov and his sons stare at the purses in the grain, fear spreading on their faces.", ('yaakov', 'brothers'))
# --- Scène 6 : vous m'avez privé de mes enfants
shot(8742, 9039, "Old Yaakov holds young Binyamin close against him and cries out in grief to his sons.", ('yaakov', 'binyamin'), lips='e4s06_01_yaakov')
R(9039, 9383, "Rachi reflects, chin in hand, then a cut to old Yaakov looking at his sons with suspicion and sorrow.", ('rachi', 'yaakov'))
shot(9383, 9572, "Reouven kneels before Yaakov, offering his two young sons standing beside him, pleading.", ('reouven', 'yaakov'))
shot(9572, 9931, "Profile of old Yaakov refusing, his white hair in the wind, one arm around Binyamin, deep sadness.", ('yaakov', 'binyamin'))
R(9931, 10347, "Rachi shakes his head gently while reading, a faint smile, then writes.", lips='e4s06_05_rachi')
# --- Scène 7 : la famine continue
shot(10347, 10663, "Seasons pass over the hills of Canaan: fields dry up, the earth cracks, the last grain sack empties; a woman of the family holds up an empty clay jar.", ('yaakov',))
R(10663, 10900, "Rachi reads by candlelight, raises his eyebrows, explaining.")
shot(10900, 11166, "Camels drinking their fill at a stone well, then an empty bread basket on a table in a tent.", ())
shot(11166, 11538, "Inside the tent: old Yaakov asks his sons to go back to Egypt; Yehouda stands before him and answers firmly, shaking his head.", ('yaakov', 'yehouda'))
R(11538, 11830, "Rachi writes, then points to two words on the parchment.")
shot(11830, 12118, "At an ancient city gate, elders sit as witnesses while a man solemnly warns another man.", ())
shot(12118, 12264, "Old Yaakov reproaches his sons, hurt and tired.", ('yaakov',))
shot(12264, 12563, "The brothers answer their father all at once, gesturing, explaining they had no choice.", ('brothers', 'yaakov'))
R(12563, 12840, "Rachi smiles while reading a midrash, amused.")
shot(12840, 13126, "In an ancient workshop, carved wooden cradles of different woods; slow camera move over them.", ())
# --- Scène 8 : la garantie de Yehouda
shot(13126, 13377, "Yehouda approaches old Yaakov, kneels before him and takes his hands, speaking earnestly.", ('yehouda', 'yaakov'), lips='e4s08_01_yehouda')
shot(13377, 13762, "Old Yaakov's sad face slowly brightens; a soft warm golden light falls on him from above.", ('yaakov',))
R(13762, 13990, "Rachi weighs two ideas with his hands, like a balance.")
shot(13990, 14224, "Binyamin standing uncertain, then a hungry family in Canaan with empty bowls.", ('binyamin',))
shot(14224, 14456, "Close-up of Yehouda, hand on his heart, making a solemn pledge to his father.", ('yehouda',), lips='e4s08_04_yehouda')
R(14456, 14728, "Rachi writes a short line, solemn.")
shot(14728, 15071, "Yehouda gestures toward the road to Egypt; the brothers nod; far away Chimon waits behind prison bars.", ('yehouda', 'brothers', 'chimon'))
# --- Scène 9 : le cadeau et l'argent double
shot(15071, 15490, "Old Yaakov gives instructions; his sons fill a wooden chest with gifts: small jars of balm and honey, bundles of spices, pistachios and almonds.", ('yaakov', 'brothers'))
R(15490, 15844, "Rachi thinks, then writes as if finding good advice.")
shot(15844, 16169, "Harvest time in Canaan: people singing and dancing in golden fields and vineyards with baskets of fruit.", ())
R(16169, 16564, "Rachi leans over an old dictionary manuscript, on his desk lie pistachios and ripe peaches; he shrugs with an honest smile.", lips='e4s09_04_rachi')
shot(16564, 16770, "Old Yaakov hands two heavy silver purses to Yehouda.", ('yaakov', 'yehouda'))
shot(16770, 17093, "An Egyptian steward counts silver pieces on a table, puzzled.", ())
shot(17093, 17281, "Old Yaakov places his hand on Binyamin's shoulder and entrusts him to his brothers, a long silence.", ('yaakov', 'binyamin', 'yehouda'))
# --- Scène 10 : la prière de Yaakov
shot(17281, 17521, "At dawn in front of the tent, old Yaakov raises his hands to the sky in prayer for his sons.", ('yaakov',), lips='e4s10_01_yaakov')
R(17521, 17784, "Rachi closes his eyes, a hand on the book, reverent.")
R(17784, 18000, "Rachi explains gently, candlelight.")
shot(18000, 18208, "A soft golden light from the sky surrounds praying old Yaakov.", ('yaakov',))
R(18208, 18450, "Rachi reads a long list in a book, his face full of compassion.")
shot(18450, 18747, "Memories of a hard life: Rachel's tomb, a stone pillar by the road at dusk, then a torn coloured tunic, then an empty prison cell.", ())
R(18747, 18950, "Rachi raises his eyes, moved.")
shot(18950, 19147, "A prison door opens with light pouring in; Chimon steps out free.", ('chimon',))
shot(19147, 19319, "Close-up profile of old Yaakov, a tear running down his cheek.", ('yaakov',))
R(19319, 19530, "Rachi writes slowly, sad.")
shot(19530, 19730, "An empty tent interior with three empty sleeping mats, wind moving the curtain.", ())
# --- Scène 11 : le départ et la leçon
shot(19730, 20094, "Dawn in Canaan: the brothers with Binyamin load donkeys with the gift chest and leave; old Yaakov stays alone and waves, tears in his eyes.", ('yaakov', 'binyamin', 'brothers'))
R(20094, 20320, "Rachi unrolls an Aramaic Targum scroll next to his Bible.")
shot(20320, 20546, "Yehouda gently leads Binyamin by the shoulder, speaking kindly to him.", ('yehouda', 'binyamin'))
shot(20546, 20974, "The caravan on a desert road; Yehouda walks protectively beside Binyamin.", ('yehouda', 'binyamin', 'brothers'))
shot(20974, 21285, "Old Yaakov alone in front of his tent, praying, a soft golden light on him.", ('yaakov',))
shot(21285, 21473, "Eleven brothers approach the gates of the great Egyptian city.", ('brothers', 'binyamin'))
shot(21473, 21643, "Yossef at an arched palace window watches the distant caravan approaching; slow fade to black.", ('yossef',))

for i, s in enumerate(P):
    s['i'] = i
    s['secs'] = round((s['b'] - s['a']) / 30, 2)
    s['dur'] = max(4, math.ceil((s['b'] - s['a']) / 30))
    who = '. '.join(C[r] for r in s['refs'] if r in C)
    s['prompt'] = None if s['reuse'] else ((RACHI_STYLE if s['rachi'] and s['refs'] == ['rachi'] else STYLE) + ' ' + s['text'] + (' Characters: ' + who + '.' if who else ''))
    if s['rachi'] and s['refs'] == ['rachi']:
        s['prompt'] += ' ' + C['rachi'] + '.'
    s['job'] = s['reuse']; s['status'] = 'done' if s['reuse'] else 'todo'
assert all(P[k]['b'] == P[k+1]['a'] for k in range(len(P)-1)) and P[-1]['b'] == 21643, [ (p['a'],p['b']) for p in P]
json.dump(dict(chars=C, shots=P), open('realiste/plan.json', 'w'), ensure_ascii=False, indent=1)
print(len(P), 'plans ;', sum(s['dur'] for s in P if not s['reuse']), 's à générer ;', sum(1 for s in P if s['lips']), 'synchro labiale')
