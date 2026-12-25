#!/usr/bin/env node
/**
 * Does the simple rule also work in an office and in a department store?
 * The same 10-floor building with two elevators and about 1,000 trips a day, used three ways. Tries every pair of floors for each
 * (chosen on seeds 1001-1020, tested on seeds 1-100), then changes one thing at a time.
 *   node tools/run-buildings.mjs        writes benchmarks/buildings/
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadSim, root } from './sim-loader.mjs';
import { APARTMENT, OFFICE, PERIODS, STORE, ci95, fixedFloors, mean, minuteAt, runDay, scheduledFloors, tripsForDay } from './weekday.mjs';

const sim = loadSim();
const out = path.join(root, 'benchmarks', 'buildings');
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const days = (seeds, s) => seeds.map(seed => tripsForDay(seed, s));
const waits = (rule, list, s) => list.map(trips => runDay(sim, rule, trips, s));
const avg = (runs, key = 'wait') => mean(runs.map(r => r[key]));
const gap = (a, b) => { const d = a.map((r, i) => r.wait - b[i].wait); return [mean(d).toFixed(2), ci95(d).toFixed(2)]; };
const pct = (a, b, key) => (100 * (avg(a, key) / avg(b, key) - 1)).toFixed(0);
const share = (list, test) => (100 * list.flat().filter(test).length / list.flat().length).toFixed(0);
const fromLobby = t => t.origin === 1;
const between = t => t.origin !== 1 && t.dest !== 1;
const ruleFloor = s => 1 + Math.floor(s.floors / 2);

function write(file, rows) {
    const cols = Object.keys(rows[0]);
    const cell = v => (/,/.test(v) ? `"${v}"` : v);
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, file), [cols.join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\n') + '\n');
    for (const r of rows) console.log(cols.map(c => `${c} ${r[c]}`).join('  '));
}

const summary = [];
const periods = [];
const curve = [];
for (const s of [APARTMENT, OFFICE, STORE]) {
    const pairs = range(1, s.floors).flatMap(a => range(a, s.floors).map(b => [a, b]));
    const search = days(range(1001, 1020), s);
    const found = pairs.map(p => avg(waits(fixedFloors(p), search, s)));
    const best = pairs[found.indexOf(Math.min(...found))];
    const test = days(range(1, 100), s);
    const [stay, lobby, rule, top] = ['stay', 'lobby', 'rule', fixedFloors(best)].map(r => waits(r, test, s));
    const long = r => mean(r.map((d, i) => d.over30s * test[i].length)).toFixed(0);
    summary.push({
        building: s.type, floors: s.floors, trips_a_day: mean(test.map(t => t.length)).toFixed(0),
        from_lobby_pct: share(test, fromLobby), between_floors_pct: share(test, between),
        stay_wait: avg(stay).toFixed(2), lobby_wait: avg(lobby).toFixed(2), rule_floors: `1 ${ruleFloor(s)}`, rule_wait: avg(rule).toFixed(2),
        best_floors: best.join(' '), best_wait: avg(top).toFixed(2), best_minus_rule: gap(top, rule)[0], best_ci95: gap(top, rule)[1],
        rule_vs_lobby_pct: pct(rule, lobby, 'wait'), rule_travel_vs_lobby_pct: pct(rule, lobby, 'travel'), rule_travel_vs_stay_pct: pct(rule, stay, 'travel'),
        days_rule_beats_lobby: rule.filter((r, i) => r.wait < lobby[i].wait).length, days_rule_beats_stay: rule.filter((r, i) => r.wait < stay[i].wait).length,
        stay_travel: avg(stay, 'travel').toFixed(0), lobby_travel: avg(lobby, 'travel').toFixed(0), rule_travel: avg(rule, 'travel').toFixed(0),
        stay_over30s: long(stay), lobby_over30s: long(lobby), rule_over30s: long(rule),
        lobby_riders_lobby: avg(lobby, 'lobbyWait').toFixed(2), lobby_riders_rule: avg(rule, 'lobbyWait').toFixed(2),
        upstairs_riders_lobby: avg(lobby, 'upstairsWait').toFixed(2), upstairs_riders_rule: avg(rule, 'upstairsWait').toFixed(2),
    });
    for (const p of s.periods || PERIODS) {
        const some = test.map(t => t.filter(x => minuteAt(x.tick, s) >= p.from && minuteAt(x.tick, s) < p.to));
        const at = r => mean(r.map(d => d.byPeriod[p.id])).toFixed(2);
        periods.push({ building: s.type, period: p.label, trips_a_day: mean(some.map(t => t.length)).toFixed(0), from_lobby_pct: share(some, fromLobby), stay_wait: at(stay), lobby_wait: at(lobby), rule_wait: at(rule) });
    }
    for (const f of range(1, s.floors)) curve.push({ building: s.type, second_floor: f, wait_seconds: avg(waits(fixedFloors([1, f]), test, s)).toFixed(3) });
    if (s === OFFICE) {
        const morning = waits(scheduledFloors([[0, [1, 1]], [600, [1, ruleFloor(s)]]], 'both at the lobby until 10:00'), test, s);
        console.log('office, both at the lobby until 10:00 and the rule after:', avg(morning).toFixed(2), 'minus rule', gap(morning, rule).join(' +-'));
    }
}
write('summary.csv', summary);
write('periods.csv', periods);
write('second-elevator.csv', curve);

const CASES = [
    ['Apartments: 10 floors, 300 residents', APARTMENT, {}],
    ['Apartments: half as busy', APARTMENT, { residents: 150 }],
    ['Apartments: twice as busy', APARTMENT, { residents: 600 }],
    ['Office: 10 floors, 170 people', OFFICE, {}],
    ['Office: half as busy', OFFICE, { residents: 85 }],
    ['Office: twice as busy', OFFICE, { residents: 340 }],
    ['Office: 6 floors', OFFICE, { floors: 6 }],
    ['Office: 15 floors', OFFICE, { floors: 15 }],
    ['Office: 20% of trips between floors', OFFICE, { betweenFloors: 0.2 }],
    ['Office: the second surveyed building, where many take the stairs', OFFICE, { type: 'officeLow', residents: 570 }],
    ['Office: people arrive in groups of 1 to 4', OFFICE, { groups: [1, 1, 2, 4] }],
    ['Office: 4 elevators, 20 floors, 600 people', OFFICE, { elevators: 4, floors: 20, residents: 600 }],
    ['Store: 10 floors, 1,000 trips', STORE, {}],
    ['Store: half as busy', STORE, { trips: 500 }],
    ['Store: twice as busy', STORE, { trips: 2000 }],
    ['Store: 6 floors', STORE, { floors: 6 }],
    ['Store: 15 floors', STORE, { floors: 15 }],
    ['Store: everyone visits 1 floor', STORE, { floorsVisited: [1] }],
    ['Store: everyone visits 4 floors', STORE, { floorsVisited: [4] }],
    ['Store: top floor 5 times as popular', STORE, { topFloor: 5 }],
    ['Store: half of the moves between floors by escalator', STORE, { escalatorBetween: 0.5 }],
    ['Store: half of the shoppers leave by escalator', STORE, { escalatorDown: 0.5 }],
    ['Store: all shoppers leave by escalator', STORE, { escalatorDown: 1 }],
    ['Store: elevator up, escalator between floors, half also leave by it', STORE, { escalatorBetween: 1, escalatorDown: 0.5 }],
    ['Store: elevator up, escalator for everything else', STORE, { escalatorBetween: 1, escalatorDown: 1 }],
    ['Store: 4 elevators, 2,500 trips', STORE, { elevators: 4, trips: 2500 }],
];
const cases = CASES.map(([label, base, change]) => {
    const s = { ...base, ...change };
    const list = days(range(1001, 1020), s);
    const [stay, lobby, rule] = ['stay', 'lobby', 'rule'].map(r => waits(r, list, s));
    const change2 = rule.map((r, i) => 100 * (r.wait / lobby[i].wait - 1));
    return {
        case: label, trips_a_day: mean(list.map(t => t.length)).toFixed(0), from_lobby_pct: share(list, fromLobby), between_floors_pct: share(list, between),
        stay_wait: avg(stay).toFixed(2), lobby_wait: avg(lobby).toFixed(2), rule_wait: avg(rule).toFixed(2),
        rule_vs_lobby_pct: mean(change2).toFixed(0), ci95: ci95(change2).toFixed(1), rule_travel_vs_lobby_pct: pct(rule, lobby, 'travel'),
    };
});
write('cases.csv', cases);
