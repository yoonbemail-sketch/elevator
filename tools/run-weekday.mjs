#!/usr/bin/env node
/**
 * 100 simulated weekdays with measured traffic, the same trips for every rule, in two buildings.
 *   node tools/run-weekday.mjs            writes benchmarks/two-elevators/ and benchmarks/four-elevators/
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadSim, root } from './sim-loader.mjs';
import { FOUR, PERIODS, RULES, TWO, ci95, mean, modelFloors, runDay, scheduledFloors, tripsForDay } from './weekday.mjs';

const N = Number(process.argv[2]) || 100;
const FIRST_SEED = 1;
const sim = loadSim();
const round = (x, d = 2) => +x.toFixed(d);
const pct = c => `${c.percent > 0 ? '+' : ''}${c.percent.toFixed(0)}%`;

/** A check, not a recommendation: the best floors found for each period, searched on other days (seeds 1001-1020). */
const BY_CLOCK = {
    'two-elevators': [[0, [6, 15]], [10 * 60, [1, 11]]],
    'four-elevators': [[0, [4, 9, 14, 18]], [10 * 60, [1, 6, 11, 16]], [16 * 60, [1, 1, 8, 15]], [19 * 60 + 15, [1, 1, 9, 17]]],
};

for (const [name, s] of [['two-elevators', TWO], ['four-elevators', FOUR]]) {
    const rules = { ...RULES, byClock: scheduledFloors(BY_CLOCK[name], 'Floors changed by the clock') };
    const rows = [];
    let trips = 0;
    let fromLobby = 0;
    for (let i = 0; i < N; i++) {
        const list = tripsForDay(FIRST_SEED + i, s);
        trips += list.length;
        fromLobby += list.filter(t => t.origin === 1).length;
        for (const [id, rule] of Object.entries(rules)) rows.push({ seed: FIRST_SEED + i, id, ...runDay(sim, rule, list, s) });
    }
    const by = id => rows.filter(r => r.id === id);
    const of = (id, key) => by(id).map(r => r[key]);
    const change = (id, base, key) => {
        const b = of(base, key);
        const d = of(id, key).map((x, i) => (x / b[i] - 1) * 100);
        return { percent: round(mean(d), 1), ci95: round(ci95(d), 1) };
    };
    const seconds = (id, base) => {
        const b = of(base, 'wait');
        const d = of(id, 'wait').map((x, i) => x - b[i]);
        return { seconds: round(mean(d)), ci95: round(ci95(d)) };
    };
    const summary = {
        settings: s,
        days: N,
        seeds: [FIRST_SEED, FIRST_SEED + N - 1],
        tripsPerDay: round(trips / N, 0),
        lobbyShare: round(fromLobby / trips, 3),
        modelFloors: modelFloors(s),
        rules: Object.fromEntries(Object.entries(rules).map(([id, rule]) => [id, {
            label: rule.label,
            waitSeconds: round(mean(of(id, 'wait'))),
            waitVsLobby: change(id, 'lobby', 'wait'),
            waitVsStay: change(id, 'stay', 'wait'),
            waitVsRule: seconds(id, 'rule'),
            lobbyRiderWait: round(mean(of(id, 'lobbyWait'))),
            upstairsRiderWait: round(mean(of(id, 'upstairsWait'))),
            over30sPerDay: round(mean(by(id).map(r => r.over30s * r.trips)), 0),
            floorsTravelled: round(mean(of(id, 'travel')), 0),
            travelVsLobby: change(id, 'lobby', 'travel'),
            travelVsStay: change(id, 'stay', 'travel'),
            waitByPeriod: Object.fromEntries(PERIODS.map(p => [p.id, round(mean(by(id).map(r => r.byPeriod[p.id])))])),
            daysBetterThanLobby: Object.fromEntries([['day', r => r.wait], ...PERIODS.map(p => [p.id, r => r.byPeriod[p.id]])]
                .map(([k, f]) => [k, by(id).filter((r, i) => f(r) < f(by('lobby')[i])).length])),
            daysBetterThanStay: Object.fromEntries([['day', r => r.wait], ...PERIODS.map(p => [p.id, r => r.byPeriod[p.id]])]
                .map(([k, f]) => [k, by(id).filter((r, i) => f(r) < f(by('stay')[i])).length])),
        }])),
    };
    const out = path.join(root, 'benchmarks', name);
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
    const cols = ['seed', 'id', 'trips', 'wait', 'lobbyWait', 'upstairsWait', 'over30s', 'travel', 'emptyTravel'];
    const cell = v => (typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(4) : v);
    fs.writeFileSync(path.join(out, 'runs.csv'), [cols.join(',').replace('id', 'rule'), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\n') + '\n');

    console.log(`\n${name}: ${N} weekdays, ${summary.tripsPerDay} trips a day, ${(summary.lobbyShare * 100).toFixed(0)}% from the lobby, model floors ${summary.modelFloors}`);
    for (const [id, r] of Object.entries(summary.rules)) {
        console.log(
            `${id.padEnd(11)} wait ${r.waitSeconds.toFixed(2)} (${pct(r.waitVsLobby)} ±${r.waitVsLobby.ci95} vs lobby, ${pct(r.waitVsStay)} vs stay, ${r.waitVsRule.seconds} ±${r.waitVsRule.ci95} s vs rule)`.padEnd(88) +
            `lobby ${r.lobbyRiderWait} up ${r.upstairsRiderWait} >30s ${r.over30sPerDay} floors ${r.floorsTravelled} (${pct(r.travelVsLobby)} / ${pct(r.travelVsStay)}) ` +
            `| ${PERIODS.map(p => r.waitByPeriod[p.id].toFixed(1)).join(' ')} | days better than lobby ${Object.values(r.daysBetterThanLobby)} stay ${Object.values(r.daysBetterThanStay)}`
        );
    }
}
