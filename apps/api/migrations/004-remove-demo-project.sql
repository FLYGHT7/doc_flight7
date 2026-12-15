-- Remove the "Road inventory" demo project, its guides, and their history.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM publications AS publication
    JOIN documents AS document ON document.id = publication.document_id
    JOIN projects AS project ON project.id = document.project_id
    WHERE project.slug = 'inventario-vial' AND publication.status IN ('queued', 'validating', 'deploying')
  ) THEN
    RAISE EXCEPTION 'The demo project has an active publication. Wait for it to finish and run the migration again.';
  END IF;
END $$;

DELETE FROM publication_events WHERE publication_id IN (
  SELECT publication.id FROM publications AS publication
  JOIN documents AS document ON document.id = publication.document_id
  JOIN projects AS project ON project.id = document.project_id
  WHERE project.slug = 'inventario-vial'
);

DELETE FROM publications WHERE document_id IN (
  SELECT document.id FROM documents AS document
  JOIN projects AS project ON project.id = document.project_id
  WHERE project.slug = 'inventario-vial'
);

DELETE FROM document_revisions WHERE document_id IN (
  SELECT document.id FROM documents AS document
  JOIN projects AS project ON project.id = document.project_id
  WHERE project.slug = 'inventario-vial'
);

DELETE FROM documents WHERE project_id IN (SELECT id FROM projects WHERE slug = 'inventario-vial');

DELETE FROM projects WHERE slug = 'inventario-vial';
