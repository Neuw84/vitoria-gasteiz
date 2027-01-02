"""Estima el sol del vuelo de la malla 3D de 2025, zona a zona.

uso: python tools/flight.py raw tools/sol_2025.json     (unos 15 min, 360 MB en raw/malla2025)

El vuelo duró días, así que la sombra grabada en las fotos cambia de una zona a otra. En 768 teselas
repartidas por la región (las de más relieve según la altura de la vegetación) se busca el sol que mejor
explica los píxeles oscuros: se simula la sombra sobre el propio relieve de la tesela y se correla con la
luminancia. Con las estimaciones fiables se rellena una rejilla de 64×64 celdas (640 m), que
tools/mesh.py guarda en la máscara de cobertura y `unshade` usa para aclarar esas sombras.
"""
import glob
import io
import json
import os
import struct
import sys
import urllib.parse
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor

import numpy as np
import rasterio
from PIL import Image
from scipy.ndimage import uniform_filter

from config import REGION
from mesh import ALL, UTM, Y_UP, get, inside

E0, N0, SIZE = REGION["x0"], REGION["y0"], REGION["size"]
BLOCK, PER_BLOCK, GRID = 2560, 3, 64


def index():
    """Teselas de nivel 2 (0,7 m por téxel) de la región, con su matriz a geocéntricas y su centro UTM."""
    out, subs = [], [(ALL, np.eye(4))]

    def walk(node, url, m):
        if "transform" in node:
            m = m @ np.array(node["transform"]).reshape(4, 4).T
        if not inside(node["boundingVolume"]["box"], m):
            return
        uri = (node.get("content") or {}).get("uri", "")
        full = urllib.parse.urljoin(url, uri)
        if uri.endswith(".glb") and "/L2/" in full:
            c = (m @ np.r_[node["boundingVolume"]["box"][:3], 1])[:3]
            e, n, _ = UTM.transform(*c)
            if E0 < e < E0 + SIZE and N0 < n < N0 + SIZE:
                out.append((full, m, e, n))
            return   # más abajo solo hay más detalle
        elif uri.endswith(".json"):
            subs.append((full, m))
        for c in node.get("children", []):
            walk(c, url, m)

    while subs:
        cur, subs = subs, []
        with ThreadPoolExecutor(8) as ex:
            for (u, m), b in zip(cur, ex.map(lambda t: get(t[0]), cur)):
                walk(json.loads(b)["root"], u, m)
    return out


def load(path, m):
    g = open(path, "rb").read()
    n = struct.unpack("<I", g[12:16])[0]
    j, b = json.loads(g[20:20 + n]), g[28 + n:]

    def read(i, width):
        a = j["accessors"][i]
        t = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[a["componentType"]]
        o = j["bufferViews"][a["bufferView"]].get("byteOffset", 0) + a.get("byteOffset", 0)
        return np.frombuffer(b, t, a["count"] * width, o).reshape(-1, width)

    p = j["meshes"][0]["primitives"][0]
    pos = read(p["attributes"]["POSITION"], 3).astype(float)
    own = np.array(j["nodes"][0].get("matrix", np.eye(4).ravel())).reshape(4, 4).T
    w = (m @ Y_UP @ own @ np.c_[pos, np.ones(len(pos))].T).T
    v = j["bufferViews"][j["images"][0]["bufferView"]]
    img = Image.open(io.BytesIO(b[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]])).convert("L")
    return np.stack(UTM.transform(w[:, 0], w[:, 1], w[:, 2]), 1), read(p["attributes"]["TEXCOORD_0"], 2), read(p["indices"], 1).reshape(-1, 3), np.asarray(img) / 255


def shadow(h, az, el, top=40):
    az, el = np.radians(az), np.radians(el)
    dx, dy, sh = np.sin(az), -np.cos(az), np.zeros(h.shape, bool)
    for d in np.arange(1.5, top / np.tan(el), 1.5):
        sh |= np.roll(h, (-round(dy * d), -round(dx * d)), (0, 1)) - d * np.tan(el) > h + 0.7
    return sh


