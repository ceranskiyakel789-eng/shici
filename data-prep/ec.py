
import csv, collections, re
csv.field_size_limit(10**8)
rows=list(csv.DictReader(open("data/ecdict.csv", encoding="utf-8")))
print(len(rows))
tags=collections.Counter(t for r in rows for t in r["tag"].split())
print(tags)
def fr(r):
    a=int(r["frq"] or 0); b=int(r["bnc"] or 0)
    v=[x for x in (a,b) if x>0]
    return min(v) if v else 10**9
for n in (5000,10000,20000,30000,50000):
    print(n, sum(1 for r in rows if fr(r)<=n))
print("tagged", sum(1 for r in rows if r["tag"]))
print("collins", sum(1 for r in rows if r["collins"]))
print("oxford", sum(1 for r in rows if r["oxford"]))
print("detail", sum(1 for r in rows if r["detail"]))
print("audio", sum(1 for r in rows if r["audio"]))
d={r["word"]:r for r in rows}
for w in "survive brave Internet internet sneaker chore judge fine suspect ATM atm arrange look after take care of give up record present lead read extremely horrible".split(" "):
    r=d.get(w)
    if r: print(r)
for w in ["look after","take care of","give up","in front of"]:
    print(d.get(w))
ph=[r for r in rows if " " in r["word"]]
print("phrases", len(ph))
print(collections.Counter(r["tag"] for r in ph).most_common(5))
print([r["word"] for r in ph if r["collins"] or r["tag"] or fr(r)<10**8][:50])
print(sum(1 for r in ph if r["collins"] or r["tag"] or fr(r)<10**8))
