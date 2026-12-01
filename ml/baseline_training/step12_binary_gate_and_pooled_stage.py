import csv,pickle,re,json,numpy as np,pandas as pd,warnings
warnings.filterwarnings("ignore")
from sklearn.model_selection import GroupKFold
from sklearn.ensemble import RandomForestClassifier,ExtraTreesClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
from sklearn.metrics import accuracy_score,f1_score,roc_auc_score
F=pickle.load(open("ckpt/features.pkl","rb"))
rows=[x for x in csv.DictReader(open("/mnt/user-data/uploads/Downloads/SafelyBuild_annotations/annotations_v9.csv",encoding="utf-8")) if x["row_type"]=="primary" and x["photo_id"] in F and x["final_quality"]!="X"]
orig={}
for _,r in pd.read_csv("/home/claude/ann/annotations.csv").iterrows(): orig[f"A-{int(r['id']):03d}"]=str(r["file"])
for _,r in pd.read_csv("/home/claude/annotations_newsets.csv").iterrows(): orig[f"B-{int(r['id']):03d}"]=str(r["file"])
def grp(p):
    m=re.search(r"(20\d{6})",orig.get(p,"")) or re.search(r"(2026-\d\d-\d\d)",orig.get(p,""))
    return m.group(1).replace("-","") if m else p
df=pd.DataFrame(rows); df["grp"]=df.photo_id.map(grp); X=np.stack([F[p] for p in df.photo_id])
NC={"EARTHWORK","EQUIPMENT","MATERIAL","OTHER"}
M={"logreg":lambda s:make_pipeline(StandardScaler(),LogisticRegression(max_iter=2000,C=0.3,class_weight="balanced")),
 "rf":lambda s:RandomForestClassifier(300,class_weight="balanced",random_state=s,n_jobs=2),
 "extratrees":lambda s:ExtraTreesClassifier(400,class_weight="balanced",random_state=s,n_jobs=2)}
def oof(Xs,ys,g,name,seed):
    """grouped 5-fold; group->fold assignment shuffled by seed so repeats differ. returns OOF proba (n,classes), classes"""
    ug=np.unique(g); rng=np.random.RandomState(seed); perm=dict(zip(ug,rng.permutation(len(ug))))
    gi=np.array([perm[x] for x in g]); cl=np.unique(ys); P=np.zeros((len(ys),len(cl)))
    for tr,te in GroupKFold(5).split(Xs,ys,gi):
        m=M[name](seed).fit(Xs[tr],ys[tr]); p=m.predict_proba(Xs[te])
        for j,c in enumerate(m.classes_): P[te,list(cl).index(c)]=p[:,j]
    return P,cl
out={}
# ---------- STEP 1a: binary concrete / non-concrete
y=(~df.final_element.isin(NC)).astype(int).values  # 1 = structure/concrete scene
print("STEP 1a binary non-concrete gate: n",len(df),"concrete",y.sum(),"non",len(y)-y.sum(),"majority",round(max(y.mean(),1-y.mean()),3))
bin_res={}
for name in M:
    accs=[];aucs=[];Ps=[]
    for s in range(3):
        P,cl=oof(X,y,df.grp.values,name,s); p1=P[:,1]; Ps.append(p1)
        accs.append(accuracy_score(y,p1>0.5)); aucs.append(roc_auc_score(y,p1))
    bin_res[name]=dict(acc=float(np.mean(accs)),acc_sd=float(np.std(accs)),auc=float(np.mean(aucs)),p=np.mean(Ps,axis=0))
    print(f"  {name}: acc {np.mean(accs):.3f} +-{np.std(accs):.3f}  AUC {np.mean(aucs):.3f}")
best=max(bin_res,key=lambda k:bin_res[k]["auc"]); pc=bin_res[best]["p"]; print("  best by AUC:",best)
out["binary"]={k:{a:b for a,b in v.items() if a!="p"} for k,v in bin_res.items()}; out["binary"]["best"]=best
# gate sweep with crack_cnn flags
fl=pd.read_csv("gate_eval_table_v8.csv")[["photo_id","flag"]]
t=df[["photo_id","final_element","final_defect"]].copy(); t["pc"]=pc
t=t.merge(fl,on="photo_id",how="left"); t=t[t.flag.notna()&(t.photo_id!="B-021")]; t["flag"]=t.flag.astype(bool)
cr=t[t.final_defect=="crack"]; cl_=t[t.final_defect!="crack"]
print(f"  gate sweep on {len(cl_)} non-crack photos (crack_cnn alone: {cl_.flag.sum()} false alarms = {cl_.flag.mean():.1%}); cracks {list(cr.photo_id)} flagged by crack_cnn: {list(cr[cr.flag].photo_id)}")
print("  suppress if P(concrete) < thr:")
sweep=[]
for thr in [0.2,0.3,0.4,0.5,0.6,0.7]:
    sup=lambda d:d.pc<thr
    fa=(cl_.flag&~sup(cl_)).sum(); kept=(cr.flag&~sup(cr)).sum(); lost=(cr.flag&sup(cr)).sum()
    sweep.append(dict(thr=thr,false_alarms=int(fa),fa_rate=float(fa/len(cl_)),cracks_kept=int(kept),cracks_lost=int(lost)))
    print(f"   thr {thr}: false alarms {fa} ({fa/len(cl_):.1%}), flagged cracks kept {kept}/{int(cr.flag.sum())}")
