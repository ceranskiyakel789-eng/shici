
import pickle, json, os, re, subprocess, time, concurrent.futures as cf, sys
from urllib import request, error
from urllib.parse import unquote
from hetero import H
from commons import UA
entries,slist,f2l=pickle.load(open("data/dict.pkl","rb"))
U,UV,K,KV=pickle.load(open("data/audio_sel.pkl","rb"))
mirror={}
for l in open("hf/index.jsonl"):
    r=json.loads(l)
    m=re.search(r"/transcoded/./../([^/]+)/", r["audio_url"])
    name=unquote(m.group(1)) if m else unquote(r["audio_url"].rsplit("/",1)[1])
    i=r["audio_id"]; mirror[name]=f"https://huggingface.co/datasets/Reza2kn/wiktionary-ipa-audio-en/resolve/main/audio/{i[:2]}/{i}.mp3"
US={"US","General-American"}; UK={"UK","Received-Pronunciation","Southern-England","England","London"}
extra={"us":{},"uk":{}}
for l in open("hf/metadata.jsonl"):
    r=json.loads(l); t=set(r["audio_tags"])
    a="us" if t&US and not t&UK else "uk" if t&UK and not t&US else None
    if not a: continue
    m=re.search(r"/transcoded/./../([^/]+)/", r["audio_url"])
    if not m: continue
    name=unquote(m.group(1)); w=r["word"].lower()
    if w not in entries or " " in w: continue
    stem=re.sub(r"\.[a-z0-9]+$","",name,flags=re.I)
    mm=re.match(r"^LL-Q\d+(?:_\(eng\))?-[^-]+-(.+)$",stem) or re.match(r"^[Ee][Nn][-_](?:[Uu][Ss]|[Uu][Kk]|[Gg][Bb])[-_](.+)$",stem)
    if not mm or mm.group(1).lower()!=w: continue
    orig=r["audio_url"].replace("/transcoded","").rsplit("/",1)[0]
    extra[a].setdefault(w,{"name":name,"url":orig,"title":"File:"+name.replace("_"," "),"user":""})
def score(k):
    e=entries[k]; g=e.get("g","").split()
    r=e.get("r",99999)
    if any(t in g for t in ("zk","gk","cet4")): r=min(r, 3000+r//10)
    elif any(t in g for t in ("cet6","ky")): r=min(r, 6000+r//10)
    return r
def fn(k): return k.replace("~","__").replace("'","_q")
def conv(raw,out):
    af="silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.08,areverse,loudnorm=I=-18:TP=-2:LRA=11,apad=pad_dur=0.08"
    p=subprocess.run(["ffmpeg","-y","-loglevel","error","-i",raw,"-af",af,"-ac","1","-ar","22050","-b:a","32k",out],capture_output=True)
    if p.returncode!=0 or not os.path.exists(out) or os.path.getsize(out)<800:
        if os.path.exists(out): os.remove(out)
        return False
    return True
def fetch(url, path, tries=4):
    for i in range(tries):
        try:
            data=request.urlopen(request.Request(url,headers={"User-Agent":UA}),timeout=40).read()
            open(path,"wb").write(data); return True
        except error.HTTPError as e:
            if e.code==404: return False
            ra=int(e.headers.get("retry-after") or 5)
            time.sleep(min(ra,30)+i)
        except Exception:
            time.sleep(2+i*2)
    return False
def work(j):
    acc,k,x=j
    out=f"audio_mp3/{acc}/{fn(k)}.mp3"
    if os.path.exists(out): return True
    if x["name"] in mirror:
        raw=f"audio_raw/{acc}_{fn(k)}.m.mp3"
        if not os.path.exists(raw) and not fetch(mirror[x["name"]],raw): return False
    else:
        raw=f"audio_raw/{acc}_{fn(k)}"+os.path.splitext(x["name"])[1]
        if not os.path.exists(raw):
            if not fetch(x["url"].split("?")[0],raw,6): return False
            time.sleep(0.25)
    return conv(raw,out)

have={(a,k) for a,k,n in json.load(open("data/audio_jobs.json"))}
sample=set("survive brave sail animal internet science act shower airline extremely sell plant video but happen during sneaker chore republic horrible range judge race fine suspect madam atm greedy pumpkin arrange abandon ability accurate".split())
jobs=[]
for acc,A,N in (("us",U,900),("uk",K,700)):
    pool={k:v[1] for k,v in A.items()}
    for k,v in extra[acc].items():
        if k not in pool or (pool[k]["name"] not in mirror and v["name"] in mirror): pool[k]=v
    ks=[k for k in pool if k not in H and len(k)>1 and (acc,k) not in have]
    ks.sort(key=lambda k:(0 if k in sample else 1, score(k)))
    for k in ks[:N]: jobs.append((acc,k,pool[k]))
jobs.sort(key=lambda j:(0 if j[1] in sample else 1, score(j[1])))
json.dump([[a,k,x["name"]] for a,k,x in jobs],open("data/audio_jobs2.json","w"))
ok=0
with cf.ThreadPoolExecutor(3) as ex:
    for i,r in enumerate(ex.map(work,jobs)):
        ok+=bool(r)
        if i%100==0: print(i,ok,flush=True)
print("ALLDONE",ok,flush=True)
