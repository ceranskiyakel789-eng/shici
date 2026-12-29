
import json, os, sys, glob, pickle, numpy as np, onnxruntime as ort, subprocess
from multiprocessing import Pool
from hetero import H
D=os.path.abspath("kokoro")
def init():
    global sess, vocab, voices
    so=ort.SessionOptions(); so.intra_op_num_threads=1; so.inter_op_num_threads=1
    sess=ort.InferenceSession(D+"/model.onnx",so,providers=["CPUExecutionProvider"])
    vocab=json.load(open(D+"/tokenizer.json"))["model"]["vocab"]
    voices={"us":np.fromfile(D+"/af_heart.bin",dtype=np.float32).reshape(-1,1,256),"uk":np.fromfile(D+"/bf_emma.bin",dtype=np.float32).reshape(-1,1,256)}
def fn(k): return k.replace("~","__").replace("'","_q")
def job(j):
    acc,k,ph=j
    out=f"syn_mp3/{acc}/{fn(k)}.mp3"
    if os.path.exists(out): return
    ids=[vocab[c] for c in ph+"." if c in vocab][:500]
    a=sess.run(None,{"input_ids":np.array([[0,*ids,0]],dtype=np.int64),"style":voices[acc][len(ids)].astype(np.float32),"speed":np.array([1.0],dtype=np.float32)})[0].reshape(-1)
    nz=np.where(np.abs(a)>0.01)[0]
    if len(nz): a=a[max(0,nz[0]-1200):nz[-1]+2400]
    m=float(np.abs(a).max()) or 1
    a=a*(0.8/m)
    pcm=(a*32767).astype(np.int16).tobytes()
    subprocess.run(["ffmpeg","-y","-loglevel","error","-f","s16le","-ar","24000","-ac","1","-i","-","-ar","22050","-b:a","32k",out+".tmp.mp3"],input=pcm,check=True)
    os.rename(out+".tmp.mp3",out)
if __name__=="__main__":
    E={}
    for f in glob.glob("../app/public/data/d/*.json"): E.update(json.load(open(f)))
    have={(a,k) for a,k,n in json.load(open("data/audio_jobs.json"))+json.load(open("data/audio_jobs2.json"))}
    jobs=[]
    for w,vs in H.items():
        for i,p,l,kw,u,b in vs:
            for acc,ph in (("us",u),("uk",b)):
                k=f"{w}~{i}"
                if (acc,k) not in have: jobs.append((acc,k,ph))
    def core(w):
        e=E[w]; g=e.get("g","").split()
        return any(t in g for t in ("zk","gk","cet4")) or e.get("r",99999)<=3000
    ws=sorted((w for w in E if " " not in w and w not in H and core(w)), key=lambda w:E[w].get("r",99999))
    for w in ws:
        for acc,key in (("us","u"),("uk","b")):
            ph=E[w].get(key)
            if isinstance(ph,str) and (acc,w) not in have: jobs.append((acc,w,ph))
    for a in ("us","uk"): os.makedirs(f"syn_mp3/{a}",exist_ok=True)
    json.dump([[a,k] for a,k,_ in jobs],open("data/syn_jobs.json","w"))
    print(len(jobs),flush=True)
    with Pool(6,initializer=init) as p:
        for i,_ in enumerate(p.imap_unordered(job,jobs,chunksize=8)):
            if i%200==0: print(i,flush=True)
    print("ALLDONE",flush=True)
