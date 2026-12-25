/** Shared by the study scripts: the passengers of one simulated day, 6:00 to 24:00, and how each waiting rule serves them. */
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

/** Office traffic by 15 minutes, read off the charts of a survey of two buildings. Source in data/README.md. */
const quarter = minute => Math.floor((minute - DAY_START) / 15);
const office = { office: [], officeLow: [] };
for (let q = 0; q < PROFILE.length; q++) for (const list of Object.values(office)) list.push({ minute: DAY_START + 15 * q, incoming: 0, interfloor: 0, outgoing: 1, average: 0, worst: 0 });
for (const line of fs.readFileSync(path.join(root, 'data', 'office-traffic.csv'), 'utf8').trim().split('\n').slice(1)) {
    const [time, incoming, interfloor, outgoing, average, lowIn, lowOut, lowRate] = line.split(',');
    const [h, m] = time.split(':').map(Number);
    const q = quarter(h * 60 + m);
    Object.assign(office.office[q], { incoming: +incoming, interfloor: +interfloor, outgoing: +outgoing, average: +average, worst: +average });
    if (+lowRate) Object.assign(office.officeLow[q], { incoming: +lowIn, interfloor: 0, outgoing: +lowOut, average: +lowRate, worst: +lowRate });
}
const PROFILES = { apartment: PROFILE, ...office };

export const OFFICE_PERIODS = [
    { id: 'morning', label: 'Morning, 7–10', from: 6 * 60, to: 10 * 60 },
    { id: 'midmorning', label: 'Late morning, 10–12', from: 10 * 60, to: 12 * 60 },
    { id: 'lunch', label: 'Lunch, 12–14', from: 12 * 60, to: 14 * 60 },
    { id: 'afternoon', label: 'Afternoon, 14–17', from: 14 * 60, to: 17 * 60 },
    { id: 'evening', label: 'Evening, 17–19', from: 17 * 60, to: 19 * 60 },
    { id: 'late', label: 'Late evening, 19–22', from: 19 * 60, to: 24 * 60 },
];
export const STORE_PERIODS = [
    { id: 'opening', label: 'Opening, 10–12', from: 6 * 60, to: 12 * 60 },
    { id: 'afternoon', label: 'Afternoon, 12–18', from: 12 * 60, to: 18 * 60 },
    { id: 'closing', label: 'Closing, 18–21', from: 18 * 60, to: 24 * 60 },
];

/** The buildings in the report. */
const COMMON = { floors: 20, capacity: 8, stopSteps: 5, stepSeconds: 1.6, rate: 'average', dispatch: 'sticky', groups: [1], lobbyShift: 0 };
export const TWO = { ...COMMON, elevators: 2, residents: 300 };
export const FOUR = { ...COMMON, elevators: 4, residents: 760 };

/** The same 10-floor building with two elevators and about 1,000 trips a day, used three ways. */
const TEN = { ...COMMON, floors: 10, elevators: 2 };
export const APARTMENT = { ...TEN, type: 'apartment', residents: 300 };
export const OFFICE = { ...TEN, type: 'office', residents: 170, periods: OFFICE_PERIODS }; // residents: people who work there
/**
 * No published count of elevator trips in a store was found, so these numbers are assumptions.
 * Shoppers come in between 10:00 and 20:00, most of them around 15:00, and stay about an hour.
 * Each one takes the elevator from the ground floor, visits 1, 2 or 3 floors, and leaves by the ground floor.
 */
export const STORE = {
    ...TEN, type: 'store', trips: 1000, periods: STORE_PERIODS,
    floorsVisited: [1, 2, 3], // equally likely
    escalatorDown: 0, // share of shoppers who leave by the escalator
    escalatorBetween: 0, // share of moves between two upper floors made by the escalator
    topFloor: 1, // how popular the top floor is, against 1 for the others
};

export const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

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

/** One day in a store: every shopper comes in, visits a few floors and leaves. */
function storeTrips(seed, s) {
    const rand = mulberry32(seed);
    const floors = Array.from({ length: s.floors - 1 }, (_, i) => i + 2);
    const pick = not => {
        const weight = f => (f === not ? 0 : f === s.floors ? s.topFloor : 1);
        let x = rand() * floors.reduce((a, f) => a + weight(f), 0);
        return floors.find(f => (x -= weight(f)) < 0) ?? s.floors;
    };
    const meanVisits = mean(s.floorsVisited);
    const tripsEach = 1 + (meanVisits - 1) * (1 - s.escalatorBetween) + (1 - s.escalatorDown);
    const visitors = Math.round((s.trips / tripsEach) * (1 + 0.06 * (rand() + rand() - 1))); // busier and quieter days
    const trips = [];
    const at = minute => Math.max(1, Math.round(((minute - DAY_START) * 60) / s.stepSeconds));
    for (let i = 0; i < visitors; i++) {
        // triangle from 10:00 to 20:00 with its top at 15:00, on a flat base
        const u = rand();
        let minute = 600 + 600 * (rand() < 0.3 ? u : u < 0.5 ? Math.sqrt(u / 2) : 1 - Math.sqrt((1 - u) / 2));
        const visits = s.floorsVisited[Math.floor(rand() * s.floorsVisited.length)];
        let floor = 1;
        for (let k = 0; k < visits; k++) {
            const next = pick(floor);
            if (floor === 1 || rand() >= s.escalatorBetween) trips.push({ tick: at(minute), origin: floor, dest: next });
            floor = next;
            minute = Math.min(1255, minute + (2 * 63 * rand()) / visits); // everyone is out by 21:00
        }
        if (rand() >= s.escalatorDown) trips.push({ tick: at(minute), origin: floor, dest: 1 });
    }
    return trips.sort((a, b) => a.tick - b.tick);
}

