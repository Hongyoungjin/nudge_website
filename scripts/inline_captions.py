"""Write video/nudge_overview.vtt into the track of the overview video as a data URI.
The anonymous host has an opaque origin and blocks fetching a separate caption file. Run after the captions change."""
import base64, re
from pathlib import Path
root = Path(__file__).resolve().parents[1]
uri = 'data:text/vtt;base64,' + base64.b64encode((root / 'video/nudge_overview.vtt').read_bytes()).decode()
html = (root / 'index.html').read_text(encoding='utf-8')
html, n = re.subn(r'(<track kind="captions" src=")[^"]*(")', lambda m: m.group(1) + uri + m.group(2), html)
assert n == 1
(root / 'index.html').write_text(html, encoding='utf-8')
