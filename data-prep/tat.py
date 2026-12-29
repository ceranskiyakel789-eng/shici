
import bz2, pickle
links={}
for l in bz2.open("data/cmn-eng.tsv.bz2","rt",encoding="utf-8"):
    a,b=l.split(); links.setdefault(a,[]).append(b)
cmn={}
for l in bz2.open("data/cmn.tsv.bz2","rt",encoding="utf-8"):
    i,_,t=l.rstrip("\n").split("\t",2)
    if i in links: cmn[i]=t
need=set(e for v in links.values() for e in v)
eng={}
for l in bz2.open("data/eng.tsv.bz2","rt",encoding="utf-8"):
    i,_,t=l.rstrip("\n").split("\t",2)
    if i in need: eng[i]=t
pairs=[]
seen=set()
for c,es in links.items():
    for e in es:
        if e in eng and c in cmn and e not in seen:
            seen.add(e); pairs.append((int(e),eng[e],int(c),cmn[c]))
pickle.dump(pairs,open("data/pairs.pkl","wb"))
print(len(pairs)); print(pairs[:5])
