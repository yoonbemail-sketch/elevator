# Notes on the elevator experiments

한국어: [INSIGHTS.ko.md](INSIGHTS.ko.md)

## What I tested

A [common rule](https://www.elevator.tr/en/glossary/duplex-control) for two-elevator buildings says: when they are idle, keep one at the lobby and one at an intermediate floor. I wanted to know how close that comes to the best choice, and when it stops working.

**The simple rule, for any number of elevators:** one at the lobby, the rest evenly spaced. With N elevators and F floors, elevator i waits at floor 1 + i × F / N, rounded down, for i = 0 to N − 1. For 20 floors that is 1 and 11 with two elevators, and 1, 6, 11 and 16 with four. A free elevator goes to the nearest of these floors that no other free elevator holds.

## Two elevators: every pair of floors

I tried every pair of waiting floors, chose the best pair on 20 simulated weekdays, and compared it with the rule on 100 other weekdays. Seconds, from [`two-elevators.csv`](benchmarks/placements/two-elevators.csv).

| Building | Pairs | Rule | Best pair | Best minus rule | Model | Model minus rule | Both at lobby |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 floors, 150 residents | 55 | 2.52 (1, 6) | 2.47 (1, 7) | −0.05 ±0.01 | 2.47 (1, 7) | −0.05 ±0.01 | 4.69 |
| 12 floors, 200 residents | 78 | 3.47 (1, 7) | 3.41 (1, 8) | −0.06 ±0.02 | 3.41 (1, 8) | −0.06 ±0.02 | 5.82 |
| 15 floors, 250 residents | 120 | 5.17 (1, 8) | 5.09 (1, 10) | −0.07 ±0.03 | 5.09 (1, 10) | −0.07 ±0.03 | 7.61 |
| 20 floors, 300 residents | 210 | 8.45 (1, 11) | 8.48 (1, 10) | +0.03 ±0.04 | 8.62 (1, 14) | +0.17 ±0.05 | 11.10 |
| 30 floors, 300 residents, 1 s a floor | 465 | 8.38 (1, 16) | 8.39 (1, 15) | +0.01 ±0.03 | 8.66 (1, 20) | +0.27 ±0.06 | 10.79 |

- The best pair always has one elevator at the lobby.
- In the taller buildings the "best" pair was no better than the rule on the new days. It only looked best by chance.
- The second floor does not need to be exact. In the 20-floor building, any floor from 9 to 14 is within 0.2 seconds of the best ([`second-elevator.csv`](benchmarks/placements/second-elevator.csv)).

## Why the model does no better

The model puts the nearest elevator as close as possible to the **next call**. It assumes that both elevators are free and in place. I split the calls by what the elevators were doing when each one came ([`why.csv`](benchmarks/placements/why.csv), 20 floors):

| When the call comes | Share of calls | Rule (1, 11) | Model (1, 14) |
| --- | ---: | ---: | ---: |
| Both waiting at their floors | 40% | 3.36 | **2.98** |
| Both free, one still on its way | 9% | 7.31 | **6.98** |
| One is busy | 37% | **10.18** | 11.03 |
| Both are busy | 14% | **19.63** | 19.73 |

The model wins where its assumption holds. When one elevator is busy, the other is alone, and floor 14 is far from the lobby, where 43% of trips start. In the 10-floor building both are in place for about 75% of calls, so there the model does slightly better than the rule.

[Brand and Nikovski](https://merl.com/publications/docs/TR2004-044.pdf) (2004) make the same point about traffic from the lobby: if only the next call counts, one elevator at the lobby always looks like enough, and the lobby is empty for the call after it. [Parlar, Moosa and Ou](https://ink.library.smu.edu.sg/lkcsb_research/883) (2006) solve the two-elevator problem with a policy that depends on where both elevators are. I read only the abstract of that one.

## One weekday in two buildings

100 simulated weekdays, 20 floors, from [`two-elevators/summary.json`](benchmarks/two-elevators/summary.json) and [`four-elevators/summary.json`](benchmarks/four-elevators/summary.json).

| Two elevators, 300 residents | Average wait | Lobby riders | Upstairs riders | Waits over 30 s | Floors a day |
| --- | ---: | ---: | ---: | ---: | ---: |
| Stay where they stopped | 11.6 s | 8.3 s | 14.1 s | 77 | 13,471 |
| Both at the lobby | 11.1 s | 2.6 s | 17.5 s | 85 | 16,980 |
| **Simple rule** | **8.5 s** | 4.5 s | 11.5 s | 50 | 16,284 |
| New floors at every change | 7.4 s | 3.8 s | 10.2 s | 43 | 20,756 |

| Four elevators, 760 residents | Average wait | Lobby riders | Upstairs riders | Waits over 30 s | Floors a day |
| --- | ---: | ---: | ---: | ---: | ---: |
| Stay where they stopped | 9.0 s | 5.4 s | 11.7 s | 140 | 29,111 |
| All at the lobby | 9.5 s | 0.8 s | 16.2 s | 190 | 38,143 |
| **Simple rule** | **5.3 s** | 3.5 s | 6.7 s | 47 | 36,180 |
| New floors at every change | 4.2 s | 1.8 s | 6.0 s | 37 | 50,634 |

With four elevators I tried all 8,855 sets of floors: each on 3 days, then the best 300 on 20 days. On the 100 test days, the winner (1, 7, 12, 17) was no faster than the rule (0.00 ±0.03 seconds). The model's floors (1, 6, 11, 17) were not either (−0.01 ±0.02). See [`four-elevators.json`](benchmarks/placements/four-elevators.json).

The passengers change through the day, and the rule stays the same. Two elevators, seconds:

| Time of day | Trips from the lobby | Stay | Both at lobby | Rule |
| --- | ---: | ---: | ---: | ---: |
| Morning, 6–10 | 20% | 13.8 | 15.0 | **10.4** |
| Daytime, 10–16 | 40% | 10.5 | 11.1 | **7.9** |
| Evening, 16–19:15 | 53% | 11.9 | 10.7 | **9.4** |
| Late evening, 19:15–24 | 71% | 10.1 | 5.0 | **4.0** |

As a check, I also changed the waiting floors by the clock, using the best floors I found for each period on other days. It saves only 0.3 seconds more with either two or four elevators, so the fixed rule loses little.

## When the rule breaks

The two-elevator building with one thing changed, 20 weekdays each, from [`cases.csv`](benchmarks/sensitivity/cases.csv). Change against keeping all of them at the lobby.

| Case | Wait | Travel |
| --- | ---: | ---: |
| No change | −22% | −4% |
| Half the residents | −39% | −3% |
| 1.5 times the residents | −14% | −5% |
| Twice the residents | −8% | −5% |
| Busiest measured building at every hour | −13% | −5% |
| Stops take 3 seconds | −29% | −2% |
| Stops take 13 seconds | −16% | −6% |
| People arrive in groups of 1 to 4 | −41% | −16% |
| Calls reassigned at every step | −23% | −5% |
| 3 elevators, 500 residents | −37% | −5% |
| 6 elevators, 1,000 residents | −60% | −3% |
| 25% of trips start at the lobby | −28% | −1% |
| 54% of trips start at the lobby | −17% | −6% |
| 63% of trips start at the lobby | −8% | −7% |
| **73% of trips start at the lobby** | **+8%** | −8% |
| **82% of trips start at the lobby** | **+29%** | −8% |

- **Almost everyone gets on at the lobby.** Above about 70% of a whole day's trips, keep them all there. In an apartment building this is unlikely, because people who come home also go out. Late in the evening the share is 71%, but only about 25 people ride in an hour, so one elevator at the lobby is enough.
- **Too busy.** When elevators are rarely idle, it matters little where they wait.

## The optimization model

`tools/optimize_parking.py` solves a **p-median** problem for every building height, number of free elevators and time of day.

```text
w_i   = chance that the next call comes from floor i
        (a measured share at the lobby, the rest spread evenly upstairs)
y_j   ∈ {0,1}  an elevator waits at floor j
x_ij  ∈ [0,1]  calls from floor i are served from floor j

min   Σ_i Σ_j  w_i · |i − j| · x_ij      expected floors from the nearest elevator to the next call
s.t.  Σ_j x_ij = 1       for all i        every floor is served
      x_ij ≤ y_j         for all i, j     only from a floor where an elevator waits
      Σ_j y_j = k                         k elevators
```

It can run as an integer program in Gurobi or as an exact dynamic program that needs no licence. The table in this version was made with the dynamic program. I checked that method against the first version's Gurobi table: the optimum is the same in all 792 cases (`python tools/optimize_parking.py --compare <old table>`).

## What changed since the first version

The first version (November 2026) said that sending elevators to the lobby cut the evening wait by 74%.

- **The traffic was a guess.** I assumed that 90% of evening trips start at the lobby. In the measured buildings it is 53% from 4 pm to 7:15 pm.
- **The comparison was too easy.** 74% was against elevators that never move. Two other rules were within 0.15 seconds of the lobby rule.
- **Two errors in the code.** An empty elevator already on its way to a rider counted as busy, so another one could take the call and both lost time. And a call one floor away counted as no wait at all. That second error made floor 2 look better than the lobby as a waiting floor.

The old results are in the git history before December 2026.

## Limits

- **Simulation only.** Nobody has tried this in a real building here.
- **Averages of four buildings**, in Finland, France, Singapore and Hong Kong. A Toronto condo may differ.
- **Times are simple.** 1.6 seconds a floor and 8 seconds a stop, with no acceleration and no doors held open. Real waits are longer, so compare the rules, not the seconds.
- **Calls are assigned with a simple cost**, not with predicted arrival times as in modern controllers.
- **Floors travelled are not electricity.** A full elevator going down can use less than an empty one.

**Next step:** a week of call logs from one real building. The share of trips that start at the lobby would show whether the rule fits there.
