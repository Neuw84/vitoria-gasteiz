# AGENTS.md: guía para trabajar en este repositorio

Mapa 3D de Vitoria-Gasteiz y alrededores en el navegador (móvil y escritorio), con raymarching, sombras solares reales y cielo según Euskalmet. Proyecto open source: **no se admiten claves, secretos ni datos sin licencia abierta**. Interfaz, comentarios y documentación en español.

## Estructura

```
web/                 sitio estático, sin build ni dependencias; es lo que se publica
  index.html style.css
  js/main.js         estado, bucle de fotogramas, luz, rótulos, gestos e interfaz
  js/camera.js       física de la cámara (muelles, inercia, rebote, vuelos)
  js/gpu.js          dos backends con la misma API: WebGPU y WebGL2
  js/data.js         descarga, descompresión y pirámide de máximos
  js/geo.js          UTM ↔ geográficas, posición del sol, consultas de altura y sol en CPU
  js/weather.js      XML de Euskalmet → parámetros del cielo
  shaders/*.wgsl     FUENTE de los shaders (common + scene, common + clouds, display, blit)
  shaders/*.{vert,frag}  GENERADOS por tools/build_shaders.sh: no editar a mano
  data/              capas horneadas (GENERADAS por tools/)
tools/               download.py → bake.py → orto.py, y bake_noise.py; config.py fija la extensión
tests/               pruebas de Node (cámara, sol, meteorología)
```

## Comandos

```sh
npm test                                   # pruebas, sin instalar nada
python3 -m http.server -d web 8000         # servidor local
sh tools/build_shaders.sh                  # tras tocar cualquier .wgsl (cargo install naga-cli)

pip install -r requirements.txt            # solo para regenerar datos (~0,8 GB, unos 10 min)
python tools/download.py raw bta && python tools/bake.py raw bta web/data
python tools/orto.py raw web/data && python tools/bake_noise.py web/data
```

Parámetros de URL para depurar: `gpu=webgl2`, `q=hd|lite`, `d=AAAA-MM-DD`, `t=minutos`, `cover=0..1`, `mode=0|1|2`, `path`, `dist`, `yaw`, `pitch`, `e`/`n` (UTM), `scale` (resolución fija), `muestras` (detiene la acumulación). `window.__map` expone el estado del render.

## Datasets

| Uso | Dataset | Acceso | Licencia |
|---|---|---|---|
| Terreno y superficie de la ciudad, 1 m | MDT y MDS LiDAR «más actualizada», geoEuskadi | WCS `geo.euskadi.eus/WCS_KARTOGRAFIA` | CC BY 4.0 |
| Edificios: huella, año, plantas, altura | Edificios INSPIRE, Catastro de Álava (DFA) | WFS `geo.araba.eus/WFS_INSPIRE_BU` | CC BY 4.0 |
| Ríos, embalses y lagunas | BTA 1:5000 Hidrografía, geoEuskadi | ZIP en `geo.euskadi.eus/cartografia/DatosDescarga` | CC BY 4.0 |
| Terreno de los alrededores, 5 m | MDT05, IGN | WCS `servicios.idee.es/wcs-inspire/mdt` | CC BY 4.0 scne.es |
| Altura de la vegetación, 2,5 m | MDSnV 1.ª cobertura, IGN | WCS `wcs-mds.idee.es/mds` | CC BY 4.0 scne.es |
| Color | Ortofoto PNOA de máxima actualidad, IGN | WMS `www.ign.es/wms-inspire/pnoa-ma` | CC BY 4.0 scne.es |
| Predicción: nubosidad, lluvia, viento | `met_forecast.xml`, Euskalmet / Open Data Euskadi | HTTP con CORS, sin clave, en cada visita | ver Open Data Euskadi |

Por qué el IGN fuera de la ciudad: el LiDAR vasco no cubre Treviño (Burgos). Los dos modelos coinciden con 4 mm de desfase mediano.

