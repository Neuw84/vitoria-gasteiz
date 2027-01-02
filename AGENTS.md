# AGENTS.md: guía para trabajar en este repositorio

Mapa 3D de Vitoria-Gasteiz y alrededores en el navegador (móvil y escritorio), con raymarching, sombras solares reales y cielo según Euskalmet. Proyecto open source: **no se admiten claves, secretos ni datos sin licencia abierta**. Interfaz, comentarios y documentación en español.

## Estructura

```
web/                 sitio estático, sin build ni dependencias; es lo que se publica
  index.html style.css
  js/main.js         estado, bucle de fotogramas, luz, rótulos, gestos e interfaz
  js/camera.js       física de la cámara (muelles, inercia, rebote, vuelos)
  js/gpu.js          dos backends con la misma API: WebGPU y WebGL2
  js/mesh.js         mallas 3D Tiles de geoEuskadi (urbana 2026 y toda Euskadi 2025): streaming, nivel de detalle y memoria
  js/trees.js        árboles 3D de cerca: generador por porte y semilla, selección junto a la cámara y máscara de copas
  js/data.js         descarga, descompresión y pirámide de máximos
  js/geo.js          UTM ↔ geográficas, posición del sol, consultas de altura y sol en CPU
  js/weather.js      Euskalmet (día) y Open-Meteo (horas) → parámetros del cielo
  shaders/*.wgsl     FUENTE de los shaders (common + scene, common + clouds, common + shadow, common + mesh, display, blit)
  shaders/*.{vert,frag}  GENERADOS por tools/build_shaders.sh: no editar a mano
  data/              capas horneadas (GENERADAS por tools/)
tools/               download.py → canopy.py → bake.py → orto.py, bake_noise.py y mesh.py; config.py fija la extensión; publish.sh prepara el despliegue
tests/               pruebas de Node (cámara, sol, meteorología, datos, malla 3D, árboles)
```

## Comandos

```sh
npm test                                   # pruebas, sin instalar nada
python3 -m http.server -d web 8000         # servidor local
sh tools/build_shaders.sh                  # tras tocar cualquier .wgsl (cargo install naga-cli)

pip install -r requirements.txt            # solo para regenerar datos (~1,1 GB, unos 15 min)
python tools/download.py raw bta && python tools/canopy.py raw && python tools/bake.py raw bta web/data
python tools/orto.py raw web/data && python tools/bake_noise.py web/data
python tools/mesh.py web/data              # solo la máscara de cobertura de las mallas 3D
python tools/flight.py raw tools/sol_2025.json   # solo si cambia la malla de 2025: sol de su vuelo por zonas (15 min)
```

Parámetros de URL para depurar: `gpu=webgl2`, `q=hd|lite`, `d=AAAA-MM-DD`, `t=minutos`, `cover=0..1`, `mode=0|1|2`, `malla=0|1`, `mb` (límite de la malla), `arboles=N` (fija el máximo de árboles 3D a la vista, sin freno automático; 0 los apaga), `ahorro=0|1|2`, `path`, `dist`, `yaw`, `pitch`, `e`/`n` (UTM), `scale` (resolución fija), `muestras` (detiene la acumulación). `window.__map` expone el estado del render.

## Datasets

