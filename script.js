/**
 * Elevator Parking Simulator — apartment building
 * Same passenger scenario, different parking strategies.
 */

const LOBBY = 1;
const STRATEGIES = ['stay', 'lobby', 'mid', 'spread', 'cover', 'demand', 'optimized'];
const STRATEGY_LABELS = {
    stay: 'Stay',
    lobby: 'Lobby',
    mid: 'Mid',
    spread: 'Spread',
    cover: 'Simple rule',
    demand: 'Demand',
    optimized: 'Optimized',
};

/**
 * Where trips start, by building and time of day, weighted by how busy each 15 minutes is.
 *   apartments  averages of four buildings measured by M.-L. Siikonen (KONE), "Traffic Patterns in
 *               Hotels and Residential Buildings" (2013), Appendix 1. See data/traffic-profile.csv.
 *   office      one building surveyed by R. Peters and E. Evans, "Measuring and Simulating Elevator
 *               Passengers in Existing Buildings" (2008), read off its chart. See data/office-traffic.csv.
 *   store       an assumption: no published count was found. See STORE in tools/weekday.mjs.
 *   lobby      share of all trips that start at the lobby
 *   interfloor share of the trips that start upstairs and end on another upper floor
 */
const TRAFFIC_MIX = {
    morning: { lobby: 0.20, interfloor: 0.04 }, // 6:00-10:00
    midday: { lobby: 0.40, interfloor: 0.18 },  // 10:00-16:00
    evening: { lobby: 0.53, interfloor: 0.15 }, // 16:00-19:15
    late: { lobby: 0.71, interfloor: 0.10 },    // 19:15-24:00
    'office-morning': { lobby: 0.85, interfloor: 0.19 }, // 7:00-10:00
    'office-lunch': { lobby: 0.47, interfloor: 0.02 },   // 12:00-14:00
    'office-evening': { lobby: 0.11, interfloor: 0.07 }, // 17:00-19:00
    'store-opening': { lobby: 0.49, interfloor: 0.64 },   // 10:00-12:00
    'store-afternoon': { lobby: 0.34, interfloor: 0.51 }, // 12:00-18:00
    'store-closing': { lobby: 0.23, interfloor: 0.43 },   // 18:00-21:00
};

/** One step = one floor of travel. At about 1.9 m/s that is roughly 1.6 seconds a floor. */
const STEP_SECONDS = 1.6;

/**
 * Environment presets. Arrival rates are the average of each period in a building with two elevators and
 * about 1,000 trips a day (300 residents, or 170 people at work), except "higharrival", a stress test.
 */
const REGIME_PRESETS = {
    evening: {
        peakMode: 'evening',
        arrivalRate: 0.04,
        targetPassengers: 40,
        interfloorRate: TRAFFIC_MIX.evening.interfloor,
    },
    morning: {
        peakMode: 'morning',
        arrivalRate: 0.025,
        targetPassengers: 40,
        interfloorRate: TRAFFIC_MIX.morning.interfloor,
    },
    midday: {
        peakMode: 'midday',
        arrivalRate: 0.025,
        targetPassengers: 40,
        interfloorRate: TRAFFIC_MIX.midday.interfloor,
    },
    ...Object.fromEntries(Object.entries({
        'office-morning': 0.03, 'office-lunch': 0.06, 'office-evening': 0.035,
        'store-opening': 0.02, 'store-afternoon': 0.055, 'store-closing': 0.025,
    }).map(([id, rate]) => [id, {
        peakMode: id, arrivalRate: rate, targetPassengers: 40, interfloorRate: TRAFFIC_MIX[id].interfloor,
    }])),
    // Keeps the building and time of day that are already chosen.
    higharrival: {
        arrivalRate: 0.90,
        targetPassengers: 200,
    },
};

/* ---------- Simple view (default) vs advanced lab ---------- */

const UI_MODE_KEY = 'elevator.uiMode';

/** The three buildings of the report. `day` is the average wait over a whole day, in seconds. */
const BUILDING_TYPES = {
    apartment: { name: 'apartment building', presets: ['morning', 'midday', 'evening'], day: [3.51, 5.17], note: 'Where trips start was measured in four apartment buildings (Siikonen, 2013).' },
    office: { name: 'office building', presets: ['office-morning', 'office-lunch', 'office-evening'], day: [4.16, 5.13], note: 'Where trips start was counted in one office building (Peters and Evans, 2008).' },
    store: { name: 'department store', presets: ['store-opening', 'store-afternoon', 'store-closing'], day: [5.49, 7.09], note: 'Where trips start is an assumption. I found no published count for a store.' },
};
const SIMPLE_PRESETS = Object.values(BUILDING_TYPES).flatMap(b => b.presets);
const buildingType = () => Object.keys(BUILDING_TYPES).find(id => BUILDING_TYPES[id].presets.includes(peakMode)) || 'apartment';

/** Plain-language strategy descriptions shown under the picker in simple view */
const STRATEGY_SIMPLE_DESC = {
    stay: 'Free elevators don’t move. No extra trips, but they are often far from the next person.',
    lobby: 'Both return to the ground floor. Good for people coming in, slow for everyone upstairs.',
    mid: 'Free elevators wait halfway up, so no floor is ever too far away.',
    spread: 'Each elevator has its own home floor, spaced evenly up the building.',
    cover: 'One waits at the lobby and the other halfway up. A free elevator goes to the nearest of these floors that isn’t taken.',
    demand: 'Free elevators head toward floors where people called recently.',
    optimized: 'A math model moves the free elevators every time one becomes busy or free. Short waits, but the elevators travel much further.',
};

/**
 * Answer card numbers, in seconds: 100 simulated days, 10 floors, 2 elevators, about 1,000 trips a day.
 * Source: benchmarks/buildings/periods.csv (npm run buildings).
 */
const SIMPLE_ANSWERS = {
    morning: { kicker: 'Morning, 6 to 10 · most people are heading out', cover: 4.28, lobby: 7.04, stay: 6.34 },
    midday: { kicker: 'Daytime, 10 to 4 · people come and go', cover: 3.29, lobby: 5.29, stay: 4.72 },
    evening: { kicker: 'Evening, 4 to 7:15 · about half are coming home, most others are going out', cover: 3.92, lobby: 4.79, stay: 5.25 },
    'office-morning': { kicker: 'Office morning, 7 to 10 · most people are arriving', cover: 3.51, lobby: 2.34, stay: 6.63 },
    'office-lunch': { kicker: 'Office lunch, 12 to 2 · people go out and come back', cover: 5.18, lobby: 5.94, stay: 6.13 },
    'office-evening': { kicker: 'Office evening, 5 to 7 · most people are leaving', cover: 5.43, lobby: 8.16, stay: 7.55 },
    'store-opening': { kicker: 'Store opening, 10 to noon · about half are coming in', cover: 2.76, lobby: 4.44, stay: 4.82 },
    'store-afternoon': { kicker: 'Store afternoon, 12 to 6 · shoppers move between floors', cover: 6.01, lobby: 7.37, stay: 6.91 },
    'store-closing': { kicker: 'Store closing, 6 to 9 · more people leave than come in', cover: 4.37, lobby: 7.01, stay: 5.69 },
};

let floors = 10;
let elevatorCount = 2;
let capacity = 8;
let arrivalRate = 0.025;
let peakMode = 'morning';
let parkingStrategy = 'stay';
/** sticky = assign once; reassign = rescore all waiting hall calls each tick */
let hallDispatch = 'sticky';
let interfloorRate = 0.04;
let doorDwell = 5;
let targetPassengers = 40;
let tickDelay = 100;
let scenarioSeed = 42;

let tickCount = 0;
let elevators = [];
let waiting = [];
/** Passengers who finished their trip, grouped visually by alight floor */
let alighted = [];
let completedWaits = [];
let emptyTravel = 0;
/** Every floor moved, with or without riders */
let totalTravel = 0;
/** Optional plan for a whole day: tick -> { period, strategy }. Headless runs only. */
let dayPlan = null;
/** Elevator-ticks spent in IDLE or PARKING (saturation inverse) */
let idleCarTicks = 0;
let completedCount = 0;
let callHeat = {};
let isRunning = false;
let intervalId = null;
let nextPassengerId = 1;

/** Pre-generated arrivals: { tick, origin, dest }[] — shared across strategy runs */
let scenario = [];
let scenarioCursor = 0;
let scenarioKey = '';

let rng = null;

const buildingEl = document.getElementById('building');

class Passenger {
    constructor(origin, dest, arriveTick) {
        this.id = nextPassengerId++;
        this.origin = origin;
        this.dest = dest;
        this.dir = dest > origin ? 1 : -1;
        this.arriveTick = arriveTick;
        this.boardTick = null;
        this.state = 'WAITING';
    }
}

class Elevator {
    constructor(id, homeFloor) {
        this.id = id;
        this.floor = LOBBY;
        this.homeFloor = homeFloor;
        this.dir = 0;
        this.passengers = [];
        this.assigned = [];
        this.doorTicks = 0;
        this.state = 'IDLE';
        this.parkingTarget = null;
    }

    load() {
        return this.passengers.length;
    }
}

function clamp(n, a, b) {
    return Math.max(a, Math.min(b, n));
}