Otras fuentes estudiadas: **3D Tiles** de geoEuskadi 2025/2026 (pendientes de evaluar), API REST de Euskalmet (exige clave, no apta aquí), Copernicus DEM y Overture/OSM (peores o con ODbL), Catastro nacional (no cubre Álava).

La atribución es obligatoria y debe seguir visible en el menú de la aplicación.

## Coordenadas

- Datos en EPSG:25830. Mundo en metros: **x = este, y = cota, z = sur**; origen en E 525696, N 4744096.
- Ciudad: cuadrado de 8192 m. Región: 40 960 m, esquina noroeste en (−20096, −22864). Si cambias `tools/config.py`, actualiza también `common.wgsl` y `geo.js`.
- Texturas con el norte en la fila 0. Cota = 150 + v × 0,05 m.

## Técnicas

**Geometría sin triángulos.** La escena es un campo de alturas: terreno + cubierta si la SDF de huellas es positiva, o + arbolado si no. La SDF bilineal da muros nítidos por debajo del texel.

**Raymarching jerárquico** (`march` en `common.wgsl`). Recorre una pirámide de máximos (*maximum mipmaps*): en el vacío sube de nivel y salta kilómetros, cerca de algo baja y termina en bisección. Ese salto hace de *culling*: no se evalúa lo que está fuera de la vista, tapado o vacío. La pirámide debe ser conservadora (máximo 3×3 más el margen del filtro) o aparecerán agujeros.

**Luz.** Un rayo al disco solar real (0,53°) por muestra, con penumbra física; un rayo coseno para cielo y primer rebote; dispersión Rayleigh/Mie analítica. Las nubes dan sombra al suelo.

**Acumulación temporal.** En movimiento se reproyecta el historial validado por distancia; en reposo converge a 256 muestras (160 en táctil) y **deja de dibujar** para ahorrar batería. La resolución se adapta al coste medido de la GPU.

**Nubes volumétricas** (`clouds.wgsl`), con el aspecto de Ace Combat 7 como referencia: Perlin-Worley 3D erosionado, Beer-Lambert, Henyey-Greenstein de doble lóbulo, dispersión múltiple por octavas, zancada larga en vacío y cirros. La cobertura sale de las octas de Euskalmet.

**Horas de sol.** Cada muestra elige una hora aleatoria entre orto y ocaso; la media temporal es la integral del día. El panel de un punto lo calcula aparte en CPU cada 5 minutos. Ambos suponen cielo despejado.

**Fachadas.** Procedurales (no son fotos), según año y plantas del Catastro y orientación horneada del muro más próximo.

**Horneado.** Cubiertas: filtro de Kuwahara con planos multiescala, que quita ruido LiDAR y conserva cumbreras. Ortofoto: se estima el sol del vuelo correlando sombras simuladas con píxeles oscuros, y se reiluminan. Compresión: predictor de gradiente + gzip, que el navegador descomprime de forma nativa.

**Cámara** (`camera.js`). Muelles amortiguados en forma cerrada (Juckett/Holden), independientes del framerate; inercia proyectada al soltar; goma elástica y rebote subamortiguado en los límites; vuelos por la trayectoria óptima de van Wijk y Nuij (2003); empuje suave para no atravesar edificios. Respeta `prefers-reduced-motion`.

## Reglas al modificar

1. Un único origen de shaders: edita WGSL, regenera GLSL y comprueba **los dos** backends. Evita compute, `textureGather` y derivadas: romperían la traducción a GLSL ES 3.0.
2. `Uniforms` en `common.wgsl`, el `U.set([...])` de `main.js` y `UNIFORMS` en `gpu.js` van en el mismo orden. Las fórmulas del cielo están duplicadas en `skyCPU`.
3. No uses filtrado por hardware para el terreno: 8/16 bits de precisión dejan escalones.
4. Chromium headless con SwiftShader pierde el dispositivo WebGPU al presentar en canvas, incluso sin código propio. Para probarlo ahí, sustituye `getCurrentTexture` por una textura propia.
5. Todavía no se ha medido el rendimiento en móviles reales.
