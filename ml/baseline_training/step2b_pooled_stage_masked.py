exec(open("step12_binary_gate_and_pooled_stage.py").read().split("out={}")[0])
A={'FOOTING':'excavation rebar formwork poured finished','COLUMN':'rebar formwork poured finished plastering','BEAM':'rebar formwork poured finished','SLAB':'rebar formwork poured finished','RC_WALL':'excavation rebar formwork poured finished plastering','BOUNDARY_WALL':'excavation rebar formwork poured built plastering finished','CHANNEL':'excavation rebar formwork poured laid finished','PIPELINE':'excavation laid finished','CHAMBER':'excavation formwork poured finished','STEEL_FRAME':'erected decking finished','ROOF_CLADDING':'decking cladding finished','PLASTER_FINISH':'plastering finished','EARTHWORK':'none excavation graded'}
st=df.final_stage.values; el=df.final_element.values
mask=(st!="none")|(el=="EARTHWORK"); d=df[mask].copy(); Xp=X[d.index.values]; ys=d.final_stage.values; els=d.final_element.values
vc=pd.Series(ys).value_counts(); k=np.isin(ys,vc[vc>=15].index); d=d[k]; Xp=Xp[k]; ys=ys[k]; els=els[k]
allel=sorted(set(df.final_element)); oh=np.array([[3.0 if e==a else 0.0 for a in allel] for e in els]); XX=np.hstack([Xp,oh])
# only keep photos whose own stage is allowed (all are)
# per-element baselines (trained only on that element) from earlier
per_el={"EARTHWORK":0.64,"CHANNEL":0.80,"RC_WALL":0.853,"BOUNDARY_WALL":0.846,"ROOF_CLADDING":0.792}
for name in ["extratrees","rf"]:
    res={}
    for s in range(3):
        P,cl=oof(XX,ys,d.grp.values,name,s)
        pr=[]
        for i,e in enumerate(els):
            allowed=[j for j,c in enumerate(cl) if c in A[e].split()]
            pr.append(cl[allowed[int(np.argmax(P[i,allowed]))]])
        pr=np.array(pr)
        for e in per_el:
            mk=els==e; res.setdefault(e,[]).append(accuracy_score(ys[mk],pr[mk]))
    print(name)
    for e in per_el:
        mk=els==e; sub=pd.Series(ys[mk]); maj=sub.value_counts().iloc[0]/mk.sum()
        print(f"  {e}: n={mk.sum()} pooled+mask acc {np.mean(res[e]):.3f} +-{np.std(res[e]):.3f} | majority (allowed stages present) {maj:.3f} | per-element model {per_el[e]}")