def fit(tile):
    """(este, norte, acimut, altura, correlación) del sol que mejor explica las sombras de una tesela."""
    path, m = tile
    try:
        xyz, uv, idx, gray = load(path, m)
    except (OSError, ValueError, KeyError, struct.error):
        return (0, 0, 0, 0, 0)
    rng = np.random.default_rng(0)
    a, b, c = xyz[idx[:, 0]], xyz[idx[:, 1]], xyz[idx[:, 2]]
    nn = np.cross(b - a, c - a)
    area = np.linalg.norm(nn, axis=1)
    t = np.repeat(np.arange(len(idx)), np.minimum(np.ceil(area * 1.5), 600).astype(int))   # ~3 muestras por m²
    r1, r2 = rng.random((2, len(t)))
    s = r1 + r2 > 1
    r1[s], r2[s] = 1 - r1[s], 1 - r2[s]
    w = np.stack([1 - r1 - r2, r1, r2], 1)[..., None]
    p, q = (xyz[idx[t]] * w).sum(1), (uv[idx[t]] * w).sum(1)
    lum = gray[(q[:, 1] * gray.shape[0]).astype(int).clip(0, gray.shape[0] - 1), (q[:, 0] * gray.shape[1]).astype(int).clip(0, gray.shape[1] - 1)]
    e0, n1 = xyz[:, 0].min(), xyz[:, 1].max()
    cols, rows = int(xyz[:, 0].max() - e0) + 1, int(n1 - xyz[:, 1].min()) + 1
    x, y = (p[:, 0] - e0).astype(int).clip(0, cols - 1), (n1 - p[:, 1]).astype(int).clip(0, rows - 1)
    h = np.full((rows, cols), -1e4)
    np.maximum.at(h, (y, x), p[:, 2])
    seen = h > -1e3
    h[~seen] = np.median(h[seen])
    flat = (nn[:, 2] / np.maximum(area, 1e-9))[t] > 0.9   # solo superficies casi horizontales: su brillo no depende de la orientación
    tone, hits = np.zeros((rows, cols)), np.zeros((rows, cols))
    np.add.at(tone, (y[flat], x[flat]), lum[flat])
    np.add.at(hits, (y[flat], x[flat]), 1)
    ok = (hits > 0) & seen
    tone /= np.maximum(hits, 1)
    local = uniform_filter(tone * ok, 41) / np.maximum(uniform_filter(ok.astype(float), 41), 0.01)
    rel = (tone - local)[ok]

    def corr(az, el):
        s = shadow(h, az, el)[ok]
        return np.corrcoef(rel, s)[0, 1] if 0.005 < s.mean() < 0.995 else 0

    _, az, el = min((corr(az, el), az, el) for az in range(95, 266, 15) for el in (30, 40, 50, 60, 70))
    c, az, el = min((corr(a2, e2), a2, e2) for a2 in range(az - 10, az + 11, 5) for e2 in range(el - 6, el + 7, 3))
    return (xyz[:, 0].mean(), xyz[:, 1].mean(), az, el, c)


def main(raw, out):
    tiles, veg = index(), [rasterio.open(f) for f in glob.glob(f"{raw}/reg_veg_*.tif")]

    def relief(e, n):
        pts = np.array([(e + dx, n + dy) for dx in (-60, -20, 20, 60) for dy in (-40, 0, 40)])
        z = []
        for r in veg:
            b = r.bounds
            m = (pts[:, 0] > b.left) & (pts[:, 0] < b.right) & (pts[:, 1] > b.bottom) & (pts[:, 1] < b.top)
            z += [v[0] for v in r.sample(pts[m])] if m.any() else []
        return np.clip(z, 0, 30).std() if len(z) > 3 else 0

    blocks = {}
    for t in tiles:
        blocks.setdefault((int((t[2] - E0) // BLOCK), int((t[3] - N0) // BLOCK)), []).append(t)
    pick = []
    for ts in blocks.values():
        ts = ts[::max(1, len(ts) // 12)][:12]
        pick += sorted(ts, key=lambda t: -relief(t[2], t[3]))[:PER_BLOCK]
    print(f"{len(tiles)} teselas de nivel 2, {len(pick)} elegidas", flush=True)
    os.makedirs(f"{raw}/malla2025", exist_ok=True)

    def fetch(t):
        path = f"{raw}/malla2025/{t[0].split('/')[-1]}"
        if not os.path.exists(path):
            open(path, "wb").write(get(t[0]))
        return path, t[1]

    with ThreadPoolExecutor(8) as ex:
        local = list(ex.map(fetch, pick))
    with ProcessPoolExecutor() as ex:
        r = np.array(list(ex.map(fit, local, chunksize=4)))
    r = r[r[:, 4] < -0.12]   # solo donde la sombra simulada explica algo
    print(f"{len(r)} estimaciones fiables; medianas: acimut {np.median(r[:, 2]):.0f}°, altura {np.median(r[:, 3]):.0f}°", flush=True)

    def median(v, w):
        i = np.argsort(v)
        c = np.cumsum(w[i])
        return v[i][np.searchsorted(c, c[-1] / 2)]

    def at(e, n, skip=-1):
        d = np.hypot(r[:, 0] - e, r[:, 1] - n)
        d[skip] = 1e9 if skip >= 0 else d[skip]
        m = d < 4000
        if m.sum() < 2:
            m = np.zeros(len(r), bool)
            m[np.argsort(d)[:3]] = True
        w = -r[m, 4] * np.exp(-d[m] ** 2 / (2 * 2000**2)) + 1e-9
        return median(r[m, 2], w), median(r[m, 3], w)

    err = np.array([np.abs(np.array(at(r[i, 0], r[i, 1], i)) - r[i, 2:4]) for i in range(len(r))])
    print(f"dejando una fuera, error mediano: acimut {np.median(err[:, 0]):.0f}°, altura {np.median(err[:, 1]):.0f}°")
    cell = SIZE / GRID
    grid = np.array([[at(E0 + (x + 0.5) * cell, N0 + SIZE - (y + 0.5) * cell) for x in range(GRID)] for y in range(GRID)])
    note = f"sol del vuelo de la malla 3D de 2025 en celdas de {cell:.0f} m, de noroeste a sureste (tools/flight.py)"
    json.dump({"nota": note, "acimut": grid[..., 0].astype(int).tolist(), "altura": grid[..., 1].astype(int).tolist()}, open(out, "w"), separators=(",", ":"))


if __name__ == "__main__":
    main(*sys.argv[1:3])