| Uso | Dataset | Acceso | Licencia |
|---|---|---|---|
| Terreno y superficie de la ciudad, 1 m | MDT y MDS LiDAR «más actualizada», geoEuskadi | WCS `geo.euskadi.eus/WCS_KARTOGRAFIA` | CC BY 4.0 |
| Edificios, calles y árboles con fotos reales | Malla 3D de Vitoria 2026 (3D Tiles 1.1), geoEuskadi | `geo.euskadi.eus/…/3d_tiles_VITORIA_2026/3DTilesServer`, con CORS, sin clave, en cada visita | CC BY 4.0 (aviso general del portal; el servicio no trae metadatos propios) |
| Campos, montes y pueblos de los alrededores con fotos reales | Malla 3D de toda Euskadi 2025 (3D Tiles 1.1), geoEuskadi | `geo.euskadi.eus/cartografia/DatosDescarga/Cartografia_Basica/3DTiles/2025/tileset.json`, con CORS, sin clave, en cada visita | CC BY 4.0 (aviso general del portal) |
| Edificios: huella, año, plantas, altura | Edificios INSPIRE, Catastro de Álava (DFA) | WFS `geo.araba.eus/WFS_INSPIRE_BU` | CC BY 4.0 |
| Árboles de calle y parque: posición, especie, altura y copa por rangos | Arbolado urbano 2026, Ayuntamiento de Vitoria-Gasteiz (143 172 puntos) | `.7z` con shapefile en `vitoria-gasteiz.org/docs/j34/catalogo/02/44/arboladourbano26.7z`, sin CORS: se hornea | CC BY 4.0 |
| Ríos, embalses y lagunas | BTA 1:5000 Hidrografía, geoEuskadi | ZIP en `geo.euskadi.eus/cartografia/DatosDescarga` | CC BY 4.0 |
| Terreno de los alrededores, 5 m | MDT05, IGN | WCS `servicios.idee.es/wcs-inspire/mdt` | CC BY 4.0 scne.es |
| Altura de la vegetación, 2,5 m | MDSnV 1.ª cobertura, IGN | WCS `wcs-mds.idee.es/mds` | CC BY 4.0 scne.es |
| Color | Ortofoto PNOA de máxima actualidad, IGN | WMS `www.ign.es/wms-inspire/pnoa-ma` | CC BY 4.0 scne.es |
| Predicción del día: texto y temperaturas | `met_forecast.xml`, Euskalmet / Open Data Euskadi | HTTP con CORS, sin clave, en cada visita | ver Open Data Euskadi |
| Predicción por horas: nubes bajas, medias y altas, lluvia, visibilidad, viento | Open-Meteo | `api.open-meteo.com/v1/forecast`, con CORS, sin clave, en cada visita | CC BY 4.0; API gratuita solo para uso no comercial |

Por qué el IGN fuera de la ciudad: el LiDAR vasco no cubre Treviño (Burgos). Los dos modelos coinciden con 4 mm de desfase mediano.

Otras fuentes estudiadas: Gaussian Splatting urbano 2026 de geoEuskadi (`tiles.arcgis.com/…/VITORIA_2026_GS/3DTilesServer`, SPZ, gaussianas de ~24 cm sin normales: mejores árboles que la malla pero fachadas más borrosas, sin forma de quitar las sombras grabadas y caro de ordenar en móvil; descartado), API REST de Euskalmet (exige clave, no apta aquí), Copernicus DEM y Overture/OSM (peores o con ODbL), Catastro nacional (no cubre Álava).

La atribución es obligatoria y debe seguir visible en el menú de la aplicación.

## Coordenadas

- Datos en EPSG:25830. Mundo en metros: **x = este, y = cota, z = sur**; origen en E 525696, N 4744096.
- Ciudad: cuadrado de 8192 m. Región: 40 960 m, esquina noroeste en (−20096, −22864). Si cambias `tools/config.py`, actualiza también `common.wgsl` y `geo.js`.
- Texturas con el norte en la fila 0. Cota = 150 + v × 0,05 m.

## Técnicas

**Geometría sin triángulos.** La escena es un campo de alturas: terreno + cubierta si la SDF de huellas es positiva, o + arbolado si no. La SDF bilineal da muros nítidos por debajo del texel.

