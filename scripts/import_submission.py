"""Import completed paper data into independently reusable website tables."""
import csv
import hashlib
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PAPER = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / 'paper'


def main():
    source = json.loads((PAPER/'figure_sources/larp_larp_plus.json').read_text())
    assert source['classification'] == 'confirmed completed frozen-head comparison'
    rtc = json.loads((PAPER/'figure_sources/rtc_trained_corrected.json').read_text())
    assert rtc['classification'] == 'completed_corrected_rtc_trained_sweep'
    for group in ('trained', 'trained_pooled', 'high_delay'):
        source[group] = source[group] + rtc[group]
    keys = ('method', 'suite', 'delay', 'profile', 'episodes', 'successes', 'success_rate',
            'wilson_low', 'wilson_high', 'mean_action_jerk_l2', 'mean_episode_steps', 'mean_correction_l2')
    public = {group: [{k: r[k] for k in keys if k in r} for r in source[group]]
              for group in ('trained', 'trained_pooled', 'high_delay', 'extreme', 'variable')}
    (ROOT/'data/results.json').write_text(json.dumps(public, separators=(',', ':'), allow_nan=False))
    provenance = json.loads((PAPER/'figure_sources/aloha_two_regime_provenance.json').read_text())
    assert provenance['classification'] == 'completed fixed-grid physical evaluation'
    fields = ['regime', 'method', 'pose', 'repetition', 'success', 'pickup', 'control_hz',
              'handoff_age_s', 'correction_ms', 'arm_correction_deg', 'left_jerk_rms']
    rows = []
    for group in ('sources', 'nudge_plus_sources'):
        for regime, item in provenance[group].items():
            path = PAPER/'figure_sources'/item['path']
            assert hashlib.sha256(path.read_bytes()).hexdigest() == item['sha256']
            for row in csv.DictReader(path.open()):
                rows.append({k: regime if k == 'regime' else row[k] for k in fields})
    assert len(rows) == len({(r['regime'], r['method'], r['pose'], r['repetition']) for r in rows}) == 300
    with (ROOT/'data/physical-trials.csv').open('w', newline='') as out:
        writer = csv.DictWriter(out, fields); writer.writeheader(); writer.writerows(rows)
    # Source CSV contains controller labels and numeric results only.
    shutil.copy2(PAPER/'figure_sources/spatial_supervision_energy_ablation.csv', ROOT/'data/ablation.csv')
    print('Imported confirmed simulation results, 300 physical trials and ablation data.')


if __name__ == '__main__':
    main()
