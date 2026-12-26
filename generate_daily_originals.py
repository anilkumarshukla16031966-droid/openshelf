#!/usr/bin/env python3
"""Generate three original illustrated short reads for the legacy Node/Render OpenShelf repo.
Filters numeric Gutenberg IDs against the vetted safe ID list, appends three original
books, and writes their HTML/SVG assets under public/.
"""
import datetime as dt, html, json, os, random
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
CATALOG=ROOT/'catalog.json'
SAFE=ROOT/'scripts'/'safe_gutenberg_ids.json'
COVERS=ROOT/'public'/'covers'; STORIES=ROOT/'public'/'stories'
THEMES=[
 dict(title='The Bell Beneath the Orchard',place='an old orchard above the river',role='apprentice bellmaker',object='a silver bell with no clapper',signal='it rang only when someone nearby had forgotten a promise',clue='a ribbon tied to the oldest tree',truth='the promise had been made by the whole village',trial='a storm broke the footbridge on market morning',ending='neighbors carried baskets and children across together',lesson='a promise is kept by what people do next',colors=['#183f4b','#d7ae65','#8ba675']),
 dict(title='The Paper Moon of Willow Lane',place='a narrow lane where the roofs nearly touched',role='young printmaker',object='a paper moon painted in indigo ink',signal='its silver marks changed whenever someone told the truth',clue='a missing line in the oldest town map',truth='the map had been left unfinished to welcome a new neighbor',trial='the lane flooded before the lantern festival',ending='neighbors raised a bright path from spare doors and planks',lesson='a place belongs to everyone who helps care for it',colors=['#222d58','#e9d8a2','#8799ba']),
 dict(title='The River That Kept a Secret',place='a bend in the river beyond the mill',role='apprentice navigator',object='a compass whose needle pointed toward music',signal='the current hummed whenever the water was in danger',clue='three notes scratched beneath an old footbridge',truth='a spring was blocked by fallen stones',trial='a dry summer left the mill and gardens without water',ending='the town cleared the spring and shared its flow fairly',lesson='listening closely can reveal what a map cannot',colors=['#234957','#dfc27d','#6ea99a']),
 dict(title='The Greenhouse at the Edge of Snow',place='a glasshouse on the last hill above town',role='quiet greenhouse keeper',object='a seed tin marked with a star',signal='one leaf opened whenever someone offered help freely',clue='footprints ending at the locked greenhouse gate',truth='the keeper had been leaving seeds for struggling families',trial='an early frost threatened every garden in the valley',ending='neighbors planted the seeds together in sheltered windows',lesson='small kindness grows when it is shared',colors=['#23453c','#d8b86a','#9ab58c']),
 dict(title='The Lighthouse of Small Hours',place='a harbor hidden behind black cliffs',role='night-shift lighthouse assistant',object='a brass shutter with a star-shaped hole',signal='the beam made a different star when a boat needed help',clue='a tide chart with one hour crossed out',truth='the mark showed a safe channel known to local fishers',trial='fog covered the harbor as a small boat lost its engine',ending='the fishing fleet followed the star and guided the boat home',lesson='old knowledge shines brightest when passed on',colors=['#17394d','#f0cd7c','#719aa0']),
 dict(title='A Clock for the Quiet House',place='a boarding house beside the railway gardens',role='young clock repairer',object='a pocket watch that ran backward for one minute',signal='it reversed whenever someone hid an important worry',clue='a note tucked behind the watch face',truth='the housemates needed to talk before a shared decision',trial='the boarding house was about to be sold without its residents',ending='the residents gathered their skills and made a plan together',lesson='honesty gives a community time to choose',colors=['#354454','#d9b76d','#92a994']),
 dict(title='The Map of Borrowed Stars',place='a mountain village under a clear night sky',role='junior mapmaker',object='a folded chart dotted with copper stars',signal='one star vanished whenever a traveler felt lost',clue='a blank space where the oldest trail should be',truth='a safer footpath had replaced the old trail after a landslide',trial='a storm separated two hikers from their guide',ending='the mapmaker followed the new path and brought them to shelter',lesson='good maps change when the world changes',colors=['#243456','#e7c676','#8294b6']),
 dict(title='The Library of Unsent Letters',place='a little library above the town post office',role='young library helper',object='a blue envelope with no address',signal='it grew warm when someone wished they had said thank you',clue='a stack of letters written but never delivered',truth='neighbors had quietly helped one another for years',trial='a flood damaged the post office and scattered the letters',ending='the library hosted a gathering for thanks spoken aloud',lesson='kind words are most useful when they reach someone',colors=['#314b68','#e8cc86','#9b8296']),
 dict(title='The Orchard of Second Chances',place='a hillside orchard after the harvest',role='young cider-maker',object='a wooden measure carved with two marks',signal='it showed two answers when a mistake could be repaired',clue='a crate of bruised apples behind the press',truth='the apples were sound, only too small for the market',trial='the press broke on the day of the winter fair',ending='a shared feast turned the small apples into something welcome',lesson='a setback can become useful when people look again',colors=['#4a3d36','#d9a65b','#8ca071']),
 dict(title='The Train That Waited for Rain',place='a dry station at the end of a prairie line',role='young station keeper',object='a tin whistle that sounded before rain',signal='its note returned whenever clouds were carrying water',clue='a faded timetable with a stop no one remembered',truth='the old water tower still stood beyond the grass',trial='a passing train ran short of water during a heat wave',ending='the town reopened the tower and shared it with the travelers',lesson='useful things deserve a second look before they are forgotten',colors=['#3f4c54','#e2b66d','#8c9f8a']),
 dict(title='The Door in the Rain Museum',place='a small museum on a street of bright shop windows',role='young museum guide',object='a painted wooden door with no house attached',signal='its keyhole showed a different room after every rain',clue='a child’s drawing tucked into the frame',truth='the neighborhood wanted a place where everyone could meet',trial='the museum nearly closed when its roof began to leak',ending='shopkeepers helped mend the roof and opened a community room',lesson='a home can be made wherever people welcome one another',colors=['#59464c','#dfb978','#7a9c8d']),
 dict(title='The Kite That Found the Valley',place='a windy valley between two farms',role='young kite-maker',object='a red kite with a stitched silver tail',signal='it tugged toward whoever needed company',clue='a thread caught on the hillside grass',truth='a lonely shepherd had been mending the kite for children',trial='the footbridge washed out before the spring gathering',ending='the kite helped rescuers spot a safe crossing',lesson='a small sign can bring people together',colors=['#3b5772','#e6b766','#91aa8b']),
 dict(title='The Lantern in the Blue Station',place='a quiet station at the edge of a forest',role='young signal keeper',object='a blue lantern with a cracked glass pane',signal='it glowed whenever someone was waiting for news',clue='a train ticket pressed inside an old timetable',truth='two families had been trying to find each other for years',trial='the last train was delayed by a fallen branch',ending='the station keeper guided both families to the same warm room',lesson='patience can turn a delay into a meeting',colors=['#283f58','#e4c26e','#7c9c8e']),
]
NAMES=['Mira','Jonah','Tess','Arun','Nell','Cal','Iris','Sam','Lena','Theo','Asha','Robin']

