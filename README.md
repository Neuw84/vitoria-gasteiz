# Vitoria-Gasteiz 3D: sol y sombra

Mapa 3D abierto de Vitoria-Gasteiz, del Gorbeia a Treviño, en el navegador del móvil o del ordenador.

![Vitoria desde el sureste, a las 19:40 de un día de agosto](docs/vista.png)

- **Sombras reales** de edificios, árboles y montes a cualquier hora y fecha, con la trayectoria del sol dibujada en 3D.
- **Horas de sol** acumuladas en un día sobre toda la ciudad, o de un punto concreto al tocarlo.
- **Cielo de Euskalmet**: las nubes volumétricas siguen la predicción oficial para Vitoria.
- **Año de construcción** de los edificios según el Catastro.

Funciona con WebGPU y, si no está disponible, con WebGL2.

## Probarlo

```sh
python3 -m http.server -d web 8000   # y abre http://localhost:8000
```

Arrastra para moverte y usa la rueda o el pellizco para acercarte. Gira con dos dedos o con el botón derecho. Toca un punto para ver su sol.

Para publicarlo en GitHub Pages, lleva el código a `main` y elige *Settings → Pages → GitHub Actions*.

## Límites

Las fachadas son procedurales, no fotografías. Las horas de sol suponen cielo despejado. El LiDAR es anterior a algunos edificios recientes; ahí se usa la altura del Catastro.

## Licencias

Código: [MIT](LICENSE). Datos de `web/data`, derivados de fuentes CC BY 4.0: geoEuskadi (Gobierno Vasco), Catastro de la Diputación Foral de Álava, PNOA e IGN (scne.es). Predicción: Euskalmet.

Datasets, técnicas y estructura: [AGENTS.md](AGENTS.md).
