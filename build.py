"""Pack the player and all local assets into a portable offline document."""
import base64
import json
import re
from pathlib import Path

root = Path(__file__).resolve().parent
src = root / "src"
out = root / "dist"
out.mkdir(exist_ok=True)
read = lambda filename: (src / filename).read_text(encoding="utf-8")

def pack_asset(match):
    path = src / "art" / match[1]
    kind = path.suffix[1:]
    return "data:image/" + kind + ";base64," + base64.b64encode(path.read_bytes()).decode()

page = read("index.html").replace("/* STYLE */", read("player.css"))
page = page.replace("/* PPTX */", read("pptx.js")).replace("/* PLAYER */", read("frame.js") + "\n" + read("player.js"))
page = page.replace('/* EXAMPLE_STYLES */',json.dumps(read('examples.css')))
page = re.sub(r"@art/([a-z]+\.(?:png|webp))", pack_asset, page)
assert "@art/" not in page
(out / "Player.html").write_bytes(page.encode("utf-8"))
