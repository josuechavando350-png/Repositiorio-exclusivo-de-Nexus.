# Mapas de luz horneados (irradiancia en float) -> WebP de 8 bits con gamma 2.2 y una escala común.
import numpy as np, cv2, glob, os, json
B = '/home/claude/e3d/bake/'; O = '/home/claude/e3d/lm/'; os.makedirs(O, exist_ok=True)
maps = {os.path.basename(f)[:-4]: np.load(f) for f in sorted(glob.glob(B + '*.npy'))}
vals = np.concatenate([m.reshape(-1, 3).max(1) for n, m in maps.items() if n.startswith(('muro', 'panel', 'piso'))])
LMAX = float(np.percentile(vals, 99.7))
for n, m in maps.items():
    m = np.nan_to_num(m)
    # el horneado trae ruido de muestreo: suavizado que respeta los bordes de las sombras
    s = cv2.bilateralFilter(m.astype(np.float32), 7, LMAX * 0.08, 3)
    s = cv2.GaussianBlur(s, (0, 0), 0.8)
    q = (np.clip(s / LMAX, 0, 1) ** (1 / 2.2) * 255).round().astype(np.uint8)[:, :, ::-1]
    cv2.imwrite(O + f'lm-{n}.webp', q, [cv2.IMWRITE_WEBP_QUALITY, 92])
json.dump({'lmMax': LMAX}, open(O + 'lm.json', 'w'))
print('LMAX', LMAX, {n: m.shape for n, m in maps.items()})
