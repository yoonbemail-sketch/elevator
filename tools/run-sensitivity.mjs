#!/usr/bin/env node
/**
 * Does the simple rule still beat "all at the lobby" when the building or an assumption changes?
 * Starts from the two-elevator building. 20 weekdays per case.
 *   node tools/run-sensitivity.mjs        writes benchmarks/sensitivity/cases.csv
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadSim, root } from './sim-loader.mjs';
import { TWO, ci95, mean, runDay, tripsForDay } from './weekday.mjs';

const DAYS = Number(process.argv[2]) || 20;
const CASES = [
    ['Two elevators, 20 floors, 300 residents', {}],
    ['Half the residents', { residents: 150 }],
    ['1.5 times the residents', { residents: 450 }],
    ['Twice the residents', { residents: 600 }],
    ['Busiest measured building at every hour', { rate: 'worst' }],
    ['Stops take 3 s', { stopSteps: 2 }],
    ['Stops take 13 s', { stopSteps: 8 }],
    ['People arrive in groups of 1 to 4', { groups: [1, 1, 2, 4] }],
    ['Calls reassigned every step', { dispatch: 'reassign' }],
    ['3 elevators, 500 residents', { elevators: 3, residents: 500 }],
    ['4 elevators, 760 residents', { elevators: 4, residents: 760 }],
    ['6 elevators, 1,000 residents', { elevators: 6, residents: 1000 }],
    ['20 points fewer trips from the lobby', { lobbyShift: -20 }],
    ['10 points more trips from the lobby', { lobbyShift: 10 }],
    ['20 points more trips from the lobby', { lobbyShift: 20 }],
    ['30 points more trips from the lobby', { lobbyShift: 30 }],
    ['40 points more trips from the lobby', { lobbyShift: 40 }],
];
const RULES_TESTED = ['stay', 'lobby', 'rule', 'model'];

const sim = loadSim();
const rows = [];
for (const [label, change] of CASES) {
    const s = { ...TWO, ...change };
    const day = Object.fromEntries(RULES_TESTED.map(r => [r, []]));
    let trips = 0;
    let fromLobby = 0;
    for (let i = 0; i < DAYS; i++) {
        const list = tripsForDay(1001 + i, s);
        trips += list.length;
        fromLobby += list.filter(t => t.origin === 1).length;
        for (const rule of RULES_TESTED) day[rule].push(runDay(sim, rule, list, s));
    }
    const wait = rule => +mean(day[rule].map(r => r.wait)).toFixed(1);
    const diff = (rule, base, key) => day[rule].map((r, i) => (r[key] / day[base][i][key] - 1) * 100);
    const r = {
        case: label,
        lobbyShare: +(100 * fromLobby / trips).toFixed(0),
        ...Object.fromEntries(RULES_TESTED.map(rule => [rule, wait(rule)])),
        ruleWaitVsLobby: +mean(diff('rule', 'lobby', 'wait')).toFixed(0),
        ci95: +ci95(diff('rule', 'lobby', 'wait')).toFixed(1),
        ruleTravelVsLobby: +mean(diff('rule', 'lobby', 'travel')).toFixed(0),
        ruleWaitVsStay: +mean(diff('rule', 'stay', 'wait')).toFixed(0),
        ruleTravelVsStay: +mean(diff('rule', 'stay', 'travel')).toFixed(0),
    };
    rows.push(r);
    console.log(`${label.padEnd(42)} lobby share ${r.lobbyShare}%  stay ${r.stay}  lobby ${r.lobby}  rule ${r.rule}  model ${r.model}  rule vs lobby ${r.ruleWaitVsLobby}% ±${r.ci95}, travel ${r.ruleTravelVsLobby}%`);
}
const out = path.join(root, 'benchmarks', 'sensitivity');
fs.mkdirSync(out, { recursive: true });
const cols = Object.keys(rows[0]);
fs.writeFileSync(path.join(out, 'cases.csv'), [cols.join(','), ...rows.map(r => cols.map(c => (typeof r[c] === 'string' ? `"${r[c]}"` : r[c])).join(','))].join('\n') + '\n');