out["gate_sweep"]=sweep; t.to_csv("gate_binary_table.csv",index=False)
# ---------- STEP 1b: merged classes
def merge(m):
    e=df.final_element.map(lambda x:m.get(x,x)); return e.values
variants={"A: EQUIPMENT+MATERIAL+OTHER -> NON_STRUCTURAL":{"EQUIPMENT":"NON_STRUCTURAL","MATERIAL":"NON_STRUCTURAL","OTHER":"NON_STRUCTURAL"},
 "B: A + RC_WALL+BOUNDARY_WALL+PLASTER_FINISH -> WALL":{"EQUIPMENT":"NON_STRUCTURAL","MATERIAL":"NON_STRUCTURAL","OTHER":"NON_STRUCTURAL","RC_WALL":"WALL","BOUNDARY_WALL":"WALL","PLASTER_FINISH":"WALL"}}
print("\nSTEP 1b merged element classes (not comparable to the 14-class 48.0%)")
out["merged"]={}
for vn,m in variants.items():
    ye=merge(m); vc=pd.Series(ye).value_counts(); keep=vc[vc>=8].index; msk=np.isin(ye,keep)
    res={}
    for name in ["rf","extratrees","logreg"]:
        accs=[];f1s=[]
        for s in range(3):
            P,cl=oof(X[msk],ye[msk],df.grp.values[msk],name,s); pr=cl[P.argmax(1)]
            accs.append(accuracy_score(ye[msk],pr)); f1s.append(f1_score(ye[msk],pr,average="macro"))
        res[name]=(float(np.mean(accs)),float(np.mean(f1s)))
    bn=max(res,key=lambda k:res[k][1]); maj=pd.Series(ye[msk]).value_counts().iloc[0]/msk.sum()
    print(f"  {vn}: {len(keep)} classes, n={msk.sum()}, majority {maj:.3f}; best {bn}: acc {res[bn][0]:.3f} macroF1 {res[bn][1]:.3f}")
    out["merged"][vn]=dict(classes=len(keep),n=int(msk.sum()),majority=float(maj),best=bn,acc=res[bn][0],macro_f1=res[bn][1])
# ---------- STEP 2: pooled stage model
st=df.final_stage.values; el=df.final_element.values
mask=(st!="none")|(el=="EARTHWORK")
d=df[mask].copy(); Xp=X[d.index.values]; ysg=d.final_stage.values; els=d.final_element.values
vc=pd.Series(ysg).value_counts(); keep=vc[vc>=15].index; k=np.isin(ysg,keep)
d=d[k]; Xp=Xp[k]; ysg=ysg[k]; els=els[k]
print("\nSTEP 2 pooled stage model: n",len(d),"classes",dict(pd.Series(ysg).value_counts()))
allel=sorted(set(df.final_element)); oh=np.array([[1.0 if e==a else 0.0 for a in allel] for e in els])
out["stage_pooled"]={}
for variant,XX in [("images only",Xp),("images + element (true element as input)",np.hstack([Xp,oh*3]))]:
    best=None
    for name in ["rf","extratrees","logreg"]:
        Ps=[]
        for s in range(3):
            P,cl=oof(XX,ysg,d.grp.values,name,s); Ps.append(cl[P.argmax(1)])
        acc=np.mean([accuracy_score(ysg,p) for p in Ps])
        if best is None or acc>best[1]: best=(name,acc,Ps[0],cl)
    name,acc,pr,cl=best; print(f"  {variant}: best {name}, overall acc {acc:.3f} (majority {pd.Series(ysg).value_counts().iloc[0]/len(ysg):.3f})")
    per={}
    for e in ["EARTHWORK","CHANNEL","RC_WALL","BOUNDARY_WALL","ROOF_CLADDING"]:
        mk=els==e
        if mk.sum():
            maj=pd.Series(ysg[mk]).value_counts().iloc[0]/mk.sum(); a=accuracy_score(ysg[mk],pr[mk]); per[e]=dict(n=int(mk.sum()),acc=float(a),majority=float(maj))
            print(f"     on {e}: n={mk.sum()} acc {a:.3f} (majority {maj:.3f})")
    out["stage_pooled"][variant]=dict(model=name,acc=float(acc),per_element=per,n=int(len(d)))
json.dump(out,open("step12_results.json","w"),indent=1,default=float)
