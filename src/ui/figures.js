// What to show for a date: reported figures, values between two reports, or the illustrative plan after today.
import { dec, isoText, num } from './dom.js';
// Two publishers disagree by a kilometre two days apart, and one later figure is a rounded "over 100": one of each is left out of the lines
const SKIP = { viaductKm: ['2025-12-21'], pierKm: ['2025-12-21'], noiseBarriersKm: ['2025-02-13'] };
export const ROWS = [
  { id: 'viaduct', label: 'Viaduct', key: 'viaductKm', bay: 'g', unit: 'km', start: ['2021-11-25', 'First girder placed'], note: 'No total is published for the viaduct alone. The 508 km route also has tunnels and earthworks.' },
  { id: 'piers', label: 'Piers', key: 'pierKm', bay: 'p', unit: 'km', start: ['2021-07-31', 'First full-height pier cast'] },
  { id: 'track', label: 'Track', key: 'trackLinkingKm', bay: 't', unit: 'km', note: 'The source does not say whether this is route or track km.' },
  { id: 'ohe', label: 'Overhead wires', key: 'oheKm', bay: 'o', unit: 'km' },
  { id: 'noise', label: 'Noise barriers', key: 'noiseBarriersKm', bay: 'n', unit: 'km' },
];
export function makeFigures(ctx, today) {
  const D = ctx.data, H = D.headline, pts = D.timeSeries.points, B = ctx.build, series = {};
  for (const r of ROWS) series[r.key] = pts.filter(p => p[r.key] != null && !(SKIP[r.key] || []).includes(p.asOf)).map(p => ({ d: dec(p.asOf), v: p[r.key], iso: p.asOf, src: p.source, detail: p.sourceDetail }));
  const phys = D.timeSeries.financial.filter(p => p.physicalPct != null).map(p => ({ d: dec(p.asOf), v: p.physicalPct, iso: p.asOf, src: p.source, detail: p.sourceDetail }));
  // bays outside the tunnels, sorted by the date each part is finished
  const sorted = {}; if (B) { const out = []; for (let i = 0; i < B.NB; i++) if (ctx.line.kindAt(B.sOf(i)) !== 'tunnel') out.push(i); for (const k of 'pgton') sorted[k] = Float32Array.from(out, i => 2020.02 + B.sched[k][i] / 100).sort(); }
  const modelKm = (k, d) => { const a = sorted[k]; if (!a) return null; let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] <= d) lo = m + 1; else hi = m; } return lo * B.B / 1000; };
  function between(list, d, start) {
    const n = list.length, last = list[n - 1]; if (d >= last.d) return { state: 'reported', v: last.v, note: `As of ${isoText(last.iso)}`, src: last };
    if (d < list[0].d) { if (start && d < dec(start[0])) return { state: 'none', text: 'Not started' }; return { state: 'none', text: 'No figure', note: `${start ? `${start[1]} ${isoText(start[0])}. ` : ''}First figure found: ${isoText(list[0].iso)}` }; }
    let i = 0; while (list[i + 1].d <= d) i++; const a = list[i], b = list[i + 1]; if (d - a.d < .004) return { state: 'reported', v: a.v, note: `As of ${isoText(a.iso)}`, src: a };
    return { state: 'between', v: a.v + (b.v - a.v) * (d - a.d) / (b.d - a.d), note: `Interpolated between ${isoText(a.iso)} and ${isoText(b.iso)}`, src: a };
  }
  const future = d => d > today + .012, ready = D.stations.filter(p => /structural works complete/.test(p.status || '')).length;
  return { series, phys, modelKm, future, headline: H,
    km(row, d) { if (future(d)) { const v = modelKm(row.bay, d); return { state: 'plan', v, note: 'Illustrative. Not a forecast by the project.' }; } return between(series[row.key], d, row.start); },
    physical(d) { return future(d) ? { ...between(phys, 1e9), held: true } : between(phys, d); },
    count(kind, d) { // completed structures out of the published total
      const f = future(d), now = Math.abs(d - today) <= .012 || f;
      const list = kind === 'river' ? D.riverBridges.filter(b => b.status === 'complete').map(b => b.completionDate || b.asOf) : kind === 'steel' ? D.steelBridges.listed.filter(b => b.date).map(b => b.date) : D.mountainTunnels.filter(t => t.breakthroughDate).map(t => t.breakthroughDate);
      const q = H[kind === 'river' ? 'riverBridges' : kind === 'steel' ? 'steelBridges' : 'mountainTunnels'];
      if (now) return { state: 'reported', v: q.value, total: q.total, note: `As of ${isoText(q.asOf)}`, held: f, src: { src: q.source, detail: q.sourceDetail } };
      const n = list.filter(x => dec(x) <= d).length; return { state: 'counted', v: n, total: q.total, note: `Counted from dated completion reports${kind === 'river' ? '; some dates are reporting dates' : ''}` }; },
    stations(d) { return d < today - .012 ? { state: 'none', text: 'No figure', note: 'Only the latest reports are counted.' } : { state: 'reported', v: ready, total: D.stations.length, note: 'Counted from the latest report on each station. Finishing work goes on.', held: future(d) }; },
    undersea(d) { const q = H.natmTunnelKm; if (d < dec(q.asOf)) return { state: 'none', text: 'No figure', note: `First dated figure: ${isoText(q.asOf)}` }; return { state: 'reported', v: q.value, note: `As of ${isoText(q.asOf)}`, held: future(d), src: { src: q.source, detail: q.sourceDetail } }; },
  };
}
export const valueText = (r, unit) => r.v == null ? r.text : r.state === 'plan' ? `about ${num(Math.round(r.v / 5) * 5)} ${unit}` : `${r.state === 'between' ? 'about ' : ''}${num(r.v, r.state === 'between' ? 0 : 2)} ${unit}`;
// Dated events and announced targets, shown under the date while time runs
export const EVENTS = [
  ['2021-07-31', 'First full-height pier cast, near Vapi'], ['2021-11-25', 'First 40 m girder placed'], ['2023-07-02', 'Purna, Mindhola and Ambika bridges complete'], ['2023-10-05', 'First mountain tunnel broken through, near Zaroli'], ['2023-11-23', '100 km of viaduct, 250 km of piers'], ['2025-05-20', '300 km of viaduct'], ['2025-09-20', '4.9 km of the Mumbai tunnel excavated'], ['2026-07-18', 'Second tunnel boring machine starts'], ['2026-10-03', 'Sabarmati river bridge complete'], ['2026-11-20', 'Overhead line energised, Surat to Bilimora'],
];
export const TARGETS = [[2027.0, 'Announced target: signalling, Surat to Bilimora, January 2027'], [2027.33, 'Announced target: train trials, Surat to Bilimora, May 2027'], [2027.58, 'Minister, 17 Dec 2026: first service around August to September 2027'], [2027.85, 'Minister, 23 Nov 2026: Vapi to Ahmedabad complete by end 2027'], [2028.7, 'Minister, 23 Nov 2026: services to Thane by 2029'], [2029.7, 'Minister, 23 Nov 2026: full line by the end of 2029']];
