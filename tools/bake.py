"""Convierte los datos en bruto en texturas compactas para el visor.

Uso: python tools/bake.py <raw> <bta> <salida>

Salidas (norte arriba, todas con gradiente 2D + gzip salvo las ortofotos):
  city_dtm   2048² u16  terreno, 4 m/px, cota = BASE + v*0.05
  city_roof  4096² u16  altura de cubierta sobre el terreno (×0.05 m), 2 m/px
  city_roof_hd 8192² igual a 1 m/px, para calidad alta
  city_obj   4096² rgba orientación de fachada, árbol (×0.2 m; LiDAR más inventario municipal), año-1800 | agua fuera de edificio, plantas
  city_sdf   8192² u8   distancia con signo a la huella del edificio, 1 m/px, (v-128)/32 m
  reg_dtm    2048² u16  terreno, 20 m/px
  reg_cov    2048² rg   vegetación (×0.2 m), agua
"""
import sys, os, json, gzip
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from PIL import Image
import rasterio
from rasterio.features import rasterize
from rasterio.transform import from_origin
import shapefile
from config import CITY, REGION, ATTRIBUTION

RAW, BTA, OUT = sys.argv[1:4]
BASE, QZ, QTREE, SDF_K = 150.0, 0.05, 0.2, 32
Image.MAX_IMAGE_PIXELS = None


def log(*a): print(*a, flush=True)


def mosaic(prefix, n, px):
    out = np.zeros((n * px, n * px), np.float32)
    for j in range(n):
        for i in range(n):
            with rasterio.open(f"{RAW}/{prefix}_{i}_{j}.tif") as r:
                a = r.read(1, out_shape=(px, px), resampling=rasterio.enums.Resampling.bilinear).astype(np.float32)
            r0 = (n - 1 - j) * px
            out[r0:r0 + px, i * px:(i + 1) * px] = a
    return out


def fill(a, bad):
    if bad.any():
        idx = ndi.distance_transform_edt(bad, return_distances=False, return_indices=True)
        a = a[tuple(idx)]
    return a


