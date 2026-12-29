
import pickle, json, os, re, subprocess, time, concurrent.futures as cf
from urllib import request
from hetero import H
from commons import q, UA
entries,slist,f2l=pickle.load(open("data/dict.pkl","rb"))
U,UV,K,KV=pickle.load(open("data/audio_sel.pkl","rb"))
def score(k):
    e=entries[k]; g=e.get("g","")
    r=e.get("r",99999)
    if any(t in g.split() for t in ("zk","gk","cet4")): r=min(r, 4000+r//10)
    return r
TAGMAP={"noun":"n","verb":"v","adj":"a","adjective":"a","noun-adj":"n","guide":"v","metal":"m"}
jobs=[]
for acc,A,V,N in (("us",U,UV,3200),("uk",K,KV,2600)):
    ks=sorted((k for k in A if k not in H), key=score)[:N]
    for k in ks: jobs.append((acc,k,A[k][1]))
    for w,vs in H.items():
        ids={v[0] for v in vs}
        got={}
        for (ww,tag),x in V.items():
            if ww!=w: continue
            t=TAGMAP[tag]
            if w=="present" and t=="a": t="n"
            if w=="suspect" and t=="n": t="n"
            if t=="n" and "n" not in ids and "a" in ids: t="a"
            if t=="a" and "a" not in ids and "n" in ids: t="n"
            if w=="dove" and t=="v": t="p"
            if t in ids and t not in got: got[t]=x
        for t,x in got.items(): jobs.append((acc,f"{w}~{t}",x))
print(len(jobs), flush=True)
os.makedirs("audio_raw",exist_ok=True); os.makedirs("audio_mp3/us",exist_ok=True); os.makedirs("audio_mp3/uk",exist_ok=True)
def fn(k): return k.replace("~","__").replace("'","_q")
def work(j):
    acc,k,x=j
    out=f"audio_mp3/{acc}/{fn(k)}.mp3"
    if os.path.exists(out): return True
    url=x["url"].split("?")[0]
    raw=f"audio_raw/{acc}_{fn(k)}"+os.path.splitext(x["name"])[1]
    if not os.path.exists(raw):
        for i in range(5):
            try:
                data=request.urlopen(request.Request(url,headers={"User-Agent":UA}),timeout=40).read()
                open(raw,"wb").write(data); break
            except Exception as e:
                time.sleep(2+i*4)
        else: return False
    af="silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.08,areverse,loudnorm=I=-18:TP=-2:LRA=11,apad=pad_dur=0.08"
    p=subprocess.run(["ffmpeg","-y","-loglevel","error","-i",raw,"-af",af,"-ac","1","-ar","22050","-b:a","32k",out],capture_output=True)
    if p.returncode!=0 or not os.path.exists(out) or os.path.getsize(out)<800:
        if os.path.exists(out): os.remove(out)
        return False
    return True
ok=0
with cf.ThreadPoolExecutor(6) as ex:
    for i,r in enumerate(ex.map(work,jobs)):
        ok+=r
        if i%250==0: print(i,ok,flush=True)
print("done",ok,flush=True)
json.dump([[a,k,x["title"],x["user"]] for a,k,x in jobs],open("data/audio_jobs.json","w"))
