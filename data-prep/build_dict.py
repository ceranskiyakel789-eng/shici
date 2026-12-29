
import csv, json, re, pickle, collections, os, sys
import nltk
nltk.data.path.insert(0, os.path.abspath("nltk_data"))
from nltk.corpus import wordnet as wn
from opencc import OpenCC
cc=OpenCC('t2s')
csv.field_size_limit(10**8)
rows={}
for r in csv.DictReader(open("data/ecdict.csv", encoding="utf-8")):
    w=r["word"].strip()
    k=w.lower()
    if k in rows and rows[k]["word"]==k: continue
    rows[k]=r
def rank(r):
    v=[int(r[x] or 0) for x in ("frq","bnc")]
    v=[x for x in v if x>0]
    return min(v) if v else 999999
def exch(r):
    d={}
    for p in r["exchange"].split("/"):
        if ":" in p:
            a,b=p.split(":",1); d[a]=b
    return d

POSMAP={"n":"n.","v":"v.","vt":"v.","vi":"v.","a":"adj.","adj":"adj.","ad":"adv.","adv":"adv.","prep":"prep.","conj":"conj.","pron":"pron.","num":"num.","int":"int.","interj":"int.","art":"art.","aux":"aux.","abbr":"abbr.","pl":"n.","phr":"","det":"det.","modal":"aux."}
def clean_tr(t):
    out=collections.OrderedDict(); spec=[]
    for line in t.split("\\n"):
        line=line.strip()
        if not line: continue
        m=re.match(r"^([a-z]+)\.\s*(.*)$", line)
        if m and m.group(1) in POSMAP:
            p=POSMAP[m.group(1)]; body=m.group(2)
        else:
            m2=re.match(r"^\[([^\]]+)\]\s*(.*)$", line)
            if m2:
                if m2.group(1)!="网络": spec.append(m2.group(2))
                continue
            p=""; body=line
        body=re.sub(r"\[[^\]]*\]","",body)
        body=re.sub(r"^[a-z]+\.\s*","",body)
        items=[x.strip() for x in re.split(r"[,，;；]", body) if x.strip()]
        lst=out.setdefault(p,[])
        for x in items:
            if x not in lst: lst.append(x)
    if not out and spec:
        items=[x.strip() for x in re.split(r"[,，;；]", spec[0]) if x.strip()]
        out[""]=items
    res=[]
    for p,items in out.items():
        if items: res.append([p, items])
    return res

us=json.load(open("data/us_gold.json")); gb=json.load(open("data/gb_gold.json"))
uss=json.load(open("data/us_silver.json")); gbs=json.load(open("data/gb_silver.json"))
cmu={}
for l in open("data/cmudict.dict",encoding="utf-8"):
    l=l.split("#")[0].strip()
    if not l: continue
    w,*ph=l.split()
    w=re.sub(r"\(\d+\)$","",w)
    cmu.setdefault(w,[]).append(ph)
brit={}
for l in open("data/britfone.csv",encoding="utf-8"):
    if "," not in l: continue
    w,ph=l.rsplit(",",1)
    w=re.sub(r"\(\d+\)$","",w.strip()).lower()
    brit.setdefault(w,[]).append(ph.split())

ARPA={"AA":"ɑ","AE":"æ","AH":"ʌ","AO":"ɔ","AW":"W","AY":"I","EH":"ɛ","ER":"ɜɹ","EY":"A","IH":"ɪ","IY":"i","OW":"O","OY":"Y","UH":"ʊ","UW":"u",
"B":"b","CH":"ʧ","D":"d","DH":"ð","F":"f","G":"ɡ","HH":"h","JH":"ʤ","K":"k","L":"l","M":"m","N":"n","NG":"ŋ","P":"p","R":"ɹ","S":"s","SH":"ʃ","T":"t","TH":"θ","V":"v","W":"w","Y":"j","Z":"z","ZH":"ʒ"}
def cmu2m(ph):
    s=""
    for p in ph:
        m=re.match(r"([A-Z]+)(\d)?",p); b,st=m.group(1),m.group(2)
        x=ARPA[b]
        if st=="0" and b=="AH": x="ə"
        if st=="0" and b=="ER": x="əɹ"
        if st=="1": s+="ˈ"
        if st=="2": s+="ˌ"
        s+=x
    return s
