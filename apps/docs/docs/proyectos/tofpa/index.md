---
title: tofpa
description: Prepare a take-off flight path area analysis with terrain in QGIS.
slug: /tofpa
sidebar_position: 1
---

tofpa is a tool in development for working with take-off flight path areas. The README describes how to create a straight area and analyze it with a QGIS processing model using digital terrain model (DTM) data. [tofpa README](https://github.com/andures/tofpa#readme)

## Model inputs and scope

| Item | What to check |
| --- | --- |
| Geometry | The workflow in the README begins with a straight flight path. |
| Coordinates | Use a projected coordinate system in the test project. |
| Terrain | Verify the DTM's coverage, resolution, and source before running the analysis. |
| Surveyed obstacles | The roadmap includes adding surveyed obstacles to the analysis. |

The [TOFPA_analysis.model3](https://github.com/andures/tofpa/blob/main/model/TOFPA_analysis.model3) file contains the processing model. When recording a test, keep the model version, input data, and its extent.