**Malla fotogramétrica** (`mesh.js`, `mesh.wgsl`). Es la excepción a lo anterior: un pase previo rasteriza las teselas a un G-buffer (foto, normal, distancia) con el mismo jitter que los rayos, y `scene.wgsl` lo usa como impacto primario. Si todo el tramo del rayo cae dentro de la cobertura (`meshSpan`), ni se traza el rayo principal contra el LiDAR. Sol, sombras, cielo y rebote se siguen trazando contra el campo de alturas LiDAR; `freeOrigin` saca el origen del rayo de ese campo, que difiere ~1 m de la malla.
- *Detalle:* error geométrico proyectado en pantalla, reemplazo padre→hijos, descarte por frustum, una tesela demasiado basta cede el sitio al modelo LiDAR, y límite de memoria (ver «Memoria»).
- *Dos mallas:* la urbana de Vitoria 2026 (57 km², ~4 cm por téxel, coordenadas UTM en la extensión `ESRI_crs`) y la de toda Euskadi 2025 (~17 cm, el resto del mapa). La de 2025 viene en geocéntricas con una matriz por nodo: `readNode` acumula las matrices y `readGlb` pasa cada vértice a UTM (`fromEcef` en `geo.js`). Sus cotas son elipsoidales: `geoid` resta la ondulación, un plano ajustado con seis zonas llanas.
- *Cobertura:* `data/malla.png` (celdas de 32 m sobre toda la región): 255 = malla urbana; de 1 a 192 = solo la de 2025, y el valor codifica el sol de su vuelo. Donde manda la urbana, los nodos de 2025 no se piden y a sus teselas se les quitan los triángulos. Fuera de la máscara, o si el servicio falla, se ve el modelo LiDAR con fachadas procedurales.
- *Huecos:* si un padre no sirve (sin cargar o demasiado basto) se dibujan los hijos que haya y el modelo LiDAR rellena el resto, píxel a píxel.
- *Altura:* la urbana se baja 0,45 m (desfase mediano con el LiDAR en zonas llanas).
- *Sombras de la foto:* `unshade` lanza un rayo al sol del vuelo y aclara lo que quedó en sombra. En la malla urbana ese sol es fijo (acimut 210°, altura 49°; correlación de −0,25 a −0,56 en cinco zonas). La de 2025 se voló en varios días: `tools/flight.py` lo estima en 768 teselas y guarda una rejilla de 640 m (`tools/sol_2025.json`; dejando una fuera, error mediano de 5° en acimut y 3° en altura) que va en la máscara (`flightSun`).
- *Sombras en los pueblos:* fuera del cuadrado LiDAR de la ciudad el campo de alturas no tiene edificios. Ahí, para la malla de 2025, el sol (el actual y el del vuelo) se comprueba además contra la propia malla en espacio de pantalla (`meshVisible`, 16 lecturas del G-buffer, hasta 40 m). Solo ve lo que está en pantalla.

**Árboles 3D** (`trees.js`). Cerca de la cámara (100 m; 60 en táctil), los árboles del inventario municipal se dibujan como mallas propias en el mismo pase que la malla fotogramétrica, que los reconstruye como bultos o pinchos. Encendidos por defecto: hasta 250 a la vista, 120 en táctil. En movimiento, `quota` quita árboles si a 60 fps no se llega a 0,7 píxeles por punto y los devuelve por encima de 0,9. Apagados en modo ahorro, con la casilla del menú o con `arboles=0`; entonces `trees.bin` ni se descarga.
- *Datos:* `data/trees.bin` (posición, altura, copa y porte de 146 000 árboles; lo escribe `inventory` en `bake.py`): los 117 000 del inventario y 29 000 que solo ve el LiDAR (cimas del arbolado que en la ortofoto son verdes), para que cerca de la cámara no convivan árboles 3D y bultos. El porte sale de la especie (`habit`): redondeado, columnar, cónico o péndulo. Donde el LiDAR ve el árbol mandan su altura y su copa medidas (las celdas de arbolado se reparten entre los árboles por cercanía). Por encima de ambos manda la malla de 2026 (`tools/canopy.py` la pasa a alturas de 1 m; `crowns` en `bake.py` mide con ella 99 000 árboles): se voló con hoja, y el inventario a veces da 2 m de copa a árboles de 8. Esas copas también van a las sombras.
- *Generación:* `tree(porte, semilla)` crea un árbol de referencia (tronco, dos niveles de ramas y tarjetas de hojas, unos 9 000 triángulos) y `skin` su atlas de corteza y hojas en un canvas. Hay 16 variantes por nivel de detalle, creadas al vuelo; cada ejemplar escala la suya a su altura y su copa y la gira. Los árboles de copa grande usan una variante con más hojas y menores, y a más de 45 m se baja un escalón.
- *Dibujo:* son teselas de tipo 3 en `mesh.wgsl` (`Tile.s` lleva escala y giro). En el G-buffer el alfa distingue hojas (0,25) y corteza (0,125); `scene.wgsl` tiñe las hojas con el color de su copa en la ortofoto y no les aplica `unshade`.
- *Fundido:* `treeMix` da el peso del árbol según la distancia a la cámara (`tr.w` es el radio). Árbol, foto y campo de alturas lo comparan con el mismo umbral aleatorio por píxel, así que se reparten los píxeles y la acumulación temporal los funde, sin saltos al moverse. Si hay más de `arboles` a la vista, `Trees.list` encoge el radio poco a poco.
- *Luz bajo las copas* (con o sin árboles 3D)*:* para el campo de alturas son columnas macizas, y todo lo de dentro salía negro. `freeOrigin` deja dentro el suelo bajo una copa y `scene.wgsl` busca la luz desde lo alto de la copa y la atenúa: manchas de sol en el suelo (`thruSun`), cielo según lo despejado que esté alrededor (`thruSky`) y según la profundidad en las hojas.
- *Recorte:* `Trees.update` rasteriza las copas cercanas en una máscara de 256 m alrededor de la cámara (`tTree`: distancia al borde y cota del terreno; se rehace cada 16 m); lo que el LiDAR da por arbolado junto a una copa elegida también cuenta. `fsMesh` descarta ahí la malla de fotos por encima de 1,8 m, y el rayo de la vista ignora la altura de árbol del LiDAR (`bare`, `crown`). Las sombras siguen saliendo del campo de alturas, que ya contiene esas copas.

