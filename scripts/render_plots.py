"""Render website SVG plots from the checked-in numerical exports (no paper images)."""
import csv
import hashlib
import json
import math
import statistics as stats
from pathlib import Path
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT/'figures/results'
LABEL = {'naive_async': 'Naive async', 'rtc': 'RTC', 'a2c2': 'A2C2', 'nudge': 'NUDGE',
         'nudge_plus': 'NUDGE+', 'larp': 'NUDGE', 'larp_plus': 'NUDGE+',
         'rtc_larp': 'RTC + NUDGE', 'rtc_larp_plus': 'RTC + NUDGE+'}
# paper method colors (paper/figure_sources); light hues get a darker marker outline
COLOR = dict(zip(LABEL, ['#bdbdbd', '#a07a9c', '#d2b97a', '#5f93cd', '#a9c8ea',
                        '#5f93cd', '#a9c8ea', '#5f93cd', '#a9c8ea']))
EDGE = {**COLOR, 'naive_async': '#7d7d7d', 'a2c2': '#8f7a42', 'nudge_plus': '#3f6f9f', 'larp_plus': '#3f6f9f'}
ORDER = ['naive_async', 'rtc', 'a2c2', 'nudge', 'nudge_plus']


def wilson(k, n):
    z=1.959963984540054; p=k/n; den=1+z*z/n
    center=(p+z*z/(2*n))/den; half=z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))/den
    return [100*(center-half), 100*(center+half)]


def save(fig, name):
    fig.tight_layout(pad=1.4)
    fig.savefig(OUT/f'{name}.svg', metadata={'Date': None, 'Creator': 'NUDGE project; scripts/render_plots.py'})
    plt.close(fig)


def clean(ax):
    for s in ['top', 'right']: ax.spines[s].set_visible(False)
    ax.grid(axis='y', color='#e7eaed', linewidth=.7); ax.set_axisbelow(True)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 11, 'axes.labelsize': 11,
                         'axes.edgecolor': '#b8c2ca', 'text.color': '#233342', 'axes.labelcolor': '#233342',
                         'svg.fonttype': 'none', 'svg.hashsalt': 'nudge-submission'})
    results=json.loads((ROOT/'data/results.json').read_text())
    for suite in ['pooled', 'libero_spatial', 'libero_object', 'libero_goal', 'libero_10']:
        rows=results['trained_pooled'] if suite=='pooled' else [r for r in results['trained'] if r['suite']==suite]
        fig,ax=plt.subplots(figsize=(8,3.6)); clean(ax)
        for method,marker in zip(['naive_async','a2c2','rtc','larp','larp_plus'],['^','s','v','o','D']):
            series=sorted([r for r in rows if r['method']==method],key=lambda r:r['delay'])
            x=[r['delay']/20 for r in series]; y=[100*r['success_rate'] for r in series]
            ax.plot(x,y,marker=marker,label=LABEL[method],color=COLOR[method],linewidth=1.7,markersize=5,markeredgecolor=EDGE[method])
            ax.fill_between(x,[100*r['wilson_low'] for r in series],[100*r['wilson_high'] for r in series],color=COLOR[method],alpha=.08)
        ax.set(xlabel='Inference delay (s)',ylabel='Success (%)',xticks=[0,.2,.4,.6,.8],
               ylim=(max(0,math.floor(min(r['wilson_low'] for r in rows)*20)*5),100))
        ax.legend(ncol=5,fontsize=10,loc='lower left',frameon=False); save(fig,f'trained-{suite}')
    trials=list(csv.DictReader((ROOT/'data/physical-trials.csv').open()))
    summaries=[]
    metrics=['control_hz','handoff_age_s','correction_ms','arm_correction_deg','left_jerk_rms']
    for regime in ['dmin','d25']:
        for method in ORDER:
            rows=[r for r in trials if r['regime']==regime and r['method']==method]
            assert len(rows)==30
            k=sum(int(r['success']) for r in rows)
            s=dict(regime=regime,method=method,episodes=len(rows),successes=k,pickups=sum(int(r['pickup']) for r in rows),ci=wilson(k,len(rows)))
            for metric in metrics:
                values=[float(r[metric]) for r in rows]
                s[metric]=dict(mean=stats.mean(values),sem=stats.stdev(values)/math.sqrt(len(values)),n=len(values))
            summaries.append(s)
        selected=[s for s in summaries if s['regime']==regime]
        fig,ax=plt.subplots(figsize=(8,3.4));clean(ax)
        for i,s in enumerate(selected):
            y=s['successes']/s['episodes']*100
            ax.errorbar(i,y,yerr=[[y-s['ci'][0]],[s['ci'][1]-y]],fmt=dict(zip(ORDER,['^','v','s','o','D']))[s['method']],color=COLOR[s['method']],capsize=5,markersize=8,markeredgecolor=EDGE[s['method']],elinewidth=2,capthick=2)
            ax.annotate(f"{y:.1f}% · {s['successes']}/30",(i,y),xytext=(9,0),textcoords='offset points',ha='left',va='center',fontsize=10)
        ax.set(xticks=range(5),xticklabels=[LABEL[m] for m in ORDER],ylim=(0,105),xlim=(-.4,4.95),ylabel='Insertion success (%)')
        save(fig,f'physical-success-{regime}')
    (ROOT/'data/physical-summary.json').write_text(json.dumps(summaries,separators=(',',':'),allow_nan=False))
    inputs=['data/results.json','data/physical-trials.csv','data/ablation.csv']
    outputs=[p.relative_to(ROOT).as_posix() for p in sorted(OUT.glob('*.svg'))]+['data/physical-summary.json']
    digest=lambda name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest()
    (ROOT/'data/plot-manifest.json').write_text(json.dumps({'inputs':{p:digest(p) for p in inputs},'outputs':{p:digest(p) for p in outputs}},indent=2)+'\n')
    print('Rendered 7 SVG plots and physical mean/SEM summaries from numerical source tables.')


if __name__=='__main__':main()
