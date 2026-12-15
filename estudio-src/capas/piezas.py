import cv2, numpy as np, json
OUT='/home/claude/e3d/tex/'
cuts={'paginas-web':578,'experiencias-3d':662,'campanas':618,'chatbots':603}
info={}
sheet=[]
for n,c in cuts.items():
    im=cv2.imread(f'{n}.png'); a=cv2.imread(f'out/{n}-prof.webp')
    al=a[:,:,0].astype(np.float32); dfg=a[:,:,2]
    al[c:]=0
    al[c-3:c]*=np.linspace(1,0.3,3)[:,None]
    ys,xs=np.where(al>20); x0,x1,y0,y1=xs.min()-6,xs.max()+7,ys.min()-6,c
    rgba=np.dstack([im,al.astype(np.uint8)])[y0:y1,x0:x1]
    # premultiply-free edge: bleed colour outward so mipmaps don't pick up the wall
    m=(rgba[:,:,3]>0).astype(np.uint8)
    col=cv2.inpaint(rgba[:,:,:3],(1-m)*255,3,cv2.INPAINT_TELEA)
    rgba[:,:,:3]=col
    d=dfg[y0:y1,x0:x1]
    cv2.imwrite(OUT+f'{n}-pieza.png',rgba)
    cv2.imwrite(OUT+f'{n}-pieza-prof.png',d)
    info[n]=dict(x0=int(x0),x1=int(x1),y0=int(y0),y1=int(y1))
    g=np.full(rgba.shape[:2]+(3,),(60,160,60),np.uint8); k=rgba[:,:,3:4]/255.
    sheet.append(cv2.resize((rgba[:,:,:3]*k+g*(1-k)).astype(np.uint8),None,fx=0.35,fy=0.35))
json.dump(info,open(OUT+'piezas.json','w'),indent=1)
h=max(s.shape[0] for s in sheet)
cv2.imwrite('/tmp/cmp/piezas.jpg',np.hstack([np.pad(s,((0,h-s.shape[0]),(0,0),(0,0))) for s in sheet]))
print(info)
