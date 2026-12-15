import cv2, numpy as np, onnxruntime as ort, sys
so=ort.SessionOptions(); so.enable_cpu_mem_arena=False; so.intra_op_num_threads=2
s=ort.InferenceSession('da2s.onnx',so,providers=['CPUExecutionProvider'])
i=s.get_inputs()[0]; print(i.name,i.shape)
U='/mnt/user-data/uploads/'
imgs={'inicio':'f809cfd4-image.png','experiencias':'3c27f6d6-image.png','busto':'40a428e7-image.png','campanas':'fa57b8cc-image.png','web':'3b9c1e4f-image.png'}
for k,f in imgs.items():
    im=cv2.imread(U+f); H,W=im.shape[:2]
    h,w=518,518
    x=cv2.resize(cv2.cvtColor(im,cv2.COLOR_BGR2RGB),(w,h),interpolation=cv2.INTER_CUBIC).astype(np.float32)/255.
    x=((x-[0.485,0.456,0.406])/[0.229,0.224,0.225]).transpose(2,0,1)[None].astype(np.float32)
    o=s.run(None,{i.name:x})[0].squeeze()
    o=(o-o.min())/(o.max()-o.min())
    cv2.imwrite(f'{k}_d.png',(o*65535).astype(np.uint16)); print(k,W,H,o.shape)
