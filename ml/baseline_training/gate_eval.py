import csv,pickle,re,joblib,numpy as np,pandas as pd
from sklearn.model_selection import GroupKFold
F=pickle.load(open("ckpt/features.pkl","rb"))
rows=[x for x in csv.DictReader(open("/mnt/user-data/uploads/Downloads/SafelyBuild_annotations/annotations_v9.csv",encoding="utf-8")) if x["row_type"]=="primary" and x["photo_id"] in F and x["final_quality"]!="X"]
orig={}
for _,r in pd.read_csv("/home/claude/ann/annotations.csv").iterrows(): orig[f"A-{int(r['id']):03d}"]=str(r["file"])
for _,r in pd.read_csv("/home/claude/annotations_newsets.csv").iterrows(): orig[f"B-{int(r['id']):03d}"]=str(r["file"])
def grp(p):
    m=re.search(r"(20\d{6})",orig.get(p,"")) or re.search(r"(2026-\d\d-\d\d)",orig.get(p,""))
    return m.group(1).replace("-","") if m else p
df=pd.DataFrame(rows); df["grp"]=df.photo_id.map(grp)
vc=df.final_element.value_counts(); d=df[df.final_element.isin(vc[vc>=8].index)].copy()
ys=d.final_element.values; g=d.grp.values
pred=np.empty(len(d),dtype=object)
for k,(tr,te) in enumerate(GroupKFold(5).split(d,ys,g)): pred[te]=joblib.load(f"ckpt/element_rf_fold{k}.pkl")
d["pred"]=pred
print("OOF acc",(d.pred==d.final_element).mean())
d["ok"]=(d.pred==d.final_element); rc=d.groupby("final_element").ok.mean().round(2); n=d.final_element.value_counts()
print(pd.DataFrame({"n":n,"recall":rc}).sort_values("n",ascending=False).to_string())
old=pd.read_csv("gate_eval_table.csv")[["photo_id","flag"]]
t=d[["photo_id","final_element","pred","final_defect"]].merge(old,on="photo_id",how="left")
print("missing flag",t.flag.isna().sum())
t=t.dropna(subset=["flag"]); t["flag"]=t.flag.astype(bool)
NC={"EARTHWORK","EQUIPMENT","MATERIAL","OTHER"}
crack=t[t.final_defect=="crack"]; clean=t[t.final_defect!="crack"]
print("cracks",list(crack.photo_id),"clean",len(clean))
fa=clean.flag.sum(); fa_p=(clean.flag&~clean.pred.isin(NC)).sum(); fa_t=(clean.flag&~clean.final_element.isin(NC)).sum()
cc=crack.flag.sum(); cc_p=(crack.flag&~crack.pred.isin(NC)).sum(); cc_t=(crack.flag&~crack.final_element.isin(NC)).sum()
print(f"false alarms {fa} ({fa/len(clean):.1%}) -> predicted gate {fa_p} ({fa_p/len(clean):.1%}) -> true gate {fa_t} ({fa_t/len(clean):.1%})")
print("cracks caught",cc,cc_p,cc_t, "gated off", t.pred.isin(NC).sum())
t.to_csv("gate_eval_table.csv",index=False)
