import csv,pickle,os,re,json,numpy as np,pandas as pd,joblib
from sklearn.model_selection import GroupKFold
from sklearn.ensemble import RandomForestClassifier,ExtraTreesClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
from sklearn.metrics import accuracy_score,f1_score
F=pickle.load(open("ckpt/features.pkl","rb"))
rows=[x for x in csv.DictReader(open("/mnt/user-data/uploads/Downloads/SafelyBuild_annotations/annotations_v7.csv",encoding="utf-8")) if x["row_type"]=="primary" and x["photo_id"] in F and x["final_quality"]!="X"]
orig={}
for _,r in pd.read_csv("/home/claude/ann/annotations.csv").iterrows(): orig[f"A-{int(r['id']):03d}"]=str(r["file"])
for _,r in pd.read_csv("/home/claude/annotations_newsets.csv").iterrows(): orig[f"B-{int(r['id']):03d}"]=str(r["file"])
def grp(pid):
    m=re.search(r"(20\d{6})",orig.get(pid,"")) or re.search(r"(2026-\d\d-\d\d)",orig.get(pid,""))
    return m.group(1).replace("-","") if m else pid
df=pd.DataFrame(rows); df["grp"]=df.photo_id.map(grp); X=np.stack([F[p] for p in df.photo_id])
print(len(df),"photos",df.grp.nunique(),"groups")
MODELS={"logreg":lambda:make_pipeline(StandardScaler(),LogisticRegression(max_iter=2000,C=0.3,class_weight="balanced")),
 "rf":lambda:RandomForestClassifier(300,class_weight="balanced",random_state=0,n_jobs=2),
 "extratrees":lambda:ExtraTreesClassifier(400,class_weight="balanced",random_state=0,n_jobs=2)}
def run(task,mask,y,minc):
    d=df[mask].copy(); d["y"]=y[mask]; vc=d.y.value_counts(); keep=vc[vc>=minc].index; d=d[d.y.isin(keep)]
    Xs=X[d.index.values]; ys=d.y.values; g=d.grp.values; rev=(d.reviewed=="Y").values
    if d.y.nunique()<2:
        print(f"\n== {task}: skipped (only one class: {dict(d.y.value_counts())})"); return dict(skipped="single class",classes=dict(d.y.value_counts()))
    print(f"\n== {task}: {len(d)} photos, classes {dict(d.y.value_counts())}")
    res={}
    maj=pd.Series(ys).value_counts().iloc[0]/len(ys)
    gkf=GroupKFold(n_splits=5)
    for name,mk in MODELS.items():
        pred=np.empty(len(ys),dtype=object)
        for k,(tr,te) in enumerate(gkf.split(Xs,ys,g)):
            ck=f"ckpt/{task}_{name}_fold{k}.pkl"
            if os.path.exists(ck): p=joblib.load(ck)
            else:
                m=mk().fit(Xs[tr],ys[tr]); p=m.predict(Xs[te]); joblib.dump(p,ck)
            pred[te]=p
        res[name]=dict(acc=accuracy_score(ys,pred),macro_f1=f1_score(ys,pred,average="macro"),acc_reviewed=accuracy_score(ys[rev],pred[rev]),n_rev=int(rev.sum()))
        print(name,{k:round(v,3) if isinstance(v,float) else v for k,v in res[name].items()},flush=True)
    best=max(res,key=lambda k:res[k]["macro_f1"]); m=MODELS[best]().fit(Xs,ys); joblib.dump(dict(model=m,classes=sorted(set(ys))),f"ckpt/final_{task}_{best}.joblib")
    return dict(n=len(d),classes=dict(d.y.value_counts()),majority=maj,results=res,best=best)
out={}
out["element"]=run("element",df.index>=0,df.final_element,8)
for e in["EARTHWORK","CHANNEL","RC_WALL","ROOF_CLADDING","BOUNDARY_WALL"]:
    out[f"stage_{e}"]=run(f"stage_{e}",df.final_element==e,df.final_stage,8)
json.dump(out,open("results.json","w"),indent=1,default=str)
