import json
import re
import subprocess
import sys
from pathlib import Path

output = Path(sys.argv[1])
diff = subprocess.run(
    ["git", "diff", "--name-only", "-z", "--diff-filter=AM", "HEAD^", "HEAD", "--", "apps/docs/docs/proyectos"],
    capture_output=True,
    check=False,
)
routes = {"/"}
if diff.returncode == 0:
    for path in diff.stdout.decode().split("\0"):
        match = re.fullmatch(r"apps/docs/docs/proyectos/([a-z0-9-]+)/([a-z0-9-]+)\.md", path)
        if match:
            project, document = match.groups()
            route = f"/proyectos/{project}/"
            if document != "index":
                route += f"{document}/"
            routes.add(route)

for route in routes:
    if not (output / route.lstrip("/") / "index.html").is_file():
        raise SystemExit(f"The build did not generate route {route}")

(output / "flight7-routes.json").write_text(json.dumps(sorted(routes)), encoding="utf-8")
