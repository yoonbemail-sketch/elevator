#!/usr/bin/env node
/**
 * How close does the simple rule come to the best waiting floors?
 * Tries every pair of floors in five two-elevator buildings, and every set of four floors in the
 * four-elevator building. Floors are chosen on seeds 1001-1020 and tested on seeds 1-100.
 *   node tools/run-placements.mjs            writes benchmarks/placements/ (about 10 minutes on 4 cores)
 *   node tools/run-placements.mjs --quick    skips the four-elevator search
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { loadSim, root } from './sim-loader.mjs';
import { FOUR, TWO, ci95, fixedFloors, mean, modelFloors, runDay, tripsForDay } from './weekday.mjs';

const BUILDINGS = [
    { ...TWO, floors: 10, residents: 150 },
    { ...TWO, floors: 12, residents: 200 },
    { ...TWO, floors: 15, residents: 250 },
    TWO,
    { ...TWO, floors: 30, stepSeconds: 1.0, stopSteps: 8 }, // faster elevators, as the source paper's speed rule suggests
];
const ruleFloors = s => Array.from({ length: s.elevators }, (_, i) => 1 + Math.floor((i * s.floors) / s.elevators));

if (!isMainThread) {
    const sim = loadSim();
    parentPort.on('message', ({ jobs, seeds, s }) => {
        const days = [];
        for (let seed = seeds[0]; seed <= seeds[1]; seed++) days.push(tripsForDay(seed, s));
        parentPort.postMessage(jobs.map(([i, rule]) => [i, days.map(d => {
            const r = runDay(sim, Array.isArray(rule) ? fixedFloors(rule) : rule, d, s);
            return { wait: r.wait, travel: r.travel };
        })]));
    });
} else {
    const workers = Array.from({ length: Math.min(8, os.cpus().length) }, () => new Worker(new URL(import.meta.url), { workerData }));
    const run = async (rules, seeds, s) => {
        const out = [];
        await Promise.all(workers.map((w, k) => new Promise(done => {
            w.once('message', part => { for (const [i, r] of part) out[i] = r; done(); });
            w.postMessage({ jobs: rules.map((r, i) => [i, r]).filter(([i]) => i % workers.length === k), seeds, s });
        })));
        return out;
    };
    const avg = (r, key = 'wait') => mean(r.map(d => d[key]));
    const gap = (a, b) => { const d = a.map((x, i) => x.wait - b[i].wait); return [mean(d), ci95(d)]; };
    const SEARCH = [1001, 1020];
    const TEST = [1, 100];
    const outDir = path.join(root, 'benchmarks', 'placements');
    fs.mkdirSync(outDir, { recursive: true });

    const rows = [];
    for (const s of BUILDINGS) {
        const pairs = [];
        for (let a = 1; a <= s.floors; a++) for (let b = a; b <= s.floors; b++) pairs.push([a, b]);
        const found = await run(pairs, SEARCH, s);
        const best = pairs[found.reduce((k, r, i) => (avg(r) < avg(found[k]) ? i : k), 0)];
        const rule = ruleFloors(s);
        const model = modelFloors(s);
        const [r, b, m, lobby, stay] = await run([rule, best, model, 'lobby', 'stay'], TEST, s);
        const [dBest, ciBest] = gap(b, r);
        const [dModel, ciModel] = gap(m, r);
        rows.push({
            floors: s.floors, residents: s.residents, pairs_tried: pairs.length,
            rule_floors: rule.join(' '), rule_wait: avg(r).toFixed(2),
            best_floors: best.join(' '), best_wait: avg(b).toFixed(2), best_minus_rule: dBest.toFixed(2), best_ci95: ciBest.toFixed(2),
            model_floors: model.join(' '), model_wait: avg(m).toFixed(2), model_minus_rule: dModel.toFixed(2), model_ci95: ciModel.toFixed(2),
            lobby_wait: avg(lobby).toFixed(2), stay_wait: avg(stay).toFixed(2),
            rule_travel: avg(r, 'travel').toFixed(0), lobby_travel: avg(lobby, 'travel').toFixed(0), stay_travel: avg(stay, 'travel').toFixed(0),
        });
        console.log(Object.entries(rows[rows.length - 1]).map(([k, v]) => `${k} ${v}`).join('  '));
        if (s === TWO) {
            fs.writeFileSync(path.join(outDir, 'pairs-20-floors.csv'), ['lower_floor,upper_floor,wait_seconds', ...pairs.map((p, i) => `${p},${avg(found[i]).toFixed(3)}`)].join('\n') + '\n');
            const second = Array.from({ length: s.floors }, (_, i) => [1, i + 1]);
            const curve = await run(second, TEST, s);
            fs.writeFileSync(path.join(outDir, 'second-elevator.csv'), ['second_floor,wait_seconds', ...second.map((p, i) => `${p[1]},${avg(curve[i]).toFixed(3)}`)].join('\n') + '\n');
            console.log('one at the lobby, the other at floor', second.map((p, i) => `${p[1]}:${avg(curve[i]).toFixed(2)}`).join(' '));
        }
    }
    const cols = Object.keys(rows[0]);
    fs.writeFileSync(path.join(outDir, 'two-elevators.csv'), [cols.join(','), ...rows.map(r => cols.map(c => r[c]).join(','))].join('\n') + '\n');

    if (!process.argv.includes('--quick')) {
        const s = FOUR;
        const sets = [];
        for (let a = 1; a <= s.floors; a++) for (let b = a; b <= s.floors; b++) for (let c = b; c <= s.floors; c++) for (let d = c; d <= s.floors; d++) sets.push([a, b, c, d]);
        const screen = await run(sets, [1001, 1003], s); // every set on 3 days, the best 300 on all 20
        const top = sets.map((x, i) => [avg(screen[i]), x]).sort((x, y) => x[0] - y[0]).slice(0, 300).map(x => x[1]);
        const found = await run(top, SEARCH, s);
        const best = top[found.reduce((k, r, i) => (avg(r) < avg(found[k]) ? i : k), 0)];
        const [r, b, m] = await run([ruleFloors(s), best, modelFloors(s)], TEST, s);
        const result = {
            sets_tried: sets.length, rule_floors: ruleFloors(s), rule_wait: +avg(r).toFixed(2),
            best_floors: best, best_wait: +avg(b).toFixed(2), best_minus_rule: gap(b, r).map(x => +x.toFixed(2)),
            model_floors: modelFloors(s), model_wait: +avg(m).toFixed(2), model_minus_rule: gap(m, r).map(x => +x.toFixed(2)),
        };
        fs.writeFileSync(path.join(outDir, 'four-elevators.json'), JSON.stringify(result, null, 2) + '\n');
        console.log('four elevators', JSON.stringify(result));
    }
    for (const w of workers) w.terminate();
}
