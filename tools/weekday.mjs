/** Shared by run-weekday.mjs and run-sensitivity.mjs: one simulated weekday, 6:00 to 24:00. */
import fs from 'node:fs';
import path from 'node:path';
import { root } from './sim-loader.mjs';

export const DAY_START = 6 * 60; // minutes
export const DAY_END = 24 * 60;

export const PERIODS = [
    { id: 'morning', label: 'Morning, 6–10', from: 6 * 60, to: 10 * 60 },
    { id: 'midday', label: 'Daytime, 10–16', from: 10 * 60, to: 16 * 60 },
    { id: 'evening', label: 'Evening, 16–19:15', from: 16 * 60, to: 19 * 60 + 15 },
    { id: 'late', label: 'Late evening, 19:15–24', from: 19 * 60 + 15, to: 24 * 60 },
];

/** Measured traffic, one row per 15 minutes. Source in data/README.md. */
export const PROFILE = fs.readFileSync(path.join(root, 'data', 'traffic-profile.csv'), 'utf8')
    .trim().split('\n').slice(1).map(line => {
        const [time, incoming, interfloor, outgoing, average, worst] = line.split(',');
        const [h, m] = time.split(':').map(Number);
        return { minute: h * 60 + m, incoming: +incoming, interfloor: +interfloor, outgoing: +outgoing, average: +average, worst: +worst };
    });

export const BASE = {
    floors: 20, elevators: 4, capacity: 8, stopSteps: 5, stepSeconds: 1.6,
    residents: 760, rate: 'average', dispatch: 'sticky', groups: [1], lobbyShift: 0,
};

function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
        t += 0x6d2b79f5;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}

export const minuteAt = (tick, s) => DAY_START + (tick * s.stepSeconds) / 60;
export const periodAt = minute => (PERIODS.find(p => minute < p.to) || PERIODS[PERIODS.length - 1]).id;

/** Every trip of one day. The same list is then given to every waiting rule. */
export function tripsForDay(seed, s) {
    const rand = mulberry32(seed);
    const upper = () => 2 + Math.floor(rand() * (s.floors - 1));
    const meanGroup = s.groups.reduce((a, b) => a + b, 0) / s.groups.length;
    const trips = [];
    const steps = Math.floor(((DAY_END - DAY_START) * 60) / s.stepSeconds);
    for (let tick = 1; tick <= steps; tick++) {
        const row = PROFILE[Math.min(PROFILE.length - 1, Math.floor((minuteAt(tick, s) - DAY_START) / 15))];
        const people = (s.residents * row[s.rate] * s.stepSeconds) / 100 / 300;
        if (rand() >= people / meanGroup) continue;
        // lobbyShift moves the lobby share up or down in points, to test a building unlike the measured ones
        const total = row.incoming + row.interfloor + row.outgoing;
        const incoming = Math.min(1, Math.max(0, row.incoming / total + s.lobbyShift / 100));
        const between = row.interfloor / Math.max(1e-9, row.interfloor + row.outgoing);
        const size = s.groups[Math.floor(rand() * s.groups.length)];
        let origin = 1;
        let dest;
        if (rand() < incoming) {
            dest = upper();
        } else {
            origin = upper();
            dest = 1;
            if (rand() < between) do { dest = upper(); } while (dest === origin);
        }
        for (let i = 0; i < size; i++) trips.push({ tick, origin, dest });
    }
    return trips;
}

export const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
export function ci95(a) {
    const m = mean(a);
    const sd = Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1));
    const t = a.length >= 60 ? 1.98 : a.length >= 30 ? 2.04 : 2.09; // Student's t for 100, 30 and 20 runs
    return (t * sd) / Math.sqrt(a.length);
}

/** Waiting rules to compare. `plan` changes the rule or the table by time of day. */
export const RULES = {
    stay: { label: 'Stay where they stopped', strategy: 'stay' },
    lobby: { label: 'All back to the lobby', strategy: 'lobby' },
    mid: { label: 'All to the middle floor', strategy: 'mid' },
    spread: { label: 'Evenly spread, own home floor', strategy: 'spread' },
    demand: { label: 'Follow recent calls', strategy: 'demand' },
    cover: { label: 'One at the lobby, the rest spread out', strategy: 'cover' },
    coverThenLobby: { label: 'The same, but all to the lobby from 16:00', strategy: 'cover', plan: m => ({ strategy: m >= 16 * 60 ? 'lobby' : 'cover' }) },
    coverByClock: {
        label: 'The same, but none at the lobby before 10:00 and two from 16:00', strategy: 'cover',
        plan: m => ({ strategy: 'cover', spots: m < 10 * 60 ? [2, 7, 12, 17] : m < 16 * 60 ? [1, 6, 11, 17] : [1, 1, 8, 16] }), // 20 floors, 4 elevators
    },
    optimizedAllDay: { label: 'Re-park at every change, one table all day', strategy: 'optimized', plan: () => ({ period: 'allday' }) },
    optimized: { label: 'Re-park at every change, table by time of day', strategy: 'optimized', plan: m => ({ period: periodAt(m) }) },
};

export function runDay(sim, ruleId, trips, s) {
    const rule = RULES[ruleId];
    sim.applySettings({
        floors: s.floors, elevatorCount: s.elevators, capacity: s.capacity, doorDwell: s.stopSteps, hallDispatch: s.dispatch,
    });
    const r = sim.runScenario({
        strategy: rule.strategy,
        trips,
        plan: rule.plan ? tick => rule.plan(minuteAt(tick, s)) : null,
    });
    if (r.completed < trips.length) throw new Error(`${ruleId}: ${trips.length - r.completed} riders never arrived`);
    const sec = list => mean(list) * s.stepSeconds;
    const waits = r.riders.map(p => p.wait).sort((a, b) => a - b);
    const from = keep => sec(r.riders.filter(keep).map(p => p.wait));
    return {
        rule: ruleId,
        trips: trips.length,
        wait: sec(waits),
        lobbyWait: from(p => p.origin === 1),
        upstairsWait: from(p => p.origin !== 1),
        p90: waits[Math.floor(waits.length * 0.9)] * s.stepSeconds,
        over30s: waits.filter(w => w * s.stepSeconds > 30).length / waits.length,
        travel: r.totalTravel,
        emptyTravel: r.emptyTravel,
        byPeriod: Object.fromEntries(PERIODS.map(p => [p.id, from(x => {
            const m = minuteAt(x.arriveTick, s);
            return m >= p.from && m < p.to;
        })])),
        byHour: Array.from({ length: 18 }, (_, h) => from(x => Math.floor(minuteAt(x.arriveTick, s) / 60) === h + 6)),
    };
}
