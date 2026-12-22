"""Check final-submission counts, plot provenance, physical summaries and personal identifiers in data."""
import csv
import hashlib
import json
import math
import re
import statistics as stats
from pathlib import Path

root=Path(__file__).resolve().parents[1]
manifest=json.loads((root/'data/plot-manifest.json').read_text())
for group in manifest.values():
    for name,digest in group.items():
        assert hashlib.sha256((root/name).read_bytes()).hexdigest()==digest,f'Stale plot/data: {name}; regenerate plots'
trials=list(csv.DictReader((root/'data/physical-trials.csv').open()))
assert len(trials)==len({(r['regime'],r['method'],r['pose'],r['repetition']) for r in trials})==300
counts={'dmin':[21,22,20,24,22],'d25':[16,17,18,21,23]}
order=['naive_async','rtc','a2c2','nudge','nudge_plus']
summaries=json.loads((root/'data/physical-summary.json').read_text())
for s in summaries:
    rows=[r for r in trials if r['regime']==s['regime'] and r['method']==s['method']]
    k=sum(int(r['success']) for r in rows)
    assert len(rows)==30 and k==s['successes']==counts[s['regime']][order.index(s['method'])]
    assert s['pickups']==sum(int(r['pickup']) for r in rows)
    z=1.959963984540054;n=len(rows);p=k/n;center=(p+z*z/(2*n))/(1+z*z/n);half=z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))/(1+z*z/n)
    assert all(math.isclose(a,b) for a,b in zip(s['ci'],[100*(center-half),100*(center+half)]))
    for name in ['control_hz','handoff_age_s','correction_ms','arm_correction_deg','left_jerk_rms']:
        values=[float(r[name]) for r in rows]
        assert len(values)==s[name]['n'] and math.isclose(stats.mean(values),s[name]['mean'])
        assert math.isclose(stats.stdev(values)/math.sqrt(len(values)),s[name]['sem'])
results=json.loads((root/'data/results.json').read_text())
for group in results.values():
    for r in group:
        assert r['wilson_low']<=r['success_rate']<=r['wilson_high']
        assert math.isclose(r['success_rate'],r['successes']/r['episodes'])
assert [r['successes'] for r in results['high_delay'] if r['suite']=='pooled' and r['method']=='larp']==[645]
assert [r['successes'] for r in results['high_delay'] if r['suite']=='pooled' and r['method']=='rtc']==[678]
assert 'whole_work' not in trials[0]
page=(root/'index.html').read_text()
assert 'Youngjin Hong' in page and 'Anonymous' not in page and 'A little nudge.' not in page
assert len(re.findall('data-stage="[0-4]"',page))==5
assert not re.search(r'<img[^>]+src="figures/(?!results/|paper/)',page)
# Check published data as well as retained provenance copies; the account ID is allowed in GitHub URLs.
for folder in ['data','assets/data','docs']:
    for path in (root/folder).rglob('*'):
        if path.suffix not in ('.json','.csv','.md'):continue
        text=path.read_text();text=re.sub(r'https://github.com/[^\s)]+','',text)
        assert not re.search(r'/home/[^/\s]+|/data/youngjin|\bYoungjin\b|[\w.+-]+@[\w.-]+\.(?:edu|ac\.kr)',text,re.I),f'Personal identifier: {path}'
print('PASS: 300 unique trials, final success counts, Wilson intervals, means/SEMs, plot source hashes, and anonymous data/provenance.')
