import bpy, numpy as np, sys, glob, os
for f in sorted(glob.glob('/home/claude/e3d/bake/*.exr')):
    out = f[:-4] + '.npy'
    if os.path.exists(out) and os.path.getmtime(out) > os.path.getmtime(f): continue
    im = bpy.data.images.load(f)
    w, h = im.size
    a = np.empty(w*h*4, np.float32); im.pixels.foreach_get(a)
    a = a.reshape(h, w, 4)[::-1, :, :3]  # fila de arriba primero, como el archivo
    np.save(out, a); print(os.path.basename(f), a.shape, np.percentile(a, [1, 50, 99, 99.9]).round(3))