def svg_scene(label,pal,i):
 bg,gold,green=pal;x=120+i*115
 return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 230" role="img" aria-label="{html.escape(label)}">'
  f'<rect width="720" height="230" fill="{bg}"/><circle cx="568" cy="55" r="34" fill="{gold}"/>'
  f'<path d="M0 165Q170 90 330 165T720 145V230H0Z" fill="{green}"/><path d="M0 198Q180 132 360 194T720 177V230H0Z" fill="{gold}" opacity=".7"/>'
  f'<path d="M{x} 170V85m-30 25q30-48 60 0m-65 48q35-32 70 0" fill="none" stroke="#fff5dd" stroke-width="7" stroke-linecap="round"/>'
  f'<text x="26" y="218" fill="#fff8e8" font-size="15" font-family="Georgia,serif">{html.escape(label[:78])}</text></svg>')

def cover_svg(title,pal):
 bg,gold,green=pal; words=title.split(); lines=[]; line=''
 for w in words:
  if len((line+' '+w).strip())>19 and line: lines.append(line);line=w
  else: line=(line+' '+w).strip()
 if line: lines.append(line)
 text=''.join(f'<text x="300" y="{112+i*58}" text-anchor="middle" fill="#fff8e8" font-family="Georgia,serif" font-size="{40 if len(w)<17 else 33}">{html.escape(w)}</text>' for i,w in enumerate(lines[:4]))
 return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900"><defs><linearGradient id="bg" x2="0" y2="1"><stop stop-color="{bg}"/><stop offset="1" stop-color="{green}"/></linearGradient></defs>'
  f'<rect width="600" height="900" fill="url(#bg)"/><circle cx="490" cy="260" r="95" fill="{gold}" opacity=".25"/>{text}'
  f'<circle cx="300" cy="525" r="150" fill="{gold}" opacity=".18"/><path d="M90 680Q200 535 300 660T520 640" fill="none" stroke="{green}" stroke-width="30" stroke-linecap="round"/>'
  f'<path d="M300 665V360m-72 110q72-112 144 0m-150 90q78-68 156 0" fill="none" stroke="{gold}" stroke-width="17" stroke-linecap="round"/>'
  '<text x="300" y="815" text-anchor="middle" fill="#fff5dc" font-family="Arial,sans-serif" font-size="17" letter-spacing="3">AN ORIGINAL OPEN SHELF STORY</text></svg>')

