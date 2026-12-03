---
title: Update layers
description: Example procedure for editing road segment attributes in QGIS.
slug: /inventario-vial/actualizar-capas
sidebar_position: 2
---

Use this guide to correct the attributes of a road segment in the practice project. Start with an editable line layer.

## Prepare to edit

- Open the project and select the road segment layer in the **Layers** panel.
- Open the attribute table and locate the segment you want to edit.

## Update the segment

1. Enable editing for the layer.
2. Correct the segment's cells in the attribute table.
3. Review the row and save the edits from the table toolbar.
4. Turn off editing and select the segment again to verify the result.

## Example fields

| Field | Example | What to check |
| --- | --- | --- |
| `id_tramo` | V-001 | The segment has a unique identifier. |
| `superficie` | Asphalt | The value belongs to the surface catalog. |
| `fecha_revision` | 2026-11-30 | The date the data was reviewed. |

[Back to Road inventory](./index.md)
