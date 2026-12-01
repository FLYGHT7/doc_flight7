---
title: Validar una herramienta de qpansopy
description: Registro de entradas, resultados y pruebas de qpansopy.
slug: /qpansopy/validar-herramientas
sidebar_position: 2
---

## Preparar una comparación

Selecciona una herramienta y un caso con un resultado conocido. Registra el sistema de coordenadas proyectado, las unidades de las entradas y la versión del complemento. Repite el caso con los mismos datos y documenta cualquier diferencia.

## Revisar las pruebas

La guía del repositorio describe pruebas unitarias y de integración con sustitutos de las clases QGIS. Sirven para revisar cálculos y estructuras durante el desarrollo. Para comprobar la interfaz, la selección de capas o cómo se dibuja el resultado, usa también un proyecto de prueba en QGIS.

[Guía de pruebas de qpansopy](https://github.com/andures/qpansopy/blob/main/TESTING.md)
