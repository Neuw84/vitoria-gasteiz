"""Elimina las sombras horneadas de la ortofoto y la codifica en WebP. Uso: orto.py <raw> <salida>

El sol del vuelo se estima: se proyectan sombras desde el modelo 3D para una rejilla de
azimut/elevación y se elige la que mejor coincide con los píxeles oscuros de las calles.
"""
import sys
import numpy as np
from scipy import ndimage as ndi
from PIL import Image

RAW, OUT = sys.argv[1:3]
Image.MAX_IMAGE_PIXELS = None


def shadow(H, az, el, reach):
    """Máscara de sombra de un campo de alturas 1 m (fila 0 = norte)."""
    dx, dy = np.sin(az), -np.cos(az)
    hi = np.full_like(H, -1e9)
    for k in range(1, int(reach / np.tan(el))):
        ox, oy = int(round(dx * k)), int(round(dy * k))
        s = np.full_like(H, -1e9)
        h, w = H.shape
        ys, xs = slice(max(0, -oy), min(h, h - oy)), slice(max(0, -ox), min(w, w - ox))
        yt, xt = slice(max(0, oy), min(h, h + oy)), slice(max(0, ox), min(w, w + ox))
        s[ys, xs] = H[yt, xt] - k * np.tan(el)
        np.maximum(hi, s, out=hi)
    return hi > H + .3


z = np.load(f"{RAW}/city_surface.npz")
up = lambda a, k: np.repeat(np.repeat(a, k, 0), k, 1)
obj, sdf = z["obj"], z["sdf"]
build = sdf > 128
g = ndi.zoom(z["mdt"], 4, order=1)
H = g + np.where(build, up(z["roof"], 2), up(obj[..., 1], 2) * .2).astype(np.float32)
free = ~build & (up(obj[..., 1], 2) == 0)
img = np.asarray(Image.open(f"{RAW}/city_orto.png").convert("RGB")).astype(np.float32)
lum = img @ np.array([.3, .6, .1], np.float32)

c = (slice(4300, 5300), slice(4400, 5400))
best = None
for azd in range(100, 265, 15):
    for eld in (30, 40, 50, 60):
        m = shadow(H[c], np.radians(azd), np.radians(eld), 30)[40:-40, 40:-40]
        f, L = free[c][40:-40, 40:-40], lum[c][40:-40, 40:-40]
        s = np.corrcoef(m[f], L[f])[0, 1]
        if best is None or s < best[0]: best = (s, azd, eld)
for azd in np.arange(best[1] - 10, best[1] + 11, 5):
    for eld in np.arange(best[2] - 6, best[2] + 7, 3):
        m = shadow(H[c], np.radians(azd), np.radians(eld), 30)[40:-40, 40:-40]
        s = np.corrcoef(m[f], L[f])[0, 1]
        if s < best[0]: best = (s, azd, eld)
print("sol del vuelo: corr %.3f azimut %d elevación %d" % best, flush=True)
m = shadow(H, np.radians(best[1]), np.radians(best[2]), 45) & ~build
m = ndi.binary_dilation(m, iterations=2) & ~build
# ganancia por canal: suelo iluminado frente a suelo en sombra
ok = m & free
lit = free & ~ndi.binary_dilation(m, iterations=4) & ndi.binary_dilation(build, iterations=40)
lin = (img / 255) ** 2.2
ll = lin @ np.array([.3, .6, .1], np.float32)
thr = np.percentile(ll[lit], 12)
core = ok & (ll < thr)
gain = np.median(lin[lit], 0) / np.median(lin[core], 0)
print("umbral %.3f ganancia" % thr, gain, "sombra %.3f" % m.mean(), flush=True)
a = ndi.gaussian_filter((m & (ll < thr)).astype(np.float32), .9) * np.clip((thr * 1.25 - ll) / (thr * .5), 0, 1)
a *= np.where(up(obj[..., 1], 2) > 0, 0, 1)                 # los árboles se corrigen a medias
k = np.clip(gain, 1, 6)
fix = lin * k
neutral = np.median(lin[lit], 0); neutral /= neutral @ np.array([.3, .6, .1])
fix = .2 * fix + .8 * (fix @ np.array([.3, .6, .1], np.float32))[..., None] * neutral   # el azul del cielo no es color propio
lin += a[..., None] * (fix - lin)
out = Image.fromarray((np.clip(lin, 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8))
for j in range(2):
    for i in range(2):
        out.crop((i * 4096, j * 4096, i * 4096 + 4096, j * 4096 + 4096)).save(f"{OUT}/city_{i}{j}.webp", quality=84, method=4)
out.resize((4096, 4096), Image.BOX).save(f"{OUT}/city_lite.webp", quality=76, method=4)
out.resize((2048, 2048), Image.BOX).save(f"{OUT}/city_mini.webp", quality=80, method=6)   # móvil con malla 3D
reg = Image.open(f"{RAW}/reg_orto.png").convert("RGB")
reg.resize((4096, 4096), Image.BOX).save(f"{OUT}/reg.webp", quality=74, method=4)
reg.resize((2048, 2048), Image.BOX).save(f"{OUT}/reg_lite.webp", quality=78, method=4)
