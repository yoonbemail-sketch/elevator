# Notes on the elevator experiments

한국어: [INSIGHTS.ko.md](INSIGHTS.ko.md)

## What I tested

A [common rule](https://www.elevator.tr/en/glossary/duplex-control) for two-elevator buildings says: when they are idle, keep one at the lobby and one at an intermediate floor. I wanted to know how close that comes to the best choice, and when it stops working.

**The simple rule, for any number of elevators:** one at the lobby, the rest evenly spaced. With N elevators and F floors, elevator i waits at floor 1 + i × F / N, rounded down, for i = 0 to N − 1. For 20 floors that is 1 and 11 with two elevators, and 1, 6, 11 and 16 with four. A free elevator goes to the nearest of these floors that no other free elevator holds.

## Three kinds of building

Does the rule only fit apartments? I ran the same 10-floor building with two elevators and about 1,000 trips a day as apartments, an office and a department store. For each one I tried all 55 pairs of floors, chose the best on 20 days and tested it on 100 others. Seconds, from [`buildings/summary.csv`](benchmarks/buildings/summary.csv):

| Building | From the lobby | Stay | Both at lobby | Rule (1, 6) | Best pair | Best minus rule | Wait vs both at lobby | Travel vs both at lobby | Travel vs stay |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Apartments, 300 residents | 43% | 5.25 | 5.17 | **3.51** | 3.49 (1, 7) | −0.02 ±0.02 | −32% | −5% | +23% |
| Office, 170 people | 49% | 5.99 | 5.13 | **4.16** | 4.16 (1, 6) | 0.00 ±0.00 | −19% | −4% | +20% |
| Store (assumed) | 33% | 6.55 | 7.09 | **5.49** | 5.49 (1, 6) | 0.00 ±0.00 | −23% | −12% | +21% |

In the office and the store, the rule was the best pair. It beat "both at the lobby" and "stay" on all 100 days in each building.

**The passengers change through the day, and the rule stays the same** ([`periods.csv`](benchmarks/buildings/periods.csv)):

| Building | Time of day | Trips a day | From the lobby | Stay | Both at lobby | Rule |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Apartments | Morning, 6–10 | 214 | 20% | 6.34 | 7.04 | **4.28** |
| Apartments | Daytime, 10–16 | 361 | 39% | 4.72 | 5.29 | **3.29** |
| Apartments | Evening, 16–19:15 | 298 | 53% | 5.25 | 4.79 | **3.92** |
| Apartments | Late evening, 19:15–24 | 119 | 71% | 4.85 | 2.43 | **1.72** |
| Office | Morning, 7–10 | 217 | 85% | 6.63 | **2.34** | 3.51 |
| Office | Late morning, 10–12 | 124 | 51% | 4.50 | 4.38 | **3.07** |
| Office | Lunch, 12–14 | 261 | 47% | 6.13 | 5.94 | **5.18** |
| Office | Afternoon, 14–17 | 207 | 44% | 4.89 | 5.00 | **3.43** |
| Office | Evening, 17–19 | 153 | 11% | 7.55 | 8.16 | **5.43** |
| Office | Late evening, 19–22 | 33 | 19% | 5.60 | 6.58 | **2.67** |
| Store | Opening, 10–12 | 79 | 49% | 4.82 | 4.44 | **2.76** |
| Store | Afternoon, 12–18 | 749 | 34% | 6.91 | 7.37 | **6.01** |
| Store | Closing, 18–21 | 167 | 23% | 5.69 | 7.01 | **4.37** |

The rule loses in one place, when people arrive at the office. As a check, I kept both elevators at the lobby until 10:00 there and used the rule after that. It saves 0.26 ±0.02 seconds more over the day.

**Why the whole day is safe.** People who ride up also ride down. So over a day the trips that start at the lobby and the trips that end there are about equal, and neither can be much more than half. The share only passes that if people go up by elevator and leave another way.

**Where the passengers come from**

- **Apartments:** measured, from the table in [data/README.md](data/README.md).
- **Office:** counted, by Peters and Evans in [Measuring and Simulating Elevator Passengers in Existing Buildings](https://download.peters-research.com/library/Measuring_and_Simulating_Elevator_Passengers_in_Existing_Buildings.pdf) (2008). They print a table for one half hour and the three peaks, and charts for the whole day. I read the charts by computer. At 9:00 I get 97 people going up in 5 minutes, and their table gives 97. At the lunch peak I get 9.3% of the people in the building in 5 minutes, and their table gives 9.4%. The two totals for the day, 4,103 up and 4,082 down, also fit together. One row of their table (9:15) repeats the 8:45 row and does not fit their own chart, so I used the chart.
- **Store:** assumed. I looked in English, Korean, Japanese and Chinese and found no published count of elevator trips in a store. Shoppers come in between 10:00 and 20:00, most around 15:00, and stay about an hour. Indoor positioning in [two malls in China](https://www.mdpi.com/2220-9964/9/11/629) shows a similar Saturday peak and stay in one of them. Each shopper rides up from the ground floor, visits one, two or three floors, and rides down.

**One thing changed at a time**, 20 days each ([`cases.csv`](benchmarks/buildings/cases.csv)):

| Case | From the lobby | Both at lobby | Rule | Change |
| --- | ---: | ---: | ---: | ---: |
| Apartments: 10 floors, 300 residents | 44% | 5.08 | 3.52 | −31% ±1.1 |
| Apartments: half as busy | 44% | 4.66 | 2.52 | −46% ±1.7 |
| Apartments: twice as busy | 43% | 6.67 | 5.77 | −13% ±1.1 |
| Office: 10 floors, 170 people | 48% | 5.22 | 4.22 | −19% ±1.7 |
| Office: half as busy | 48% | 4.52 | 2.82 | −38% ±1.4 |
| Office: twice as busy | 49% | 7.55 | 7.22 | −4% ±1.6 |
| Office: 6 floors | 48% | 3.11 | 2.46 | −21% ±1.6 |
| Office: 15 floors | 48% | 8.08 | 6.80 | −16% ±1.4 |
| Office: 20% of trips between floors | 40% | 5.91 | 4.49 | −24% ±1.3 |
| Office: the second surveyed building, where many take the stairs | 47% | 6.49 | 5.76 | −11% ±1.9 |
| Office: people arrive in groups of 1 to 4 | 48% | 4.69 | 2.89 | −38% ±2.2 |
| Office: 4 elevators, 20 floors, 600 people | 49% | 10.68 | 8.98 | −16% ±1.2 |
| Store: 10 floors, 1,000 trips | 33% | 7.12 | 5.47 | −23% ±1.1 |
| Store: half as busy | 33% | 5.75 | 3.33 | −42% ±1.3 |
| Store: twice as busy | 33% | 11.69 | 10.96 | −6% ±1.3 |
| Store: 6 floors | 33% | 4.21 | 3.11 | −26% ±1.4 |
| Store: 15 floors | 33% | 11.12 | 8.98 | −19% ±1.7 |
| Store: everyone visits 1 floor | 50% | 5.66 | 4.81 | −15% ±1.2 |
| Store: everyone visits 4 floors | 20% | 8.06 | 5.98 | −26% ±1.1 |
| Store: top floor 5 times as popular | 33% | 7.87 | 6.09 | −23% ±1.5 |
| Store: half of the moves between floors by escalator | 40% | 6.43 | 5.07 | −21% ±1.7 |
| Store: half of the shoppers leave by escalator | 40% | 6.62 | 5.34 | −19% ±1.4 |
| Store: all shoppers leave by escalator | 50% | 5.94 | 5.27 | −11% ±2.0 |
| Store: elevator up, escalator between floors, half also leave by it | 66% | 4.24 | 4.21 | −1% ±2.0 |
| Store: elevator up, escalator for everything else | 100% | 1.74 | 4.25 | +146% ±8.9 |
| Store: 4 elevators, 2,500 trips | 33% | 5.67 | 3.51 | −38% ±1.4 |

- **Escalators decide the store.** The rule holds while shoppers also ride down. It is a tie at 66% of trips from the lobby, and it fails when the elevator is used only to go up.
- **Busier buildings gain less**, because the elevators are rarely idle.

## Taller and shorter apartment buildings: every pair of floors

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

## Why the rule works, and why the model does no better

`npm run why` does both parts below.

**By hand.** The lobby has the most calls (43%), so one elevator waits there. The other calls are spread over the floors above, and their middle floor has the shortest average distance to all of them: floor 11 of 20. The lobby elevator can take the low floors, so a higher spot looks better, and it is, as long as both elevators are in place. The model assumes that they always are. It puts the nearest elevator as close as possible to the **next call** and chooses floor 14.

But sometimes the lobby elevator is busy and the upstairs one is alone. Then it has to serve the lobby too. Average floors to the next call, 20 floors:

| When the call comes | Share of calls | Floor 11 | Floor 14 |
| --- | ---: | ---: | ---: |
| Both in place | 40% | 2.10 | **1.89** |
| Only the upstairs elevator is free | 16% | **7.00** | 8.56 |

Weighing the two cases by how often they happen gives the best floor for the second elevator. The distances need no simulation. The shares come from it. From [`by-hand.csv`](benchmarks/placements/by-hand.csv):

| Floors | Both in place | Upstairs one alone | Rule | By hand | Best simulated | Next call only |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 75% | 9% | 6 | 7 | 7 | 7 |
| 12 | 65% | 12% | 7 | 8 | 8 | 8 |
| 15 | 54% | 14% | 8 | 9 | 10 | 10 |
| 20 | 40% | 16% | 11 | 10 | 10 | 14 |
| 30 | 41% | 17% | 16 | 15 | 15 | 20 |

The rule is always within one floor of the calculation, and at most 0.01 floors worse. In the shorter buildings both elevators are in place for more of the calls, so planning only for the next call is nearly right there, and the model does slightly better than the rule.

**In the simulation.** The average wait in seconds, by what the elevators were doing when each call came ([`why.csv`](benchmarks/placements/why.csv), 20 floors):

| When the call comes | Share of calls | Rule (1, 11) | Model (1, 14) |
| --- | ---: | ---: | ---: |
| Both in place | 40% | 3.36 | **2.98** |
| Both free, one still on its way | 9% | 7.31 | **6.98** |
| Only the lobby elevator is free | 19% | **10.70** | 10.84 |
| Only the upstairs elevator is free | 16% | **9.54** | 11.27 |
| One is free and on its way | 2% | **10.45** | 10.64 |
| Both busy | 14% | **19.63** | 19.73 |
| All calls | 100% | **8.46** | 8.62 |

**What it assumes.** The table of measured traffic does not say which upper floors are busier, so the calls are spread evenly over them. By hand, if the upper half of the building had twice as many calls per floor, the best second floor would be 13, and with the lower half twice as busy it would be 8.

[Brand and Nikovski](https://merl.com/publications/docs/TR2004-044.pdf) (2004) describe the same weakness for traffic from the lobby: if only the next call counts, one elevator at the lobby always looks like enough, and the lobby is empty for the call after it. [Parlar, Moosa and Ou](https://ink.library.smu.edu.sg/lkcsb_research/883) (2006) solve the two-elevator problem with a policy that depends on where both elevators are. I read only the abstract of that one.

## One weekday in two apartment buildings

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
- **Averages of four apartment buildings**, in Finland, France, Singapore and Hong Kong. A Toronto condo may differ.
- **The office is one building on one day**, and the paper does not say where it is.
- **The store is an assumption**, not data.
- **Upper floors are equally busy** in the simulation, because the measured table does not split them.
- **Times are simple.** 1.6 seconds a floor and 8 seconds a stop, with no acceleration and no doors held open. Real waits are longer, so compare the rules, not the seconds.
- **Calls are assigned with a simple cost**, not with predicted arrival times as in modern controllers.
- **Floors travelled are not electricity.** A full elevator going down can use less than an empty one.

**Next step:** a week of call logs from one real building, and for a store a count of how many people ride up and how many ride down. The share of trips that start at the lobby would show whether the rule fits there.
