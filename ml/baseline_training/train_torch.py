"""Fine-tune MobileNetV3 on SafelyBuild annotations (run on your machine with torch + torchvision).
Saves a checkpoint after EVERY epoch (ckpt/last.pt, ckpt/epoch_N.pt) and resumes automatically if re-run.
Usage: python train_torch.py --csv annotations_v7.csv --photos E:/Downloads/SafelyBuild_photos --task element
"""
import argparse,csv,os,random,torch,torch.nn as nn
from torchvision import models,transforms
from PIL import Image
ap=argparse.ArgumentParser(); ap.add_argument("--csv"); ap.add_argument("--photos"); ap.add_argument("--task",default="element")
ap.add_argument("--epochs",type=int,default=25); ap.add_argument("--ckpt",default="ckpt"); a=ap.parse_args()
os.makedirs(a.ckpt,exist_ok=True)
col="final_element" if a.task=="element" else "final_stage"
rows=[r for r in csv.DictReader(open(a.csv,encoding="utf-8")) if r["row_type"]=="primary" and r["final_quality"]!="X"]
def find(pid):
    for e in(".jpeg",".jpg",".png",".mp4"):
        p=os.path.join(a.photos,pid+e)
        if os.path.exists(p) and e!=".mp4": return p
rows=[r for r in rows if find(r["photo_id"])]
classes=sorted({r[col] for r in rows if sum(1 for q in rows if q[col]==r[col])>=8}); rows=[r for r in rows if r[col] in classes]
random.seed(0); random.shuffle(rows); cut=int(len(rows)*.8); tr,va=rows[:cut],rows[cut:]
norm=transforms.Normalize([.485,.456,.406],[.229,.224,.225])
T=transforms.Compose([transforms.RandomResizedCrop(224,(.6,1)),transforms.RandomHorizontalFlip(),transforms.ColorJitter(.2,.2,.2),transforms.ToTensor(),norm])
V=transforms.Compose([transforms.Resize((224,224)),transforms.ToTensor(),norm])
class DS(torch.utils.data.Dataset):
    def __init__(s,r,t): s.r,s.t=r,t
    def __len__(s): return len(s.r)
    def __getitem__(s,i): r=s.r[i]; return s.t(Image.open(find(r["photo_id"])).convert("RGB")),classes.index(r[col])
dl=torch.utils.data.DataLoader(DS(tr,T),batch_size=16,shuffle=True); vl=torch.utils.data.DataLoader(DS(va,V),batch_size=32)
m=models.mobilenet_v3_large(weights="DEFAULT"); m.classifier[-1]=nn.Linear(m.classifier[-1].in_features,len(classes))
cnt=torch.tensor([sum(1 for r in tr if r[col]==c) for c in classes],dtype=torch.float); w=(cnt.sum()/cnt/len(classes))
opt=torch.optim.AdamW(m.parameters(),1e-4); lossf=nn.CrossEntropyLoss(weight=w); start=0; best=0
last=os.path.join(a.ckpt,"last.pt")
if os.path.exists(last):
    s=torch.load(last,map_location="cpu"); m.load_state_dict(s["model"]); opt.load_state_dict(s["opt"]); start=s["epoch"]+1; best=s["best"]; print("resumed from epoch",start)
for ep in range(start,a.epochs):
    m.train()
    for x,y in dl: opt.zero_grad(); lossf(m(x),y).backward(); opt.step()
    m.eval(); ok=n=0
    with torch.no_grad():
        for x,y in vl: ok+=(m(x).argmax(1)==y).sum().item(); n+=len(y)
    acc=ok/n; best=max(best,acc); print(f"epoch {ep} val_acc {acc:.3f}",flush=True)
    state=dict(model=m.state_dict(),opt=opt.state_dict(),epoch=ep,best=best,classes=classes)
    torch.save(state,os.path.join(a.ckpt,f"epoch_{ep}.pt")); torch.save(state,last)   # checkpoint every epoch
    if acc>=best: torch.save(state,os.path.join(a.ckpt,"best.pt"))