function mulberry32(seed) {
    let t = seed >>> 0;
    return function () {
        t += 0x6d2b79f5;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}

function rand() {
    return rng();
}

function randInt(a, b) {
    return a + Math.floor(rand() * (b - a + 1));
}

function randomUpper(avoid) {
    if (floors < 3) return avoid === 2 ? LOBBY : 2;
    let f = avoid;
    for (let i = 0; i < 24 && f === avoid; i++) {
        f = randInt(2, floors);
    }
    if (f === avoid) f = avoid === 2 ? Math.min(3, floors) : 2;
    return f;
}

function pickDest(origin) {
    if (origin === LOBBY) return randomUpper(LOBBY);
    if (rand() < interfloorRate) return randomUpper(origin);
    return LOBBY;
}

function pickOrigin() {
    const mix = TRAFFIC_MIX[peakMode] || TRAFFIC_MIX.midday;
    return rand() < mix.lobby ? LOBBY : randInt(2, floors);
}

function trafficScenarioKey() {
    return [
        scenarioSeed,
        floors,
        peakMode,
        arrivalRate,
        interfloorRate,
        targetPassengers,
    ].join('|');
}

function ensureScenario(force) {
    const key = trafficScenarioKey();
    if (!force && scenario.length && key === scenarioKey) return;
    rng = mulberry32(scenarioSeed);
    scenario = [];
    let tick = 0;
    const maxTicks = Math.max(5000, Math.ceil(targetPassengers / Math.max(0.01, arrivalRate)) * 4);
    while (scenario.length < targetPassengers && tick < maxTicks) {
        tick++;
        if (rand() < arrivalRate) {
            const origin = pickOrigin();
            const dest = pickDest(origin);
            scenario.push({ tick, origin, dest });
        }
    }
    scenarioKey = key;
    updateScenarioLabel();
}

function releaseArrivals() {
    while (scenarioCursor < scenario.length && scenario[scenarioCursor].tick <= tickCount) {
        const e = scenario[scenarioCursor++];
        const p = new Passenger(e.origin, e.dest, e.tick);
        waiting.push(p);
        callHeat[e.origin] = (callHeat[e.origin] || 0) + 3;
    }
}

function decayHeat() {
    for (const f of Object.keys(callHeat)) {
        callHeat[f] = Math.max(0, callHeat[f] * 0.97 - 0.02);
        if (callHeat[f] < 0.05) delete callHeat[f];
    }
}

function homeFloorFor(index) {
    if (elevatorCount === 1) return Math.round(floors / 2);
    const span = floors - 1;
    return clamp(1 + Math.round((index / (elevatorCount - 1)) * span), 1, floors);
}

/**
 * Best waiting floors: p-median solutions from tools/optimize_parking.py
 * (data/optimized-parking.json, mirrored to .js so file:// works).
 * Table lookup: solutions[period][floors][k] → k sorted floors. "allday" uses the whole day's mix.
 */
let optimizedDataWarned = false;

function bestFloors(period, k) {
    const data = globalThis.OPTIMIZED_PARKING_DATA;
    const byFloors = data && data.solutions && data.solutions[period]
        ? data.solutions[period][String(floors)]
        : null;
    const entry = byFloors ? byFloors[String(Math.min(k, floors))] : null;
    if (!entry && !optimizedDataWarned) {
        optimizedDataWarned = true;
        console.warn('No best-floor table for this setting — using evenly spaced homes. Run tools/optimize_parking.py.');
    }
    return entry ? entry.floors : null;
}

function currentPeriod() {
    return dayPlan ? dayPlan(tickCount).period : peakMode;
}

/** The simple rule: one car at the lobby, the rest evenly spaced. 2 cars in 20 floors: 1 and 11. 4 cars: 1, 6, 11, 16. */
function ruleFloors(cars) {
    return Array.from({ length: cars }, (_, i) => 1 + Math.floor((i * floors) / cars));
}

/**
 * Simple rule (`cover`): every car waits at a floor of the simple rule. A free car goes to the nearest of these
 * floors that no other free car holds or is heading to.
 */
function coverParkingFloor(elev) {
    const planned = dayPlan && dayPlan(tickCount).spots; // experiments can set their own floors
    const spots = (planned || ruleFloors(elevatorCount)).slice();
    for (const other of elevators) {
        if (other === elev || (other.state !== 'IDLE' && other.state !== 'PARKING')) continue;
        const held = other.state === 'PARKING' ? other.parkingTarget : other.floor;
        const i = spots.indexOf(held);
        if (i >= 0) spots.splice(i, 1);
    }
    let best = elev.floor;
    let bestDist = Infinity;
    for (const f of spots) {
        const dist = Math.abs(f - elev.floor);
        if (dist < bestDist) {
            bestDist = dist;
            best = f;
        }
    }
    return best;
}

/**
 * k = cars currently IDLE|PARKING (plus this one). Cars sorted by floor are
 * matched in order to the sorted optimal floors — the min-total-travel
 * matching on a line, and stable as cars move (no target swapping).
 */
function optimizedParkingFloor(elev) {
    const idle = elevators.filter(e => e === elev || e.state === 'IDLE' || e.state === 'PARKING');
    const slots = bestFloors(currentPeriod(), idle.length);
    if (!slots || !slots.length) return elev.homeFloor;
    idle.sort((a, b) => a.floor - b.floor || a.id - b.id);
    const idx = idle.indexOf(elev);
    return slots[Math.min(idx, slots.length - 1)];
}

function parkingFloorFor(elev) {
    switch (parkingStrategy) {
        case 'optimized':
            return optimizedParkingFloor(elev);
        case 'cover':
            return coverParkingFloor(elev);
        case 'lobby':
            return LOBBY;
        case 'mid':
            return Math.max(1, Math.round(floors / 2));
        case 'spread':
            return elev.homeFloor;
        case 'demand': {
            let best = elev.homeFloor;
            let bestScore = -1;
            for (let f = 1; f <= floors; f++) {
                const heat = callHeat[f] || 0;
                let coverage = 0;
                for (const other of elevators) {
                    if (other.id === elev.id) continue;
                    if (other.state === 'IDLE' || other.state === 'PARKING') {
                        const t = other.state === 'PARKING' ? other.parkingTarget : other.floor;
                        coverage += 1 / (1 + Math.abs(t - f));
                    }
                }
                const score = heat * 2 - coverage + (1 / (1 + Math.abs(f - elev.floor))) * 0.1;
                if (score > bestScore) {
                    bestScore = score;
                    best = f;
                }
            }
            if (bestScore <= 0) return elev.homeFloor;
            return best;
        }
        case 'stay':
        default:
            return elev.floor;
    }
}

function unassignedWaiting() {
    const assignedIds = new Set();
    for (const e of elevators) {
        for (const p of e.assigned) assignedIds.add(p.id);
    }
    return waiting.filter(p => p.state === 'WAITING' && !assignedIds.has(p.id));
}

function costToServe(elev, passenger) {
    const dist = Math.abs(elev.floor - passenger.origin);
    const loadPenalty = elev.load() * 2;
    const doorPenalty = elev.doorTicks > 0 ? 1 : 0;
    let dirPenalty = 0;
    if (elev.dir !== 0 && elev.passengers.length > 0) {
        const goingThatWay =
            (elev.dir === 1 && passenger.origin >= elev.floor) ||
            (elev.dir === -1 && passenger.origin <= elev.floor);
        if (!goingThatWay) dirPenalty = 8;
        else if (passenger.dir !== elev.dir) dirPenalty = 3;
    }
    if (elev.load() >= capacity) return Infinity;
    // Busy = it has someone to carry or pick up. An empty car already on its way to this very
    // passenger is not busy, so a parked car one floor closer must not take the call from it.
    const busyPenalty = hasWork(elev) ? 2 : 0;
    return dist + loadPenalty + doorPenalty + dirPenalty + busyPenalty;
}

function getStopFloors(elev) {
    const stops = new Set();
    for (const p of elev.passengers) stops.add(p.dest);
    for (const p of elev.assigned) stops.add(p.origin);
    return stops;
}

function hasStopsAbove(elev) {
    for (const f of getStopFloors(elev)) {
        if (f > elev.floor) return true;
    }
    return false;
}

function hasStopsBelow(elev) {
    for (const f of getStopFloors(elev)) {
        if (f < elev.floor) return true;
    }
    return false;
}

function hasWork(elev) {
    return elev.passengers.length > 0 || elev.assigned.length > 0;
}

/** SCAN-style direction: finish all stops above before reversing down. */
function chooseDirection(elev) {
    const above = hasStopsAbove(elev);
    const below = hasStopsBelow(elev);
    if (!above && !below) return 0;
    if (elev.dir === 1 && above) return 1;
    if (elev.dir === -1 && below) return -1;
    if (above && !below) return 1;
    if (below && !above) return -1;
    // Both sides: prefer continuing, else go toward more stops
    if (elev.dir === 1 || elev.dir === -1) return elev.dir;
    const stops = getStopFloors(elev);
    let up = 0;
    let down = 0;
    for (const f of stops) {
        if (f > elev.floor) up++;
        else if (f < elev.floor) down++;
    }
    return up >= down ? 1 : -1;
}

/**
 * Collective/SCAN boarding: same-direction hall calls only, except at the
 * turnaround floor (no further stops ahead) where opposite calls may board
 * before reversing — e.g. empty car climbs to 7 for down calls, then 7→6→4→3→1.
 */
function canBoardPassenger(elev, passenger) {
    if (passenger.origin !== elev.floor) return false;
    if (passenger.state !== 'WAITING') return false;
    if (elev.dir === 0) return true;
    if (elev.dir === 1) {
        if (passenger.dir === 1) return true;
        return !hasStopsAbove(elev);
    }
    if (elev.dir === -1) {
        if (passenger.dir === -1) return true;
        return !hasStopsBelow(elev);
    }
    return false;
}

function shouldStopAtFloor(elev) {
    const f = elev.floor;
    if (elev.passengers.some(p => p.dest === f)) return true;
    if (elev.assigned.some(p => p.origin === f && canBoardPassenger(elev, p))) return true;
    return false;
}

function clearHallAssignments() {
    for (const e of elevators) e.assigned = [];
}

function assignCalls() {
    if (hallDispatch === 'reassign') clearHallAssignments();

    const pool = unassignedWaiting();
    pool.sort((a, b) => a.arriveTick - b.arriveTick);

    for (const p of pool) {
        let best = null;
        let bestCost = Infinity;
        for (const e of elevators) {
            const futureLoad = e.passengers.length + e.assigned.length;
            if (futureLoad >= capacity) continue;
            const c = costToServe(e, p);
            if (c < bestCost) {
                bestCost = c;
                best = e;
            }
        }
        if (best) {
            best.assigned.push(p);
            if (best.state === 'PARKING') {
                best.parkingTarget = null;
                best.state = 'MOVING';
            }
            if (best.state === 'IDLE') best.state = 'MOVING';
        }
    }
}

function clearAssignment(passengerId) {
    for (const e of elevators) {
        e.assigned = e.assigned.filter(p => p.id !== passengerId);
    }
}

/**
 * `moved` says whether the car travelled a floor to get here in this tick. Doors then open at the end of the tick,
 * otherwise at its start, so a call d floors away waits d ticks and every stop takes doorDwell ticks.
 */
function openDoors(elev, moved = false) {
    const now = tickCount + (moved ? 1 : 0);
    elev.doorTicks = moved ? doorDwell : Math.max(1, doorDwell - 1);
    elev.state = 'DOORS';

    const staying = [];
    for (const p of elev.passengers) {
        if (p.dest === elev.floor) {
            p.state = 'DONE';
            completedCount++;
            completedWaits.push(p.boardTick - p.arriveTick);
            alighted.push({
                id: p.id,
                origin: p.origin,
                dest: p.dest,
                floor: elev.floor,
                arriveTick: p.arriveTick,
                boardTick: p.boardTick,
                alightTick: now,
            });
        } else {
            staying.push(p);
        }
    }
    elev.passengers = staying;

    // Any same-direction waiter at this floor boards if there is room —
    // even if they were assigned to another car (real hall behavior).
    const canBoard = [];
    const seen = new Set();
    const here = waiting.filter(p => p.origin === elev.floor && p.state === 'WAITING');
    here.sort((a, b) => a.arriveTick - b.arriveTick);
    for (const p of here) {
        if (seen.has(p.id)) continue;
        if (!canBoardPassenger(elev, p)) continue;
        if (elev.passengers.length + canBoard.length >= capacity) break;
        canBoard.push(p);
        seen.add(p.id);
    }

    for (const p of canBoard) {
        clearAssignment(p.id);
        waiting = waiting.filter(w => w.id !== p.id);
        p.state = 'RIDING';
        p.boardTick = now;
        elev.passengers.push(p);
    }

    // Drop stale self-assignments left at this floor (opposite direction / full)
    elev.assigned = elev.assigned.filter(p => !(p.origin === elev.floor && p.state === 'WAITING'));

    elev.dir = chooseDirection(elev);
}

function stepElevator(elev) {
    if (elev.doorTicks > 0) {
        elev.doorTicks--;
        if (elev.doorTicks === 0) {
            if (hasWork(elev)) {
                elev.state = 'MOVING';
                elev.parkingTarget = null;
                elev.dir = chooseDirection(elev);
            } else if (elev.passengers.length === 0) {
                const park = parkingFloorFor(elev);
                if (park !== elev.floor && parkingStrategy !== 'stay') {
                    elev.parkingTarget = park;
                    elev.state = 'PARKING';
                    elev.dir = park > elev.floor ? 1 : -1;
                } else {
                    elev.state = 'IDLE';
                    elev.dir = 0;
                    elev.parkingTarget = null;
                }
            } else {
                elev.state = 'MOVING';
                elev.dir = chooseDirection(elev);
            }
        }
        return;
    }

    if (elev.state === 'PARKING') {
        if (elev.parkingTarget == null) {
            elev.state = 'IDLE';
            elev.dir = 0;
            return;
        }
        if (hasWork(elev)) {
            elev.parkingTarget = null;
            elev.state = 'MOVING';
            elev.dir = chooseDirection(elev);
        } else if (elev.floor === elev.parkingTarget) {
            elev.state = 'IDLE';
            elev.dir = 0;
            elev.parkingTarget = null;
            return;
        } else {
            elev.floor += elev.parkingTarget > elev.floor ? 1 : -1;
            emptyTravel++;
            totalTravel++;
            return;
        }
    }

    if (elev.state === 'IDLE') {
        if (hasWork(elev)) {
            elev.state = 'MOVING';
            elev.parkingTarget = null;
            elev.dir = chooseDirection(elev);
        } else {
            const park = parkingFloorFor(elev);
            if (park !== elev.floor && parkingStrategy !== 'stay') {
                elev.parkingTarget = park;
                elev.state = 'PARKING';
                elev.dir = park > elev.floor ? 1 : -1;
            }
        }
        return;
    }

    // MOVING — one floor per tick, stop only at floors in the service set
    if (shouldStopAtFloor(elev)) {
        openDoors(elev);
        return;
    }

    const dir = chooseDirection(elev);
    if (dir === 0) {
        elev.state = 'IDLE';
        elev.dir = 0;
        return;
    }

    elev.dir = dir;
    elev.floor += dir;
    totalTravel++;
    if (elev.passengers.length === 0) emptyTravel++;

    if (shouldStopAtFloor(elev)) {
        openDoors(elev, true);
    }
}

function simTick() {
    tickCount++;
    if (dayPlan) parkingStrategy = dayPlan(tickCount).strategy || parkingStrategy;
    releaseArrivals();
    decayHeat();
    assignCalls();
    for (const elev of elevators) stepElevator(elev);
    for (const elev of elevators) {
        if (elev.state === 'IDLE' || elev.state === 'PARKING') idleCarTicks++;
    }
    waiting = waiting.filter(p => p.state === 'WAITING');
}

function gameLoop() {
    simTick();
    render();
    updateDashboard();
    if (completedCount >= targetPassengers) stopSim();
}

function buildElevators() {
    elevators = [];
    for (let i = 0; i < elevatorCount; i++) {
        elevators.push(new Elevator(i, homeFloorFor(i)));
    }
}

function resetRuntimeState() {
    tickCount = 0;
    waiting = [];
    completedWaits = [];
    emptyTravel = 0;
    totalTravel = 0;
    idleCarTicks = 0;
    completedCount = 0;
    callHeat = {};
    nextPassengerId = 1;
    scenarioCursor = 0;
    alighted = [];
    buildElevators();
}

function initBuildingDOM() {
    buildingEl.style.setProperty('--shaft-count', elevatorCount);
    buildingEl.style.setProperty('--floor-count', String(floors));
    buildingEl.innerHTML = '';

    const alightedH = document.createElement('div');
    alightedH.className = 'alighted-header';
    alightedH.dataset.simple = 'Arrived';
    alightedH.dataset.adv = 'Out';
    alightedH.textContent = isSimpleMode() ? 'Arrived' : 'Out';
    buildingEl.appendChild(alightedH);

    const corner = document.createElement('div');
    corner.className = 'corner-header';
    corner.textContent = 'Fl';
    buildingEl.appendChild(corner);

    for (let i = 0; i < elevatorCount; i++) {
        const h = document.createElement('div');
        h.className = 'shaft-header';
        h.textContent = `E${i + 1}`;
        buildingEl.appendChild(h);
    }

    const hallH = document.createElement('div');
    hallH.className = 'hall-header';
    hallH.dataset.simple = 'Waiting';
    hallH.dataset.adv = 'Hall';
    hallH.textContent = isSimpleMode() ? 'Waiting' : 'Hall';
    buildingEl.appendChild(hallH);

    for (let f = floors; f >= 1; f--) {
        const alightedCell = document.createElement('div');
        alightedCell.className = 'alighted-cell';
        alightedCell.dataset.floor = f;
        buildingEl.appendChild(alightedCell);

        const label = document.createElement('div');
        label.className = 'floor-label' + (f === LOBBY ? ' lobby' : '');
        label.textContent = f === LOBBY ? 'L1' : String(f);
        label.dataset.floor = f;
        buildingEl.appendChild(label);

        for (let i = 0; i < elevatorCount; i++) {
            const cell = document.createElement('div');
            cell.className = 'shaft-cell';
            cell.dataset.floor = f;
            cell.dataset.shaft = i;
            buildingEl.appendChild(cell);
        }

        const hall = document.createElement('div');
        hall.className = 'hall-cell';
        hall.dataset.floor = f;
        buildingEl.appendChild(hall);
    }
}

function floorLabel(f) {
    return f === LOBBY ? 'L1' : String(f);
}

function paxTip(p) {
    return `#${p.id}  ·  ${floorLabel(p.origin)} → ${floorLabel(p.dest)}`;
}

function alightedTip(p) {
    return `#${p.id}  ·  ${floorLabel(p.origin)} → ${floorLabel(p.dest)}\nArrived @ ${floorLabel(p.floor)} · t=${p.alightTick}`;
}

function elevPanelTip(elev) {
    const lines = [
        `E${elev.id + 1}  ·  ${elev.state} @ ${floorLabel(elev.floor)}`,
    ];
    if (elev.dir === 1) lines[0] += ' ↑';
    else if (elev.dir === -1) lines[0] += ' ↓';
    if (elev.load() >= capacity) lines[0] += '  ·  FULL';

    const pressed = [...getStopFloors(elev)].sort((a, b) => a - b);
    if (pressed.length) {
        lines.push(`Panel: ${pressed.map(floorLabel).join(', ')}`);
    } else {
        lines.push('Panel: —');
    }

    if (elev.passengers.length) {
        lines.push('Riders:');
        for (const p of elev.passengers) {
            lines.push(`  #${p.id}  ${floorLabel(p.origin)} → ${floorLabel(p.dest)}`);
        }
    } else {
        lines.push('Riders: empty');
    }

    if (elev.assigned.length) {
        lines.push('Pickup:');
        for (const p of elev.assigned) {
            lines.push(`  #${p.id} waiting @ ${floorLabel(p.origin)} → ${floorLabel(p.dest)}`);
        }
    }

    return lines.join('\n');
}

function showTip(text, x, y) {
    const tip = document.getElementById('hover-tip');
    if (!tip) return;
    tip.textContent = text;
    tip.hidden = false;
    const pad = 12;
    const rect = tip.getBoundingClientRect();
    let left = x + pad;
    let top = y + pad;
    if (left + rect.width > window.innerWidth - 8) left = x - rect.width - pad;
    if (top + rect.height > window.innerHeight - 8) top = y - rect.height - pad;
    tip.style.left = `${Math.max(8, left)}px`;
    tip.style.top = `${Math.max(8, top)}px`;
}

function hideTip() {
    const tip = document.getElementById('hover-tip');
    if (tip) tip.hidden = true;
}

function bindTip(el, textFn, opts = {}) {
    const apply = (e) => {
        if (opts.stop) e.stopPropagation();
        const text = textFn();
        el.title = text;
        showTip(text, e.clientX, e.clientY);
    };
    el.addEventListener('mouseenter', apply);
    el.addEventListener('mousemove', apply);
    el.addEventListener('mouseleave', (e) => {
        if (opts.stop) e.stopPropagation();
        hideTip();
    });
}

function render() {
    buildingEl.querySelectorAll('.elevator-car').forEach(el => el.remove());
    buildingEl.querySelectorAll('.shaft-cell').forEach(el => el.classList.remove('has-car'));
    buildingEl.querySelectorAll('.hall-cell').forEach(el => { el.innerHTML = ''; });
    buildingEl.querySelectorAll('.alighted-cell').forEach(el => { el.innerHTML = ''; });

    for (const elev of elevators) {
        const cell = buildingEl.querySelector(`.shaft-cell[data-floor="${elev.floor}"][data-shaft="${elev.id}"]`);
        if (!cell) continue;
        cell.classList.add('has-car');
        const car = document.createElement('div');
        let cls = 'idle';
        if (elev.state === 'PARKING') cls = 'parking';
        else if (elev.state === 'DOORS') cls = 'doors';
        else if (elev.state === 'MOVING' || elev.passengers.length > 0) cls = 'serving';
        car.className = `elevator-car ${cls}`;
        if (elev.load() >= capacity) car.classList.add('full');

        const riders = document.createElement('div');
        riders.className = 'car-riders';
        const showRiders = elev.passengers.slice(0, 8);
        for (const p of showRiders) {
            const dot = document.createElement('span');
            dot.className = 'pax riding';
            bindTip(dot, () => paxTip(p), { stop: true });
            riders.appendChild(dot);
        }
        if (elev.passengers.length > 8) {
            const more = document.createElement('span');
            more.className = 'car-more';
            more.textContent = `+${elev.passengers.length - 8}`;
            riders.appendChild(more);
        }
        if (!elev.passengers.length) {
            const count = document.createElement('span');
            count.className = 'car-count';
            count.textContent = '0';
            riders.appendChild(count);
        }

        car.appendChild(riders);
        bindTip(car, () => elevPanelTip(elev));
        cell.appendChild(car);
    }

    const byFloor = {};
    for (const p of waiting) {
        if (!byFloor[p.origin]) byFloor[p.origin] = [];
        byFloor[p.origin].push(p);
    }
    for (const [floor, list] of Object.entries(byFloor)) {
        const hall = buildingEl.querySelector(`.hall-cell[data-floor="${floor}"]`);
        if (!hall) continue;
        const show = list.slice(0, 12);
        for (const p of show) {
            const dot = document.createElement('div');
            dot.className = 'pax waiting';
            bindTip(dot, () => paxTip(p));
            hall.appendChild(dot);
        }
        if (list.length > 12) {
            const more = document.createElement('span');
            more.className = 'hall-more';
            more.textContent = `+${list.length - 12}`;
            hall.appendChild(more);
        }
    }

    const alightedByFloor = {};
    for (const p of alighted) {
        if (!alightedByFloor[p.floor]) alightedByFloor[p.floor] = [];
        alightedByFloor[p.floor].push(p);
    }
    for (const [floor, list] of Object.entries(alightedByFloor)) {
        const cell = buildingEl.querySelector(`.alighted-cell[data-floor="${floor}"]`);
        if (!cell) continue;
        const show = list.slice(0, 12);
        for (const p of show) {
            const dot = document.createElement('div');
            dot.className = 'pax alighted';
            bindTip(dot, () => alightedTip(p));
            cell.appendChild(dot);
        }
        if (list.length > 12) {
            const more = document.createElement('span');
            more.className = 'alighted-more';
            more.textContent = `+${list.length - 12}`;
            cell.appendChild(more);
        }
    }
}

function avg(arr) {
    if (!arr.length) return 0;
    return arr.reduce((a, b) => a + b, 0) / arr.length;
}

/** IdleFrac = idle/parking car-ticks / (ticks × elevators) */
function computeIdleFrac(idleTicks, ticks, elevCount) {
    const denom = ticks * elevCount;
    return denom > 0 ? idleTicks / denom : 0;
}

/** Regime hint from IdleFrac — diagnostic, not a ranking objective */
function regimeFromIdleFrac(frac) {
    if (frac >= 0.25) return 'parking-sensitive';
    if (frac < 0.10) return 'saturated';
    return 'mixed';
}

const REGIME_LABELS = {
    'parking-sensitive': 'parking',
    saturated: 'saturated',
    mixed: 'mixed',
};

function formatIdleFracPct(frac) {
    return `${Math.round(frac * 100)}%`;
}

function formatRegimeLine(frac, stayBestGap = null) {
    const regime = regimeFromIdleFrac(frac);
    let text = `Idle ${formatIdleFracPct(frac)} · ${REGIME_LABELS[regime] || regime}`;
    if (stayBestGap != null && Number.isFinite(stayBestGap)) {
        text += ` · Stay−best gap ${stayBestGap.toFixed(2)}`;
    }
    return { regime, text };
}

function stayBestGapFromStrategies(rows, waitKey) {
    if (!rows || !rows.length) return null;
    const stay = rows.find(r => r.strategy === 'stay');
    if (!stay || stay[waitKey] == null) return null;
    const waits = rows.map(r => r[waitKey]).filter(v => Number.isFinite(v));
    if (!waits.length) return null;
    return stay[waitKey] - Math.min(...waits);
}

function detectRegimePreset() {
    const arr = +(arrivalRate * 100).toFixed(1);
    const floorPct = Math.round(interfloorRate * 100);
    for (const [id, p] of Object.entries(REGIME_PRESETS)) {
        if (
            peakMode === (p.peakMode ?? peakMode) &&
            arr === +(p.arrivalRate * 100).toFixed(1) &&
            targetPassengers === p.targetPassengers &&
            floorPct === Math.round((p.interfloorRate ?? TRAFFIC_MIX[peakMode].interfloor) * 100)
        ) {
            return id;
        }
    }
    return null;
}

function syncControlLabels() {
    const pairs = [
        ['floors-range', 'floors-val', v => v],
        ['elevators-range', 'elevators-val', v => v],
        ['capacity-range', 'capacity-val', v => v],
        ['arrival-range', 'arrival-val', v => `${v}%`],
        ['interfloor-range', 'interfloor-val', v => `${v}%`],
        ['dwell-range', 'dwell-val', v => v],
        ['target-range', 'target-val', v => v],
        ['sim-speed', 'sim-speed-val', speedText],
    ];
    for (const [id, valId, fmt] of pairs) {
        const el = document.getElementById(id);
        const val = document.getElementById(valId);
        if (el && val) val.textContent = fmt(el.value);
    }
}

function updateRegimePresetButtons() {
    const active = detectRegimePreset();
    document.querySelectorAll('.regime-preset').forEach(btn => {
        btn.classList.toggle('is-active', btn.dataset.preset === active);
        if (btn.dataset.building) btn.hidden = btn.dataset.building !== buildingType();
    });
    document.querySelectorAll('.building-type').forEach(btn => {
        const on = btn.dataset.type === buildingType();
        btn.classList.toggle('is-active', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
}

function applyRegimePreset(id, { rebuild = true } = {}) {
    const preset = REGIME_PRESETS[id];
    if (!preset) return;
    stopSim();
    peakMode = preset.peakMode ?? peakMode;
    arrivalRate = preset.arrivalRate;
    targetPassengers = preset.targetPassengers;
    interfloorRate = preset.interfloorRate ?? TRAFFIC_MIX[peakMode].interfloor;
    const peakEl = document.getElementById('peak-select');
    const arrEl = document.getElementById('arrival-range');
    const tgtEl = document.getElementById('target-range');
    const interEl = document.getElementById('interfloor-range');
    if (peakEl) peakEl.value = peakMode;
    if (arrEl) arrEl.value = String(+(arrivalRate * 100).toFixed(1));
    if (tgtEl) tgtEl.value = String(targetPassengers);
    if (interEl) interEl.value = String(Math.round(interfloorRate * 100));
    syncControlLabels();
    updateRegimePresetButtons();
    if (rebuild) {
        scenarioKey = '';
        resetSimulation({ newScenario: true });
    }
}

function snapshotMetrics() {
    const idleFrac = computeIdleFrac(idleCarTicks, tickCount, elevatorCount);
    return {
        avgWait: avg(completedWaits),
        maxWait: completedWaits.length ? Math.max(...completedWaits) : 0,
        emptyTravel,
        totalTravel,
        idleCarTicks,
        idleFrac,
        ticks: tickCount,
        completed: completedCount,
    };
}

function updateDashboard() {
    const m = snapshotMetrics();
    const simple = isSimpleMode();
    const avgShown = simple ? m.avgWait * STEP_SECONDS : m.avgWait;
    const maxShown = simple ? Math.round(m.maxWait * STEP_SECONDS) : m.maxWait;
    const unit = simple ? ' s' : '';
    document.getElementById('stat-avg-wait').textContent = (avgShown ? avgShown.toFixed(1) : '0') + unit;
    document.getElementById('stat-max-wait').textContent = String(maxShown) + unit;
    document.getElementById('stat-completed').textContent = `${m.completed} / ${targetPassengers}`;
    document.getElementById('stat-empty').textContent = String(m.emptyTravel);
    const idleEl = document.getElementById('stat-idle-frac');
    if (idleEl) idleEl.textContent = formatIdleFracPct(m.idleFrac);
    const regimeEl = document.getElementById('stat-regime');
    if (regimeEl) {
        const regime = regimeFromIdleFrac(m.idleFrac);
        regimeEl.textContent = REGIME_LABELS[regime] || regime;
        regimeEl.dataset.regime = regime;
    }
    const ticksEl = document.getElementById('stat-ticks');
    if (ticksEl) ticksEl.textContent = String(m.ticks);
    document.getElementById('progress-fill').style.width =
        `${Math.min(100, (m.completed / targetPassengers) * 100)}%`;
}

function updatePlayLabel() {
    const btn = document.getElementById('btn-play');
    if (!btn) return;
    const canResume = !isRunning && tickCount > 0 && completedCount < targetPassengers;
    btn.textContent = canResume ? 'Resume' : 'Start';
    updateTransportButtons();
}

function updateTransportButtons() {
    const rewind = document.getElementById('btn-rewind');
    const step = document.getElementById('btn-step');
    if (rewind) rewind.disabled = isRunning || tickCount <= 0;
    if (step) {
        step.disabled = isRunning || completedCount >= targetPassengers;
    }
}

/**
 * Deterministic rebuild: reset runtime and replay simTick up to targetTick.
 * Used for rewind without storing full snapshots.
 */
function rebuildToTick(targetTick) {
    const capped = Math.max(0, targetTick | 0);
    stopSim();
    resetRuntimeState();
    while (tickCount < capped) {
        simTick();
        if (completedCount >= targetPassengers) break;
    }
    render();
    updateDashboard();
    updatePlayLabel();
}

function rewindTicks(n = 1) {
    if (tickCount <= 0) return;
    if (isRunning) stopSim();
    rebuildToTick(tickCount - Math.max(1, n | 0));
}

function stepForward() {
    if (isRunning) return;
    if (completedCount >= targetPassengers) return;
    ensureScenario(false);
    simTick();
    render();
    updateDashboard();
    updatePlayLabel();
}

function updateScenarioLabel() {
    const el = document.getElementById('scenario-label');
    if (!el) return;
    el.textContent = `Scenario seed ${scenarioSeed} · ${scenario.length} trips`;
}

function dirLabel(dir) {
    if (dir === 1) return '↑';
    if (dir === -1) return '↓';
    return '·';
}

function formatDebugSnapshot() {
    const m = snapshotMetrics();
    const tpsEl = document.getElementById('sim-speed');
    const tps = tpsEl ? Number(tpsEl.value) : Math.round(1000 / Math.max(1, tickDelay));
    const lines = [
        'Elevator Parking — debug snapshot',
        `time: ${new Date().toISOString()}`,
        '',
        '## Settings',
        `seed: ${scenarioSeed}`,
        `strategy: ${parkingStrategy} (${STRATEGY_LABELS[parkingStrategy] || parkingStrategy})`,
        `hallDispatch: ${hallDispatch}`,
        `traffic: ${peakMode}`,
        `interfloor: ${Math.round(interfloorRate * 100)}%`,
        `doorDwell: ${doorDwell}`,
        `floors: ${floors}`,
        `elevators: ${elevatorCount}`,
        `capacity: ${capacity}`,
        `arrivalRate: ${+(arrivalRate * 100).toFixed(1)}%`,
        `target: ${targetPassengers}`,
        `speed: ${tps} TPS`,
        `running: ${isRunning}`,
        '',
        '## Metrics',
        `tick: ${m.ticks}`,
        `avgWait: ${m.avgWait ? m.avgWait.toFixed(2) : '0'}`,
        `maxWait: ${m.maxWait}`,
        `emptyTravel: ${m.emptyTravel}`,
        `idleFrac: ${formatIdleFracPct(m.idleFrac)} (${REGIME_LABELS[regimeFromIdleFrac(m.idleFrac)] || regimeFromIdleFrac(m.idleFrac)})`,
        `completed: ${m.completed} / ${targetPassengers}`,
        `waiting: ${waiting.filter(p => p.state === 'WAITING').length}`,
        `scenarioTrips: ${scenario.length} (cursor ${scenarioCursor})`,
        '',
        '## Elevators',
    ];

    for (const elev of elevators) {
        const full = elev.load() >= capacity ? ' FULL' : '';
        lines.push(
            `E${elev.id + 1}: ${elev.state} @ ${floorLabel(elev.floor)} ${dirLabel(elev.dir)} ` +
            `load ${elev.load()}/${capacity}${full}` +
            (elev.parkingTarget != null ? ` park→${floorLabel(elev.parkingTarget)}` : '') +
            (elev.doorTicks > 0 ? ` doors=${elev.doorTicks}` : '')
        );
        if (elev.passengers.length) {
            lines.push('  riders: ' + elev.passengers.map(
                p => `#${p.id} ${floorLabel(p.origin)}→${floorLabel(p.dest)}`
            ).join(', '));
        }
        if (elev.assigned.length) {
            lines.push('  pickup: ' + elev.assigned.map(
                p => `#${p.id} @${floorLabel(p.origin)}→${floorLabel(p.dest)}`
            ).join(', '));
        }
        const stops = [...getStopFloors(elev)].sort((a, b) => a - b);
        if (stops.length) {
            lines.push('  stops: ' + stops.map(floorLabel).join(', '));
        }
    }

    lines.push('', '## Hall waiting');
    const byFloor = {};
    for (const p of waiting) {
        if (p.state !== 'WAITING') continue;
        if (!byFloor[p.origin]) byFloor[p.origin] = [];
        byFloor[p.origin].push(p);
    }
    const floorsWait = Object.keys(byFloor).map(Number).sort((a, b) => b - a);
    if (!floorsWait.length) {
        lines.push('(none)');
    } else {
        for (const f of floorsWait) {
            const list = byFloor[f];
            lines.push(
                `${floorLabel(f)} (${list.length}): ` +
                list.map(p => `#${p.id}→${floorLabel(p.dest)} arr=${p.arriveTick}`).join(', ')
            );
        }
    }

    lines.push('', '## Alighted (recent, max 20)');
    const recent = alighted.slice(-20);
    if (!recent.length) {
        lines.push('(none)');
    } else {
        for (const p of recent) {
            lines.push(
                `#${p.id} ${floorLabel(p.origin)}→${floorLabel(p.dest)} ` +
                `out@${floorLabel(p.floor)} t=${p.alightTick}`
            );
        }
        if (alighted.length > 20) {
            lines.push(`… ${alighted.length - 20} earlier`);
        }
    }

    const upcoming = scenario.slice(scenarioCursor, scenarioCursor + 8);
    lines.push('', '## Upcoming arrivals (next 8)');
    if (!upcoming.length) {
        lines.push('(none)');
    } else {
        for (const e of upcoming) {
            lines.push(`t=${e.tick} ${floorLabel(e.origin)}→${floorLabel(e.dest)}`);
        }
    }

    lines.push('');
    return lines.join('\n');
}

async function copyDebugSnapshot() {
    const text = formatDebugSnapshot();
    const btn = document.getElementById('btn-copy-debug');
    const label = btn ? btn.textContent : 'Copy debug';
    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
        } else {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.left = '-9999px';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
        }
        if (btn) {
            btn.textContent = 'Copied';
            setTimeout(() => { btn.textContent = label; }, 1200);
        }
    } catch (err) {
        console.error(err);
        if (btn) {
            btn.textContent = 'Copy failed';
            setTimeout(() => { btn.textContent = label; }, 1500);
        }
    }
}

let uiMode = 'simple';

function isSimpleMode() {
    return uiMode === 'simple';
}

/** Swap text on [data-simple] elements; the advanced text is captured once as data-adv. */
function applyModeText(root = document) {
    root.querySelectorAll('[data-simple]').forEach(el => {
        if (el.dataset.adv == null) el.dataset.adv = el.textContent;
        el.textContent = isSimpleMode() ? el.dataset.simple : el.dataset.adv;
    });
}

function speedText(v) {
    return isSimpleMode() ? `${v} steps/s` : `${v} TPS`;
}

function refreshSimpleCopy() {
    const lede = document.getElementById('lede');
    if (lede) {
        if (lede.dataset.adv == null) lede.dataset.adv = lede.textContent;
        lede.textContent = isSimpleMode()
            ? `A ${floors}-floor ${BUILDING_TYPES[buildingType()].name} with ${elevatorCount} elevator${elevatorCount === 1 ? '' : 's'}. ` +
              'Pick a building, a time of day and where free elevators should wait, then press Start.'
            : lede.dataset.adv;
    }

    const desc = document.getElementById('strategy-desc');
    if (desc) desc.textContent = STRATEGY_SIMPLE_DESC[parkingStrategy] || '';

    const a = SIMPLE_ANSWERS[peakMode] || SIMPLE_ANSWERS.morning;
    const [rule, lobby] = BUILDING_TYPES[buildingType()].day;
    const pct = Math.round((1 - a.cover / a.lobby) * 100);
    const set = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
    };
    set('answer-kicker', a.kicker);
    set('answer-headline', pct > 0
        ? `One at the lobby, one in the middle: ${pct}% less waiting than with both at the lobby.`
        : `The exception: while people arrive for work, both at the lobby is better by ${(a.cover - a.lobby).toFixed(1)} s.`);
    set(
        'answer-detail',
        `${pct > 0 ? '' : 'One at the lobby and one in the middle: '}${a.cover.toFixed(1)} s on average, against ${a.lobby.toFixed(1)} s with both at the lobby and ` +
        `${a.stay.toFixed(1)} s if they stay where they stopped. ` +
        `Over the whole day it is ${rule.toFixed(1)} s against ${lobby.toFixed(1)} s. ` +
        '100 simulated days, 10 floors, 2 elevators.'
    );
    const tryBtn = document.getElementById('btn-answer-try');
    if (tryBtn) tryBtn.dataset.strategy = 'cover';
    set('traffic-note', BUILDING_TYPES[buildingType()].note);
}

function applyUiMode(mode, { persist = true } = {}) {
    uiMode = mode === 'advanced' ? 'advanced' : 'simple';
    document.documentElement.setAttribute('data-mode', uiMode);
    if (persist) {
        try { localStorage.setItem(UI_MODE_KEY, uiMode); } catch (_) { /* storage blocked */ }
    }
    const btn = document.getElementById('btn-mode');
    if (btn) btn.setAttribute('aria-pressed', uiMode === 'advanced' ? 'true' : 'false');

    // Simple view only offers the presets of each building; snap other regimes to the matching one.
    if (isSimpleMode() && !SIMPLE_PRESETS.includes(detectRegimePreset())) {
        applyRegimePreset(SIMPLE_PRESETS.includes(peakMode) ? peakMode : 'morning');
    }

    applyModeText();
    syncControlLabels();
    refreshSimpleCopy();
    updateDashboard();
}

function readControls() {
    floors = Number(document.getElementById('floors-range').value);
    elevatorCount = Number(document.getElementById('elevators-range').value);
    capacity = Number(document.getElementById('capacity-range').value);
    arrivalRate = Number(document.getElementById('arrival-range').value) / 100;
    interfloorRate = Number(document.getElementById('interfloor-range').value) / 100;
    doorDwell = Number(document.getElementById('dwell-range').value);
    targetPassengers = Number(document.getElementById('target-range').value);
    parkingStrategy = document.getElementById('strategy-select').value;
    const dispatchEl = document.getElementById('dispatch-select');
    hallDispatch = dispatchEl ? dispatchEl.value : 'sticky';
    peakMode = document.getElementById('peak-select').value;
    const seedInput = document.getElementById('seed-input');
    scenarioSeed = Number(seedInput.value) || 1;
    const tps = Number(document.getElementById('sim-speed').value);
    tickDelay = 1000 / tps;
}

function resetSimulation(opts = {}) {
    stopSim();
    readControls();
    ensureScenario(Boolean(opts.newScenario));
    resetRuntimeState();
    initBuildingDOM();
    render();
    updateDashboard();
    updatePlayLabel();
    refreshSimpleCopy();
    document.getElementById('btn-play').disabled = false;
    document.getElementById('btn-pause').disabled = true;
}

function startSim() {
    if (isRunning) return;
    readControls();
    ensureScenario(false);
    // If starting fresh after finish, replay same scenario
    if (completedCount >= targetPassengers || tickCount === 0) {
        resetRuntimeState();
        if (!buildingEl.children.length) initBuildingDOM();
        render();
        updateDashboard();
    }
    isRunning = true;
    intervalId = setInterval(gameLoop, tickDelay);
    document.getElementById('btn-play').disabled = true;
    document.getElementById('btn-pause').disabled = false;
    updatePlayLabel();
}

function stopSim() {
    isRunning = false;
    if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
    }
    document.getElementById('btn-play').disabled = false;
    document.getElementById('btn-pause').disabled = true;
    updatePlayLabel();
}

