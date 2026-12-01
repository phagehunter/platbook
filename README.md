# Platbook

A map of where the United States agricultural system operates, built for undergraduate teaching. It shows farms by county, feeding operations, plants, freight, ports, stores, and markets, all drawn from public records. The name comes from the county plat books that mapped rural land.

The site is at https://curtishoffmann.com/platbook/. It is a prototype, and no version has been released.

## What is in it

- A national map with a ZIP code front door: enter a place and see every site on record within 50 miles.
- A guided path for seven foods (pork, beef, corn, soy, chicken, eggs, milk) that moves the map through the stages one step at a time.
- County figures from the Census of Agriculture for 1997 to 2022, plus SNAP stores, H-2A farm jobs, bonded livestock dealers, and counts of businesses in sixteen food and farm industries by county.
- Sites as points: animal feeding operations on state records, federally inspected meat, poultry, and egg plants, ethanol and biodiesel plants, food hubs, farmers markets, farms that sell direct, and SNAP stores.
- Sites placed at city, ZIP code, or county centers, from lists with no coordinates: hatcheries, livestock markets, live poultry dealers, bonded packers, milk plants and stations, shellfish dealers, and farm gas projects.
- Movement: freight flows between regions, and imports and exports by customs port with lines to partner countries.
- A year bar that moves every dated layer.
- A profile page for every county, with its figures as a spreadsheet file.
- Trace pages that follow corn, soybeans, hogs, cattle, chicken, eggs, and milk through the system.
- A Coverage page that counts each layer by state, lists the records left off the map, and sets county sums beside national figures.
- Learn pages on reading the map, reading a USDA inspection mark, consolidation, and the limits of the data.
- A Sources page generated from `data/sources.json`, which lists every dataset with its limits.

## Run it

Requirements: Node 24.

```sh
npm install
npm run dev
```

The site is static. `npm run build` writes it to `build/`, ready for any static host.

## Rebuild the data

Requirements: Python 3 with `openpyxl`, `xlrd`, and `pypdf`, and tippecanoe (`brew install tippecanoe`).

```sh
npm run data
```

This runs the scripts in `scripts/` in order. Each reads raw files from `data/raw/` and writes map tiles to `static/tiles/` and small JSON files to `static/data/`. A step whose raw files are missing is skipped, and its layer shows as "awaiting data" on the map. `scripts/README.md` lists what each script reads and writes.

Some raw files are too large for the repository, some agencies refuse automated downloads, and raw files that name people or their contact details (labor filings and state permit lists) are kept out of the repository on purpose. `docs/2026-09-24-manual-downloads.md` lists which files must be fetched by hand and where to save them.

## Where things are

| Folder                          | Holds                                                                |
| ------------------------------- | -------------------------------------------------------------------- |
| `src/routes/`                   | Pages: the map, county profiles, traces, Learn, Sources, About       |
| `src/lib/map/`                  | Map layers and the data loaders behind them                          |
| `src/lib/components/`           | Panels, the search box, the year bar, the mark, keys, and icons      |
| `src/lib/config/`               | Stages, sources, and `site.ts` for the site's own name and addresses |
| `scripts/`                      | The data pipeline                                                    |
| `data/raw/`                     | Downloaded source files, each folder with checksums                  |
| `data/processed/`               | Intermediate files                                                   |
| `static/tiles/`, `static/data/` | What the site reads                                                  |
| `docs/`                         | Data surveys and the manual download list                            |

## Rules the project follows

- Every figure comes from a public record that is named on the Sources page. Statements with no source are cut.
- Individual farms appear only where a state or the farm itself has published the record. Farm data from the census is shown by county.
- Names of people, phone numbers, and mailing addresses in the source files are left out.
- Copy is documentary: it states what the records show and leaves conclusions to the reader.

## License

- Code: the MIT License, in `LICENSE`.
- Text, documents, and the data files that the pipeline builds: Creative Commons Attribution 4.0, described in `LICENSE-CONTENT.md`.
- Source files in `data/raw/`: the terms of each publisher. `data/sources.json` and the Sources page name them, and most are public domain works of the United States government.

## Publishing

The site is published at https://curtishoffmann.com/platbook/ by GitHub Pages. Every push to `main` runs `.github/workflows/deploy-pages.yml`, which builds the site with `BASE_PATH=/platbook` and uploads the `build/` folder. The address itself is set as `url` in `src/lib/config/site.ts`, and the sitemap and canonical links are built from it.