def block(a, k, f=np.mean):
    h, w = a.shape
    return f(a.reshape(h // k, k, w // k, k), axis=(1, 3))


def save(name, a):
    """Predictor de gradiente (izq + arriba - diagonal) por canal, planos de bytes y gzip."""
    a = np.atleast_3d(a)
    planes = []
    for c in range(a.shape[2]):
        v = a[..., c].astype(np.int32)
        d = v.copy()
        d[:, 1:] -= v[:, :-1]
        e = d.copy()
        e[1:] -= d[:-1]
        if a.dtype == np.uint16:
            e = e.astype(np.int16).astype(np.int32)
            z = ((e << 1) ^ (e >> 31)) & 0xFFFF
            planes += [(z & 255).astype(np.uint8), (z >> 8).astype(np.uint8)]
        else:
            planes.append((e & 255).astype(np.uint8))
    data = gzip.compress(b"".join(p.tobytes() for p in planes), 9, mtime=0)
    with open(f"{OUT}/{name}.bin", "wb") as f:
        f.write(data)
    log(name, a.shape, a.dtype, f"{len(data)/1e6:.2f} MB")


def sdf_tile(args):
    shapes, x0, ytop = args
    T, P, K = 1024, 4, 4                       # m de tesela, m de margen, submuestras por metro
    n = (T + 2 * P) * K
    if not shapes:
        return np.zeros((T, T), np.uint8)
    m = rasterize(shapes, (n, n), transform=from_origin(x0 - P, ytop + P, 1 / K, 1 / K), dtype=np.uint8)
    if not m.any():
        return np.zeros((T, T), np.uint8)
    d = (ndi.distance_transform_edt(m) - ndi.distance_transform_edt(1 - m)) / K
    d = block(d[P * K:-P * K, P * K:-P * K], K)
    return np.clip(np.round(d * 4) / 4 * SDF_K + 128, 0, 255).astype(np.uint8)


def planar(z, m, win):
    """Filtro de Kuwahara con planos: cada píxel adopta el plano de la ventana vecina que mejor
    ajusta. Elimina el ruido LiDAR y conserva cumbreras, aleros y saltos entre cubiertas."""
    r = win // 2
    k0, k1 = np.ones(win, np.float32), np.arange(-r, r + 1, dtype=np.float32)
    k2 = k1 * k1
    cor = lambda a, ky, kx: ndi.correlate1d(ndi.correlate1d(a, ky, axis=0, mode="nearest"), kx, axis=1, mode="nearest")
    m = m.astype(np.float32)
    ref = np.where(m > 0, z, 0)
    S, X, Y = cor(m, k0, k0) + 1e-3, cor(m, k0, k1), cor(m, k1, k0)
    XX, YY, XY = cor(m, k0, k2), cor(m, k2, k0), cor(m, k1, k1)
    Z, XZ, YZ, ZZ = cor(ref, k0, k0), cor(ref, k0, k1), cor(ref, k1, k0), cor(ref * ref, k0, k0)
    mz = Z / S
    cxx, cyy, cxy = XX - X * X / S + .5, YY - Y * Y / S + .5, XY - X * Y / S
    cxz, cyz = XZ - X * mz, YZ - Y * mz
    det = cxx * cyy - cxy * cxy
    a, b = (cxz * cyy - cyz * cxy) / det, (cyz * cxx - cxz * cxy) / det
    c = mz - a * X / S - b * Y / S
    var = np.maximum(ZZ / S - mz * mz - (a * cxz + b * cyz) / S, 0) + 2.0 / S
    best, out = np.full_like(z, 1e9), z.copy()
    for dy in (-r, 0, r):
        for dx in (-r, 0, r):
            sh = lambda q: np.roll(q, (-dy, -dx), (0, 1))
            v = sh(var) * (1 if dx or dy else .85)
            t = v < best
            best = np.where(t, v, best)
            out = np.where(t, sh(c) - sh(a) * dx - sh(b) * dy, out)
    return np.where(m > 0, out, z), best


def planar_tile(args):
    z, m = args
    if not m.any():
        return z[32:-32, 32:-32]
    lo, hi = ndi.minimum_filter(z, 5), ndi.maximum_filter(z, 5)
    base = z
    z = planar(z, m, 5)[0]
    done = np.zeros(z.shape, bool)
    out = z.copy()
    for win, rms in ((17, .22), (11, .26), (7, .35), (5, 99)):   # el plano más grande que aún ajusta bien
        f, v = planar(base, m, win)
        ok = ~done & (v - 2.0 / win ** 2 < rms * rms)
        out[ok] = f[ok]; done |= ok
    z = np.clip(planar(np.clip(out, lo, hi), m, 5)[0], lo, hi)
    return z[32:-32, 32:-32]


def facades(feats, top, x0):
    """Orientación (0-180° → 1-255) del muro más próximo, a 2 m."""
    segs = []
    for f in feats:
        g = f["geometry"]
        for poly in ([g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]):
            for ring in poly:
                p = np.array(ring)[:, :2]
                d = np.diff(p, axis=0)
                for q0, q1, v, l in zip(p[:-1], p[1:], d, np.hypot(*d.T)):
                    if l > .3:
                        a = np.degrees(np.arctan2(-v[1], v[0])) % 180     # ejes del mundo: z = sur
                        segs.append((l, {"type": "LineString", "coordinates": [q0.tolist(), q1.tolist()]}, int(round(a / 180 * 254)) + 1))
    segs.sort(key=lambda s: s[0])                                          # mandan los muros largos
    im = rasterize(((s[1], s[2]) for s in segs), (8192, 8192), transform=from_origin(x0, top, 1, 1), dtype=np.uint8)
    idx = ndi.distance_transform_edt(im == 0, return_distances=False, return_indices=True)
    return im[tuple(idx)][::2, ::2]


def orto(name, n):
    """Mosaico de la ortofoto, con el norte arriba."""
    im = Image.new("RGB", (n * 2048, n * 2048))
    for j in range(n):
        for i in range(n):
            im.paste(Image.open(f"{RAW}/{name}_orto_{i}_{j}.jpg"), (i * 2048, (n - 1 - j) * 2048))
    return im


RANGE = {"< 3": 2.5, "1 - 3": 2, "3 - 5": 4, "5 - 8": 6.5, "8 - 12": 10, "12 - 16": 14, "> 16": 18,
         "12 - 18": 15, "18 - 25": 21.5, "25 - 30": 27.5, "30 - 35": 32.5}


CONE = ("Cedrus", "Picea", "Abies", "Pinus", "Sequoia", "Sequoiadendron", "Taxodium", "Metasequoia", "Liquidambar", "Thuja",
        "Chamaecyparis", "Calocedrus", "Pseudotsuga", "Larix", "Taxus", "Cupressocyparis")
SLIM = ("Cupressus", "italica", "bolleana", "fastigiata", "pyramidalis", "columnaris")
WEEP = ("Betula", "Salix")


def habit(name):
    """Porte del árbol según su especie: 0 redondeado, 1 columnar, 2 cónico, 3 péndulo."""
    g, low = name.split(" ")[0].capitalize(), name.lower()
    return 1 if g in SLIM or any(k in low for k in SLIM[1:]) else 2 if g in CONE else 3 if g in WEEP else 0


def canopy(mdt, houses):
    """Altura sobre el terreno de lo que no es edificio en la malla de 2026, o None si no se ha bajado."""
    path = f"{RAW}/malla_2026.npy"
    if not os.path.exists(path):
        log("sin raw/malla_2026.npy (tools/canopy.py): copas según LiDAR e inventario")
        return None
    seen = np.nan_to_num(np.load(path) - mdt, nan=0).clip(0, 50).astype(np.float32)
    seen[ndi.binary_dilation(houses, iterations=2)] = 0      # las fachadas de la malla se salen de la huella
    return ndi.grey_opening(seen, 3)


def crowns(seen, pos, h, d):
    """Mide los árboles de posición `pos` (fila, columna) sobre `seen`, la altura de las copas en la malla de fotos.

    Devuelve altura y diámetro corregidos donde la malla ve el árbol (los demás conservan h y d), y las celdas de
    copa. Cada celda es del tronco más cercano, sin pasar del radio que da de sí un árbol de esa altura.
    """
    j, i = pos.astype(int).T
    top = ndi.maximum_filter(seen, 3)[j, i]
    ok = top > np.maximum(1.8, .5 * h)          # si se ve mucho más bajo, la malla no lo ha reconstruido
    h = np.where(ok, np.minimum(top, np.maximum(2.2 * h, h + 4)), h)
    cj, ci = np.nonzero(seen > 1.8)
    dist, who = cKDTree(pos).query(np.c_[cj, ci] + .5, distance_upper_bound=10)
    keep = np.isfinite(dist)
    cj, ci, dist, who = cj[keep], ci[keep], dist[keep], who[keep]
    keep = ok[who] & (dist < .65 * h[who] + 1) & (seen[cj, ci] > .5 * h[who])
    cj, ci, who = cj[keep], ci[keep], who[keep]
    wide = 2 * np.sqrt(np.bincount(who, minlength=len(pos)) / np.pi)
    return h, np.where(ok & (wide > .7 * d), wide, d), ok, (cj, ci, np.minimum(seen[cj, ci], h[who] * 1.1))


def inventory(tree, box, seen=None):
    """Añade los árboles del inventario municipal que el LiDAR no recoge (jóvenes o de copa estrecha).

    La altura y el diámetro de copa vienen en rangos: se toma el centro y se estampa una cúpula.
    Guarda además trees.bin, con esos árboles y los que solo ve el LiDAR, para dibujarlos en 3D de cerca:
    n (u32) y, por columnas, x y z (u16, ×1/8 m desde la esquina noroeste), altura (u8, ×0,2 m),
    copa (u8, ×0,1 m) y porte (u8), ordenados por celdas de 64 m.
    Con `seen` (tools/canopy.py) mandan la altura y la copa que se ven en la malla de 2026, también para las sombras.
    """
    path = f"{RAW}/arbolado/arboladourbano26"
    if not os.path.exists(path + ".shp"):
        log("sin inventario de arbolado: solo LiDAR")
        return tree
    n, pts = box["size"], []
    for sr in shapefile.Reader(path, encoding="utf-8", encodingErrors="replace").iterShapeRecords():
        q = sr.record
        h, d = RANGE.get(q["ALTUR_TOTA"]), RANGE.get(q["DIAME_COPA"])
        if q["PRESENCIA"] != "SI" or not sr.shape.points or not (h or d):
            continue
        x, y = sr.shape.points[0]
        x, y = x - box["x0"], box["y0"] + n - y
        if 20 <= x < n - 20 and 20 <= y < n - 20:
            pts.append((y, x, h or 2 + 1.1 * d, d or .55 * h, habit(q["ESPECIE"] or "")))
    y, x, h, d, kind = np.array(pts).T
    j, i = y.astype(int), x.astype(int)
    miss = ndi.maximum_filter(tree, 5)[j, i] < 1.8
    out = tree.copy()
    for rad in np.unique(np.ceil(d[miss] / 2)).astype(int):
        s = miss & (np.ceil(d / 2) == rad)
        for dj in range(-rad, rad + 1):
            for di in range(-rad, rad + 1):
                k = 1 - (dj * dj + di * di) / (d[s] / 2 + .5) ** 2
                ok = k > 0
                np.maximum.at(out, (j[s][ok] + dj, i[s][ok] + di), h[s][ok] * (.45 + .55 * np.sqrt(k[ok])))
    log("arbolado: %d árboles en el inventario, %d añadidos porque no están en el LiDAR; celdas con árbol %.3f → %.3f"
        % (len(j), miss.sum(), (tree > 0).mean(), (out > 0).mean()))
    # donde el LiDAR sí ve el árbol, su altura medida vale más que el rango del inventario
    lidar = ndi.maximum_filter(tree, 5)[j, i]
    h = np.where(miss, h, np.clip(lidar, h * .6, h * 1.5))
    # árboles que el inventario no trae (parques, fincas, bosque): cimas del LiDAR que en la ortofoto son verdes
    rgb = np.asarray(orto("city", 4)).astype(np.int16)
    green = ndi.uniform_filter((2 * rgb[..., 1] - rgb[..., 0] - rgb[..., 2]).astype(np.float32), 5) > 4
    smooth = ndi.gaussian_filter(tree, 1.0)
    pj, pi = np.nonzero((smooth == ndi.maximum_filter(smooth, 5)) & (tree > 4) & green)
    edge = (pj >= 20) & (pj < n - 20) & (pi >= 20) & (pi < n - 20)
    pj, pi = pj[edge], pi[edge]
    far = cKDTree(np.c_[y, x]).query(np.c_[pj, pi], distance_upper_bound=3.5)[0] > 3.5
    pj, pi = pj[far], pi[far]
    # copa: las celdas con árbol se reparten entre los árboles por cercanía, y el área de cada uno da su diámetro
    cj, ci = np.nonzero(out > 1.8)
    dist, who = cKDTree(np.r_[np.c_[y, x], np.c_[pj, pi]]).query(np.c_[cj, ci], distance_upper_bound=9)
    ph = ndi.maximum_filter(tree, 5)[pj, pi]
    ok = np.isfinite(dist)
    ok[ok] = out[cj[ok], ci[ok]] > .5 * np.r_[h, ph][who[ok]]   # el matorral bajo un árbol no es su copa
    area = np.bincount(who[ok], minlength=len(y) + len(pj))
    wide = 2.1 * np.sqrt(area / np.pi)
    d = np.where(miss, d, np.clip(wide[:len(y)], d * .7, d * 2.2))
    pd = np.clip(wide[len(y):], 2, 16)
    log("arbolado: %d árboles más detectados en el LiDAR; copa mediana %.1f m (inventario) y %.1f m" % (len(pj), np.median(d), np.median(pd)))
    y, x, h, d = np.r_[y, pj + .5], np.r_[x, pi + .5], np.r_[h, ph], np.r_[d, pd]
    kind = np.r_[kind, np.where(ph > 2.6 * pd, 1, 0)]   # sin especie: columnar si es mucho más alto que ancho
    if seen is not None:
        h0 = h
        h, d, ok, (cj, ci, v) = crowns(seen, np.c_[y, x], h, d)
        np.maximum.at(out, (cj, ci), v.astype(out.dtype))
        log("arbolado: %d árboles medidos en la malla de 2026 (%d más de 1,5 veces más altos); celdas con árbol %.3f" % (ok.sum(), (h > 1.5 * h0).sum(), (out > 0).mean()))
    j, i = y.astype(int), x.astype(int)
    o = np.lexsort((i, j // 64 * 128 + i // 64))
    cols = [np.round(x[o] * 8).astype("<u2"), np.round(y[o] * 8).astype("<u2"), np.round(h[o] / .2).clip(1, 255).astype(np.uint8),
            np.round(d[o] / .1).clip(1, 255).astype(np.uint8), kind[o].astype(np.uint8)]
    with gzip.GzipFile(f"{OUT}/trees.bin", "wb", 9, mtime=0) as f:
        f.write(np.uint32(len(o)).tobytes() + b"".join(c.tobytes() for c in cols))
    log("trees.bin %.2f MB, portes" % (os.path.getsize(f"{OUT}/trees.bin") / 2 ** 20), np.bincount(kind.astype(int)).tolist())
    return out


def water(box, n):
    shp = []
    bb = [box["x0"], box["y0"], box["x0"] + box["size"], box["y0"] + box["size"]]
    for name in ("BTA_HID_AGUAS_A", "BTA_HID_CORRIENTES_A"):
        r = shapefile.Reader(f"{BTA}/{name}/{name}_5000", encoding="utf-8", encodingErrors="replace")
        shp += [s.__geo_interface__ for s in r.iterShapes(bbox=bb) if s.points]
    k = 2
    m = rasterize(shp, (n * k, n * k), transform=from_origin(bb[0], bb[3], box["size"] / n / k, box["size"] / n / k), dtype=np.uint8)
    return (block(m.astype(np.float32), k) * 255).astype(np.uint8)


def main():
    os.makedirs(OUT, exist_ok=True)
    c, r = CITY, REGION
    # --- región
    reg = mosaic("reg_mdt", 4, 512)
    reg = fill(reg, ~((reg > 50) & (reg < 2000)))
    veg = np.clip(mosaic("reg_veg", 4, 512), 0, 45)
    log("región", reg.min(), reg.max(), "veg media", veg.mean())
    # --- ciudad
    mdt, mds = mosaic("city_mdt", 4, 2048), mosaic("city_mds", 4, 2048)
    bad = ~((mdt > 300) & (mdt < 1600))
    log("vacíos MDT %.4f MDS %.4f" % (bad.mean(), (~((mds > 300) & (mds < 1600))).mean()))
    mdt = fill(mdt, bad)
    nd = np.where((mds > 300) & (mds < 1600), mds - mdt, 0)
    dtm = block(mdt, 4)
    # fundido del borde con el nivel regional, con la misma interpolación bilineal que el shader
    n = 2048
    px = (np.arange(n) + .5) * 4
    gx = (c["x0"] - r["x0"] + px) / 20 - .5
    gy = (r["y0"] + r["size"] - (c["y0"] + c["size"]) + px) / 20 - .5
    low = ndi.map_coordinates(reg, np.meshgrid(gy, gx, indexing="ij"), order=1)
    log("desfase vertical ciudad-región", np.median(dtm - low), np.std(dtm - low))
    e = np.minimum(px, 8192 - px)
    w = np.clip((np.minimum.outer(e, e) - 8) / 250, 0, 1)
    dtm = low + (dtm - low) * (w * w * (3 - 2 * w))
    save("city_dtm", np.round((dtm - BASE) / QZ).astype(np.uint16))
    save("reg_dtm", np.round((reg - BASE) / QZ).clip(0).astype(np.uint16))

    # --- edificios
    with open(f"{RAW}/buildings.json") as f:
        feats = json.load(f)["features"]
    feats = [f for f in feats if f["geometry"] and (f["properties"]["numberOfFloorsAboveGround"] or 0) > 0]
    top = c["y0"] + c["size"]
    jobs, boxes = [], []
    for f in feats:
        g = f["geometry"]
        ring = np.array(g["coordinates"][0] if g["type"] == "Polygon" else g["coordinates"][0][0])[:, :2]
        boxes.append([*ring.min(0), *ring.max(0)] if g["type"] == "Polygon" else
                     [*np.min([np.array(p[0])[:, :2].min(0) for p in g["coordinates"]], 0),
                      *np.max([np.array(p[0])[:, :2].max(0) for p in g["coordinates"]], 0)])
    boxes = np.array(boxes)
    for j in range(8):
        for i in range(8):
            x, y = c["x0"] + i * 1024, top - j * 1024
            hit = (boxes[:, 0] < x + 1030) & (boxes[:, 2] > x - 6) & (boxes[:, 1] < y + 6) & (boxes[:, 3] > y - 1030)
            jobs.append(([feats[k]["geometry"] for k in np.flatnonzero(hit)], x, y))
    sdf = np.zeros((8192, 8192), np.uint8)
    with ProcessPoolExecutor(4) as ex:
        for k, t in enumerate(ex.map(sdf_tile, jobs)):
            j, i = divmod(k, 8)
            sdf[j * 1024:j * 1024 + 1024, i * 1024:i * 1024 + 1024] = t
    save("city_sdf", sdf)

    ids = rasterize(((f["geometry"], k + 1) for k, f in enumerate(feats)), (8192, 8192),
                    transform=from_origin(c["x0"], top, 1, 1), dtype=np.int32)
    lab = np.arange(1, len(feats) + 1)
    inside = np.where(ndi.minimum_filter(ids, 3) == ids, ids, 0)
    med = ndi.median(nd, inside, lab)
    med = np.nan_to_num(med)
    floors = np.array([f["properties"]["numberOfFloorsAboveGround"] for f in feats])
    cat = np.array([f["properties"]["heightAboveGround"] or 0 for f in feats], float)
    cat = np.where(cat > 0, cat, floors * 3.0)
    year = np.array([int((f["properties"]["dateOfConstruction"] or "0")[:4]) for f in feats])
    new = (med < 2) | (med > 5 * cat + 15)     # demolido/posterior al vuelo: se usa la altura catastral
    log("edificios", len(feats), "sin volumen LiDAR", new.sum(), "altura máx", med.max(), "años", np.percentile(year[year > 0], [0, 5, 50, 95, 100]))
    lut = lambda a: np.concatenate([[0], a])
    roof = ndi.median_filter(nd, 3)
    m = lut(med)[ids]
    roof = np.where(lut(new)[ids] > 0, lut(cat)[ids], np.clip(roof, np.maximum(2.2, m * .45), m * 2.2 + 12))
    deep = np.where(ndi.minimum_filter(ids, 5) == ids, ids, 0)     # sin el borde de 2 m, donde el LiDAR mezcla calle y alero
    core = (deep > 0) | ((inside > 0) & (ndi.maximum_filter(deep, 5) == 0)) | ((ids > 0) & (ndi.maximum_filter(inside, 3) == 0))
    near = ndi.distance_transform_edt(~core, return_distances=False, return_indices=True)
    nr = tuple(near)
    roof, ids_near = roof[nr], ids[nr]
    dil = ndi.binary_dilation(ids > 0, iterations=6)
    P = 32
    rp, dp = np.pad(roof, P, mode="edge").astype(np.float32), np.pad(dil, P)
    cut = [(slice(j, j + 1024 + 2 * P), slice(i, i + 1024 + 2 * P)) for j in range(0, 8192, 1024) for i in range(0, 8192, 1024)]
    with ProcessPoolExecutor(4) as ex:
        for k, t in enumerate(ex.map(planar_tile, [(rp[c_], dp[c_]) for c_ in cut])):
            j, i = divmod(k, 8)
            roof[j * 1024:j * 1024 + 1024, i * 1024:i * 1024 + 1024] = t
    roof = np.where(dil, np.maximum(roof, 2), 0)
    roof2 = block(roof, 2)
    idn = ids_near[::2, ::2] * dil[::2, ::2]
    # --- arbolado y otros objetos fuera de las huellas
    # El LiDAR se voló sin hoja: las copas salen porosas (celdas a 0 m junto a otras a 15 m) y una apertura
    # sola las borraba. El cierre previo tapa esos poros; la apertura sigue quitando farolas y cables.
    near = ndi.binary_dilation(ids > 0, iterations=1)
    tree = np.where(near, 0, np.clip(nd, 0, 50))
    tree = ndi.grey_opening(np.where(near, 0, ndi.grey_closing(tree, 5)), 3)
    tree[tree < 1.8] = 0
    tree = np.where(near, 0, inventory(tree, c, canopy(mdt, ids > 0)))
    tree2 = block(tree, 2, np.max) * .5 + block(tree, 2) * .5
    tree2 *= np.kron(w > .05, np.ones((2, 2)))
    wat = water(c, 4096)
    tree2[wat > 127] = 0
    edge = block(sdf, 2) > 104                 # hasta ~0,75 m fuera de la huella llevan atributos
    a_year = np.where(edge, np.clip(lut(year)[idn] - 1800, 1, 254), wat)
    a_floor = np.where(edge, np.clip(lut(floors)[idn], 1, 255), 0)
    ang = np.where(block(dil.astype(np.float32), 2) > 0, facades(feats, top, c["x0"]), 0)
    save("city_roof_hd", (np.round(roof / QZ / 2) * 2).astype(np.uint16))
    save("city_roof", np.round(roof2 / QZ).astype(np.uint16))
    obj = np.dstack([ang, np.round(tree2 / QTREE).clip(0, 255), a_year, a_floor]).astype(np.uint8)
    save("city_obj", obj)

    rw = water(r, 2048)
    veg[rw > 127] = 0
    save("reg_cov", np.dstack([np.round(veg / QTREE), rw]).clip(0, 255).astype(np.uint8))

    # --- ortofotos
    for name, n in (("city", 4), ("reg", 4)):
        im = orto(name, n)
        im.save(f"{RAW}/{name}_orto.png", compress_level=1)
    np.savez(f"{RAW}/city_surface.npz", mdt=dtm.astype(np.float32), obj=obj, sdf=sdf, roof=roof2.astype(np.float32))
    with open(f"{OUT}/meta.json", "w") as f:
        json.dump(dict(city=c, region=r, base=BASE, qz=QZ, qtree=QTREE, sdfk=SDF_K, attribution=ATTRIBUTION), f, ensure_ascii=False)


if __name__ == "__main__":
    main()
