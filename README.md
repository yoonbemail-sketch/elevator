# Where should idle elevators wait?

**With two elevators, keep one at the lobby and the other at the middle floor.** This is a common rule. I tested it against every possible pair of waiting floors in the same 10-floor building, used as apartments, an office and a department store. No other pair was more than 0.1 seconds better.

Average wait in seconds, 100 simulated days:

| 10 floors | Trips from the lobby | Both at lobby | Simple rule | Best pair | Passengers |
| --- | ---: | ---: | ---: | ---: | --- |
| Apartments | 43% | 5.2 | **3.5** | 3.5 | Measured in four buildings |
| Office | 49% | 5.1 | **4.2** | 4.2 | Counted in one building |
| Department store | 33% | 7.1 | **5.5** | 5.5 | **My assumption** |

The result is the same in apartment buildings of 10 to 30 floors.

**Why it works:** the lobby has the most calls, and the middle floor is closest to all the others. A higher floor looks better while both elevators are in place, but it is too far from the lobby when the other one is busy.

**When it breaks:** when more than about two thirds of a day's trips start at the lobby. People who ride up usually ride down again, so that only happens if they leave another way, such as by escalator in a store. Office mornings are also over that line, but the rest of the day makes up for it.

[Live demo](https://yoonlee.dev/elevator/index.html) · [Report](https://yoonlee.dev/blog/elevator-parking-simulator) · [Notes](INSIGHTS.md) · [한국어 노트](INSIGHTS.ko.md)

## Run it

Open `index.html` in a browser. There is nothing to build or install.

- **Simple view** opens on a 10-floor building with two elevators. Pick a building type, a time of day and where the elevators wait.
- **Advanced mode** (`index.html?mode=advanced`) adds building settings, call assignment, a side-by-side comparison and a batch of up to 200 runs.

## Reproduce the results

Needs Node 18 or newer. Python 3.9 or newer only for the model's floors.

```bash
npm run buildings     # apartments, an office and a store     -> benchmarks/buildings/    (about 4 minutes)
npm run placements    # apartments of 10 to 30 floors         -> benchmarks/placements/   (about 10 minutes)
npm run why           # why the rule works, by hand and simulated -> benchmarks/placements/
npm run weekday       # apartments, 2 and 4 elevators           -> benchmarks/two-elevators/, four-elevators/
npm run sensitivity   # 16 changes to the apartments           -> benchmarks/sensitivity/
npm run model         # the optimization model's floors       -> data/optimized-parking.json
npm run chart         # the chart in the report               -> charts/
```

## Waiting rules

| Rule | Idle elevators go to |
| --- | --- |
| Stay | Nowhere. They wait where they stopped |
| Lobby | Floor 1 |
| Mid | The middle floor |
| Spread | Each has its own floor, from the lobby to the top |
| **Simple rule** | One at the lobby, the rest evenly spaced. 20 floors: 1 and 11 for two elevators, or 1, 6, 11 and 16 for four. A free elevator goes to the nearest of these that is not taken |
| Demand | Floors with recent calls |
| Optimized | The model's floors for the number of elevators that are free right now, worked out again at every change |

## How the simulator works

- One step is one floor of travel, about 1.6 seconds. A stop costs 5 steps, about 8 seconds.
- **Riders** in the apartments and the office come from published counts: how many people ride, and where they start, for every 15 minutes of a day. The store is an assumption. Sources and columns are in [data/README.md](data/README.md).
- Elevators finish one direction before turning around, and pick up people going the same way.
- A call goes to the elevator with the lowest cost: distance, plus penalties for load, direction and work in hand. It keeps the call, or with **Reassign** the choice is made again at every step.

## Limits

This is a simulation, not a real building. The apartment riders are an average of four buildings, none of them in Canada, and the office is one building on one day. I found no published count for a store, so its shoppers are an assumption. Travel and stop times are assumptions too, and real controllers assign calls in smarter ways. Use it to compare rules, not to predict seconds.

## Credits

The page started as a copy of [boarding-sim](https://github.com/codingapple1/boarding-sim), an airplane boarding simulator by codingapple1 (MIT licence). The elevator model, waiting rules and experiments were added here.
