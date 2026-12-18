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
    # Apply the same presentation styling to the standalone file and each imported page.
    css = (here.parent / "src" / "examples.css").read_text(encoding="utf8")
    style = ("<style id='player-example-style'>" + css + "</style>").encode()
    data = data.replace(b"</head>", style + b"</head>")
    import json
    marker = b'<script id="deck" type="application/json">'
    prefix, payload = data.split(marker, 1)
    raw, tail = payload.split(b'</script>', 1)
    deck = json.loads(raw)
    for page in deck['pages']:
        page['src'] = page['src'].replace('</head>', style.decode() + '</head>')
    packed = json.dumps(deck, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c').encode()
    data = prefix + marker + packed + b'</script>' + tail
    path = out / template.stem
    path.write_bytes(data)
    print(path.name, hashlib.sha256(data).hexdigest())
