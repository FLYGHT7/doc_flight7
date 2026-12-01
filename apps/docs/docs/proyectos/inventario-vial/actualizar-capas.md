---
title: Actualizar capas
description: Procedimiento de ejemplo para editar atributos de tramos viales en QGIS.
slug: /inventario-vial/actualizar-capas
sidebar_position: 2
---

Usa esta guía para corregir los atributos de un tramo en el proyecto de práctica. Este procedimiento parte de una capa de líneas editable.

## Preparar la edición

- Abre el proyecto y selecciona la capa de tramos en el panel **Capas**.
- Abre la tabla de atributos e identifica el tramo que vas a modificar.

## Actualizar el tramo

1. Activa el modo de edición de la capa.
2. Corrige las celdas del tramo en la tabla de atributos.
3. Revisa la fila y guarda las ediciones desde la barra de la tabla.
4. Desactiva el modo de edición y vuelve a seleccionar el tramo para comprobar el resultado.

## Campos de ejemplo

| Campo | Ejemplo | Qué comprobar |
| --- | --- | --- |
| `id_tramo` | V-001 | Identificador único del tramo. |
| `superficie` | Asfalto | Valor del catálogo de superficies. |
| `fecha_revision` | 2026-11-30 | Fecha en la que se revisó el dato. |

[Volver a Inventario vial](./index.md)
