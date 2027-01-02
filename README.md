# Vitoria-Gasteiz 3D: sol y sombra

Mapa 3D abierto de Vitoria-Gasteiz, del Gorbeia a Treviño, en el navegador del móvil o del ordenador.

![La Virgen Blanca y el casco viejo, a las 18:50 de un día de junio](docs/vista.png)

- **Sombras reales** de edificios, árboles y montes a cualquier hora y fecha, con la trayectoria del sol dibujada en 3D.
- **Horas de sol** acumuladas en un día sobre toda la ciudad, o de un punto concreto al tocarlo.
- **Malla 3D con fotos reales**, de geoEuskadi: la urbana de Vitoria de 2026 (unos 4 cm por píxel) y, en el resto del mapa, la de toda Euskadi de 2025 (unos 17 cm). Se descargan según te mueves (decenas de MB) y se pueden apagar en el menú; si quedan apagadas o el servicio falla, un aviso lo dice y permite encenderlas.
- **Cielo según la predicción**: las nubes volumétricas siguen la predicción de Euskalmet para Vitoria y, hora a hora, la de Open-Meteo.
- **Árboles 3D de cerca** (se apagan en el menú; con menos potencia se dibujan menos): los del inventario municipal y los que ve el LiDAR, cada uno con su porte, altura y copa.
- **Año de construcción** de los edificios según el Catastro.

Funciona con WebGPU y, si no está disponible, con WebGL2.

## Probarlo

```sh
python3 -m http.server -d web 8000   # y abre http://localhost:8000
```

Arrastra para moverte y usa la rueda o el pellizco para acercarte. Gira con dos dedos o con el botón derecho. Toca un punto para ver su sol.

Para publicarlo en GitHub Pages, lleva el código a `main` y elige *Settings → Pages → GitHub Actions*.

## Límites

La malla urbana cubre 57 km²; en el resto del mapa se usa la de 2025, con menos detalle. En los pueblos, las sombras de los edificios se calculan sobre lo que se ve en pantalla, así que pueden faltar las de lo que queda fuera de la vista. Si el servicio falla se ve el modelo LiDAR, con fachadas procedurales. Las sombras se calculan con el LiDAR, así que pueden desviarse alrededor de un metro de la malla. Las horas de sol suponen cielo despejado. El LiDAR es anterior a algunos edificios recientes; ahí se usa la altura del Catastro.

## Licencias

Código: [MIT](LICENSE). Datos de `web/data`, derivados de fuentes CC BY 4.0: geoEuskadi (Eusko Jaurlaritza / Gobierno Vasco), Catastro de la Diputación Foral de Álava, Ayuntamiento de Vitoria-Gasteiz (arbolado urbano), PNOA e IGN (scne.es). Predicción: Euskalmet y Open-Meteo (CC BY 4.0).

Datasets, técnicas y estructura: [AGENTS.md](AGENTS.md).
