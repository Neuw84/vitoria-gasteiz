"""Hornea la máscara de cobertura de las mallas 3D Tiles de geoEuskadi.

uso: python tools/mesh.py web/data

Las mallas no se guardan: el navegador las pide por teselas (web/js/mesh.js). Aquí solo se
calcula qué celdas de 32 m cubren, para que el relieve LiDAR no asome por delante de ellas:
255 = malla urbana de Vitoria 2026; de 1 a 192 = solo la malla de toda Euskadi de 2025, y el valor
codifica el sol de su vuelo en esa zona (tools/flight.py → tools/sol_2025.json), que `unshade` necesita.
"""
import json
import os
import struct
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image, ImageDraw
from pyproj import Transformer
from scipy.ndimage import binary_closing, binary_erosion, binary_fill_holes

from config import REGION

HOST = "https://www.geo.euskadi.eus"
CITY = HOST + "/server/rest/services/3d_tiles_VITORIA_2026/3DTilesServer/tileset.json"
ALL = HOST + "/cartografia/DatosDescarga/Cartografia_Basica/3DTiles/2025/tileset.json"
CELL = 32.0
SIZE = int(REGION["size"] / CELL)
E0, N1 = REGION["x0"], REGION["y0"] + REGION["size"]   # esquina noroeste
UTM = Transformer.from_crs(4978, 25830, always_xy=True)
Y_UP = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1.0]])   # glTF (y arriba) → 3D Tiles (z arriba)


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
    """Malla 2026: nodos del nivel pedido con su origen UTM; sigue los tileset externos solo si hace falta."""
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


def inside(box, m):
    """¿Toca la región la caja de un nodo? (sus ocho esquinas, de geocéntricas a UTM)"""
    b = np.array(box)
    s = np.array([[i, j, k] for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)])
    c = (m @ np.c_[b[:3] + s @ b[3:].reshape(3, 3), np.ones(8)].T).T
    e, n, _ = UTM.transform(c[:, 0], c[:, 1], c[:, 2])
    return e.max() > E0 and e.min() < E0 + REGION["size"] and n.max() > N1 - REGION["size"] and n.min() < N1


def level_ecef(node, url, m, name):
    """Malla 2025: nodos del nivel pedido con su transformación acumulada a geocéntricas."""
    if "transform" in node:
        m = m @ np.array(node["transform"]).reshape(4, 4).T
    if not inside(node["boundingVolume"]["box"], m):
        return []
    uri = (node.get("content") or {}).get("uri", "")
    full = urllib.parse.urljoin(url, uri)
    if f"/{name}/" in full and uri.endswith(".glb"):
        return [(full, m)]
    out = []
    if uri.endswith(".json"):
        out += level_ecef(json.loads(get(full))["root"], full, m, name)
    for c in node.get("children", []):
        out += level_ecef(c, url, m, name)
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

    own = np.array(j["nodes"][0].get("matrix", np.eye(4).ravel())).reshape(4, 4).T
    return read(p["attributes"]["POSITION"], 3).astype(float), read(p["indices"], 1).reshape(-1, 3), own


def paint(tiles, place):
    img = Image.new("1", (SIZE, SIZE))
    d = ImageDraw.Draw(img)
    with ThreadPoolExecutor(8) as ex:
        for (_, ref), glb in zip(tiles, ex.map(lambda t: get(t[0]), tiles)):
            pos, idx, own = triangles(glb)
            e, n = place(pos, ref, own)
            px = np.stack([(e - E0) / CELL, (N1 - n) / CELL], -1)[idx]
            for t in px:
                d.polygon([tuple(v) for v in t], fill=1)
    return np.array(img)


def ecef(pos, m, own):
    c = (m @ Y_UP @ own @ np.c_[pos, np.ones(len(pos))].T).T
    return UTM.transform(c[:, 0], c[:, 1], c[:, 2])[:2]


def main(out):
    city = level(json.loads(get(CITY))["root"], CITY, np.zeros(3), "L6")
    m26 = binary_erosion(binary_fill_holes(paint(city, lambda p, o, _: (p[:, 0] + o[0], p[:, 1] + o[1]))))   # solo celdas cubiertas por entero
    rest = level_ecef(json.loads(get(ALL))["root"], ALL, np.eye(4), "L7")
    m25 = binary_erosion(binary_closing(paint(rest, ecef), border_value=1), iterations=2)   # sin rellenar huecos: Treviño lo es
    sun = json.load(open(os.path.join(os.path.dirname(__file__), "sol_2025.json")))
    az = np.clip((np.array(sun["acimut"]) - 90) // 7.5, 0, 23).astype(int)   # 24 acimutes de 7,5° desde el este
    el = np.clip((np.array(sun["altura"]) - 26) // 6, 0, 7).astype(int)      # 8 alturas de 6° desde 26°
    code = np.kron(1 + az * 8 + el, np.ones((SIZE // len(az),) * 2, int))
    Image.fromarray(np.where(m26, 255, np.where(m25, code, 0)).astype("uint8")).save(f"{out}/malla.png", optimize=True)
    print(f"{len(city)} + {len(rest)} teselas; {m26.sum() * CELL**2 / 1e6:.1f} km² de malla urbana y {(m25 & ~m26).sum() * CELL**2 / 1e6:.1f} km² más de la de 2025")


if __name__ == "__main__":
    main(sys.argv[1])
