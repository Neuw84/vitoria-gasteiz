"""Ruido 3D periódico para las nubes (96³, R: Perlin-Worley, G: Worley fbm). Uso: bake_noise.py <salida>"""
import sys, gzip
import numpy as np
from scipy.spatial import cKDTree

N = 96
rng = np.random.default_rng(1181)   # fundación de Nova Victoria
g = (np.stack(np.meshgrid(*[np.arange(N)] * 3, indexing="ij"), -1) + .5) / N


def worley(f):
    c = (np.stack(np.meshgrid(*[np.arange(f)] * 3, indexing="ij"), -1) + rng.random((f, f, f, 3))) / f
    d, _ = cKDTree(c.reshape(-1, 3) % 1, boxsize=1).query(g.reshape(-1, 3), workers=-1)
    return 1 - np.clip(d.reshape(N, N, N) * f, 0, 1)


def perlin(f):
    gr = rng.normal(size=(f, f, f, 3)); gr /= np.linalg.norm(gr, axis=-1, keepdims=True)
    p = g * f; i = np.floor(p).astype(int); w = p - i; s = w * w * w * (w * (w * 6 - 15) + 10)
    out = 0
    for k in np.ndindex(2, 2, 2):
        o = np.array(k); j = (i + o) % f
        out = out + np.sum(gr[j[..., 0], j[..., 1], j[..., 2]] * (w - o), -1) * np.prod(np.where(o, s, 1 - s), -1)
    return out


norm = lambda a: (a - a.min()) / (a.max() - a.min())
wf = .625 * worley(4) + .25 * worley(8) + .125 * worley(16)
pf = norm(sum(perlin(f) * .5 ** i for i, f in enumerate((4, 8, 16, 32))))
pw = norm(np.clip(pf * .62 + wf * .62, 0, 2))
# ecualiza a distribución suave para que la cobertura sea predecible
rank = lambda a: np.argsort(np.argsort(a.ravel())).reshape(a.shape) / a.size
pw = .65 * rank(pw) + .35 * pw
wd = norm(.625 * worley(6) + .25 * worley(12) + .125 * worley(24))
a = np.stack([pw, wd], -1)
a = (a * 255).astype(np.uint8)
d = np.diff(a, axis=2, prepend=0).astype(np.uint8)
data = gzip.compress(d[..., 0].tobytes() + d[..., 1].tobytes(), 9, mtime=0)
open(sys.argv[1] + "/noise.bin", "wb").write(data)
print("noise", len(data) / 1e6, "MB", a.mean((0, 1, 2)))
