"""Descarga los datos abiertos en bruto (~0,8 GB). Uso: python tools/download.py <raw> <bta>"""
import sys, os, time, zipfile, urllib.request
from concurrent.futures import ThreadPoolExecutor
from config import CITY, REGION

OUT, BTA = sys.argv[1:3]
EUS = "https://www.geo.euskadi.eus/WCS_KARTOGRAFIA"
MDT = "https://servicios.idee.es/wcs-inspire/mdt"
MDS = "https://wcs-mds.idee.es/mds"
PNOA = "https://www.ign.es/wms-inspire/pnoa-ma"
BU = "https://geo.araba.eus/WFS_INSPIRE_BU"


def get(job):
    url, path = job
    if os.path.exists(path):
        return
    for i in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "opendata-downloader/1.0"}), timeout=300) as r:
                data, kind = r.read(), r.headers.get("content-type", "")
            if kind.startswith("multipart"):  # GML + TIFF: nos quedamos con el TIFF
                head = data.index(b"image/tiff")
                start = data.index(b"\r\n\r\n", head) + 4 if b"\r\n\r\n" in data[head:] else data.index(b"\n\n", head) + 2
                data = data[start:data.rindex(b"--wcs")]
            elif "xml" in kind:
                raise RuntimeError(data[:300])
            with open(path + ".part", "wb") as f:
                f.write(data)
            os.rename(path + ".part", path)
            print("ok", os.path.basename(path), len(data), flush=True)
            return
        except Exception as e:
            print("reintento", os.path.basename(path), repr(e)[:200], flush=True)
            time.sleep(2 ** i)
    raise SystemExit("no se pudo descargar " + url)


def tiles(box, step):
    for j in range(0, box["size"], step):
        for i in range(0, box["size"], step):
            x, y = box["x0"] + i, box["y0"] + j
            yield i // step, j // step, x, y, x + step, y + step


def wcs(base, cov, x0, y0, x1, y1, px=None):
    q = (f"{base}?service=WCS&version=2.0.1&request=GetCoverage&coverageId={cov}"
         f"&format=image/tiff&subset=x({x0},{x1})&subset=y({y0},{y1})")
    return q + (f"&scalesize=x({px}),y({px})" if px else "")


def wms(x0, y0, x1, y1, px):
    return (f"{PNOA}?service=WMS&version=1.3.0&request=GetMap&layers=OI.OrthoimageCoverage&styles="
            f"&crs=EPSG:25830&bbox={x0},{y0},{x1},{y1}&width={px}&height={px}&format=image/jpeg")


jobs = []
for i, j, *b in tiles(CITY, 2048):
    jobs.append((wcs(EUS, "MDS_LIDAR_1M_EGUNERATUENA_MAS_ACTUALIZADA", *b), f"{OUT}/city_mds_{i}_{j}.tif"))
    jobs.append((wcs(EUS, "MDT_LIDAR_1M_EGUNERATUENA_MAS_ACTUALIZADA", *b), f"{OUT}/city_mdt_{i}_{j}.tif"))
    jobs.append((wms(*b, 2048), f"{OUT}/city_orto_{i}_{j}.jpg"))
for i, j, *b in tiles(REGION, 10240):
    jobs.append((wcs(MDT, "Elevacion25830_5", *b), f"{OUT}/reg_mdt_{i}_{j}.tif"))
    jobs.append((wcs(MDS, "mdsn_v025", *b), f"{OUT}/reg_veg_{i}_{j}.tif"))
    jobs.append((wms(*b, 2048), f"{OUT}/reg_orto_{i}_{j}.jpg"))
c = CITY
jobs.append((f"{BU}?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&typeNames=INSPIRE_BU:BU.Building"
             f"&outputFormat=application/json&srsName=EPSG:25830&bbox={c['x0']},{c['y0']},{c['x0']+c['size']},{c['y0']+c['size']},EPSG:25830",
             f"{OUT}/buildings.json"))
os.makedirs(OUT, exist_ok=True)
os.makedirs(BTA, exist_ok=True)
HID = "https://www.geo.euskadi.eus/cartografia/DatosDescarga/Cartografia_Basica/BTA/HIDROGRAFIA"
WATER = ("BTA_HID_AGUAS_A", "BTA_HID_CORRIENTES_A")
for n in WATER:
    jobs.append((f"{HID}/{n}_5000_DICIEMBRE_2025.zip", f"{BTA}/{n}.zip"))
# inventario municipal de arbolado: un shapefile de puntos dentro de un .7z
jobs.append(("https://www.vitoria-gasteiz.org/docs/j34/catalogo/02/44/arboladourbano26.7z", f"{OUT}/arbolado.7z"))
with ThreadPoolExecutor(4) as ex:
    list(ex.map(get, jobs))
import py7zr
with py7zr.SevenZipFile(f"{OUT}/arbolado.7z") as z:
    z.extractall(f"{OUT}/arbolado")
for n in WATER:
    with zipfile.ZipFile(f"{BTA}/{n}.zip") as z:
        z.extractall(f"{BTA}/{n}")
