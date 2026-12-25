#!/usr/bin/env node
/**
 * Why do the optimization model's floors do worse than the simple rule in taller buildings?
 * Splits the calls by what the two elevators were doing at the moment each call came.
 *   node tools/run-why.mjs                writes benchmarks/placements/why.csv
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadSim, root } from './sim-loader.mjs';
import { TWO, mean, modelFloors, runDay, tripsForDay } from './weekday.mjs';

const DAYS = 100;
const sim = loadSim();
const rows = [];
for (const s of [{ ...TWO, floors: 10, residents: 150 }, TWO, { ...TWO, floors: 30, stepSeconds: 1.0, stopSteps: 8 }]) {
    for (const [name, spots] of [['rule', [1, 1 + Math.floor(s.floors / 2)]], ['model', modelFloors(s)]]) {
        const waits = {};
        let total = 0;
        for (let day = 1; day <= DAYS; day++) {
            const trips = tripsForDay(day, s);
            const ticks = new Set(trips.map(t => t.tick));
            let tick = 0;
            const cars = [];
            const plan = minute => {
                const t = Math.round(((minute - 6 * 60) * 60) / s.stepSeconds);
                if (t !== tick) { // the first call in a tick comes before the new riders are assigned
                    tick = t;
                    if (ticks.has(t)) cars[t] = sim.cars();
                }
                return { strategy: 'cover', spots };
            };
            const { riders } = runDay(sim, { label: name, strategy: 'cover', plan }, trips, s);
            for (const p of riders) {
                const now = cars[p.arriveTick];
                const free = now.filter(c => c.free);
                const at = now.map(c => c.floor).sort((a, b) => a - b);
                const state = free.length === 2
                    ? (at[0] === spots[0] && at[1] === spots[1] ? 'both waiting at their floors' : 'both free, one still on its way')
                    : free.length === 1 ? 'one busy' : 'both busy';
                (waits[state] ||= []).push(p.wait * s.stepSeconds);
                total++;
            }
        }
        for (const [state, w] of Object.entries(waits)) {
            rows.push({ floors: s.floors, waiting_floors: spots.join(' '), name, when_the_call_comes: state, share_of_calls: (w.length / total).toFixed(3), wait_seconds: mean(w).toFixed(2) });
        }
        const all = Object.values(waits).flat();
        rows.push({ floors: s.floors, waiting_floors: spots.join(' '), name, when_the_call_comes: 'all calls', share_of_calls: '1.000', wait_seconds: mean(all).toFixed(2) });
    }
}
const cols = Object.keys(rows[0]);
fs.mkdirSync(path.join(root, 'benchmarks', 'placements'), { recursive: true });
fs.writeFileSync(path.join(root, 'benchmarks', 'placements', 'why.csv'), [cols.join(','), ...rows.map(r => cols.map(c => (/,/.test(r[c]) ? `"${r[c]}"` : r[c])).join(','))].join('\n') + '\n');
for (const r of rows) console.log(Object.values(r).join('  '));
