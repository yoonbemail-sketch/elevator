#!/usr/bin/env python3
"""
Best waiting floors for free elevators (p-median).

For each traffic period, building height F and number of free cars k, choose k
floors that minimize the expected distance (floors) from the nearest waiting car
to the next call. Trip origins follow pickOrigin() in script.js: a share p at the
lobby, the rest spread evenly over floors 2..F.

    min   sum_i sum_j w_i * |i - j| * x_ij
    s.t.  sum_j x_ij = 1            for every origin floor i
          x_ij <= y_j               for every i, j
          sum_j y_j = k
          x_ij >= 0, y_j in {0,1}

Two solvers give the same optimum:
  gurobi  the integer program above (needs gurobipy and a licence)
  dp      an exact dynamic program. On a line each car serves a run of floors,
          so the best split can be found one car at a time. Needs only Python.

Usage:
    python tools/optimize_parking.py                    # dp, writes data/optimized-parking.{json,js}
    python tools/optimize_parking.py --solver gurobi
    python tools/optimize_parking.py --compare old.json # check dp against a saved table, write nothing
"""
from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

LOBBY = 1

# Share of trips that start at the lobby. The same numbers as TRAFFIC_MIX in script.js,
# from data/traffic-profile.csv (measured in four apartment buildings, Siikonen 2013).
# "allday" is the average over 6:00-24:00, used by the Cover strategy.
LOBBY_SHARE = {
    "morning": 0.20,
    "midday": 0.40,
    "evening": 0.53,
    "late": 0.71,
    "allday": 0.43,
    # an office (data/office-traffic.csv) and a department store (assumed), for the simulator
    "office-morning": 0.85,
    "office-lunch": 0.47,
    "office-evening": 0.11,
    "store-opening": 0.49,
    "store-afternoon": 0.34,
    "store-closing": 0.23,
}

# UI ranges in index.html (floors-range 8..40, elevators-range 1..8)
DEFAULT_MIN_FLOORS = 8
DEFAULT_MAX_FLOORS = 40
DEFAULT_MAX_K = 8


def origin_weights(lobby: float, floors: int) -> dict[int, float]:
    upper = (1.0 - lobby) / (floors - 1)
    return {f: (lobby if f == LOBBY else upper) for f in range(1, floors + 1)}


def solve_dp(weights: dict[int, float], max_k: int) -> dict[str, dict]:
    n = len(weights)
    w = [0.0] + [weights[f] for f in range(1, n + 1)]
    # serve[a][b] = (cost, floor) of one car serving floors a..b from its best floor
    serve = [[(0.0, 0)] * (n + 1) for _ in range(n + 2)]
    for a in range(1, n + 1):
        for b in range(a, n + 1):
            serve[a][b] = min(
                (round(sum(w[i] * abs(i - j) for i in range(a, b + 1)), 12), j) for j in range(a, b + 1)
            )
    inf = float("inf")
    best = [0.0] + [inf] * n
    choice: list[list[int]] = [[]]
    out: dict[str, dict] = {}
    for k in range(1, min(max_k, n) + 1):
        now, pick = [inf] * (n + 1), [0] * (n + 1)
        for b in range(k, n + 1):
            now[b], pick[b] = min((round(best[a - 1] + serve[a][b][0], 12), a) for a in range(k, b + 1))
        choice.append(pick)
        best = now
        chosen, b = [], n
        for q in range(k, 0, -1):
            a = choice[q][b]
            chosen.append(serve[a][b][1])
            b = a - 1
        out[str(k)] = {"floors": sorted(chosen), "expectedDistance": round(best[n], 6)}
    return out