BR={"iː":"iː","ɪ":"ɪ","ɛ":"ɛ","æ":"a","ɑː":"ɑː","ɒ":"ɒ","ɔː":"ɔː","ʊ":"ʊ","uː":"uː","ɐ":"ʌ","ɜː":"ɜː","ə":"ə","eɪ":"A","aɪ":"I","ɔɪ":"Y","əʊ":"Q","aʊ":"W","ɪə":"ɪə","ɛə":"ɛː","ʊə":"ʊə","tʃ":"ʧ","dʒ":"ʤ","i":"i","u":"u","ʌ":"ʌ","e":"ɛ"}
def br2m(ph):
    s=""
    for p in ph:
        st=""
        if p[0] in "ˈˌ": st=p[0]; p=p[1:]
        x=BR.get(p,p)
        s+=st+x
    return s

def pron(w, gold, silver, fb, conv):
    g=gold.get(w)
    if g is None and w.capitalize() in gold and w in ("internet","monday","tuesday","wednesday","thursday","friday","saturday","sunday","january","february","march","april","may","june","july","august","september","october","november","december","china","english","chinese","america","american","christmas","i"):
        g=gold[w.capitalize()]
    if isinstance(g,str): return g, "m"
    if isinstance(g,dict):
        d={k:v for k,v in g.items() if v}
        if "None" in d:
            d["DEFAULT"]=d.pop("None")
        vals=set(d.values())
        if len(vals)==1: return d["DEFAULT"], "m"
        return d, "m"
    if w in fb: return conv(fb[w][0]), "f"
    s=silver.get(w)
    if isinstance(s,dict): s=s.get("DEFAULT")
    if s: return s, "s"
    return None, None

# select words
sel={}
for k,r in rows.items():
    if not re.fullmatch(r"[a-z][a-z'\-]*", k): continue
    if not r["translation"]: continue
    rk=rank(r)
    ex=exch(r)
    keep = bool(r["tag"]) or bool(r["collins"]) or bool(r["oxford"]) or rk<=20000
    if not keep: continue
    if "0" in ex and not r["tag"] and not r["collins"] and not r["oxford"] and ex["0"].lower()!=k:
        continue
    sel[k]=r
print("words", len(sel))

# forms
form2lem={}
for k,r in sel.items():
    form2lem.setdefault(k,k)
for k,r in sel.items():
    for t,f in exch(r).items():
        if t in "pdi3rts" and f:
            form2lem.setdefault(f.lower(),k)

basic=set(k for k,r in sel.items() if rank(r)<=3500 or "zk" in r["tag"] or "gk" in r["tag"])
basic|=set("i a an the is am are was were be been being do does did have has had will would can could should may might must shall not no yes tom mary".split())


