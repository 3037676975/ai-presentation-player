"""Build standalone files and a compact, asset-deduplicated offline player library."""
import base64
import hashlib
import json
import re
from pathlib import Path

here = Path(__file__).resolve().parent
out = here / "output"
out.mkdir(exist_ok=True)
css = (here.parent / 'src' / 'examples.css').read_text(encoding='utf8')
style = "<style id='player-example-style'>" + css + "</style>"
marker = '<script id="deck" type="application/json">'
manifest_tag = '<script id="html-presentation-manifest" type="application/json">'
assets = {}
templates = {}

def pack(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')

def embed(text):
    def expand(match):
        name = match[1]
        if name not in assets:
            assets[name] = base64.b64encode((here / 'assets' / name).read_bytes()).decode()
        return assets[name]
    return re.sub(r"@@([A-Za-z0-9.-]+)@@", expand, text)

def align_shu(html):
    # Preserve all text; let the 16:9 crop use only the decorative overscan.
    return html.replace('Math.min(shell.clientWidth/w,shell.clientHeight/h)',
        "((clean||state.contains('full')) && Math.abs(shell.clientWidth/shell.clientHeight-16/9)<.01 ? Math.max : Math.min)(shell.clientWidth/w,shell.clientHeight/h)").replace(
        '见证中华文明<br>多元一体', '见证<span style="white-space:nowrap">中华文明</span>多元一体')

for stem in ('Sanxingdui', 'Citrus'):
    template = here / (stem + '.html.in')
    prefix, payload = template.read_text(encoding='utf8').split(marker, 1)
    raw, tail = payload.split('</script>', 1)
    deck = json.loads(raw)
    if stem == 'Sanxingdui':
        prefix = align_shu(prefix)
        for page in deck['pages']:
            page.update(ratio=16/9, src=align_shu(page['src']))
    deck.update(format='open-html-presentation', formatVersion='1.0.0')
    for page in deck['pages']:
        # The single-file web viewer keeps the optional original/rebuilt comparison.
        # Embedded slides only need the HTML composition, never a screenshot over the text.
        src, count = re.subn(r'window\.(citrusSources|ShuPosters)=\[[^\]]*\](?=</script>)',
                             r'window.\1=[]', page['src'])
        if count != 1:
            raise ValueError('Unexpected comparison assets in ' + page['name'])
        page['src'] = src.replace('</head>', style + '</head>')
    templates[stem] = deck
    manifest = dict(format=deck['format'], formatVersion=deck['formatVersion'],
                    title=deck['title'], creator='AI 演示实验室', entry='self-contained-html',
                    packaging=dict(singleFile=True, assetsEmbedded=True, externalRuntimeDependencies=[]),
                    player=dict(embedded=True), content=dict(pages=len(deck['pages']), interactive=True,
                    supportsOffline=True), deckId='deck')
    if manifest_tag in prefix:
        head, previous = prefix.split(manifest_tag, 1)
        old, rest = previous.split('</script>', 1)
        manifest['player'] = json.loads(old)['player']
        prefix = head + rest
    prefix = prefix.replace('</head>', style + '</head>') + manifest_tag + pack(manifest) + '</script>\n'
    data = embed(prefix + marker + pack(deck) + '</script>' + tail).encode()
    path = out / (stem+'.html')
    path.write_bytes(data)
    print(path.name, hashlib.sha256(data).hexdigest())

# Only package assets used by the playable pages, not unrelated template data.
needed = set(re.findall(r'@@([A-Za-z0-9.-]+)@@', pack(templates)))
# Small captures of the actual rendered covers keep the home screen script-free.
posters = {key: 'data:image/png;base64,' + base64.b64encode(
    (here / 'posters' / (key + '.png')).read_bytes()).decode() for key in templates}
bundle = pack(dict(templates=templates, assets={k:assets[k] for k in sorted(needed)}, posters=posters))
