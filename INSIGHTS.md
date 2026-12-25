# Notes on the elevator experiments

한국어: [INSIGHTS.ko.md](INSIGHTS.ko.md)

## What I found

1. **One at the lobby, the rest spread out, is the best value.** The average wait is 4.3 seconds, against 8.6 with all of them at the lobby (−50%, ±0.5 points) and 7.9 if they stay where they stopped (−45%). It was better than both on all 100 simulated days.
2. **It costs no extra travel compared with the lobby rule** (−5%), but 24% more than leaving elevators where they stop.
3. **Moving elevators at every change is faster but expensive.** It saves one more second and adds 40% more travel.
4. **The passengers change through the day, and the rule stays the same.** In the morning 20% of trips start at the lobby, in the daytime 40%, in the evening 53% and late in the evening 71%. In all four, and on all 100 days, this one fixed rule had a shorter average wait than the other two.
5. **Lobby riders pay a little.** They wait 3.0 seconds instead of 0.7. Riders upstairs wait 5.3 instead of 14.6.

| Time of day | Trips from the lobby | Where they stopped | All at the lobby | One at the lobby |
| --- | ---: | ---: | ---: | ---: |
| Morning, 6–10 | 20% | 11.5 s | 13.2 s | **5.3 s** |
| Daytime, 10–16 | 40% | 6.5 s | 8.8 s | **3.6 s** |
| Evening, 16–19:15 | 53% | 7.0 s | 7.0 s | **5.2 s** |
| Late evening, 19:15–24 | 71% | 7.8 s | 3.8 s | **2.4 s** |

As a check, I also changed the number of elevators at the lobby by the clock: none before 10:00, one until 16:00 and two after that. It saves only 0.25 seconds more (±0.03), so the fixed rule loses little.

Full numbers: [`benchmarks/weekday-n100/summary.json`](benchmarks/weekday-n100/summary.json)

## When it stops being true

Change in the average wait and in floors travelled, against sending all elevators to the lobby. 20 weekdays each, from [`benchmarks/sensitivity/cases.csv`](benchmarks/sensitivity/cases.csv).

| Case | Wait | Travel |
| --- | ---: | ---: |
| 2 elevators, 300 residents | −23% | −4% |
| 3 elevators, 500 residents | −42% | −6% |
| 6 elevators, 1,000 residents | −67% | −3% |
| 12 floors, 2 elevators, 200 residents | −41% | −4% |
| 40 floors, 6 elevators, 1,200 residents | −55% | −4% |
| Stops take 3 seconds | −60% | −2% |
| Stops take 13 seconds | −36% | −7% |
| People arrive in groups of 1 to 4 | −71% | −25% |
| Calls reassigned at every step | −49% | −6% |
| Twice the residents | −17% | −7% |
| Three times the residents | −4% | −7% |
| 63% of trips start at the lobby (measured: 43%) | −20% | −15% |
| **73% of trips start at the lobby** | **+10%** | −18% |
| **82% of trips start at the lobby** | **+64%** | −21% |

- **Too busy.** When elevators are rarely idle, it hardly matters where they wait.
- **Almost everyone comes in at the lobby.** Above about 70% of a whole day's trips, sending all of them down is better. In an apartment building this is unlikely, because people who go out also come back. Late in the evening the share is 71%, but there are only about 60 trips an hour, so one elevator at the lobby is enough.

## What changed since the first version

The first version (November 2026) said that sending elevators to the lobby cut the evening wait by 74%. That number was calculated correctly, but it did not mean what I thought.

- **The traffic was a guess.** I assumed that 90% of evening trips start at the lobby. In the measured buildings it is 53% from 4 pm to 7:15 pm, because many people are going out while others come home.
- **The comparison was too easy.** 74% was against elevators that never move. Two other rules were within 0.15 seconds of the lobby rule.
- **One rule in the code was wrong.** An empty elevator already on its way to a rider counted as busy, so a parked one a floor closer could take the call and both lost time. That is why reassigning calls seemed to make waits longer. With the rule fixed, reassigning makes them about 7–10% shorter.
- **The "high arrival" case had no meaning.** More people arrived than the elevators could carry, so the average wait depended only on how long the run was.

The old results are in the git history before December 2026.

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

Two rules use the result:

- **Cover** uses one set of spots all day, one per elevator. For 20 floors and 4 elevators they are 1, 6, 11 and 17. In the model these are the best floors whenever at least 14% of trips start at the lobby. In the simulation, moving each by a floor or so changes the wait very little. A free elevator goes to the nearest spot that no other free elevator holds.
- **Optimized** solves for the number of elevators that are free right now, and moves them again each time one becomes busy or free. That is where the extra travel comes from.

## Limits

- **Simulation only.** Nobody has tried this in a real building here.
- **Averages of four buildings**, in Finland, France, Singapore and Hong Kong. A Toronto condo may differ.
- **Times are simple.** 1.6 seconds a floor and 8 seconds a stop, with no acceleration and no doors held open. Real waits are longer, so compare the rules, not the seconds.
- **Calls are assigned with a simple cost**, not with predicted arrival times as in modern controllers.
- **Floors travelled are not electricity.** A full elevator going down can use less than an empty one.

**Next step:** a week of call logs from one real building. The share of trips that start at the lobby would show whether the result applies there.
