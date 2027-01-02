"""Altura de la malla 3D de Vitoria 2026 en cuadrícula de 1 m, para medir copas de árboles.

uso: python tools/canopy.py raw

El LiDAR se voló sin hoja y el inventario municipal da rangos a veces viejos; la malla (con hoja) ve la copa
real. Baja el nivel L5 (unos 139 ficheros, 270 MB, un vértice cada 2 m o menos), toma la altura máxima de sus
triángulos en cada celda de la ciudad y la guarda en raw/malla_2026.npy (cota en metros; NaN sin cobertura).
"""
import json
import os
import struct
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np

from config import CITY as BOX
from mesh import CITY, get, level

DROP = 0.45      # desfase mediano de la malla con el LiDAR en zonas llanas (como en web/js/mesh.js)


def read(data):
    """Vértices (este, norte, cota relativos al origen de la tesela) y triángulos de un .glb."""
    size = struct.unpack("<I", data[12:16])[0]
    j, b = json.loads(data[20:20 + size]), data[28 + size:]

    def accessor(k):
        a = j["accessors"][k]
        v = j["bufferViews"][a["bufferView"]]
        kind = {5126: "<f4", 5125: "<u4", 5123: "<u2"}[a["componentType"]]
        cols = {"VEC3": 3, "SCALAR": 1}[a["type"]]
        return np.frombuffer(b, kind, a["count"] * cols, v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, cols)
    p = j["meshes"][0]["primitives"][0]
    return accessor(p["attributes"]["POSITION"]).astype(np.float64), accessor(p["indices"]).reshape(-1, 3)


def raster(p, tri, x0, y1, out):
    """Acumula en `out` la cota máxima por celda, muestreando cada triángulo cada 0,6 m."""
    n = len(out)
    a, b, c = (p[tri[:, k]] for k in range(3))
    edge = np.max([np.abs(b - a)[:, :2].max(1), np.abs(c - a)[:, :2].max(1), np.abs(c - b)[:, :2].max(1)], 0)
    parts = np.clip(np.ceil(edge / .6).astype(int), 1, 60)
    for k in np.unique(parts):
        s = parts == k
        u, v = np.meshgrid(np.arange(k + 1) / k, np.arange(k + 1) / k)
        keep = u + v <= 1 + 1e-9
        u, v = u[keep][:, None], v[keep][:, None]
        step = 200000 // len(u) + 1
        for q in range(0, s.sum(), step):
            A, B, C = (t[s][q:q + step, None] for t in (a, b, c))
            e = (A * (1 - u - v) + B * u + C * v).reshape(-1, 3)
            i, j = np.floor(e[:, 0] - x0).astype(int), np.floor(y1 - e[:, 1]).astype(int)
            ok = (i >= 0) & (i < n) & (j >= 0) & (j < n)
            np.maximum.at(out, (j[ok], i[ok]), e[ok, 2].astype(np.float32))


def main(raw):
    os.makedirs(f"{raw}/malla", exist_ok=True)
    tiles = level(json.loads(get(CITY))["root"], CITY, np.zeros(3), "L5")

    def fetch(t):
        path = f"{raw}/malla/{t[0].split('/')[-1]}"
        if not os.path.exists(path):
            data = get(t[0])
            with open(path, "wb") as f:
                f.write(data)
        return path
    with ThreadPoolExecutor(6) as ex:
        paths = list(ex.map(fetch, tiles))
    out = np.full((BOX["size"],) * 2, -np.inf, np.float32)
    for path, (_, origin) in zip(paths, tiles):
        with open(path, "rb") as f:
            p, tri = read(f.read())
        raster(p + origin, tri, BOX["x0"], BOX["y0"] + BOX["size"], out)
    out[~np.isfinite(out)] = np.nan
    np.save(f"{raw}/malla_2026.npy", out - DROP)
    print("malla 2026: %d teselas, cubre el %.0f %% de la ciudad" % (len(tiles), 100 * np.isfinite(out).mean()))


if __name__ == "__main__":
    main(sys.argv[1])