/** Run one strategy against the current scenario with no animation. */
function runHeadless(strategy) {
    parkingStrategy = strategy;
    resetRuntimeState();
    const guard = Math.max(20000, scenario[scenario.length - 1]?.tick * 20 || 20000);
    while (completedCount < targetPassengers && tickCount < guard) {
        simTick();
    }
    return { strategy, ...snapshotMetrics() };
}

function formatCompareSettings() {
    return [
        `seed ${scenarioSeed}`,
        `dispatch ${hallDispatch}`,
        peakMode,
        `interfloor ${Math.round(interfloorRate * 100)}%`,
        `dwell ${doorDwell}`,
        `${floors}F`,
        `${elevatorCount} cars`,
        `cap ${capacity}`,
        `arrival ${+(arrivalRate * 100).toFixed(1)}%`,
        `target ${targetPassengers}`,
        `${scenario.length} trips`,
    ].join(' · ');
}

function compareStrategies() {
    stopSim();
    readControls();
    ensureScenario(false);

    const savedStrategy = parkingStrategy;
    const results = STRATEGIES.map(runHeadless);

    // Restore selected strategy and visual reset for replay
    document.getElementById('strategy-select').value = savedStrategy;
    parkingStrategy = savedStrategy;
    resetRuntimeState();
    initBuildingDOM();
    render();
    updateDashboard();

    const bestWait = Math.min(...results.map(r => r.avgWait || Infinity));
    const bestEmpty = Math.min(...results.map(r => r.emptyTravel));
    const meanIdle = mean(results.map(r => r.idleFrac));
    const compareRegime = formatRegimeLine(
        meanIdle,
        stayBestGapFromStrategies(results, 'avgWait')
    );

    const tbody = document.querySelector('#compare-table tbody');
    tbody.innerHTML = '';
    for (const r of results) {
        const tr = document.createElement('tr');
        if (r.avgWait === bestWait) tr.classList.add('best-wait');
        if (r.completed < targetPassengers) tr.classList.add('incomplete');
        tr.innerHTML = `
            <td>${STRATEGY_LABELS[r.strategy]}</td>
            <td class="num">${r.avgWait.toFixed(1)}</td>
            <td class="num">${r.maxWait}</td>
            <td class="num ${r.emptyTravel === bestEmpty ? 'best-empty' : ''}">${r.emptyTravel}</td>
            <td class="num">${formatIdleFracPct(r.idleFrac)}</td>
            <td class="num">${r.ticks}</td>
            <td class="num">${r.completed}</td>
        `;
        tbody.appendChild(tr);
    }
    const regimeLine = document.getElementById('compare-regime');
    if (regimeLine) {
        regimeLine.textContent = compareRegime.text;
        regimeLine.dataset.regime = compareRegime.regime;
        regimeLine.hidden = false;
    }
    const settingsEl = document.getElementById('compare-settings');
    if (settingsEl) {
        settingsEl.textContent = formatCompareSettings();
        settingsEl.classList.add('compare-settings');
    }
    const panel = document.getElementById('compare-panel');
    panel.hidden = false;
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

let batchRows = [];
let batchRunning = false;
let lastBatchSummary = null;
let batchRankMetric = 'avgWait';

const RANK_METRICS = {
    avgWait: {
        label: 'avg wait',
        rowKey: 'avgWait',
        meanKey: 'meanWait',
        stdKey: 'stdWait',
        colIndex: 2,
    },
    maxWait: {
        label: 'max wait',
        rowKey: 'maxWait',
        meanKey: 'meanMaxWait',
        stdKey: 'stdMaxWait',
        colIndex: 4,
    },
    emptyTravel: {
        label: 'empty travel',
        rowKey: 'emptyTravel',
        meanKey: 'meanEmpty',
        stdKey: 'stdEmpty',
        colIndex: 5,
    },
    ticks: {
        label: 'ticks',
        rowKey: 'ticks',
        meanKey: 'meanTicks',
        stdKey: 'stdTicks',
        colIndex: 7,
    },
};

function mean(arr) {
    if (!arr.length) return 0;
    return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function stdev(arr) {
    if (arr.length < 2) return 0;
    const m = mean(arr);
    const v = arr.reduce((s, x) => s + (x - m) * (x - m), 0) / (arr.length - 1);
    return Math.sqrt(v);
}

function batchSettingsLine(n, baseSeed) {
    return [
        `N=${n}`,
        `seeds ${baseSeed}…${baseSeed + n - 1}`,
        `dispatch ${hallDispatch}`,
        peakMode,
        `interfloor ${Math.round(interfloorRate * 100)}%`,
        `dwell ${doorDwell}`,
        `${floors}F`,
        `${elevatorCount} cars`,
        `cap ${capacity}`,
        `arrival ${+(arrivalRate * 100).toFixed(1)}%`,
        `target ${targetPassengers}`,
    ].join(' · ');
}

function renderBatchSettings(n, baseSeed, regimeInfo) {
    const el = document.getElementById('batch-settings');
    if (!el) return;
    const chips = [
        `N=${n}`,
        `${baseSeed}–${baseSeed + n - 1}`,
        `dispatch ${hallDispatch}`,
        peakMode,
        `interfloor ${Math.round(interfloorRate * 100)}%`,
        `dwell ${doorDwell}`,
        `${floors}F`,
        `${elevatorCount} cars`,
        `cap ${capacity}`,
        `arrival ${+(arrivalRate * 100).toFixed(1)}%`,
        `target ${targetPassengers}`,
    ];
    const parts = chips.map(c => `<span class="chip">${c}</span>`);
    if (regimeInfo) {
        parts.push(
            `<span class="chip regime-chip" data-regime="${regimeInfo.regime}">${regimeInfo.text}</span>`
        );
    }
    el.innerHTML = parts.join('');
}

function setBatchProgress(done, total, label) {
    const wrap = document.getElementById('batch-progress-wrap');
    const fill = document.getElementById('batch-progress-fill');
    const text = document.getElementById('batch-progress');
    if (wrap) wrap.hidden = false;
    if (fill) fill.style.width = `${total ? Math.min(100, (done / total) * 100) : 0}%`;
    if (text) text.textContent = label;
}

function summarizeBatch(rows, metric = batchRankMetric) {
    const cfg = RANK_METRICS[metric] || RANK_METRICS.avgWait;
    const byStrategy = {};
    for (const s of STRATEGIES) {
        byStrategy[s] = {
            strategy: s,
            waits: [],
            maxWaits: [],
            empties: [],
            idleFracs: [],
            ticks: [],
            wins: 0,
            incomplete: 0,
            n: 0,
        };
    }

    const bySeed = {};
    for (const r of rows) {
        if (!bySeed[r.seed]) bySeed[r.seed] = [];
        bySeed[r.seed].push(r);
        const bucket = byStrategy[r.strategy];
        if (!bucket) continue;
        bucket.n++;
        bucket.waits.push(r.avgWait);
        bucket.maxWaits.push(r.maxWait);
        bucket.empties.push(r.emptyTravel);
        bucket.idleFracs.push(r.idleFrac);
        bucket.ticks.push(r.ticks);
        if (r.completed < r.target) bucket.incomplete++;
    }

    for (const seedRows of Object.values(bySeed)) {
        let best = Infinity;
        for (const r of seedRows) {
            const v = r[cfg.rowKey];
            if (v < best) best = v;
        }
        for (const r of seedRows) {
            if (r[cfg.rowKey] === best) byStrategy[r.strategy].wins++;
        }
    }

    const seedCount = Object.keys(bySeed).length || 1;
    const overallIdle = mean(rows.map(r => r.idleFrac));
    return STRATEGIES.map(s => {
        const b = byStrategy[s];
        return {
            strategy: s,
            meanWait: mean(b.waits),
            stdWait: stdev(b.waits),
            meanMaxWait: mean(b.maxWaits),
            stdMaxWait: stdev(b.maxWaits),
            meanEmpty: mean(b.empties),
            stdEmpty: stdev(b.empties),
            meanIdleFrac: mean(b.idleFracs),
            stdIdleFrac: stdev(b.idleFracs),
            meanTicks: mean(b.ticks),
            stdTicks: stdev(b.ticks),
            winRate: (b.wins / seedCount) * 100,
            incomplete: b.incomplete,
            n: b.n,
            metric,
            overallIdleFrac: overallIdle,
            overallRegime: regimeFromIdleFrac(overallIdle),
        };
    });
}

function formatBatchCsv(rows) {
    const header = [
        'seed', 'strategy', 'hallDispatch', 'peak', 'interfloor', 'dwell', 'floors', 'elevators',
        'capacity', 'arrival', 'target', 'trips', 'avgWait', 'maxWait',
        'emptyTravel', 'idleFrac', 'ticks', 'completed',
    ];
    const lines = [header.join(',')];
    for (const r of rows) {
        lines.push([
            r.seed, r.strategy, r.hallDispatch, r.peak, r.interfloor, r.dwell, r.floors, r.elevators,
            r.capacity, r.arrival, r.target, r.trips,
            r.avgWait.toFixed(4), r.maxWait, r.emptyTravel,
            r.idleFrac.toFixed(4), r.ticks, r.completed,
        ].join(','));
    }
    return lines.join('\n') + '\n';
}

function formatBatchSummaryText(summary, n, baseSeed) {
    const cfg = RANK_METRICS[batchRankMetric] || RANK_METRICS.avgWait;
    const overallIdle = summary[0] ? summary[0].overallIdleFrac : 0;
    const regimeLine = formatRegimeLine(
        overallIdle,
        stayBestGapFromStrategies(summary, 'meanWait')
    );
    const lines = [
        'Elevator Parking — batch summary',
        batchSettingsLine(n, baseSeed),
        regimeLine.text,
        `objective: minimize ${cfg.label}`,
        '',
        `Ranked by mean ${cfg.label}:`,
    ];
    const ranked = [...summary].sort((a, b) => a[cfg.meanKey] - b[cfg.meanKey]);
    ranked.forEach((s, i) => {
        lines.push(
            `${i + 1}. ${STRATEGY_LABELS[s.strategy]}  ` +
            `avgWait ${s.meanWait.toFixed(2)}±${s.stdWait.toFixed(2)}  ` +
            `maxWait ${s.meanMaxWait.toFixed(2)}  ` +
            `empty ${s.meanEmpty.toFixed(1)}  ` +
            `idle ${formatIdleFracPct(s.meanIdleFrac)}  ` +
            `ticks ${s.meanTicks.toFixed(1)}  ` +
            `win ${s.winRate.toFixed(0)}%  ` +
            `incomplete ${s.incomplete}`
        );
    });
    lines.push('');
    return lines.join('\n');
}

function downloadCsv(rows) {
    const blob = new Blob([formatBatchCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `elevator-batch-${scenarioSeed}-n${rows.length / STRATEGIES.length}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function renderBatchSummary(summary) {
    const tbody = document.querySelector('#batch-table tbody');
    if (!tbody) return;
    tbody.innerHTML = '';
    const cfg = RANK_METRICS[batchRankMetric] || RANK_METRICS.avgWait;
    const ranked = [...summary].sort((a, b) => a[cfg.meanKey] - b[cfg.meanKey]);

    const theadCells = document.querySelectorAll('#batch-table thead th');
    theadCells.forEach((th, idx) => {
        th.classList.toggle('is-objective', idx === cfg.colIndex);
    });

    if (summary[0]) {
        const n = summary[0].n;
        const baseSeed = batchRows.length ? batchRows[0].seed : scenarioSeed;
        const seedCount = batchRows.length / STRATEGIES.length;
        renderBatchSettings(
            seedCount || n,
            baseSeed,
            formatRegimeLine(
                summary[0].overallIdleFrac,
                stayBestGapFromStrategies(summary, 'meanWait')
            )
        );
    }

    ranked.forEach((s, i) => {
        const tr = document.createElement('tr');
        tr.classList.add(`rank-${i + 1}`);
        if (s.incomplete > 0) tr.classList.add('incomplete');
        const win = Math.max(0, Math.min(100, s.winRate));
        const cells = [
            `<td class="col-rank">${i + 1}</td>`,
            `<td><span class="strategy-name">${STRATEGY_LABELS[s.strategy]}</span></td>`,
            `<td class="num${batchRankMetric === 'avgWait' ? ' is-objective' : ''}">${s.meanWait.toFixed(2)}</td>`,
            `<td class="num">${s.stdWait.toFixed(2)}</td>`,
            `<td class="num${batchRankMetric === 'maxWait' ? ' is-objective' : ''}">${s.meanMaxWait.toFixed(1)}</td>`,
            `<td class="num${batchRankMetric === 'emptyTravel' ? ' is-objective' : ''}">${s.meanEmpty.toFixed(1)}</td>`,
            `<td class="num">${formatIdleFracPct(s.meanIdleFrac)}</td>`,
            `<td class="num${batchRankMetric === 'ticks' ? ' is-objective' : ''}">${s.meanTicks.toFixed(1)}</td>`,
            `<td class="col-win">
                <div class="win-cell">
                    <div class="win-bar" aria-hidden="true"><span style="width:${win}%"></span></div>
                    <span class="win-pct">${s.winRate.toFixed(0)}%</span>
                </div>
            </td>`,
            `<td class="num">${s.incomplete}</td>`,
        ];
        tr.innerHTML = cells.join('');
        tbody.appendChild(tr);
    });
}

function applyBatchRankMetric(metric) {
    if (!RANK_METRICS[metric]) return;
    batchRankMetric = metric;
    document.querySelectorAll('.rank-metric-btn').forEach(btn => {
        btn.classList.toggle('is-active', btn.dataset.metric === metric);
    });
    if (!batchRows.length) return;
    lastBatchSummary = summarizeBatch(batchRows, batchRankMetric);
    renderBatchSummary(lastBatchSummary);
}

function setBatchBusy(busy) {
    batchRunning = busy;
    const btn = document.getElementById('btn-batch');
    if (btn) btn.disabled = busy;
    const nInput = document.getElementById('batch-n');
    if (nInput) nInput.disabled = busy;
    document.getElementById('btn-compare').disabled = busy;
}

function yieldToUi() {
    return new Promise(resolve => setTimeout(resolve, 0));
}

async function runBatchCompare() {
    if (batchRunning) return;
    stopSim();
    readControls();

    const nInput = document.getElementById('batch-n');
    let n = nInput ? Number(nInput.value) : 100;
    if (!Number.isFinite(n)) n = 100;
    n = clamp(Math.floor(n), 1, 200);

    const baseSeed = scenarioSeed;
    const savedStrategy = parkingStrategy;
    const panel = document.getElementById('batch-panel');
    const progress = document.getElementById('batch-progress');
    const csvBtn = document.getElementById('btn-batch-csv');
    const copyBtn = document.getElementById('btn-batch-copy');

    batchRows = [];
    lastBatchSummary = null;
    if (csvBtn) csvBtn.disabled = true;
    if (copyBtn) copyBtn.disabled = true;
    renderBatchSettings(n, baseSeed);
    setBatchProgress(0, n, `Running seed 0 / ${n}…`);
    if (panel) {
        panel.hidden = false;
        panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    const tbody = document.querySelector('#batch-table tbody');
    if (tbody) tbody.innerHTML = '';

    setBatchBusy(true);

    try {
        for (let i = 0; i < n; i++) {
            scenarioSeed = baseSeed + i;
            const seedInput = document.getElementById('seed-input');
            if (seedInput) seedInput.value = String(scenarioSeed);
            scenarioKey = '';
            ensureScenario(true);

            const meta = {
                seed: scenarioSeed,
                hallDispatch,
                peak: peakMode,
                interfloor: Math.round(interfloorRate * 100),
                dwell: doorDwell,
                floors,
                elevators: elevatorCount,
                capacity,
                arrival: +(arrivalRate * 100).toFixed(1),
                target: targetPassengers,
                trips: scenario.length,
            };

            for (const strategy of STRATEGIES) {
                const m = runHeadless(strategy);
                batchRows.push({
                    ...meta,
                    strategy: m.strategy,
                    avgWait: m.avgWait,
                    maxWait: m.maxWait,
                    emptyTravel: m.emptyTravel,
                    idleFrac: m.idleFrac,
                    ticks: m.ticks,
                    completed: m.completed,
                });
            }

            setBatchProgress(i + 1, n, `Running seed ${i + 1} / ${n}…`);
            if (i % 2 === 1 || i === n - 1) await yieldToUi();
        }

        lastBatchSummary = summarizeBatch(batchRows, batchRankMetric);
        renderBatchSummary(lastBatchSummary);
        setBatchProgress(n, n, `Done · ${n} seeds · ${batchRows.length} rows`);
        if (csvBtn) csvBtn.disabled = false;
        if (copyBtn) copyBtn.disabled = false;
    } finally {
        document.getElementById('strategy-select').value = savedStrategy;
        parkingStrategy = savedStrategy;
        scenarioSeed = baseSeed;
        const seedInput = document.getElementById('seed-input');
        if (seedInput) seedInput.value = String(baseSeed);
        scenarioKey = '';
        ensureScenario(true);
        resetRuntimeState();
        initBuildingDOM();
        render();
        updateDashboard();
        updatePlayLabel();
        setBatchBusy(false);
    }
}

async function copyBatchSummary() {
    if (!lastBatchSummary || !batchRows.length) return;
    const n = batchRows.length / STRATEGIES.length;
    const baseSeed = batchRows[0].seed;
    const text = formatBatchSummaryText(lastBatchSummary, n, baseSeed);
    const btn = document.getElementById('btn-batch-copy');
    const label = btn ? btn.textContent : 'Copy summary';
    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
        } else {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.left = '-9999px';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
        }
        if (btn) {
            btn.textContent = 'Copied';
            setTimeout(() => { btn.textContent = label; }, 1200);
        }
    } catch (err) {
        console.error(err);
        if (btn) {
            btn.textContent = 'Copy failed';
            setTimeout(() => { btn.textContent = label; }, 1500);
        }
    }
}

function bindRange(id, valId, fmt) {
    const el = document.getElementById(id);
    const val = document.getElementById(valId);
    const sync = () => { val.textContent = fmt(el.value); };
    el.addEventListener('input', sync);
    sync();
}

bindRange('floors-range', 'floors-val', v => v);
bindRange('elevators-range', 'elevators-val', v => v);
bindRange('capacity-range', 'capacity-val', v => v);
bindRange('arrival-range', 'arrival-val', v => `${v}%`);
bindRange('interfloor-range', 'interfloor-val', v => `${v}%`);
bindRange('dwell-range', 'dwell-val', v => v);
bindRange('target-range', 'target-val', v => v);
bindRange('sim-speed', 'sim-speed-val', speedText);

document.getElementById('btn-play').addEventListener('click', () => {
    const needRebuild =
        floors !== Number(document.getElementById('floors-range').value) ||
        elevatorCount !== Number(document.getElementById('elevators-range').value);
    readControls();
    if (needRebuild) {
        ensureScenario(false);
        resetRuntimeState();
        initBuildingDOM();
        render();
        updateDashboard();
    }
    startSim();
});

document.getElementById('btn-pause').addEventListener('click', stopSim);

(function bindRewindHold() {
    const btn = document.getElementById('btn-rewind');
    if (!btn) return;
    let holdTimer = null;
    let holdInterval = null;
    let holding = false;
    let shiftHeld = false;

    function stepSize() {
        return shiftHeld ? 10 : 1;
    }

    function stopHold() {
        holding = false;
        if (holdTimer) {
            clearTimeout(holdTimer);
            holdTimer = null;
        }
        if (holdInterval) {
            clearInterval(holdInterval);
            holdInterval = null;
        }
    }

    function doRewind() {
        if (btn.disabled || tickCount <= 0) {
            stopHold();
            return;
        }
        rewindTicks(stepSize());
        if (tickCount <= 0) stopHold();
    }

    btn.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        shiftHeld = e.shiftKey;
        holding = true;
        doRewind();
        holdTimer = setTimeout(() => {
            if (!holding) return;
            holdInterval = setInterval(doRewind, 70);
        }, 280);
        try { btn.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    });

    btn.addEventListener('pointerup', stopHold);
    btn.addEventListener('pointercancel', stopHold);
    btn.addEventListener('pointerleave', stopHold);
    btn.addEventListener('lostpointercapture', stopHold);
    window.addEventListener('blur', stopHold);
    window.addEventListener('keydown', (e) => { if (e.key === 'Shift') shiftHeld = true; });
    window.addEventListener('keyup', (e) => { if (e.key === 'Shift') shiftHeld = false; });
})();

document.getElementById('btn-step').addEventListener('click', stepForward);
document.getElementById('btn-reset').addEventListener('click', () => resetSimulation({ newScenario: false }));
document.getElementById('btn-copy-debug').addEventListener('click', () => { copyDebugSnapshot(); });
document.getElementById('btn-new-scenario').addEventListener('click', () => {
    const next = (Math.floor(Math.random() * 90000) + 10000);
    document.getElementById('seed-input').value = String(next);
    scenarioSeed = next;
    resetSimulation({ newScenario: true });
});
document.getElementById('btn-path-compare')?.addEventListener('click', () => {
    document.getElementById('btn-compare')?.click();
});
document.getElementById('btn-path-batch')?.addEventListener('click', () => {
    const nInput = document.getElementById('batch-n');
    if (nInput) nInput.value = '100';
    document.getElementById('btn-batch')?.click();
});

document.querySelectorAll('.regime-preset').forEach(btn => {
    btn.addEventListener('click', () => {
        applyRegimePreset(btn.dataset.preset);
    });
});

document.getElementById('btn-compare').addEventListener('click', compareStrategies);
document.getElementById('btn-compare-close').addEventListener('click', () => {
    document.getElementById('compare-panel').hidden = true;
});
document.getElementById('btn-batch').addEventListener('click', () => { runBatchCompare(); });
document.getElementById('btn-batch-close').addEventListener('click', () => {
    document.getElementById('batch-panel').hidden = true;
});
document.getElementById('btn-batch-csv').addEventListener('click', () => {
    if (batchRows.length) downloadCsv(batchRows);
});
document.getElementById('btn-batch-copy').addEventListener('click', () => { copyBatchSummary(); });
document.querySelectorAll('.rank-metric-btn').forEach(btn => {
    btn.addEventListener('click', () => applyBatchRankMetric(btn.dataset.metric));
});

document.getElementById('strategy-select').addEventListener('change', () => {
    parkingStrategy = document.getElementById('strategy-select').value;
    refreshSimpleCopy();
});

document.getElementById('btn-mode')?.addEventListener('click', () => {
    applyUiMode(isSimpleMode() ? 'advanced' : 'simple');
});

document.getElementById('btn-answer-try')?.addEventListener('click', (e) => {
    const strategy = e.currentTarget.dataset.strategy;
    const sel = document.getElementById('strategy-select');
    if (strategy && sel) sel.value = strategy;
    resetSimulation({ newScenario: false });
    startSim();
    document.getElementById('building')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});

document.getElementById('peak-select').addEventListener('change', () => {
    peakMode = document.getElementById('peak-select').value;
});

document.querySelectorAll('.building-type').forEach(btn => {
    btn.addEventListener('click', () => applyRegimePreset(BUILDING_TYPES[btn.dataset.type].presets[0]));
});

document.getElementById('seed-input').addEventListener('change', () => {
    scenarioSeed = Number(document.getElementById('seed-input').value) || 1;
    resetSimulation({ newScenario: true });
});

document.getElementById('sim-speed').addEventListener('input', () => {
    const tps = Number(document.getElementById('sim-speed').value);
    tickDelay = 1000 / tps;
    if (isRunning) {
        clearInterval(intervalId);
        intervalId = setInterval(gameLoop, tickDelay);
    }
});

// Traffic inputs invalidate scenario on next ensure
['floors-range', 'elevators-range', 'arrival-range', 'interfloor-range', 'target-range', 'peak-select'].forEach(id => {
    document.getElementById(id).addEventListener('change', () => {
        if (!isRunning) {
            readControls();
            updateRegimePresetButtons();
            // elevators-only change shouldn't rebuild passenger OD — but floors/arrival/peak/interfloor/target should
            const trafficChanged = id !== 'elevators-range';
            if (trafficChanged) scenarioKey = '';
            resetSimulation({ newScenario: trafficChanged });
        }
    });
});

document.getElementById('mobile-toggle').addEventListener('click', () => {
    const controls = document.getElementById('sim-controls');
    const open = controls.classList.toggle('open');
    document.getElementById('mobile-toggle').setAttribute('aria-expanded', open ? 'true' : 'false');
});

try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('embed') === '1' || window.self !== window.top) {
        document.documentElement.classList.add('embed');
    }
} catch (_) {
    document.documentElement.classList.add('embed');
}

/** Headless API for CLI benchmarks (Node, see tools/sim-loader.mjs). */
globalThis.ElevatorSim = {
    STRATEGIES,
    STRATEGY_LABELS,
    applySettings(opts = {}) {
        if (opts.floors != null) {
            floors = opts.floors;
            const el = document.getElementById('floors-range');
            if (el) el.value = String(floors);
        }
        if (opts.elevatorCount != null) {
            elevatorCount = opts.elevatorCount;
            const el = document.getElementById('elevators-range');
            if (el) el.value = String(elevatorCount);
        }
        if (opts.capacity != null) {
            capacity = opts.capacity;
            const el = document.getElementById('capacity-range');
            if (el) el.value = String(capacity);
        }
        if (opts.arrivalRate != null) {
            arrivalRate = opts.arrivalRate;
            const el = document.getElementById('arrival-range');
            if (el) el.value = String(+(arrivalRate * 100).toFixed(1));
        }
        if (opts.interfloorRate != null) {
            interfloorRate = opts.interfloorRate;
            const el = document.getElementById('interfloor-range');
            if (el) el.value = String(Math.round(interfloorRate * 100));
        }
        if (opts.doorDwell != null) {
            doorDwell = opts.doorDwell;
            const el = document.getElementById('dwell-range');
            if (el) el.value = String(doorDwell);
        }
        if (opts.targetPassengers != null) {
            targetPassengers = opts.targetPassengers;
            const el = document.getElementById('target-range');
            if (el) el.value = String(targetPassengers);
        }
        if (opts.peakMode != null) {
            peakMode = opts.peakMode;
            const el = document.getElementById('peak-select');
            if (el) el.value = peakMode;
        }
        if (opts.hallDispatch != null) {
            hallDispatch = opts.hallDispatch;
            const el = document.getElementById('dispatch-select');
            if (el) el.value = hallDispatch;
        }
        if (opts.parkingStrategy != null) {
            parkingStrategy = opts.parkingStrategy;
            const el = document.getElementById('strategy-select');
            if (el) el.value = parkingStrategy;
        }
        if (opts.scenarioSeed != null) {
            scenarioSeed = opts.scenarioSeed;
            const el = document.getElementById('seed-input');
            if (el) el.value = String(scenarioSeed);
        }
        scenarioKey = '';
    },
    STEP_SECONDS,
    /** Where the cars are now, and whether each is free. For experiments that call this from `plan`. */
    cars() {
        return elevators.map(e => ({ floor: e.floor, free: !hasWork(e) && (e.state === 'IDLE' || e.state === 'PARKING') }));
    },
    /** Run one strategy on a given list of trips ({ tick, origin, dest }), e.g. a whole weekday. */
    runScenario({ strategy, trips, plan = null }) {
        stopSim();
        scenario = trips;
        targetPassengers = trips.length;
        dayPlan = plan;
        const m = runHeadless(strategy);
        dayPlan = null;
        scenarioKey = '';
        return { ...m, riders: alighted.map(p => ({ origin: p.origin, arriveTick: p.arriveTick, wait: p.boardTick - p.arriveTick })) };
    },
    runBatchSync({ n = 100, baseSeed = 42 } = {}) {
        stopSim();
        const rows = [];
        for (let i = 0; i < n; i++) {
            scenarioSeed = baseSeed + i;
            const seedInput = document.getElementById('seed-input');
            if (seedInput) seedInput.value = String(scenarioSeed);
            scenarioKey = '';
            ensureScenario(true);
            const meta = {
                seed: scenarioSeed,
                hallDispatch,
                peak: peakMode,
                interfloor: Math.round(interfloorRate * 100),
                dwell: doorDwell,
                floors,
                elevators: elevatorCount,
                capacity,
                arrival: +(arrivalRate * 100).toFixed(1),
                target: targetPassengers,
                trips: scenario.length,
            };
            for (const strategy of STRATEGIES) {
                const m = runHeadless(strategy);
                rows.push({
                    ...meta,
                    strategy: m.strategy,
                    avgWait: m.avgWait,
                    maxWait: m.maxWait,
                    emptyTravel: m.emptyTravel,
                    idleFrac: m.idleFrac,
                    ticks: m.ticks,
                    completed: m.completed,
                });
            }
        }
        const summary = summarizeBatch(rows, 'avgWait');
        return {
            rows,
            summary,
            csv: formatBatchCsv(rows),
            text: formatBatchSummaryText(summary, n, baseSeed),
        };
    },
};

resetSimulation({ newScenario: true });
updateRegimePresetButtons();
applyUiMode(document.documentElement.getAttribute('data-mode'), { persist: false });
