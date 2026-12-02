import json
import sys
from pathlib import Path

from campus.api import app

path = Path("openapi.json")
document = json.dumps(app.openapi(), ensure_ascii=False, indent=2, sort_keys=True) + "\n"
if "--check" in sys.argv:
    if path.read_text(encoding="utf-8") != document:
        raise SystemExit("OpenAPI changed. Run the exporter.")
else:
    path.write_text(document, encoding="utf-8", newline="\n")
