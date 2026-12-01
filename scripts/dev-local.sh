#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."

node --env-file=apps/api/.env --input-type=module - <<'NODE'
try {
  const url = new URL(process.env.DATABASE_URL ?? "");
  const port = process.env.FLIGHT7_LOCAL_DB_PORT || "55432";
  if (url.protocol !== "postgresql:" || url.hostname !== "127.0.0.1" ||
      url.port !== port || url.username !== "flight7" || url.pathname !== "/flight7" ||
      !process.env.FLIGHT7_LOCAL_DB_PASSWORD ||
      decodeURIComponent(url.password) !== process.env.FLIGHT7_LOCAL_DB_PASSWORD ||
      url.search || url.hash) throw new Error();
} catch {
  console.error("Configura DATABASE_URL para que coincida con FLIGHT7_LOCAL_DB_PORT y FLIGHT7_LOCAL_DB_PASSWORD.");
  process.exitCode = 1;
}
NODE

docker compose --env-file apps/api/.env up -d --wait db
npm run migrate -w apps/api
npm run bootstrap:admin -w apps/api
npm run import:docs -w apps/api

pids=()
stop_services() {
  for pid in "${pids[@]}"; do
    kill -TERM -- "-$pid" 2>/dev/null || true
  done
  wait || true
}
trap stop_services EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

for service in api admin docs; do
  setsid npm run "dev:$service" &
  pids+=("$!")
done

wait -n "${pids[@]}"
