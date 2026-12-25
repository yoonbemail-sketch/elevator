#!/usr/bin/env node
/**
 * Why does the simple rule work, and why does the optimization model do no better?
 *
 * 1. Splits the simulated calls by what the two elevators were doing when each call came.
 *    Writes benchmarks/placements/why.csv
 * 2. Repeats the choice of the second floor by hand: the average distance to the next call when both
 *    elevators are in place, and when only the upstairs one is free, weighed by how often each happens.
 *    Writes benchmarks/placements/by-hand.csv
 *
 *   node tools/run-why.mjs       (needs benchmarks/placements/two-elevators.csv for the comparison)
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadSim, root } from './sim-loader.mjs';
import { TWO, mean, modelFloors, runDay, tripsForDay } from './weekday.mjs';

const DAYS = 100;
const BUILDINGS = [
    { ...TWO, floors: 10, residents: 150 },
    { ...TWO, floors: 12, residents: 200 },
    { ...TWO, floors: 15, residents: 250 },
    TWO,
    { ...TWO, floors: 30, stepSeconds: 1.0, stopSteps: 8 },
];
const STATES = {
    both: 'both waiting at their floors',
    moving: 'both free, one still on its way',
    lobby: 'only the lobby elevator is free',
    upstairs: 'only the upstairs elevator is free',
    aloneMoving: 'one is free and on its way',
    busy: 'both busy',
};
const out = path.join(root, 'benchmarks', 'placements');
const sim = loadSim();

function stateOf(cars, spots) {
    const free = cars.filter(c => c.free).map(c => c.floor).sort((a, b) => a - b);
    if (free.length === 0) return 'busy';
    if (free.length === 2) return free[0] === spots[0] && free[1] === spots[1] ? 'both' : 'moving';
    if (free[0] === spots[0]) return 'lobby';
    return free[0] === spots[1] ? 'upstairs' : 'aloneMoving';
}

/** Every call of 100 weekdays, with the state of the elevators when it came. */
function callsByState(s, name, spots) {
    const calls = [];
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
            calls.push({
                state: stateOf(now, spots),
                fromLobby: p.origin === 1,
                wait: p.wait * s.stepSeconds,
                distance: free.length ? Math.min(...free.map(c => Math.abs(c.floor - p.origin))) : null,
            });
        }
    }
    return calls;
}

/** Average floors from the nearest elevator to the next call. */
function distance(spots, floors, lobbyShare) {
    const near = f => Math.min(...spots.map(s => Math.abs(f - s)));
    const upper = Array.from({ length: floors - 1 }, (_, i) => i + 2);
    return lobbyShare * near(1) + (1 - lobbyShare) * mean(upper.map(near));
}

const rows = [];
const hand = [];
const tested = Object.fromEntries(fs.readFileSync(path.join(out, 'two-elevators.csv'), 'utf8').trim().split('\n').slice(1)
    .map(line => [line.split(',')[0], line.match(/\b1 \d+\b/g)]));
for (const s of BUILDINGS) {
    const ruleFloor = 1 + Math.floor(s.floors / 2);
    const share = {};
    let lobbyShare = 0;
    for (const [name, spots] of [['rule', [1, ruleFloor]], ['model', modelFloors(s)]]) {
        const calls = callsByState(s, name, spots);
        if (name === 'rule') lobbyShare = calls.filter(c => c.fromLobby).length / calls.length;
        for (const [id, label] of [...Object.entries(STATES), ['all', 'all calls']]) {
            const some = id === 'all' ? calls : calls.filter(c => c.state === id);
            if (name === 'rule') share[id] = some.length / calls.length;
            rows.push({
                floors: s.floors,
                waiting_floors: spots.join(' '),
                name,
                when_the_call_comes: label,
                share_of_calls: (some.length / calls.length).toFixed(3),
                floors_to_nearest_free: id === 'busy' || id === 'all' ? '' : mean(some.map(c => c.distance)).toFixed(2),
                wait_seconds: mean(some.map(c => c.wait)).toFixed(2),
            });
        }
    }
    const inPlace = x => distance([1, x], s.floors, lobbyShare);
    const alone = x => distance([x], s.floors, lobbyShare);
    const cost = x => share.both * inPlace(x) + share.upstairs * alone(x);
    const choices = Array.from({ length: s.floors - 1 }, (_, i) => i + 2);
    const lowest = f => choices.reduce((a, b) => (f(b) < f(a) ? b : a));
    const best = lowest(cost);
    const nextCallOnly = lowest(inPlace);
    hand.push({
        floors: s.floors,
        lobby_share: lobbyShare.toFixed(3),
        both_in_place: share.both.toFixed(3),
        upstairs_alone: share.upstairs.toFixed(3),
        rule_floor: ruleFloor,
        by_hand_floor: best,
        rule_minus_by_hand: (cost(ruleFloor) - cost(best)).toFixed(3),
        next_call_only_floor: nextCallOnly,
        best_simulated_floor: tested[s.floors][1].split(' ')[1],
        in_place_rule: inPlace(ruleFloor).toFixed(2),
        in_place_next_call_only: inPlace(nextCallOnly).toFixed(2),
        alone_rule: alone(ruleFloor).toFixed(2),
        alone_next_call_only: alone(nextCallOnly).toFixed(2),
    });
}

function write(file, list) {
    const cols = Object.keys(list[0]);
    const cell = v => (/,/.test(v) ? `"${v}"` : v);
    fs.writeFileSync(path.join(out, file), [cols.join(','), ...list.map(r => cols.map(c => cell(r[c])).join(','))].join('\n') + '\n');
    for (const r of list) console.log(cols.map(c => r[c]).join('  '));
}
write('why.csv', rows);
write('by-hand.csv', hand);