def solve_gurobi(weights: dict[int, float], max_k: int, env) -> dict[str, dict]:
    import gurobipy as gp
    from gurobipy import GRB

    floors = sorted(weights)
    m = gp.Model("p_median_parking", env=env)
    y = m.addVars(floors, vtype=GRB.BINARY, name="park")
    x = m.addVars(floors, floors, lb=0.0, ub=1.0, name="serve")
    m.setObjective(
        gp.quicksum(weights[i] * abs(i - j) * x[i, j] for i in floors for j in floors),
        GRB.MINIMIZE,
    )
    m.addConstrs((x.sum(i, "*") == 1 for i in floors), name="cover")
    m.addConstrs((x[i, j] <= y[j] for i in floors for j in floors), name="link")
    card = m.addConstr(y.sum() == 1, name="k_cars")
    out = {}
    for k in range(1, min(max_k, len(floors)) + 1):
        card.RHS = k
        m.optimize()
        if m.Status != GRB.OPTIMAL:
            raise RuntimeError(f"F={len(floors)} k={k}: status {m.Status}")
        out[str(k)] = {
            "floors": sorted(j for j in y if y[j].X > 0.5),
            "expectedDistance": round(m.ObjVal, 6),
        }
    return out


def compare(path: str) -> None:
    """Solve every case of a saved table with the dp and report any difference in the optimum."""
    old = json.loads(Path(path).read_text())
    cases = worse = 0
    for period, by_floors in old["solutions"].items():
        lobby = old["originMix"][period]["lobby"]
        for floors, by_k in by_floors.items():
            mine = solve_dp(origin_weights(lobby, int(floors)), max(map(int, by_k)))
            for k, entry in by_k.items():
                cases += 1
                if abs(entry["expectedDistance"] - mine[k]["expectedDistance"]) > 2e-6:
                    worse += 1
                    print("differs", period, floors, k, entry, mine[k])
    print(f"{cases} cases from {old['solver']}: {cases - worse} have the same optimum, {worse} differ")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--solver", choices=["dp", "gurobi"], default="dp")
    ap.add_argument("--compare", metavar="TABLE")
    ap.add_argument("--out-dir", default=str(Path(__file__).resolve().parent.parent / "data"))
    ap.add_argument("--min-floors", type=int, default=DEFAULT_MIN_FLOORS)
    ap.add_argument("--max-floors", type=int, default=DEFAULT_MAX_FLOORS)
    ap.add_argument("--max-k", type=int, default=DEFAULT_MAX_K)
    args = ap.parse_args()

    if args.compare:
        compare(args.compare)
        return

    env, solver = None, "exact dynamic program"
    if args.solver == "gurobi":
        import gurobipy as gp

        env = gp.Env(empty=True)
        env.setParam("OutputFlag", 0)
        env.setParam("Threads", 1)  # deterministic tie-breaking across machines
        env.start()
        solver = "gurobi " + ".".join(map(str, gp.gurobi.version()))

    solutions: dict[str, dict] = {}
    for period, lobby in LOBBY_SHARE.items():
        solutions[period] = {}
        for floors in range(args.min_floors, args.max_floors + 1):
            weights = origin_weights(lobby, floors)
            solutions[period][str(floors)] = (
                solve_gurobi(weights, args.max_k, env) if env else solve_dp(weights, args.max_k)
            )
        sample = solutions[period].get("20", {}).get("4")
        if sample:
            print(f"{period:8s} F=20 k=4: {sample['floors']}  expected distance {sample['expectedDistance']:.3f}")

    data = {
        "model": "p-median",
        "objective": "min expected |origin - nearest parked car| (floors)",
        "generatedBy": "tools/optimize_parking.py",
        "generatedAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "solver": solver,
        "originMix": {p: {"lobby": s, "upperUniform": round(1 - s, 6)} for p, s in LOBBY_SHARE.items()},
        "floorsRange": [args.min_floors, args.max_floors],
        "maxK": args.max_k,
        "solutions": solutions,
    }

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(data, separators=(",", ":"))
    (out_dir / "optimized-parking.json").write_text(payload + "\n")
    (out_dir / "optimized-parking.js").write_text(
        "// Generated by tools/optimize_parking.py, a mirror of optimized-parking.json "
        "for file:// loading. Do not edit.\n"
        f"globalThis.OPTIMIZED_PARKING_DATA = {payload};\n"
    )
    print(f"wrote {out_dir / 'optimized-parking.json'} and .js mirror")


if __name__ == "__main__":
    main()
