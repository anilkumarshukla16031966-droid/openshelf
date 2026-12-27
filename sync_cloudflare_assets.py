#!/usr/bin/env python3
"""Copy the daily Node-catalogue stories into the Cloudflare Worker static build.
Produces a separate originals.json feed and flat story/cover assets. No KV or
Cloudflare API token is needed; Workers Builds deploys the changed assets from Git.
"""
import json, shutil
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
CATALOG=ROOT/'catalog.json'
NODE_PUBLIC=ROOT/'public'
CF_PUBLIC=ROOT/'cf'/'worker'/'public'
if not CATALOG.exists(): raise SystemExit('root catalog.json missing')
rows=json.loads(CATALOG.read_text(encoding='utf-8'))
if not isinstance(rows,list): raise SystemExit('catalog.json must be a JSON array')
CF_PUBLIC.mkdir(parents=True,exist_ok=True)
base_file=CF_PUBLIC/'originals.json'
base=json.loads(base_file.read_text(encoding='utf-8')) if base_file.exists() else {'total':0,'b':[],'g':[]}
meta={str(b.get('i')):b for b in base.get('b',[]) if str(b.get('i','')).startswith('os-original-')}
written=0
for b in rows:
    bid=str(b.get('id',''))
    if not bid.startswith('os-daily-'): continue
    source_html=NODE_PUBLIC/'stories'/(bid+'.html')
    source_svg=NODE_PUBLIC/'covers'/(bid+'.svg')
    if not source_html.is_file() or not source_svg.is_file():
        raise SystemExit(f'missing daily story/cover for {bid}')
    story_name=f'story-{bid}.html'; cover_name=f'cover-{bid}.svg'
    shutil.copyfile(source_html,CF_PUBLIC/story_name)
    shutil.copyfile(source_svg,CF_PUBLIC/cover_name)
    authors=b.get('authors') or ['OpenShelf Story Studio']
    meta[bid]={'i':bid,'t':b.get('title',''),'a':authors[0] if isinstance(authors,list) else authors,
      's':b.get('summary',''),'g':(b.get('subjects') or ['Original Fiction'])[:4],
      'd':int(b.get('downloads') or 0),'c':'/'+cover_name,'r':'/'+story_name,'e':'','y':b.get('year')}
    written+=1
items=list(meta.values())
gc={}
for b in items:
    for g in b.get('g',[]):gc[g]=gc.get(g,0)+1
base_file.write_text(json.dumps({'total':len(items),'b':items,'g':[[g,n] for g,n in sorted(gc.items(),key=lambda x:-x[1])[:40]]},ensure_ascii=False,separators=(',',':')),encoding='utf-8')
# Add daily book details to the existing static sitemap without duplicating earlier IDs.
sitemap=CF_PUBLIC/'sitemap.xml'
if sitemap.exists():
    text=sitemap.read_text(encoding='utf-8')
    additions=[]
    for b in items:
        bid=b['i']
        if f'/book.html?id={bid}' not in text:
            additions.append(f'<url><loc>https://openshelf.openbookhub.workers.dev/book.html?id={bid}</loc><priority>0.7</priority></url>')
            additions.append(f'<url><loc>https://openshelf.openbookhub.workers.dev/read.html?id={bid}</loc><priority>0.5</priority></url>')
    if additions and '</urlset>' in text:text=text.replace('</urlset>',''.join(additions)+'</urlset>')
    sitemap.write_text(text,encoding='utf-8')
print(f'Cloudflare static feed synced: {len(items)} originals; copied {written} daily story/cover pairs.')