**Memoria.** En un móvil, pasarse hace que el sistema cierre la pestaña sin avisar.
- *Carga:* las capas se descomprimen fila a fila (`rows` en `data.js`), sin copias enteras, y suben a la GPU de una en una. Quien añada capas debe seguir ese patrón.
- *Malla 3D:* entre 110 y 600 MB según `navigator.deviceMemory` y si es táctil, a repartir entre las dos mallas. `trim` estima lo que ocupará el detalle elegido (por malla y nivel, `sizes`) y lo rebaja hasta que cabe; no descarga si no hay sitio. Con el detalle ya al mínimo (`base` × 4) recorta el alcance (`reach`): lo lejano pasa al modelo LiDAR y lo cercano conserva la malla, que nunca se vacía entera. Las texturas ya vienen ajustadas a su nivel (~2 px por téxel): reducirlas solo emborrona.
- *Ortofoto:* en táctil se usa `city_mini.webp` mientras la malla tapa la ciudad, y `city_lite.webp` si no (`syncOrtho`).
- *Recuperación:* si la pestaña se cerró sola o se perdió la GPU, la siguiente carga usa `ahorro=1` (mitad de malla y menos resolución) y luego `ahorro=2` (sin malla). Se reinicia al cambiar la calidad en el menú, y tras una sesión que acaba bien la malla tiene otra oportunidad (una vez, `indulto`). Si la malla queda apagada o el servicio no responde, el botón `#note` bajo el título dice por qué y la enciende o reintenta: no se apaga nunca por el tipo de conexión. En segundo plano se suelta lo que no se ve.

**Raymarching jerárquico** (`march` en `common.wgsl`). Recorre una pirámide de máximos (*maximum mipmaps*): en el vacío sube de nivel y salta kilómetros, cerca de algo baja y termina en bisección. Ese salto hace de *culling*: no se evalúa lo que está fuera de la vista, tapado o vacío. La pirámide debe ser conservadora (máximo 3×3 más el margen del filtro) o aparecerán agujeros.

**Luz.** Un rayo al disco solar real (0,53°) por muestra, con penumbra física; un rayo coseno para cielo y primer rebote; dispersión Rayleigh/Mie analítica.

**Sombra de las nubes** (`shadow.wgsl`, `cloudShadow`). La sombra en un punto solo depende de por dónde cruza la base de la capa su rayo al sol, así que se guarda en un mapa 2D de 512² (`shadowBox` lo centra según el sol) y cada píxel hace una lectura en vez de marchar por el ruido 3D. Mientras el sol, la capa o el viento cambian (día animado, arrastre del reloj) se marcha como antes, porque rehacer el mapa en cada fotograma cuesta más de lo que ahorra a baja resolución; cuando llevan 120 ms quietos, `main.js` lo hornea (`cloudMap`) y avisa al shader con `res.w`. Por encima de la base, o fuera del mapa con el sol muy bajo, se marcha como antes (`cloudRay`).

**Acumulación temporal.** En movimiento se reproyecta el historial validado por distancia, con filtro Catmull-Rom de 5 muestras acotado al entorno (el bilineal emborrona y aclara las sombras); en reposo converge a 256 muestras (160 en táctil) y **deja de dibujar** para ahorrar batería.

