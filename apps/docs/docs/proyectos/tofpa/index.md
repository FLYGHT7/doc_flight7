---
title: tofpa
description: Preparación de análisis del área de trayectoria de despegue con terreno en QGIS.
slug: /tofpa
sidebar_position: 1
---

tofpa es una herramienta en desarrollo para trabajar con áreas de trayectoria de despegue. El README describe la creación de un área recta y el análisis mediante un modelo de procesamiento de QGIS con datos de un modelo digital del terreno (DTM). [README de tofpa](https://github.com/andures/tofpa#readme)

## Datos y alcance del modelo

| Aspecto | Qué revisar |
| --- | --- |
| Geometría | El flujo descrito en el README parte de una trayectoria recta. |
| Coordenadas | Usa un sistema proyectado en el proyecto de prueba. |
| Terreno | Verifica la cobertura, resolución y fuente del DTM antes de analizar. |
| Obstáculos levantados | La hoja de ruta contempla su incorporación al análisis. |

El archivo [TOFPA_analysis.model3](https://github.com/andures/tofpa/blob/main/model/TOFPA_analysis.model3) contiene el modelo de procesamiento. Al registrar una prueba, conserva la versión del modelo, los datos de entrada y su extensión.
