-- Translate the original seed content while preserving edited drafts and revision history.
WITH seed_projects (slug, old_title, old_description, title, description) AS (
  VALUES
    ('herramientas-complementarias', 'Herramientas complementarias', 'Calculadoras web, listas de revisión y adaptación de qOLS a ArcGIS.', 'Companion tools', 'Web calculators, review checklists, and a version of qOLS for ArcGIS.'),
    ('inventario-vial', 'Inventario vial', 'Proyecto de ejemplo para documentar un inventario vial en QGIS.', 'Road inventory', 'Example project for documenting a road inventory in QGIS.'),
    ('qaerochart', 'qAeroChart', 'Perfiles y diseños de cartas aeronáuticas en QGIS.', 'qAeroChart', 'Aeronautical chart profiles and layouts in QGIS.'),
    ('qbra', 'qBRA', 'Herramientas QGIS para áreas de protección de radioayudas aeronáuticas.', 'qBRA', 'QGIS tools for protecting aeronautical navigation aids.'),
    ('qols', 'qOLS', 'Creación de superficies limitadoras de obstáculos para pistas en QGIS.', 'qOLS', 'Create obstacle limitation surfaces for runways in QGIS.'),
    ('qpansopy', 'qpansopy', 'Herramientas de creación de áreas PANS-OPS en QGIS.', 'qpansopy', 'Tools for creating PANS-OPS areas in QGIS.'),
    ('tofpa', 'tofpa', 'Preparación de análisis del área de trayectoria de despegue con terreno en QGIS.', 'tofpa', 'Prepare a take-off flight path area analysis with terrain in QGIS.')
)
UPDATE projects AS project
SET title = seed.title, description = seed.description
FROM seed_projects AS seed
WHERE project.slug = seed.slug
  AND project.title = seed.old_title AND project.description = seed.old_description;

