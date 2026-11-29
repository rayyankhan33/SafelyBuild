import cv2,numpy as np,os,csv,re,pickle,sys
from skimage.feature import local_binary_pattern,hog
ROOT="/mnt/user-data/uploads/Downloads/_claude_scratch"
def path(pid):
    s,n=pid.split("-"); return f"{ROOT}/eval/{n}.jpg" if s=="A" else f"{ROOT}/newsets/eval/{n}.jpg"
def feat(p):
    im=cv2.imread(p); im=cv2.resize(im,(224,224)); hsv=cv2.cvtColor(im,cv2.COLOR_BGR2HSV); g=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY)
    f=[]
    f+=list(cv2.calcHist([hsv],[0,1,2],None,[8,4,4],[0,180,0,256,0,256]).flatten()/ (224*224))
    lbp=local_binary_pattern(g,8,1,"uniform"); f+=list(np.histogram(lbp,bins=10,range=(0,10))[0]/g.size)
    f+=list(hog(cv2.resize(g,(64,64)),orientations=8,pixels_per_cell=(16,16),cells_per_block=(1,1)))
    e=cv2.Canny(g,80,160); f+=[e.mean()/255,cv2.Laplacian(g,cv2.CV_64F).var()/1000]
    for ch in cv2.split(hsv)+cv2.split(im): f+=[ch.mean()/255,ch.std()/255]
    small=cv2.resize(im,(4,4)).astype(float).flatten()/255; f+=list(small)
    return np.array(f,dtype=np.float32)
if __name__=="__main__":
    rows=[x for x in csv.DictReader(open("/mnt/user-data/uploads/Downloads/SafelyBuild_annotations/annotations_v7.csv",encoding="utf-8")) if x["row_type"]=="primary"]
    ck="ckpt/features.pkl"; F=pickle.load(open(ck,"rb")) if os.path.exists(ck) else {}
    todo=[x["photo_id"] for x in rows if x["photo_id"] not in F and os.path.exists(path(x["photo_id"]))]
    print("cached",len(F),"todo",len(todo))
    for i,pid in enumerate(todo,1):
        F[pid]=feat(path(pid))
        if i%50==0: pickle.dump(F,open(ck,"wb")); print("saved",len(F),flush=True)
    pickle.dump(F,open(ck,"wb")); print("features",len(F))
