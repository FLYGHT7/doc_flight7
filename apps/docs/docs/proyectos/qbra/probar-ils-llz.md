---
title: Instalar y probar QBRA ILS/LLZ
description: Instalación desde ZIP y primera ejecución con capas de prueba.
slug: /qbra/probar-ils-llz
sidebar_position: 2
---

## Instalar el complemento

1. Prepara un ZIP que contenga la carpeta `qbra_ils_llz` en la raíz del archivo.
2. En el administrador de complementos de QGIS, selecciona **Instalar desde ZIP**.
3. Activa **QBRA ILS/LLZ** y abre su panel.

## Probar la salida

Carga una capa de puntos y una de líneas de prueba. Antes de ejecutar **Calculate**, revisa en el README el orden de atributos que el complemento espera en la capa de puntos. Selecciona un elemento de cada capa y confirma en el panel que las dos capas elegidas son las correctas.

Comprueba que la capa temporal se añade al panel de capas. Si quieres conservar el resultado de prueba, guárdalo en un archivo del proyecto.

[Instalación y uso en el repositorio qBRA](https://github.com/andures/qBRA#installation-in-qgis)
