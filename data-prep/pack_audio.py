
import json, os, shutil, glob, re
def fn(k): return k.replace("~","__").replace("'","_q")
E={}
for f in glob.glob("../app/public/data/d/*.json"): E.update(json.load(open(f)))
cred=json.load(open("data/credits.json"))
jobs=json.load(open("data/audio_jobs.json"))+json.load(open("data/audio_jobs2.json"))
OUT="../app/public/audio"
shutil.rmtree(OUT,ignore_errors=True); os.makedirs(OUT)
M={"packs":[],"us":{},"uk":{},"syn":{},"credits":[],"files":{}}
cidx={}
LIMIT=256*1024
class Packer:
    def __init__(s,prefix): s.prefix=prefix; s.buf=bytearray(); s.i=None
    def flush(s):
        if s.i is not None: open(os.path.join(OUT,M["packs"][s.i]),"wb").write(s.buf)
        s.buf=bytearray(); s.i=None
    def add(s,data):
        if s.i is None or len(s.buf)+len(data)>LIMIT:
            s.flush(); s.i=len(M["packs"]); M["packs"].append(f"{s.prefix}{s.i}.bin")
        off=len(s.buf); s.buf+=data; return [s.i,off,len(data)]
def rank(k): return E.get(k.split("~")[0],{}).get("r",99999)
lines=[]
for acc in ("us","uk"):
    P=Packer(acc)
    for a,k,n in sorted((j for j in jobs if j[0]==acc), key=lambda j:rank(j[1])):
        if k in M[acc]: continue
        e=E.get(k.split("~")[0])
        if not e: continue
        raw=e.get("u" if acc=="us" else "b")
        if isinstance(raw,dict) and "~" not in k: continue
        p=f"audio_mp3/{acc}/{fn(k)}.mp3"
        if not os.path.exists(p): continue
        c=cred.get(n)
        if not c or not c[1]: continue
        art=re.sub(r"\s+"," ",c[0]).strip()
        m=re.match(r"No machine-readable author provided\. (\S+)",art)
        if m: art=m.group(1)
        m=re.match(r"Speaker: (.*?) Recorder:",art)
        if m: art=m.group(1)
        art=re.sub(r"^recorded by ","",art,flags=re.I).replace("~commonswiki","") or "Wikimedia Commons 贡献者"
        key=(art,c[1])
        if key not in cidx: cidx[key]=len(M["credits"]); M["credits"].append(list(key))
        M[acc][k]=P.add(open(p,"rb").read())+[cidx[key]]
        M["files"][f"{acc}:{k}"]=n
        lines.append(f"{acc}\t{k}\t{n}\t{art}\t{c[1]}\thttps://commons.wikimedia.org/wiki/File:{n}")
    P.flush()
syn=json.load(open("data/syn_jobs.json"))
for acc in ("us","uk"):
    P=Packer("s"+acc)
    for a,k in sorted((j for j in syn if j[0]==acc), key=lambda j:rank(j[1])):
        if k in M[acc]: continue
        p=f"syn_mp3/{acc}/{fn(k)}.mp3"
        if os.path.exists(p): M["syn"][f"{acc}:{k}"]=P.add(open(p,"rb").read())
    P.flush()
json.dump(M,open("../app/public/data/audio.json","w"),ensure_ascii=False,separators=(",",":"))
hdr="拾词 真人发音署名清单\n所有真人发音均来自 Wikimedia Commons，按各文件所列许可使用。\n修改说明：已裁剪首尾静音、统一响度，并转码为 32kbps 单声道 MP3。CC BY-SA 文件的修改版本同样按原 CC BY-SA 许可提供。\n口音\t单词\t文件名\t作者\t许可\t来源\n"
open("../app/public/data/audio-credits.txt","w").write(hdr+"\n".join(lines)+"\n")
print(len(M["us"]),len(M["uk"]),len(M["syn"]),len(M["packs"]))
print(M["credits"][:8])
core=[w for w,e in E.items() if " " not in w and any(t in e.get("g","").split() for t in ("zk","gk","cet4"))]
for acc in ("us","uk"):
    h=sum(1 for w in core if w in M[acc] or any(f"{w}~{v['id']}" in M[acc] for v in e_h) ) if False else 0
    h=sum(1 for w in core if w in M[acc] or any(f"{w}~{v['id']}" in M[acc] for v in E[w].get("h",[])))
    s=sum(1 for w in core if f"{acc}:{w}" in M["syn"] or any(f"{acc}:{w}~{v['id']}" in M["syn"] for v in E[w].get("h",[])))
    print(acc,len(core),h,s)