from curated import GLOSS, COLL, EXTRA, MORE, MORE2
pairs=pickle.load(open("data/pairs.pkl","rb"))
BAD=re.compile(r"\b(fuck\w*|shit\w*|sex\w*|kill\w*|die|died|dies|dying|dead|death|gun\w*|suicide|rape\w*|nazi\w*|hitler|damn\w*|hell|bitch\w*|drunk\w*|murder\w*|bomb\w*|war|wars|terror\w*|god|gods|jesus|allah|bible|ass|stupid|idiot\w*|hate\w*|blood\w*|corpse|cancer|drug\w*|police\w*|prison\w*|steal\w*|stole\w*|crime\w*|criminal\w*|shoot\w*|shot|weapon\w*|army|soldier\w*|ugly|fat|poor|crazy|mad|fool\w*|lie|lied|liar|lies|drunk|beer|wine|alcohol|smok\w*|cigarette\w*|divorce\w*|kiss\w*|naked|gay|lesbian|religio\w*|church|politic\w*|president|government|communis\w*|democra\w*|racis\w*|slave\w*|attack\w*|fight\w*|fought|hurt|injur\w*|accident|earthquake|disaster|victim\w*|enemy|enemies|cheat\w*|thief|rob\w*|arrest\w*|jail|court|lawyer|illegal|law)\b",re.I)
BADZ=re.compile(r"杀|死|枪|性|战争|强奸|毒|赌|鬼|上帝|神|宗教|政治|政府|警察|监狱|罪|偷|骗|蠢|笨|傻|丑|胖|酒|烟|吻|裸|离婚|放荡|血|病|癌|恨|讨厌|滚")
sents=[]; occ=collections.defaultdict(list); phr_count=collections.Counter()
for eid,e,cid,c in pairs:
    toks=re.findall(r"[A-Za-z]+(?:'[A-Za-z]+)?", e)
    lt=[t.lower() for t in toks]
    lem=[form2lem.get(t,t) for t in lt]
    for n in (2,3):
        for i in range(len(lt)-n+1):
            g=" ".join([lem[i]]+lt[i+1:i+n]); phr_count[g]+=1
            g2=" ".join(lt[i:i+n])
            if g2!=g: phr_count[g2]+=1
    cz=cc.convert(c).replace("著","着").replace("甚么","什么").replace("网路","网络").replace("连线","连接").replace("软体","软件").replace("资讯","信息").replace("品质","质量").replace("影片","视频").replace("计程车","出租车").replace("公车","公交车").replace("脚踏车","自行车").replace("洋装","连衣裙").replace("透过","通过").replace("妳","你").replace("牠","它")
    i=len(sents)
    ok = 4<=len(toks)<=10 and not BAD.search(e) and not BADZ.search(cz) and not re.search(r"[0-9\"“”()\[\]:;]", e) and bool(re.match(r"^[A-Z]", e)) and e[-1] in ".?!" and not re.search(r"[A-Za-z0-9]", cz) and len(cz)<=26
    if ok and any(t[0].isupper() and t not in ("I","I'm","I'll","I've","I'd") for t in toks[1:]): ok=False
    if ok and toks[0] in ("Tom","Mary","John","Bob","Jack","Jim","Mike","Ken","Bill","Jane","Betty","Nancy","Ann","Kate","Paul","Peter","Sam"): ok=False
    sents.append((eid,e,cz,toks,lt,lem,ok))
    for j,l in enumerate(lem):
        if l in sel: occ[l].append((i,j))

def gloss_key(x):
    x=re.sub(r"[（(][^）)]*[）)]","",x)
    x=re.sub(r"[.。…\s]","",x)
    x=re.sub(r"^(使|把|给|对|向|被)","",x)
    x=re.sub(r"(的|地|得)$","",x)
    return x
def hits(x, texts):
    k=gloss_key(x)
    if not k or not re.search(r"[\u4e00-\u9fff]",k): return 0
    if len(k)==1: return sum(1 for t in texts if k in t)*0.3
    return sum(1 for t in texts if k in t)

WNPOS={"n":"n.","v":"v.","a":"adj.","s":"adj.","r":"adv."}
def wnpos(w):
    c=collections.Counter()
    for l in wn.lemmas(w):
        c[WNPOS[l.synset().pos()]]+=l.count()+0.05
    return c

