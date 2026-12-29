
import json, os, re, html
from commons import q
jobs=json.load(open("data/audio_jobs.json"))+json.load(open("data/audio_jobs2.json"))
names=sorted({n for a,k,n in jobs})
out=json.load(open("data/credits.json")) if os.path.exists("data/credits.json") else {}
todo=[n for n in names if n not in out]
def strip(s): return html.unescape(re.sub(r"<[^>]+>","",s or "")).strip()
for i in range(0,len(todo),50):
    chunk=todo[i:i+50]
    d=q({"action":"query","titles":"|".join("File:"+n for n in chunk),"prop":"imageinfo","iiprop":"user|extmetadata","iiextmetadatafilter":"Artist|LicenseShortName"})
    norm={x["from"]:x["to"] for x in d.get("query",{}).get("normalized",[])}
    pages={p["title"]:p for p in d.get("query",{}).get("pages",[])}
    for n in chunk:
        t="File:"+n; t=norm.get(t,t); p=pages.get(t)
        if not p or "imageinfo" not in p: out[n]=None; continue
        ii=p["imageinfo"][0]; m=ii.get("extmetadata",{})
        art=strip(m.get("Artist",{}).get("value","")) or ii.get("user","")
        lic=strip(m.get("LicenseShortName",{}).get("value",""))
        out[n]=[art[:80],lic]
    if i%1000==0:
        json.dump(out,open("data/credits.json","w"),ensure_ascii=False); print(i,len(todo),flush=True)
json.dump(out,open("data/credits.json","w"),ensure_ascii=False)
import collections
print(collections.Counter(v[1] if v else None for v in out.values()).most_common(30))
print("ALLDONE")
