CREATE TABLE IF NOT EXISTS publications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES documents(id),
  revision integer NOT NULL,
  actor text NOT NULL,
  snapshot jsonb NOT NULL,
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'validating', 'deploying', 'published', 'failed', 'conflict')),
  error text,
  base_sha text,
  head_sha text,
  pull_number integer,
  commit_sha text,
  blob_sha text,
  url text,
  run_id bigint,
  run_attempt integer,
  retry_run boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, revision)
);

CREATE UNIQUE INDEX IF NOT EXISTS publications_one_active_per_document
  ON publications(document_id) WHERE status IN ('queued', 'validating', 'deploying');
CREATE INDEX IF NOT EXISTS publications_queue
  ON publications(created_at) WHERE status IN ('queued', 'validating', 'deploying');

CREATE TABLE IF NOT EXISTS publication_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  publication_id uuid NOT NULL REFERENCES publications(id),
  actor text NOT NULL,
  status text NOT NULL,
  details text,
  created_at timestamptz NOT NULL DEFAULT now()
);
