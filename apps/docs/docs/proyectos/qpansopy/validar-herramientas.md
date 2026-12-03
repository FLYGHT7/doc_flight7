---
title: Validate a qpansopy tool
description: Record inputs, outputs, and tests for qpansopy.
slug: /qpansopy/validar-herramientas
sidebar_position: 2
---

## Prepare a comparison

Choose a tool and a case with a known result. Record the projected coordinate system, input units, and plugin version. Repeat the case with the same data and document any differences.

## Review the tests

The repository's testing guide describes unit and integration tests that use substitutes for QGIS classes. These tests help check calculations and data structures during development. Also use a test project in QGIS to check the interface, layer selection, and how the output is drawn.

[qpansopy testing guide](https://github.com/andures/qpansopy/blob/main/TESTING.md)