WITH seed_guides (path, old_blob, blob, title, description, sidebar_position, markdown, front_matter) AS (
  VALUES
    ('apps/docs/docs/proyectos/herramientas-complementarias/index.md', 'df85e5b750dcdcbb90e4ae7a75f3ffdf270db408', '7ab81bd4217a02283749ae0119f5182e511e3a99', 'Companion tools', 'Web calculators, review checklists, and a version of qOLS for ArcGIS.', 1, $markdown$## PANS-OPS Calculator

This web application runs PANS-OPS calculations typically done in a spreadsheet. Tools with a **Copy Results as Table** button copy both an HTML table and a tab-separated text version. Check the units shown with the results before exporting. [Web application](https://flyght7.com/webapp/Main.html) · [Project README](https://github.com/andures/pansops-calculator#readme)

## Checklists

The repository contains checklists for reviewing aeronautical charts and procedure design documentation. Read the scope and status of a checklist before using it for a review. [Checklists README](https://github.com/andures/checklists#readme)

## arcgis_qOLS

This web project adapts the [qOLS](../qols/index.md) obstacle limitation surface workflow to ArcGIS Maps SDK. The project's plan in `docs/PLAN.md` describes its inputs, scope, and components. [arcgis_qOLS repository](https://github.com/andures/arcgis_qOLS)
$markdown$, '{"title":"Companion tools","description":"Web calculators, review checklists, and a version of qOLS for ArcGIS.","slug":"/herramientas-complementarias","sidebar_position":1}'::jsonb),
    ('apps/docs/docs/proyectos/inventario-vial/actualizar-capas.md', '56618b4655e13fca2f27375eb0ba04d8bde7d548', '598268662c8b6f21d1603da3506445f77bb2c92e', 'Update layers', 'Example procedure for editing road segment attributes in QGIS.', 2, $markdown$Use this guide to correct the attributes of a road segment in the practice project. Start with an editable line layer.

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
$markdown$, '{"title":"Update layers","description":"Example procedure for editing road segment attributes in QGIS.","slug":"/inventario-vial/actualizar-capas","sidebar_position":2}'::jsonb),
    ('apps/docs/docs/proyectos/inventario-vial/index.md', 'dd236ed27008781fe42e03a274e1de3d608ae50d', '2b912b35202b5d2208bf9980b38321ab46a21d9f', 'Road inventory', 'Example project for documenting a road inventory in QGIS.', 1, $markdown$This example shows how to maintain an inventory of road segments in QGIS. It uses a practice project and a line layer.

## Guides

- [Update layers](./actualizar-capas.md) explains how to edit attributes and check the changes before saving.
$markdown$, '{"title":"Road inventory","description":"Example project for documenting a road inventory in QGIS.","slug":"/inventario-vial","sidebar_position":1}'::jsonb),
    ('apps/docs/docs/proyectos/qaerochart/index.md', 'd5e7cbb3d1e0583c9a988ac8d641dd040c0b406a', 'd1bc41c3355f5a0379708535dbbc234860c3ca16', 'qAeroChart', 'Aeronautical chart profiles and layouts in QGIS.', 1, $markdown$qAeroChart is a QGIS plugin for creating profiles and aeronautical charts. Its repository includes editing tools for print layouts. [qAeroChart README](https://github.com/andures/qAeroChart#readme)

## First session

Open a practice QGIS project with a print layout. Identify the layout you want to edit and review its existing items before opening the qAeroChart tools.

The [distance and altitude table guide](./tablas-de-diseno.md) shows how to load a table from an existing layout.
$markdown$, '{"title":"qAeroChart","description":"Aeronautical chart profiles and layouts in QGIS.","slug":"/qaerochart","sidebar_position":1}'::jsonb),
    ('apps/docs/docs/proyectos/qaerochart/tablas-de-diseno.md', 'bf05294c94aa4e8fe97071c7dfa87bc23950089d', '2dc009113db1cf26a68ab0e733f22460972572f3', 'Edit a distance and altitude table', 'Select a layout and load an existing table in qAeroChart.', 2, $markdown$1. Open qAeroChart's **Distance/Altitude Table** tool.
2. Choose the print layout in the **Layout** selector.
3. Choose a table under **Existing tables** and click **Load from Layout**.
4. Before editing, verify that the table belongs to the selected layout.

If the project has multiple layouts, change the **Layout** selection and check that the list of tables updates. The qAeroChart checkout describes this change in `docs/pr-load-from-layout-fix-70.md`. [qAeroChart repository](https://github.com/andures/qAeroChart)
$markdown$, '{"title":"Edit a distance and altitude table","description":"Select a layout and load an existing table in qAeroChart.","slug":"/qaerochart/tablas-de-diseno","sidebar_position":2}'::jsonb),
    ('apps/docs/docs/proyectos/qbra/index.md', '29bde970368f8405b98cbe105fd6ccb4b382c5fb', '069c2375a3711b527f21ccb95f1fea68a63e0bdc', 'qBRA', 'QGIS tools for protecting aeronautical navigation aids.', 1, $markdown$qBRA brings together tools for aeronautical procedures. Its README documents **QBRA ILS/LLZ**, a plugin that generates building restricted area (BRA) polygons around a selected navigation aid. [qBRA repository](https://github.com/andures/qBRA#readme)

| Item | What the plugin uses |
| --- | --- |
| Navigation aid | A point layer with the attributes expected by the plugin. |
| Alignment or runway | A line layer in the QGIS project. |
| Output | A temporary in-memory layer containing the generated polygons. |

See [installation and first test](./probar-ils-llz.md) to open the panel with a practice project.
$markdown$, '{"title":"qBRA","description":"QGIS tools for protecting aeronautical navigation aids.","slug":"/qbra","sidebar_position":1}'::jsonb),
    ('apps/docs/docs/proyectos/qbra/probar-ils-llz.md', '7fae48a6b0fcd075faeae92c0a647c5e995cce0d', 'd2941c7cbfa068c587c2f7007ef67b17507f68e2', 'Install and test QBRA ILS/LLZ', 'Install from a ZIP archive and run the plugin with test layers.', 2, $markdown$## Install the plugin

1. Prepare a ZIP archive with the `qbra_ils_llz` folder at the root of the archive.
2. Select **Install from ZIP** in the QGIS plugin manager.
3. Enable **QBRA ILS/LLZ** and open its panel.

## Check the output

Load a test point layer and a test line layer. Before choosing **Calculate**, check the README for the order of the attributes the plugin expects in the point layer. Select one feature from each layer and confirm that the panel shows the correct layers.

Check that the temporary layer appears in the **Layers** panel. To keep the test output, save it to a file in the project.

[Installation and usage in the qBRA repository](https://github.com/andures/qBRA#installation-in-qgis)
$markdown$, '{"title":"Install and test QBRA ILS/LLZ","description":"Install from a ZIP archive and run the plugin with test layers.","slug":"/qbra/probar-ils-llz","sidebar_position":2}'::jsonb),
    ('apps/docs/docs/proyectos/qols/index.md', '9abb9e6d683f746d8949b04ebd215855b081b281', '937da04488671a4e8eabbff9e9c36640907dd2a8', 'qOLS', 'Create obstacle limitation surfaces for runways in QGIS.', 1, $markdown$qOLS is a QGIS plugin for generating obstacle limitation surfaces (OLS) for aerodromes and heliports. The repository cites ICAO Annex 14, Volumes I and II, as the reference. [qOLS README](https://github.com/andures/qOLS#readme)

## Tool scope

| Item | Documented scope |
| --- | --- |
| Runways | One runway per analysis. Run a separate analysis for each runway. |
| Coordinates | The plugin uses projected coordinate systems. |
| Surfaces | The README distinguishes the surfaces currently supported from those still being added. |

See the [installation and setup guide](./preparar-proyecto.md) to open the plugin and prepare data for a test project.
$markdown$, '{"title":"qOLS","description":"Create obstacle limitation surfaces for runways in QGIS.","slug":"/qols","sidebar_position":1}'::jsonb),
    ('apps/docs/docs/proyectos/qols/preparar-proyecto.md', 'b24d827c3ceb1cf0343e49cd5b0ddaa947a9cb4d', 'bcb3497f4cd12759f4229f878169430e588c6121', 'Install qOLS and set up the project', 'Get started with qOLS using sample data in QGIS.', 2, $markdown$## Open qOLS

1. In QGIS, open **Plugins → Manage and Install Plugins** and search for **qOLS** in the official plugin repository.
2. Enable the plugin and open its panel from the toolbar or the **Plugins** menu.
3. Open a test project and verify the projected coordinate system of the data you will use.

## Record the test

Record the runway you analyzed, the input layers and their coordinate systems, the qOLS version, and the settings you used. Keep that record with the QGIS project so someone else can review the same run.

See the [qOLS README](https://github.com/andures/qOLS#installation) for screenshots of the menu and toolbar.
$markdown$, '{"title":"Install qOLS and set up the project","description":"Get started with qOLS using sample data in QGIS.","slug":"/qols/preparar-proyecto","sidebar_position":2}'::jsonb),
    ('apps/docs/docs/proyectos/qpansopy/index.md', '1b5b4eb7821c016f83ca986f8bb57a28fc42d34b', '2eec213cbfcdc17c610e51c025e28147bd5613b4', 'qpansopy', 'Tools for creating PANS-OPS areas in QGIS.', 1, $markdown$qpansopy develops PANS-OPS tools for QGIS. Its README describes an implementation in development that uses projected coordinate systems and initially focuses on creating areas. [qpansopy README](https://github.com/andures/qpansopy#readme)

## Documented tools

| Group | Examples |
| --- | --- |
| Utilities | Visual segment surface (VSS), wind spiral, and selection of points that intersect an area. |
| Conventional approach | VOR and NDB templates. |
| Precision approach | Basic ILS surfaces and CAT I OAS. |
| PBN | Tools for LNAV segments, initial and intermediate segments, and a straight missed approach. |

See the [validation guide](./validar-herramientas.md) to plan a test of the plugin.
$markdown$, '{"title":"qpansopy","description":"Tools for creating PANS-OPS areas in QGIS.","slug":"/qpansopy","sidebar_position":1}'::jsonb),
    ('apps/docs/docs/proyectos/qpansopy/validar-herramientas.md', '69a9a63e746de4788d37998b9bc5b42aaddce3cd', 'd52700cb2100152d132658d908c7f8f7ec647143', 'Validate a qpansopy tool', 'Record inputs, outputs, and tests for qpansopy.', 2, $markdown$## Prepare a comparison

Choose a tool and a case with a known result. Record the projected coordinate system, input units, and plugin version. Repeat the case with the same data and document any differences.

## Review the tests

The repository's testing guide describes unit and integration tests that use substitutes for QGIS classes. These tests help check calculations and data structures during development. Also use a test project in QGIS to check the interface, layer selection, and how the output is drawn.

[qpansopy testing guide](https://github.com/andures/qpansopy/blob/main/TESTING.md)
$markdown$, '{"title":"Validate a qpansopy tool","description":"Record inputs, outputs, and tests for qpansopy.","slug":"/qpansopy/validar-herramientas","sidebar_position":2}'::jsonb),
    ('apps/docs/docs/proyectos/tofpa/index.md', '403d2f45e832127f4dce36233b44b579b7044519', '469950fa26fd732f61457bc2c13e130b80906829', 'tofpa', 'Prepare a take-off flight path area analysis with terrain in QGIS.', 1, $markdown$tofpa is a tool in development for working with take-off flight path areas. The README describes how to create a straight area and analyze it with a QGIS processing model using digital terrain model (DTM) data. [tofpa README](https://github.com/andures/tofpa#readme)

## Model inputs and scope

| Item | What to check |
| --- | --- |
| Geometry | The workflow in the README begins with a straight flight path. |
| Coordinates | Use a projected coordinate system in the test project. |
| Terrain | Verify the DTM's coverage, resolution, and source before running the analysis. |
| Surveyed obstacles | The roadmap includes adding surveyed obstacles to the analysis. |

The [TOFPA_analysis.model3](https://github.com/andures/tofpa/blob/main/model/TOFPA_analysis.model3) file contains the processing model. When recording a test, keep the model version, input data, and its extent.
$markdown$, '{"title":"tofpa","description":"Prepare a take-off flight path area analysis with terrain in QGIS.","slug":"/tofpa","sidebar_position":1}'::jsonb)
), refreshed AS (
  UPDATE documents AS document
  SET title = seed.title, description = seed.description, sidebar_position = seed.sidebar_position,
      markdown = seed.markdown, front_matter = seed.front_matter, base_blob_sha = seed.blob,
      revision = document.revision + 1, published_revision = document.revision + 1, updated_at = now()
  FROM seed_guides AS seed
  WHERE document.path = seed.path AND document.base_blob_sha = seed.old_blob
    AND document.revision = document.published_revision
    AND NOT EXISTS (
      SELECT 1 FROM publications
      WHERE document_id = document.id AND status IN ('queued', 'validating', 'deploying')
    )
  RETURNING document.*
)
INSERT INTO document_revisions (document_id, revision, title, description, sidebar_position, markdown, front_matter)
SELECT id, revision, title, description, sidebar_position, markdown, front_matter FROM refreshed;

UPDATE app_users SET name = 'Flight7 Administration'
WHERE role = 'admin' AND name = 'Administración de Flight7';
