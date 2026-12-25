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

## optimized-parking.json

Best waiting floors for every building height (8 to 40), number of free elevators (1 to 8) and time of day. Written by `tools/optimize_parking.py`. The `.js` file is a copy that also loads when `index.html` is opened from disk.
