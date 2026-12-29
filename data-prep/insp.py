
import json, collections, re
for p in ["En-us-","En-uk-","En-gb-"]:
    d=json.load(open(f"data/{p}.json"))
    print(p, d[0])
    print(collections.Counter(x["user"] for x in d).most_common(12))
    names=[x["name"][len(p):] for x in d]
    print(names[100:130])
    words=set(re.sub(r"\.(ogg|oga|wav|mp3|flac)$","",n,flags=re.I).lower() for n in names)
    sample="survive brave sail animal internet science act shower airline extremely sell plant video but happen during sneaker chore republic horrible range judge race fine suspect madam atm greedy pumpkin arrange abandon ability accurate record present lead read".split()
    print([w for w in sample if w in words])
    print([n for n in names if re.match(r"(record|present|lead|read|close|live|wind|use|object|content|tear|minute|bow|row|desert|produce|conduct|contract|permit|refuse|subject|project|increase|decrease|export|import|rebel|wound|bass|dove|sow|house|excuse|separate|estimate|graduate|moderate|deliberate|alternate|associate|appropriate|duplicate|elaborate|intimate|advocate|articulate|approximate|aggregate|delegate|console|converse|digest|insult|protest|progress|recall|reject|survey|suspect|transfer|transport|upset|convert|conflict|contest|contrast|convict|extract|insert|invalid|perfect|polish|resume|second|sewer|slough|tower|wound|mow|does|axes|buffet|entrance|incense|intern|number|putting|resign|tarry|unionized|wound)[-_( ]", n.lower())][:80])
