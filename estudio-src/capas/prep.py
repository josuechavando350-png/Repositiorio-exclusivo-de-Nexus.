import cv2, numpy as np, os
OUT='/home/claude/depth/out'; os.makedirs(OUT,exist_ok=True)
k=lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(n,n))
for name in ['inicio','paginas-web','experiencias-3d','campanas','chatbots']:
    im=cv2.imread(f'{name}.png'); H,W=im.shape[:2]
    d=np.load(f'{name}_disp.npy')
    if os.path.exists(f'{name}_mask.png'):
        m=cv2.imread(f'{name}_mask.png',0)
        if name=='paginas-web':
            reg=np.zeros_like(m); reg[int(.05*H):int(.58*H),int(.29*W):int(.63*W)]=255
            m|=((d>128/255)&(reg>0)).astype(np.uint8)*255
            m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,k(7))
    else:
        m=np.zeros((H,W),np.uint8)
    # contorno suave: sin escalones del mapa de profundidad
    m=((cv2.GaussianBlur(m,(0,0),2.2)>127)*255).astype(np.uint8)
    hole=cv2.dilate(m,k(17))
    # background: fill behind the sculpture at half size (only its edges ever show)
    h2=(W//2,H//2)
    bg=cv2.inpaint(cv2.resize(im,h2,interpolation=cv2.INTER_AREA),cv2.resize(hole,h2,interpolation=cv2.INTER_NEAREST),12,cv2.INPAINT_TELEA)
    bg=cv2.resize(bg,(W,H),interpolation=cv2.INTER_CUBIC)
    bg=np.where(hole[:,:,None]>0,bg,im)
    d8=(np.clip(d,0,1)*255).astype(np.uint8)
    dbg=cv2.inpaint(cv2.resize(d8,h2,interpolation=cv2.INTER_AREA),cv2.resize(hole,h2,interpolation=cv2.INTER_NEAREST),12,cv2.INPAINT_TELEA)
    dbg=cv2.resize(dbg,(W,H),interpolation=cv2.INTER_CUBIC); dbg=np.where(hole>0,dbg,d8)
    # in the background the wall behind the piece must not be nearer than its surroundings
    dbg=cv2.GaussianBlur(dbg,(0,0),2)
    alpha=cv2.GaussianBlur(cv2.erode(m,k(3)),(0,0),0.9)
    # profundidad de la pieza: cerca del contorno y afuera de él se toma la del interior más cercano,
    # así los bordes se mueven pegados a la pieza y no se deforman en escalones
    core=cv2.erode(m,k(11))
    if core.any():
        _,lab=cv2.distanceTransformWithLabels((core==0).astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
        lut=np.concatenate([[0],d8[core>0]]).astype(np.uint8)
        fgd=lut[lab]
    else:
        fgd=d8.copy()

    aux=np.dstack([alpha,dbg,cv2.GaussianBlur(fgd,(0,0),0.8)])  # BGR order: B=mask, G=bg disp, R=fg disp
    cv2.imwrite(f'{OUT}/{name}.webp',im,[cv2.IMWRITE_WEBP_QUALITY,92])
    if m.any(): cv2.imwrite(f'{OUT}/{name}-fondo.webp',bg,[cv2.IMWRITE_WEBP_QUALITY,82])
    cv2.imwrite(f'{OUT}/{name}-prof.webp',aux,[cv2.IMWRITE_WEBP_QUALITY,101])
    print(name,{f:os.path.getsize(f'{OUT}/{f}')//1024 for f in os.listdir(OUT) if f.startswith(name)})