def finalize(w, tr):
    if w in GLOSS: return GLOSS[w]
    texts=[sents[i][2] for i,_ in occ.get(w,[])[:400]]
    wp=wnpos(w)
    out=[]
    for order,(p,items) in enumerate(tr):
        items=[x for x in items if len(x)<=14] or items[:1]
        sc=[(hits(x,texts) if texts else 0) for x in items]
        ranked=sorted(range(len(items)), key=lambda q:(-sc[q], q))
        keep=[items[q] for q in ranked[:3]]
        total=sum(sc)
        out.append(((wp.get(p,0) if wp else 0), total, -order, p, keep))
    if len(texts)>=8:
        out.sort(key=lambda z:(-(z[1]+z[0]*0.2), -z[2]))
    else:
        out.sort(key=lambda z:(-z[0], -z[2]))
    res=[]
    for n,(wpc,tot,_,p,k) in enumerate(out[:3]):
        if n>0 and p in ("n.","v.","adj.","adv.") and wp and wpc<1 and tot<1: continue
        res.append([p,"，".join(k)])
    return res

def pick_example(w, tr):
    best=None
    keys=[gloss_key(x) for _,m in tr for x in m.split("，")]
    keys=[k for k in keys if k]
    for i,j in occ.get(w,[]):
        eid,e,cz,toks,lt,lem,ok=sents[i]
        if not ok: continue
        others=[x for q,x in enumerate(lem) if q!=j]
        if any(form2lem.get(x.split("'")[0],x.split("'")[0]) not in basic for x in others): continue
        match=any(k in cz for k in keys)
        part=any(len(k)>=2 and any(ch in cz for ch in k if ch not in "的了是在有不一上下大小人事物之与和或使被把") for k in keys)
        if not (match or part): continue
        score=(0 if match else 3) + abs(len(toks)-7)*0.5 + (0 if lt[j]==w else 1.0) + (0.8 if e.endswith("?") else 0) + (0.5 if e.endswith("!") else 0)
        if best is None or score<best[0]: best=(score,i,toks[j])
    return best

curated={}
for block in (COLL, EXTRA, MORE, MORE2):
    for l in block.strip().splitlines():
        a,b=l.split("|"); curated[a]=b
STOP=set("the a an of to in on at for and or is are was be it i you he she we they my your his her this that with as by from me him them us".split())
PART=set("up down in out off on over away back about after for with to into through around along across by from at".split())
phr={}
for k,r in rows.items():
    if " " not in k or not re.fullmatch(r"[a-z']+( [a-z']+){1,2}", k): continue
    parts=k.split()
    if not all(p in sel or p in STOP for p in parts): continue
    if not r["translation"]: continue
    cnt=phr_count.get(k,0)
    if r["collins"] or r["oxford"] or r["tag"] or (cnt>=4 and not all(p in STOP for p in parts) and parts[-1] not in ("me","him","her","them","us","you","it","the","a","my","your")):
        phr[k]=(r,cnt)
coll=collections.defaultdict(list)
for k,m in curated.items():
    for p in set(k.split()):
        if p in sel and p not in STOP and p not in PART and p not in ("one's","oneself","be","...","have","has","do","make","take","get","go","come","put","give","look","turn","keep","set","bring","break","call","carry","hold","run","pick","pay","work","think","show","stand","sit","stay","fall","cut","check","clean","fill","find","hand","hang","leave","let","pass","pull","push","see","send","shut","slow","speed","switch","talk","throw","try","wait","wake","warm","wash","watch","wear","write","build","burn","calm","catch","change","cheer","clear","cover","cross","dress","drop","end","feel","fix","follow","grow","head","help","hurry","knock","lay","light","line","live","lose","meet","mix","move","play","point","rule","save","serve","settle","share","sign","start","step","stick","stop","tear","tie","use","vote","up","down") or (p in sel and k.split()[0]==p and p not in ("be","have","a","an","in","on","at","of","to","for","by","as","so","no","out","up")):
            coll[p].append((-10000,k,m))
