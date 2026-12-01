# Data pipeline

Raw snapshots live in `data/raw/<source>/` with a `SHA256SUMS.txt`. The scripts here turn them into
GeoJSON in `data/processed/geojson/`, then into the files the site serves as-is:

- `static/tiles/*.pmtiles`: map tiles, one file per group of layers
- `static/data/cells/<layer>/`: one-degree cell files for nearby lists, shared links, and site histories
- `static/data/zip/`, `static/data/places/`, `static/data/states.json`: the search box lookups
- `static/data/ag/`, `static/data/flows/`, `static/data/operators-ethanol.json`: county totals, freight flows, and operator groupings, read on demand
- `static/data/manifest.json`: which tile sets and layers exist; the site reads it on load

Every dataset is declared once in `data/sources.json`: publisher, URL, license, retrieval date,
stage, and limits. The Sources page is generated from that file.

Run everything:

```
npm run data
```

Steps, in order:

| Script                      | Reads                                                                  | Writes                                                                        |
| --------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `10-boundaries.mjs`         | Census boundary shapefiles (2024; 2021 for CT)                         | county and state GeoJSON, with Connecticut as its eight former counties       |
| `30-eia-fuel.mjs`           | EIA 2021 plant shapefiles                                              | biodiesel plants; ethanol plant coordinates                                   |
| `31-eia-ethanol-history.py` | EIA yearly ethanol capacity spreadsheets, 2014 on                      | one point per plant per year; yearly totals                                   |
| `32-nass-extract.py`        | NASS Quick Stats bulk files (animals, crops)                           | county Census of Agriculture rows as one table                                |
| `33-nass-build.py`          | that table and county land areas                                       | farm sales and per-commodity county files, class breaks, county names         |
| `34-operators.py`           | the ethanol plant points                                               | plants grouped by operator name as filed; share held by the largest operators |
| `35-consolidation.py`       | NASS national census rows; two USDA reports                            | consolidation series for the Learn page (computed and hand-transcribed)       |
| `36-biofuel-feedstocks.py`  | EIA monthly feedstock workbook                                         | yearly corn and soybean oil used by biofuel plants, for the trace pages       |
| `40-gazetteer.mjs`          | Census gazetteer and population files                                  | search lookups                                                                |
| `50-state-permits.mjs`      | state animal-operation permit layers (NC, MI, MO)                      | permitted operations                                                          |
| `51-snap.mjs`               | USDA SNAP retailer list                                                | SNAP-authorized retailers                                                     |
| `52-fda-recalls.py`         | openFDA food enforcement bulk file                                     | one point per recalling firm per year; yearly totals                          |
| `57-usda-markets.py`        | APHIS livestock market list; AMS packer and poultry dealer lists       | livestock markets, bonded packers, live poultry dealers                       |
| `58-fda-shippers.py`        | FDA milk shippers and shellfish shippers lists (PDF)                   | milk plants and stations; shellfish shippers, plants, and reshippers          |
| `63-npip-hatcheries.py`     | NPIP state participant directories (PDF)                               | hatcheries of chickens, turkeys, and meat-type waterfowl                      |
| `64-farm-gas.py`            | Argonne renewable natural gas workbook                                 | farm gas projects                                                             |
| `59-country-points.mjs`     | Natural Earth countries, Census country codes                          | one point per trade partner country, for port-to-country lines                |
| `53-local-food.py`          | USDA Local Food Directories spreadsheets                               | farmers markets and food hubs                                                 |
| `54-county-series.py`       | SNAP history, H-2A cases, bonded dealer list, County Business Patterns | county figures that are not from the Census of Agriculture                    |
| `60-faf-zones.mjs`          | Freight Analysis Framework region boundaries                           | region shapes and one anchor point per region                                 |
| `61-faf-flows.py`           | Freight Analysis Framework regional database                           | region-to-region tons per commodity group and year                            |
| `62-trade-ports.py`         | Census port trade files, port and country codes                        | farm and food trade by port, country, and year                                |
| `20-fsis.mjs`               | USDA FSIS plant directory (downloaded by hand)                         | plant points; establishment-number index                                      |
| `56-county-profiles.py`     | every county series, point layer, and port file                        | one profile file per county; names for the search box                         |
| `70-coverage.py`            | every point layer, the county figures, national census totals          | counts by state and by county for the Coverage page and the coverage marks    |
| `80-cells.mjs`              | facility GeoJSON                                                       | cell files                                                                    |
| `90-tiles.mjs`              | all GeoJSON                                                            | PMTiles and the manifest                                                      |

A step whose raw files are missing is skipped, and its layer shows as "awaiting data" on the map.

Requirements: Node 24, Python 3 with `openpyxl`, `xlrd`, and `pypdf`, and tippecanoe (`brew install tippecanoe`).

`placement.py` is shared by the four scripts above. Their lists give no coordinates, so each record is placed at the center of its ZIP code area, city, or county from the Census gazetteer files, and carries a field saying which. Records that cannot be placed are counted in `data/processed/placement.json`. `54-county-series.py` also counts bonded livestock dealers by county.

## Fetching raw files

Most raw files are fetched with one command each. The address of every file is in `data/sources.json`:

- `scripts/fetch/arcgis-layer.mjs <layer url> <output .ndjson>` saves every record of a public ArcGIS feature layer (SNAP retailers, state permits).
- `scripts/fetch/ranged-download.sh <url> <output file>` downloads a large file in parallel parts and resumes after an interruption (NASS bulk files).
- `python3 scripts/fetch/census-port-files.py <first year> <last year>` downloads the Census port trade files for those years in small pieces and resumes after an interruption. The Census download address is slow, so a full run can take an hour or more.

Files that must be downloaded by hand in a browser are listed in `docs/2026-09-24-manual-downloads.md`.
