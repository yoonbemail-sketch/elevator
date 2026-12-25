# Elevator Parking Simulator

**Where should idle elevators wait in an apartment building? Keep one at the lobby and spread the rest up the building.**

On 100 simulated weekdays with measured traffic, that cut the average wait in half compared with sending every idle elevator back to the lobby, and the elevators travelled 5% less.

| Where idle elevators wait | Average wait | Lobby riders | Upstairs riders | Floors travelled a day |
| --- | ---: | ---: | ---: | ---: |
| All back to the lobby | 8.6 s | 0.7 s | 14.6 s | 38,100 |
| Stay where they stopped | 7.9 s | 4.7 s | 10.3 s | 29,000 |
| **One at the lobby, the rest spread out** | **4.3 s** | 3.0 s | 5.3 s | 36,000 |
| Move to new spots at every change | 3.3 s | 1.5 s | 4.7 s | 50,400 |

20 floors, 4 elevators, 760 residents, about 2,500 trips a day. All rules get the same trips.

The passengers change through the day: 20% of trips start at the lobby in the morning, 53% in the evening and 71% late in the evening. The recommended rule stays the same, and it had a shorter average wait than the first two rules in every one of those periods.

[Live demo](https://yoonlee.dev/elevator/index.html) · [Write-up](https://yoonlee.dev/blog/elevator-parking-simulator) · [Notes](INSIGHTS.md) · [한국어 노트](INSIGHTS.ko.md)

## Run it

Open `index.html` in a browser. There is nothing to build or install.

- **Simple view** asks one question: at this time of day, where should free elevators wait?
- **Advanced mode** (`index.html?mode=advanced`) adds building settings, call assignment, a side-by-side comparison and a batch of up to 200 runs.

## Reproduce the results

Needs Node 18 or newer. Python 3.9 or newer only for the best floors.

```bash
npm run weekday       # the table above, about a minute       -> benchmarks/weekday-n100/
npm run sensitivity   # 18 other buildings and assumptions    -> benchmarks/sensitivity/
npm run spots         # best waiting floors                   -> data/optimized-parking.json
npm run chart         # the chart in the write-up             -> charts/
```

## Waiting rules

| Rule | Idle elevators go to |
| --- | --- |
| Stay | Nowhere. They wait where they stopped |
| Lobby | Floor 1 |
| Mid | The middle floor |
| Spread | Each has its own floor, spaced evenly |
| **Cover** | The nearest free spot out of a fixed set, one of them the lobby. For 20 floors and 4 elevators: 1, 6, 11 and 17 |
| Demand | Floors with recent calls |
| Optimized | The best spots for the number of elevators that are free right now, worked out again at every change |

The spots for Cover and Optimized come from an optimization model (p-median): choose the floors that make the nearest elevator as close as possible to the next call. See [INSIGHTS.md](INSIGHTS.md#the-optimization-model).

## How the simulator works

- One step is one floor of travel, about 1.6 seconds. A stop costs 5 steps, about 8 seconds.
- **Traffic** is measured: how many people ride, and where they start, for every 15 minutes of a weekday in four apartment buildings. Source and columns are in [data/README.md](data/README.md).
- Elevators finish one direction before turning around, and pick up people going the same way.
- A call goes to the elevator with the lowest cost: distance, plus penalties for load, direction and work in hand. It keeps the call, or with **Reassign** the choice is made again at every step.

## Limits

This is a simulation, not a real building. The traffic is an average of four buildings, none of them in Canada. Travel and stop times are assumptions, and real controllers assign calls in smarter ways. Use it to compare rules, not to predict seconds.

## Credits

The page started as a copy of [boarding-sim](https://github.com/codingapple1/boarding-sim), an airplane boarding simulator by codingapple1 (MIT licence). The elevator model, waiting rules and experiments were added here.
