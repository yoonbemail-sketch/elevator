#!/usr/bin/env node
/**
 * The main result: 100 simulated weekdays with measured traffic, the same trips for every rule.
 *   node tools/run-weekday.mjs            writes benchmarks/weekday-n100/
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadSim, root } from './sim-loader.mjs';
import { BASE, PERIODS, RULES, ci95, mean, runDay, tripsForDay } from './weekday.mjs';

const N = Number(process.argv[2]) || 100;
const FIRST_SEED = 1;
const sim = loadSim();
const rows = [];
for (let i = 0; i < N; i++) {
    const trips = tripsForDay(FIRST_SEED + i, BASE);
    for (const rule of Object.keys(RULES)) rows.push({ seed: FIRST_SEED + i, ...runDay(sim, rule, trips, BASE) });
}

const of = (rule, key) => rows.filter(r => r.rule === rule).map(r => r[key]);
const change = (rule, base, key) => {
    const a = of(rule, key);
    const b = of(base, key);
    const d = a.map((x, i) => (x / b[i] - 1) * 100);
    return { percent: +mean(d).toFixed(1), ci95: +ci95(d).toFixed(1) };
};
const round = (x, d = 2) => +x.toFixed(d);

const summary = {
    settings: BASE,
    days: N,
    seeds: [FIRST_SEED, FIRST_SEED + N - 1],
    tripsPerDay: round(mean(of('lobby', 'trips')), 0),
    rules: Object.fromEntries(Object.entries(RULES).map(([id, rule]) => [id, {
        label: rule.label,
        waitSeconds: round(mean(of(id, 'wait'))),
        waitVsLobby: change(id, 'lobby', 'wait'),
        waitVsStay: change(id, 'stay', 'wait'),
        lobbyRiderWait: round(mean(of(id, 'lobbyWait'))),
        upstairsRiderWait: round(mean(of(id, 'upstairsWait'))),
        p90Seconds: round(mean(of(id, 'p90')), 1),
        shareOver30s: round(mean(of(id, 'over30s')), 4),
        floorsTravelled: round(mean(of(id, 'travel')), 0),
        travelVsLobby: change(id, 'lobby', 'travel'),
        travelVsStay: change(id, 'stay', 'travel'),
        emptyFloors: round(mean(of(id, 'emptyTravel')), 0),
        daysBetterThanLobby: of(id, 'wait').filter((w, i) => w < of('lobby', 'wait')[i]).length,
        waitByPeriod: Object.fromEntries(PERIODS.map(p => [p.id, round(mean(rows.filter(r => r.rule === id).map(r => r.byPeriod[p.id])))])),
        waitByHour: Array.from({ length: 18 }, (_, h) => round(mean(rows.filter(r => r.rule === id).map(r => r.byHour[h])))),
    }])),
};

const out = path.join(root, 'benchmarks', `weekday-n${N}`);
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
const cols = ['seed', 'rule', 'trips', 'wait', 'lobbyWait', 'upstairsWait', 'p90', 'over30s', 'travel', 'emptyTravel'];
fs.writeFileSync(path.join(out, 'runs.csv'), [cols.join(','), ...rows.map(r => cols.map(c => (typeof r[c] === 'number' && !Number.isInteger(r[c]) ? r[c].toFixed(4) : r[c])).join(','))].join('\n') + '\n');

const pct = c => `${c.percent > 0 ? '+' : ''}${c.percent.toFixed(0)}%`;
console.log(`${N} weekdays, ${summary.tripsPerDay} trips a day`);
for (const [id, r] of Object.entries(summary.rules)) {
    console.log(
        `${id.padEnd(16)} wait ${r.waitSeconds.toFixed(1)}s (${pct(r.waitVsLobby)} ±${r.waitVsLobby.ci95} vs lobby, ${pct(r.waitVsStay)} vs stay)`.padEnd(74) +
        `lobby ${r.lobbyRiderWait.toFixed(1)} upstairs ${r.upstairsRiderWait.toFixed(1)}  p90 ${r.p90Seconds.toFixed(0)}  >30s ${(r.shareOver30s * 100).toFixed(1)}%  ` +
        `floors ${r.floorsTravelled} (${pct(r.travelVsLobby)} vs lobby, ${pct(r.travelVsStay)} vs stay)  ` +
        `better on ${r.daysBetterThanLobby}  | ${PERIODS.map(p => r.waitByPeriod[p.id].toFixed(1)).join(' / ')}`
    );
}
