
import pickle, time
from urllib import request
from commons import UA
U,UV,K,KV=pickle.load(open("data/audio_sel.pkl","rb"))
for k in ["table","window","garden","river"]:
    u=U[k][1]["url"].split("?")[0]; t=time.time()
    try:
        r=request.urlopen(request.Request(u,headers={"User-Agent":UA}),timeout=40); print(k,r.status,len(r.read()),time.time()-t)
    except Exception as e: print(k,e, getattr(e,'headers',{}).get('retry-after'), time.time()-t)
