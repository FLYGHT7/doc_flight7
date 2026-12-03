---
title: Install and test QBRA ILS/LLZ
description: Install from a ZIP archive and run the plugin with test layers.
slug: /qbra/probar-ils-llz
sidebar_position: 2
---

## Install the plugin

1. Prepare a ZIP archive with the `qbra_ils_llz` folder at the root of the archive.
2. Select **Install from ZIP** in the QGIS plugin manager.
3. Enable **QBRA ILS/LLZ** and open its panel.

## Check the output

Load a test point layer and a test line layer. Before choosing **Calculate**, check the README for the order of the attributes the plugin expects in the point layer. Select one feature from each layer and confirm that the panel shows the correct layers.

Check that the temporary layer appears in the **Layers** panel. To keep the test output, save it to a file in the project.

[Installation and usage in the qBRA repository](https://github.com/andures/qBRA#installation-in-qgis)
