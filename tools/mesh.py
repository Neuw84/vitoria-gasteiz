"""Hornea la máscara de cobertura de la malla 3D Tiles de geoEuskadi.

uso: python tools/mesh.py web/data

La malla no se guarda: el navegador la pide por teselas (web/js/mesh.js). Aquí solo se
calcula qué celdas de 32 m cubre, para que el relieve LiDAR no asome por delante de ella.
"""
import json
import struct
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_erosion, binary_fill_holes

from config import CITY

ROOT = "https://www.geo.euskadi.eus/server/rest/services/3d_tiles_VITORIA_2026/3DTilesServer/tileset.json"
SIZE, CELL = 512, 32.0   # 16 384 m centrados en la ciudad
E0, N0 = CITY["x0"] + CITY["size"] / 2, CITY["y0"] + CITY["size"] / 2


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "opendata-downloader/1.0"})
    for k in range(5):
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                return r.read()
        except OSError as e:
            err = e
            time.sleep(1 + k)
    raise err


def level(node, url, origin, name):
    """Nodos del nivel pedido con su origen UTM; sigue los tileset externos solo si hace falta."""
    crs = node.get("extensions", {}).get("ESRI_crs", {})
    if "transform" in crs:
        origin = origin + np.array(crs["transform"][12:15])
    uri = (node.get("content") or {}).get("uri", "")
    full = urllib.parse.urljoin(url, uri)
    if f"/{name}/" in full and uri.endswith(".glb"):
        return [(full, origin)]
    out = []
    if uri.endswith(".json"):
        out += level(json.loads(get(full))["root"], full, origin, name)
    for c in node.get("children", []):
        out += level(c, url, origin, name)
    return out


def triangles(glb):
    n = struct.unpack("<I", glb[12:16])[0]
    j, base = json.loads(glb[20:20 + n]), 28 + n
    p = j["meshes"][0]["primitives"][0]

    def read(i, width):
        a = j["accessors"][i]
        t = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[a["componentType"]]
        o = base + j["bufferViews"][a["bufferView"]].get("byteOffset", 0) + a.get("byteOffset", 0)
        return np.frombuffer(glb, t, a["count"] * width, o).reshape(-1, width)

    return read(p["attributes"]["POSITION"], 3)[read(p["indices"], 1).reshape(-1, 3)]


def main(out):
    tiles = level(json.loads(get(ROOT))["root"], ROOT, np.zeros(3), "L6")
    img = Image.new("1", (SIZE, SIZE))
    d = ImageDraw.Draw(img)
    with ThreadPoolExecutor(6) as ex:
        for (_, o), glb in zip(tiles, ex.map(lambda t: get(t[0]), tiles)):
            xy = triangles(glb)[..., :2] + o[:2]
            px = np.stack([(xy[..., 0] - E0) / CELL + SIZE / 2, (N0 - xy[..., 1]) / CELL + SIZE / 2], -1)
            for t in px:
                d.polygon([tuple(v) for v in t], fill=1)
    m = binary_erosion(binary_fill_holes(np.array(img)))   # solo celdas cubiertas por entero
    Image.fromarray((m * 255).astype("uint8")).convert("1").save(f"{out}/malla.png", optimize=True)
    print(f"{len(tiles)} teselas, {m.sum() * CELL**2 / 1e6:.1f} km² cubiertos")


if __name__ == "__main__":
    main(sys.argv[1])
