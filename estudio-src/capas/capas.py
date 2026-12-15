import cv2, numpy as np
U='/mnt/user-data/uploads/'
imgs={'inicio':'f809cfd4-image.png','paginas-web':'3b9c1e4f-image.png','experiencias-3d':'3c27f6d6-image.png','campanas':'fa57b8cc-image.png','chatbots':'40a428e7-image.png'}
dmap={'inicio':'inicio','paginas-web':'web','experiencias-3d':'experiencias','campanas':'campanas','chatbots':'busto'}
box={'paginas-web':(0.17,0.05,0.64,0.945),'experiencias-3d':(0.44,0.06,0.86,0.955),'campanas':(0.12,0.12,0.53,0.915),'chatbots':(0.26,0.12,0.82,0.895)}
k=lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(n,n))
sheets=[]
for name,f in imgs.items():
    im=cv2.imread(U+f); H,W=im.shape[:2]
    d=cv2.imread(f'{dmap[name]}_d.png',-1).astype(np.float32)/65535
    d=cv2.resize(d,(W,H),interpolation=cv2.INTER_CUBIC)
    np.save(f'{name}_disp.npy',d)
    cv2.imwrite(f'{name}.png',im)
    if name not in box: continue
    x0,y0,x1,y1=box[name]; X0,Y0,X1,Y1=int(x0*W),int(y0*H),int(x1*W),int(y1*H)
    sub=(d[Y0:Y1,X0:X1]*255).astype(np.uint8)
    t,_=cv2.threshold(sub,0,255,cv2.THRESH_BINARY+cv2.THRESH_OTSU)
    m=np.full((H,W),cv2.GC_BGD,np.uint8)
    roi=m[Y0:Y1,X0:X1]
    roi[:]=np.where(sub>t,cv2.GC_PR_FGD,cv2.GC_PR_BGD)
    sure=cv2.erode((sub>t+18).astype(np.uint8)*255,k(9))
    roi[sure>0]=cv2.GC_FGD
    bg=np.zeros((1,65)); fg=np.zeros((1,65))
    cv2.grabCut(im,m,None,bg,fg,5,cv2.GC_INIT_WITH_MASK)
    r=np.where((m==1)|(m==3),255,0).astype(np.uint8)
    r=cv2.morphologyEx(r,cv2.MORPH_OPEN,k(3))
    n,lab,st,_=cv2.connectedComponentsWithStats(r)
    keep=np.zeros_like(r)
    for i in range(1,n):
        if st[i,4]>max(60,0.002*st[1:,4].max()): keep[lab==i]=255
    cv2.imwrite(f'{name}_mask.png',keep)
    g=im.copy(); g[keep==0]=(g[keep==0]*0.25+np.array([0,90,0])).astype(np.uint8)
    sheets.append(cv2.resize(g,(836,470)))
    print(name,'thr',t)
cv2.imwrite('/tmp/cmp/masks.jpg',np.vstack([np.hstack(sheets[:2]),np.hstack(sheets[2:])]))
