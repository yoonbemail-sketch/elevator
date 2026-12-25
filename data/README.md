# Data

## traffic-profile.csv

How many people use the elevators in an apartment building, and where their trips start, for each 15 minutes from 6:00 to 23:45.

| Column | Meaning |
| --- | --- |
| `incoming_pct` | Trips that start at the lobby |
| `interfloor_pct` | Trips between two upper floors |
| `outgoing_pct` | Trips from an upper floor to the lobby |
| `average_rate_pct_per_5min` | People riding in 5 minutes, as a share of residents. Average of the four buildings |
| `worst_case_rate_pct_per_5min` | The same, for the busiest of the four buildings |

**Source:** Marja-Liisa Siikonen (KONE), [Traffic Patterns in Hotels and Residential Buildings](https://liftescalatorlibrary.org/paper_indexing/abstract_pages/00000051.html), 3rd Symposium on Lift & Escalator Technologies, 2013. Appendix 1, residential columns, copied by hand. The buildings are in Finland, France, Singapore and Hong Kong and have 15 to 50 floors.

A few rows add up to 99 or 101 because of rounding in the source.

## office-traffic.csv

The same for two office buildings, for each 15 minutes from 7:00 to 21:45.

| Column | Meaning |
| --- | --- |
| `incoming_pct`, `interfloor_pct`, `outgoing_pct` | As above, for a high-rise with several tenants and 1,442 people |
| `rate_pct_per_5min` | People riding in 5 minutes, as a share of the people in the building |
| `low_rise_…` | The same for a second, lower building with one tenant, where many people take the stairs |

**Source:** Richard Peters and Elizabeth Evans (Peters Research), [Measuring and Simulating Elevator Passengers in Existing Buildings](https://download.peters-research.com/library/Measuring_and_Simulating_Elevator_Passengers_in_Existing_Buildings.pdf), 2008. People counted passengers by hand, from 7:00 to 22:00.

**Read off a chart.** The paper prints the whole day only as stacked bar charts (Figures 2 and 12), so I measured the bars by computer. They match the tables in the paper: 97% going up at 9:00 in both, and 9.3% of the people in the building in 5 minutes at the lunch peak, against 9.4%. The charts do not show trips between floors clearly, so I used the shares in the paper's text and tables: 3.1% in the morning, 1.3% at lunch, 5.5% in the evening, and 3% for the rest of the day.

## Department store

There is no file, because I found no published count. The shoppers are made in `tools/weekday.mjs`: 1,000 trips a day, arriving from 10:00 to 20:00 with a peak around 15:00, each visiting one, two or three floors and then riding down. `npm run buildings` also tests changes to this, such as shoppers who leave by escalator.

## optimized-parking.json

Best waiting floors for every building height (8 to 40), number of free elevators (1 to 8) and period in each kind of building. Written by `tools/optimize_parking.py`. The `.js` file is a copy that also loads when `index.html` is opened from disk.