for k,(r,cnt) in phr.items():
    if k in curated: continue
    tr=clean_tr(r["translation"])
    if not tr: continue
    items=[x for x in tr[0][1] if 1<len(x)<=8 and not re.search(r"[（()）…\.]",x)]
    if not items: continue
    parts=k.split()
    # only reasonably established collocations: phrasal verbs or noun compounds with decent frequency
    if cnt<8 and not r["oxford"]: continue
    if not (len(parts)==2 and (parts[1] in PART or parts[1] in ("of","into","upon"))): continue
    for p in set(parts):
        if p in STOP or p in PART or p not in sel or rank(sel[p])<150: continue
        coll[p].append((-(cnt+(20 if r["oxford"] else 0)), k, "，".join(items[:2])))

def derivs(w):
    out=set()
    for lem in wn.lemmas(w):
        for d in list(lem.derivationally_related_forms())+list(lem.pertainyms()):
            n=d.name().lower()
            if n!=w and n in sel and n[:4]==w[:4] and len(n)>3 and (rank(sel[n])<=12000 or sel[n]["tag"]) and not (w in ("liver","term","terminal") or n in ("liver",)):
                out.add(n)
    if w+"ly" in sel and sel[w+"ly"]["translation"].startswith("adv"): out.add(w+"ly")
    if w.endswith("ly") and w[:-2] in sel: out.add(w[:-2])
    return sorted(out, key=lambda n: rank(sel[n]))[:4]

entries={}; slist=[]; smap={}
for k,r in sel.items():
    raw=clean_tr(r["translation"])
    if not raw: continue
    tr=finalize(k, raw)
    e={"t":tr}
    rk=rank(r)
    e["r"]=rk if rk<999999 else 20000
    pu,su=pron(k,us,uss,cmu,cmu2m)
    pg,sg=pron(k,gb,gbs,brit,br2m)
    if pu: e["u"]=pu
    if pg: e["b"]=pg
    if su in ("f","s") or sg in ("f","s"): e["ps"]=(su or "-")+(sg or "-")
    ex={t:f for t,f in exch(r).items() if t in "pdi3rts" and f}
    if ex: e["x"]=ex
    if r["tag"]: e["g"]=r["tag"]
    b=pick_example(k,tr)
    if b:
        _,i,tok=b
        if i not in smap:
            smap[i]=len(slist); slist.append([sents[i][1],sents[i][2],sents[i][0]])
        e["e"]=[smap[i],tok]
    if k in coll:
        seen=set(); cl=[]
        for _,c,m in sorted(coll[k]):
            if c in seen: continue
            seen.add(c); cl.append([c,m])
            if len(cl)==3: break
        e["c"]=cl
    dv=derivs(k)
    if dv: e["d"]=dv
    entries[k]=e
for k,(r,cnt) in phr.items():
    tr=clean_tr(r["translation"])
    if tr: entries[k]={"t":[[p,"，".join(it[:3])] for p,it in tr[:2]],"p":1}
for k,m in curated.items():
    if "..." in k or "one's" in k or "oneself" in k or k.endswith(" to") and k.split()[0] in ("afford","anxious","continue","decide","deserve","determined","eager","encourage","expect","fail","force","intend","prepare","promise","ready","remember","tend"): continue
    entries[k]={"t":[["",m]],"p":1}
pickle.dump((entries,slist,form2lem), open("data/dict.pkl","wb"))
print(len(entries), len(slist), sum(1 for e in entries.values() if "e" in e), sum(1 for e in entries.values() if "c" in e))
import random
random.seed(3)
core=[k for k,e in entries.items() if "cet4" in e.get("g","")]
print("cet4", len(core), "with ex", sum(1 for k in core if "e" in entries[k]), "with c", sum(1 for k in core if "c" in entries[k]))
for w in random.sample(core, 25)+["achieve","adapt","admire","admit","adopt","advance","affect","afford","agree","allow","amount","announce","anxious","appear","apply","approach","approve","argue","arrive","attend"]:
    e=entries[w]
    print(w, json.dumps({x:e[x] for x in ("t","c","d") if x in e},ensure_ascii=False), slist[e["e"][0]][:2] if "e" in e else "")