/** Every trip of one day. The same list is then given to every waiting rule. */
export function tripsForDay(seed, s) {
    if (s.type === 'store') return storeTrips(seed, s);
    const profile = PROFILES[s.type || 'apartment'];
    const rand = mulberry32(seed);
    const upper = () => 2 + Math.floor(rand() * (s.floors - 1));
    const meanGroup = s.groups.reduce((a, b) => a + b, 0) / s.groups.length;
    const trips = [];
    const steps = Math.floor(((DAY_END - DAY_START) * 60) / s.stepSeconds);
    for (let tick = 1; tick <= steps; tick++) {
        const row = profile[Math.min(profile.length - 1, quarter(minuteAt(tick, s)))];
        const people = (s.residents * row[s.rate] * s.stepSeconds) / 100 / 300;
        if (rand() >= people / meanGroup) continue;
        // lobbyShift moves the lobby share up or down in points, to test a building unlike the measured ones
        const total = row.incoming + row.interfloor + row.outgoing;
        let incoming = Math.min(1, Math.max(0, row.incoming / total + s.lobbyShift / 100));
        let between = row.interfloor / Math.max(1e-9, row.interfloor + row.outgoing);
        if (s.betweenFloors != null) { // set the share of trips between upper floors instead of the measured one
            incoming = (1 - s.betweenFloors) * row.incoming / Math.max(1e-9, row.incoming + row.outgoing);
            between = s.betweenFloors / (1 - incoming);
        }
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

export function ci95(a) {
    const m = mean(a);
    const sd = Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1));
    const t = a.length >= 60 ? 1.98 : a.length >= 30 ? 2.04 : 2.09; // Student's t for 100, 30 and 20 runs
    return (t * sd) / Math.sqrt(a.length);
}

const model = JSON.parse(fs.readFileSync(path.join(root, 'data', 'optimized-parking.json'), 'utf8')).solutions.allday;
/** The optimization model's floors for this building, from tools/optimize_parking.py. */
export const modelFloors = s => model[s.floors][s.elevators].floors;

/** Waiting rules to compare. `plan` changes the rule or its floors by time of day. */
export const RULES = {
    stay: { label: 'Stay where they stopped', strategy: 'stay' },
    lobby: { label: 'All at the lobby', strategy: 'lobby' },
    rule: { label: 'One at the lobby, the rest evenly spaced', strategy: 'cover' },
    model: { label: 'Same, at the floors of the optimization model', strategy: 'cover', plan: (m, s) => ({ strategy: 'cover', spots: modelFloors(s) }) },
    keepMoving: { label: 'New floors every time one becomes busy or free', strategy: 'optimized', plan: m => ({ period: periodAt(m) }) },
};

/** A rule that keeps cars at these floors all day, or that changes them: [[from minute, floors], ...] */
export const fixedFloors = (spots, label = spots.join(', ')) => ({ label, strategy: 'cover', plan: () => ({ strategy: 'cover', spots }) });
export const scheduledFloors = (schedule, label) => ({
    label,
    strategy: 'cover',
    plan: m => ({ strategy: 'cover', spots: schedule.filter(([from]) => m >= from).pop()[1] }),
});

export function runDay(sim, ruleId, trips, s) {
    const rule = typeof ruleId === 'string' ? RULES[ruleId] : ruleId;
    sim.applySettings({
        floors: s.floors, elevatorCount: s.elevators, capacity: s.capacity, doorDwell: s.stopSteps, hallDispatch: s.dispatch,
    });
    const r = sim.runScenario({
        strategy: rule.strategy,
        trips,
        plan: rule.plan ? tick => rule.plan(minuteAt(tick, s), s) : null,
    });
    if (r.completed < trips.length) throw new Error(`${rule.label}: ${trips.length - r.completed} riders never arrived`);
    const sec = list => mean(list) * s.stepSeconds;
    const waits = r.riders.map(p => p.wait).sort((a, b) => a - b);
    const from = keep => sec(r.riders.filter(keep).map(p => p.wait));
    return {
        rule: rule.label,
        trips: trips.length,
        riders: r.riders,
        wait: sec(waits),
        lobbyWait: from(p => p.origin === 1),
        upstairsWait: from(p => p.origin !== 1),
        p90: waits[Math.floor(waits.length * 0.9)] * s.stepSeconds,
        over30s: waits.filter(w => w * s.stepSeconds > 30).length / waits.length,
        travel: r.totalTravel,
        emptyTravel: r.emptyTravel,
        byPeriod: Object.fromEntries((s.periods || PERIODS).map(p => [p.id, from(x => {
            const m = minuteAt(x.arriveTick, s);
            return m >= p.from && m < p.to;
        })])),
        byHour: Array.from({ length: 18 }, (_, h) => from(x => Math.floor(minuteAt(x.arriveTick, s) / 60) === h + 6)),
    };
}
