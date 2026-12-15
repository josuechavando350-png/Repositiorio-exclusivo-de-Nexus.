import cv2, numpy as np
rng=np.random.default_rng(7)
OUT='/home/claude/e3d/tex/'
S=1024
def noise(n, size=S, stretch=(1,1)):
    g=rng.random((n*stretch[1], n*stretch[0])).astype(np.float32)
    big=np.tile(g,(3,3))
    up=cv2.resize(big,(size*3,size*3),interpolation=cv2.INTER_CUBIC)
    return up[size:2*size,size:2*size]
def fbm(octs, stretch=(1,1)):
    out=np.zeros((S,S),np.float32); amp=1; tot=0
    for n in octs:
        out+=amp*(noise(n,stretch=stretch)-0.5); tot+=amp; amp*=0.55
    return out/tot
def save(name, rgb):
    cv2.imwrite(OUT+name, np.clip(rgb[:,:,::-1],0,255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY,86])

# concreto: 2.4 m x 2.4 m, dos paneles de 1.2 m, agujeros de moño
base=np.array([70,64,59],np.float32)
mot=fbm([4,9,21,47,111])
grain=(rng.random((S,S)).astype(np.float32)-0.5)
c=base*(1+0.28*mot[:,:,None]+0.07*grain[:,:,None])
x=np.arange(S)
for j in (0,S//2):
    for dx,f in ((-2,0.82),(-1,0.7),(0,0.62),(1,0.7),(2,0.9)):
        c[:,(j+dx)%S]*=f
    c[:,(j+3)%S]*=1.06
yy,xx=np.mgrid[0:S,0:S]
for px in (S*0.25/2*1, S*0.75/2*1, S*(0.5+0.25/2), S*(0.5+0.75/2)):
    for py in np.arange(S/8, S, S/4):
        d=np.hypot(xx-px,yy-py)
        c*= (1-0.45*np.exp(-(d/3.2)**2))[:,:,None]
        c*= (1+0.05*np.exp(-((d-5)/1.5)**2))[:,:,None]
save('concreto.webp',c)

# madera oscura: 1.2 m, tablones de 15 cm
base=np.array([36,31,28],np.float32)
gr=fbm([3,6,12],stretch=(40,1))  # vetas verticales
c=np.zeros((S,S,3),np.float32)
w=S//8
for i in range(8):
    tone=1+0.07*(rng.random()-0.5)*2
    c[:,i*w:(i+1)*w]=base*tone
c*= (1+0.22*gr[:,:,None]+0.04*grain[:,:,None])
for i in range(8):
    for dx,f in ((0,0.45),(1,0.6),(-1,0.75),(2,1.08)):
        c[:,(i*w+dx)%S]*=f
save('madera.webp',c)

# piso: 2.4 m, losas de 1.2 m
base=np.array([80,73,68],np.float32)
mot=fbm([3,7,17,41])
c=base*(1+0.12*mot[:,:,None]+0.035*grain[:,:,None])
for j in (0,S//2):
    for dx,f in ((-1,0.8),(0,0.62),(1,0.8)):
        c[(j+dx)%S,:]*=f; c[:,(j+dx)%S]*=f
save('piso.webp',c)

# pedestal: el frente de mármol negro de su imagen del busto (con la línea naranja)
im=cv2.imread('/home/claude/depth/chatbots.png')
cv2.imwrite(OUT+'pedestal.webp',im[610:835,458:1205],[cv2.IMWRITE_WEBP_QUALITY,88])
# muro del logo: su imagen exacta, del techo al piso
im=cv2.imread('/home/claude/depth/inicio.png')
cv2.imwrite(OUT+'muro-logo.webp',im[125:745,300:1375],[cv2.IMWRITE_WEBP_QUALITY,90])
print('ok')
