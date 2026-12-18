"""Rebuild both standalone, offline decks without storing duplicate image data."""
import base64
import hashlib
import re
from pathlib import Path

here = Path(__file__).resolve().parent
out = here / "output"
out.mkdir(exist_ok=True)
for template in sorted(here.glob("*.html.in")):
    def embed(match):
        return base64.b64encode((here / "assets" / match[1].decode()).read_bytes())
    data = re.sub(rb"@@([A-Za-z0-9.-]+)@@", embed, template.read_bytes())
    path = out / template.stem
    path.write_bytes(data)
    print(path.name, hashlib.sha256(data).hexdigest())
