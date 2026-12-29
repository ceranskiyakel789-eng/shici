
import json, re, pickle, collections, glob
entries,slist,f2l=pickle.load(open("data/dict.pkl","rb"))
def load(f): return json.load(open(f))
us=load("data/En-us-.json")
uk=[]
for f in ["data/En-uk-.json","data/En-gb-.json"]+glob.glob("data/LL*.json"):
    for x in load(f):
        x["src"]=f; uk.append(x)
def parse(name):
    n=name.replace("_"," ")
    n=re.sub(r"\.(ogg|oga|wav|mp3|flac|opus)$","",n,flags=re.I)
    m=re.match(r"^LL-Q\d+(?: \(eng\))?-(Vealhurl|Soundguys|I learned some phrases|Jellyman305)-(.+)$",n)
    if m: return m.group(2)
    m=re.match(r"^En-(?:us|uk|gb)-(.+)$",n,flags=re.I)
    return m.group(1) if m else None
def collect(lst):
    out={}
    var={}
    for x in lst:
        w=parse(x["name"])
        if not w: continue
        k=w.lower()
        if k in entries and " " not in k:
            if k not in out or (w==k and out[k][0]!=k): out[k]=(w,x)
        m=re.match(r"^([a-z]+)[-_ (]+(noun|verb|adj|adjective|noun-adj|guide|metal)2?\)?$",k)
        if m and m.group(1) in entries:
            var[(m.group(1),m.group(2))]=x
    return out,var
U,UV=collect(us); K,KV=collect(uk)
print(len(U),len(K),len(UV),len(KV))
def core(k):
    e=entries[k]; g=e.get("g","")
    return e.get("r",99999)<=6000 or any(t in g for t in ("zk","gk","cet4"))
for lim in (3000,4000,5000,6000,8000):
    f=lambda k: entries[k].get("r",99999)<=lim or any(t in entries[k].get("g","") for t in ("zk","gk","cet4"))
    print(lim, sum(1 for k in U if f(k)), sum(1 for k in K if f(k)))
sample="survive brave sail animal internet science act shower airline extremely sell plant video but happen during sneaker chore republic horrible range judge race fine suspect madam atm greedy pumpkin arrange abandon ability accurate".split()
print("us", [w for w in sample if w in U]); print("uk",[w for w in sample if w in K])
print(sorted(UV)); print(sorted(KV))
print(collections.Counter(x["src"] for _,x in K.values()))
pickle.dump((U,UV,K,KV),open("data/audio_sel.pkl","wb"))
