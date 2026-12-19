"""Pack the player and both real HTML examples into one offline document."""
import base64
import json
import re
import runpy
import subprocess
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

page = read("index.html").replace("/* STYLE */", read("player.css") + "\n" + read("files.css"))
subprocess.run(["node", "build-renderer.cjs"], cwd=root, check=True)
engine = (root / ".cache/pptx-core.js").read_text(encoding="utf-8")
page = page.replace("/* PPTX */", engine + "\n" + read("pptx.js") + "\n" + read("render-pptx.js"))
page = page.replace("/* PLAYER */", "\n".join(read(name) for name in ("frame.js","files.js","present.js","player.js")))
page = page.replace('/* EXAMPLE_STYLES */',json.dumps(read('examples.css')))
page = re.sub(r"@art/([a-z]+\.(?:png|webp))", pack_asset, page)
assert "@art/" not in page
lite = page.replace('/* BUNDLED_DECKS */','{"templates":{},"posters":{},"assets":{}}')
(root / ".cache/Lite.html").write_bytes(lite.encode("utf-8"))
library = runpy.run_path(str(root / 'examples' / 'build.py'))
page = page.replace('/* BUNDLED_DECKS */',library['bundle'])
(out / "Player.html").write_bytes(page.encode("utf-8"))