**Rendimiento.** Se prefiere nitidez a fluidez. Medido con SwiftShader en una vista de calle con malla: luz rebotada ~40 % del sombreado, rayo principal ~30 %, sol ~12 %, sombras de nubes ~10 %.
- *Resolución adaptativa:* según el coste medido por píxel. Si a 60 fps no se llega a media resolución, se pasa a 30 fps con un 36 % más por eje (`slow`).
- *Lienzo:* el revelado corre a la resolución del lienzo, así que este se reduce a lo que la escena llega a calcular en reposo (`canvasK`).
- *Rayos:* el paso mínimo de la luz rebotada es 2 m (`near` en `march`; 0,9 m para vista y sombras); los rayos que nacen en una superficie empiezan en la hoja de la pirámide.
- *Malla:* las teselas se dibujan de cerca a lejos.
- *Nubes:* su sombra va precalculada en un mapa (ver «Sombra de las nubes»).

**Nubes volumétricas** (`clouds.wgsl`), con el aspecto de Ace Combat 7 como referencia: Perlin-Worley 3D erosionado, Beer-Lambert, Henyey-Greenstein de doble lóbulo, dispersión múltiple por octavas, zancada larga en vacío y cirros. La cobertura sigue la predicción por horas de Open-Meteo (`hours` y `skyAt` en `weather.js`): nubes bajas y medias en la capa volumétrica, altas en los cirros. Con cubierto total el cielo y la bruma de las nubes viran a gris (`skyUnder`). Si falla, vale el símbolo diario de Euskalmet; si el usuario mueve los controles, manda él hasta que cambie de día o pulse «Ahora».

**Horas de sol.** Cada muestra elige una hora aleatoria entre orto y ocaso; la media temporal es la integral del día. El panel de un punto lo calcula aparte en CPU cada 5 minutos. Ambos suponen cielo despejado.

**Fachadas sin malla.** Procedurales (no son fotos), según año y plantas del Catastro y orientación horneada del muro más próximo.

**Horneado.** Arbolado: el LiDAR se voló sin hoja y las copas salen porosas, así que se cierran (5 m) antes de la apertura que quita farolas y cables; los árboles del inventario municipal que aun así no aparecen (jóvenes, copa estrecha; 48 000 de 117 000) se estampan como cúpulas con la altura y la copa de su rango (`inventory` en `bake.py`). Cubiertas: filtro de Kuwahara con planos multiescala, que quita ruido LiDAR y conserva cumbreras. Ortofoto: se estima el sol del vuelo correlando sombras simuladas con píxeles oscuros, y se reiluminan. Compresión: predictor de gradiente + gzip, que el navegador descomprime de forma nativa.

**Cámara** (`camera.js`). Muelles amortiguados en forma cerrada (Juckett/Holden), independientes del framerate; inercia proyectada al soltar; goma elástica y rebote subamortiguado en los límites; vuelos por la trayectoria óptima de van Wijk y Nuij (2003); empuje suave para no atravesar edificios. Respeta `prefers-reduced-motion`.

## Reglas al modificar

1. Un único origen de shaders: edita WGSL, regenera GLSL y comprueba **los dos** backends. Evita compute y `textureGather`: romperían la traducción a GLSL ES 3.0.
2. `Tile` en `mesh.wgsl` y el `U.set` de `geometry` en `gpu.js` también van a la par. `Uniforms` en `common.wgsl`, el `U.set([...])` de `main.js` y `UNIFORMS` en `gpu.js` van en el mismo orden. Las fórmulas del cielo están duplicadas en `skyCPU`.
3. No uses filtrado por hardware para el terreno: 8/16 bits de precisión dejan escalones.
4. Chromium headless con SwiftShader pierde el dispositivo WebGPU al presentar en canvas, incluso sin código propio. Para probarlo ahí, sustituye `getCurrentTexture` por una textura propia.
5. El dominio publicado guarda en caché `.js`, `.css` y datos 31 días (Cloudflare), pero no los `.wgsl`. Por eso `tools/publish.sh` mueve código y datos a carpetas con el hash de su contenido y solo `index.html` conserva la ruta: nunca publiques `web/` tal cual ni cargues nada con rutas fijas.
6. Crea el contexto WebGPU del canvas al final de `init`: si falla después, WebGL2 ya no puede usar ese canvas.
7. Medido en un solo móvil real, un Galaxy S26 Ultra (WebGPU, en movimiento a 60 fps, píxeles por punto con tope de 1,25): vista aérea 1,25 a 14 ms; Virgen Blanca con árboles 3D 1,21 a 13 ms; La Florida con árboles 3D (unos 37 a la vista) 1,08 a 13 ms. En reposo, 43 ms por muestra a 2 píxeles por punto. Faltan móviles modestos.