def make_book(day,slot,theme):
 rng=random.Random(day.toordinal()*37+slot*7919); name=rng.choice(NAMES)
 title=theme['title'] if slot==0 else theme['title'].replace('The ','The '+rng.choice(['Hidden','Golden','Quiet','Brave'])+' ',1)
 if slot==2: title=f"{theme['title']} — {name}'s Discovery"
 bid=f"os-daily-{day.strftime('%Y%m%d')}-{slot+1:02d}"; p=theme
 paras=[
 f"On the first clear morning of the season, {name} arrived at {p['place']} before anyone else. As a {p['role']}, {name} had learned to notice the details that hurried people missed: a loose hinge, a changed footprint, a small turn in the wind.",
 f"Near sunset, {name} found {p['object']}. It was tucked where rain could not reach it. When {name} lifted it, {p['signal']}. The discovery was not frightening, exactly, but it made the familiar place feel newly awake.",
 f"The next day, {name} asked the people who knew the place best. Each remembered a different piece: a sound from years ago, a door left open, or a path that used to be safe. Their memories did not fit together yet, so {name} wrote each one down instead of deciding too soon.",
 f"By afternoon, the search led to {p['clue']}. Beneath it lay a second sign, careful and small. It connected the first clue to a choice someone had made long ago. {name} began to understand that the mystery was not asking for a culprit; it was asking for attention.",
 f"Then came the harder truth: {p['truth']}. {name} had expected a simple answer, but the real story held more than one point of view. The people involved had been trying to protect something important, and their silence had made the problem harder to see.",
 f"That evening, {name} gathered the neighbors and explained what the clues showed. No one was blamed. Instead, each person was asked what they could offer now. There were pauses, questions, and an honest apology. The plan that emerged belonged to everyone, not just the person who found the first object.",
 f"At dawn, the test arrived: {p['trial']}. The new plan looked fragile beside the size of the problem. {name} felt the old doubt return, but the neighbors had already begun. One carried a lantern; another brought rope; someone else knew the safest route.",
 f"They worked carefully, changing the plan whenever conditions changed. {name} used the discovery as a signal, not a solution. Before long, {p['ending']}. The result was not perfect, but it was real, and everyone who had helped could see their part in it.",
 f"When the work was finished, {name} returned {p['object']} to a place where it could be found again. This time a note beside it explained what the neighbors had learned. The mystery began with one person looking closely; it ended with a whole community paying attention.",
 f"{p['lesson'].capitalize()}. Years later, people still told the story, adding a new detail about the neighbor who had helped most. The days grew ordinary again, which was how everyone knew the change had lasted."
 ]
 labels=[f"{name} finds the first sign",'The clues reveal a shared story','Neighbors meet the challenge']
 art=[svg_scene(x,p['colors'],i) for i,x in enumerate(labels)]
 ps=[f'<p>{html.escape(x)}</p>' for x in paras]
 page=(f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{html.escape(title)}</title>'
       '<style>body{max-width:760px;margin:2rem auto;padding:0 1rem;font:1.15rem/1.8 Georgia,serif;color:#29241e;background:#fffdf9}h1,h2{line-height:1.2}h1{font-size:2.1rem}h2{margin-top:2.5rem;color:#7b421f}svg{display:block;width:100%;height:auto;margin:2rem 0;border-radius:12px}</style></head><body>'
       f'<h1>{html.escape(title)}</h1><p><em>An original English illustrated short read from OpenShelf Story Studio.</em></p>'
       f'<h2>Chapter One: The First Sign</h2>{ps[0]}{ps[1]}{art[0]}{ps[2]}'
       f'<h2>Chapter Two: What the Clues Meant</h2>{ps[3]}{ps[4]}{art[1]}{ps[5]}'
       f'<h2>Chapter Three: The Shared Answer</h2>{ps[6]}{ps[7]}{art[2]}{ps[8]}{ps[9]}</body></html>')
 cover=cover_svg(title,p['colors'])
 return {'id':bid,'title':title,'authors':['OpenShelf Story Studio'],'year':day.year,'language':'English','publisher':'OpenShelf Original',
  'subjects':['Original Fiction','Adventure','Short Reads'],'summary':f"An illustrated original story about {name}, a {p['role']}, who follows a small mystery at {p['place']} and discovers how a community can solve more together.",
  'cover':f'/covers/{bid}.svg','readOnline':f'/stories/{bid}.html','downloadUrl':'','downloads':0,'added':int(day.strftime('%Y%m%d')),'source':'OpenShelf Original'} ,page,cover

