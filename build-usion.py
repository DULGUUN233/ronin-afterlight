"""Build the self-contained HTML uploaded through Usion's AI Creator flow."""
from pathlib import Path
import base64
import json
import re

root = Path(__file__).parent
html = (root / 'index.html').read_text(encoding='utf-8')
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>' + (root / 'style.css').read_text(encoding='utf-8') + '</style>')
assets = {}
assets['blue-bird.mp3'] = 'data:audio/mpeg;base64,' + base64.b64encode((root / 'assets' / 'blue-bird.mp3').read_bytes()).decode()
for name in ['naruto', 'sasuke', 'sakura', 'kakashi', 'itachi', 'lee']:
    for suffix in ['', '-portrait']:
        file = name + suffix + '.png'
        assets[file] = 'data:image/png;base64,' + base64.b64encode((root / 'assets' / file).read_bytes()).decode()
html = html.replace('<script src="sprites.js"></script>', '<script>window.EMBEDDED_ASSETS=' + json.dumps(assets) + ';</script>\n<script src="sprites.js"></script>')
html = re.sub(r'<script src="([a-z-]+\.js)"></script>', lambda m: '<script>\n' + (root / m[1]).read_text(encoding='utf-8').replace('</script', '<\\/script') + '\n</script>', html)
html = html.replace('href="assets/CREDITS.md"', 'href="https://spritedatabase.net/game/63"')
# Usion injects its SDK into <head> on deployment. No external scripts in this artifact.
out = root / 'dist' / 'usion'
out.mkdir(parents=True, exist_ok=True)
(out / 'index.html').write_text(html, encoding='utf-8')
print('Usion bundle:', len(html.encode('utf-8')), 'bytes')
