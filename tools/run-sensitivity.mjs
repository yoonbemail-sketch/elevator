#!/usr/bin/env node
/**
 * Does "one at the lobby, the rest spread out" still beat "all back to the lobby"
 * when the building or an assumption changes? 20 weekdays per case.
 *   node tools/run-sensitivity.mjs        writes benchmarks/sensitivity/
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadSim, root } from './sim-loader.mjs';
import { BASE, ci95, mean, runDay, tripsForDay } from './weekday.mjs';

const DAYS = Number(process.argv[2]) || 20;
const CASES = [
    ['Base case', {}],
    ['2 elevators, 300 residents', { elevators: 2, residents: 300 }],
    ['3 elevators, 500 residents', { elevators: 3, residents: 500 }],
    ['6 elevators, 1,000 residents', { elevators: 6, residents: 1000 }],
    ['12 floors, 2 elevators, 200 residents, 2.7 s a floor', { floors: 12, elevators: 2, residents: 200, stepSeconds: 2.7, stopSteps: 3 }],
    ['30 floors, 4 elevators, 1.0 s a floor', { floors: 30, stepSeconds: 1.0, stopSteps: 8 }],
    ['40 floors, 6 elevators, 1,200 residents, 1.0 s a floor', { floors: 40, elevators: 6, residents: 1200, stepSeconds: 1.0, stopSteps: 8 }],
    ['Busiest measured building at every hour', { rate: 'worst' }],
    ['Twice the residents', { residents: 1520 }],
    ['Three times the residents', { residents: 2280 }],
    ['Stops take 3 s', { stopSteps: 2 }],
    ['Stops take 13 s', { stopSteps: 8 }],
    ['People arrive in groups of 1 to 4', { groups: [1, 1, 2, 4] }],
    ['Calls reassigned every step', { dispatch: 'reassign' }],
    ['10 points more trips from the lobby', { lobbyShift: 10 }],
    ['20 points more trips from the lobby', { lobbyShift: 20 }],
    ['30 points more trips from the lobby', { lobbyShift: 30 }],
    ['40 points more trips from the lobby', { lobbyShift: 40 }],
    ['20 points fewer trips from the lobby', { lobbyShift: -20 }],
];

const sim = loadSim();
const rows = [];
for (const [label, change] of CASES) {
    const s = { ...BASE, ...change };
    const day = { stay: [], lobby: [], cover: [], optimized: [] };
    let trips = 0;
    let fromLobby = 0;
    for (let i = 0; i < DAYS; i++) {
        const list = tripsForDay(1001 + i, s);
        trips += list.length;
        fromLobby += list.filter(t => t.origin === 1).length;
        for (const rule of Object.keys(day)) day[rule].push(runDay(sim, rule, list, s));
    }
    const wait = rule => mean(day[rule].map(r => r.wait));
    const diff = (rule, base, key) => day[rule].map((r, i) => (r[key] / day[base][i][key] - 1) * 100);
    rows.push({
        case: label,
        lobbyShare: +(100 * fromLobby / trips).toFixed(0),
        stay: +wait('stay').toFixed(1),
        lobby: +wait('lobby').toFixed(1),
        cover: +wait('cover').toFixed(1),
        optimized: +wait('optimized').toFixed(1),
        coverWaitVsLobby: +mean(diff('cover', 'lobby', 'wait')).toFixed(0),
        ci95: +ci95(diff('cover', 'lobby', 'wait')).toFixed(1),
        coverTravelVsLobby: +mean(diff('cover', 'lobby', 'travel')).toFixed(0),
        coverWaitVsStay: +mean(diff('cover', 'stay', 'wait')).toFixed(0),
        coverTravelVsStay: +mean(diff('cover', 'stay', 'travel')).toFixed(0),
    });
    const r = rows[rows.length - 1];
    console.log(`${label.padEnd(56)} lobby share ${r.lobbyShare}%  stay ${r.stay}  lobby ${r.lobby}  cover ${r.cover}  optimized ${r.optimized}  cover vs lobby ${r.coverWaitVsLobby}% ±${r.ci95}, travel ${r.coverTravelVsLobby}%`);
}
const out = path.join(root, 'benchmarks', 'sensitivity');
fs.mkdirSync(out, { recursive: true });
const cols = Object.keys(rows[0]);
fs.writeFileSync(path.join(out, 'cases.csv'), [cols.join(','), ...rows.map(r => cols.map(c => (typeof r[c] === 'string' ? `"${r[c]}"` : r[c])).join(','))].join('\n') + '\n');