def main():
 raw=os.environ.get('OPENSHELF_DATE','').strip(); day=dt.date.fromisoformat(raw) if raw else dt.datetime.now(dt.timezone.utc).date()
 if not CATALOG.exists(): raise SystemExit('catalog.json not found at repository root.')
 catalog=json.loads(CATALOG.read_text(encoding='utf-8'))
 if not isinstance(catalog,list): raise SystemExit('Expected root catalog.json to be a JSON array.')
 safe=set(json.loads(SAFE.read_text(encoding='utf-8')))
 before=len(catalog)
 catalog=[b for b in catalog if not (str(b.get('id','')).isdigit() and str(b.get('id')) not in safe)]
 removed=before-len(catalog)
 themes=[THEMES[(day.toordinal()*3+i)%len(THEMES)] for i in range(3)]
 batch=[make_book(day,i,t) for i,t in enumerate(themes)]
 ids={b[0]['id'] for b in batch}
 catalog=[b for b in catalog if str(b.get('id')) not in ids]
 COVERS.mkdir(parents=True,exist_ok=True);STORIES.mkdir(parents=True,exist_ok=True)
 for entry,page,cover in batch:
  (COVERS/(entry['id']+'.svg')).write_text(cover,encoding='utf-8')
  (STORIES/(entry['id']+'.html')).write_text(page,encoding='utf-8')
  catalog.append(entry)
 CATALOG.write_text(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
 print(f"Catalog {before} → {len(catalog)} entries; removed {removed} non-allowlisted numeric IDs; added/replaced 3 stories for {day.isoformat()}.")
 for b,_,_ in batch: print('-',b['id'],b['title'])
if __name__=='__main__': main()
