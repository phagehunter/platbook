# Manual download list

These sites block automated downloads, so they need a human with a browser. Everything here is
public-domain US government data unless noted. Save each file exactly where the "Put it in" column
says, inside the project folder `Documents/2026-food-system-map/`. Create the folder if it does not
exist. Do not rename files; the scripts look for the patterns noted. If a site offers CSV and Excel,
take CSV.

Priority A is needed for the next build step. B and C can come later.

## Priority A: needed now

| ID | What | Where to click | Put it in |
|---|---|---|---|
| FSIS-1 | Meat, Poultry and Egg Product Inspection Directory, **CSV by establishment number** (the file name contains "Directory") | https://www.fsis.usda.gov/inspection/establishments/meat-poultry-and-egg-product-inspection-directory  Scroll to the download links; take the CSV, not the PDF. | `data/raw/fsis/` |
| FSIS-2 | Establishment Demographic Data (MPI Directory supplement), CSV. Same page, a second link, file name contains "Demographic". | Same page as FSIS-1 | `data/raw/fsis/` |
| FSIS-3 | The two documentation PDFs on the same page (MPI Directory documentation and demographic data documentation). Optional but useful. | Same page | `data/raw/fsis/docs/` |
| SNAP-1 | SNAP Retailer Locator data, **current** authorized retailers (zipped CSV). Not the 20-year historical file, which is huge. | https://www.fna.usda.gov/snap/retailer-locator/data  If that address fails, try https://www.fns.usda.gov/snap/retailer-locator/data or the map page https://usda-snap-retailers-usda-fns.hub.arcgis.com/ and use its Download button, choosing CSV. | `data/raw/snap/` |
| LFD-1 | USDA Local Food Directories: request a free API key. Fill in the form; the key arrives by email. Keep the key private. It goes in a local settings file and is never committed. | https://www.usdalocalfoodportal.com/fe/datasharing/ | Keep the email; you will paste the key into a local settings file later. |

## Priority B: next data step (farms, trade, people)

| ID | What | Where to click | Put it in |
|---|---|---|---|
| NASS-1 | Quick Stats API key. Free, arrives by email. Keep the key private. It goes in a local settings file and is never committed. | https://quickstats.nass.usda.gov/api  Click "Request API key". | Keep the email. |
| CENSUS-1 | Census Bureau API key. Free, arrives by email, needs one click to activate. Keep the key private. It goes in a local settings file and is never committed. | https://api.census.gov/data/key_signup.html | Keep the email. |
| DOL-1 | H-2A Disclosure Data, FY2025 Q4 (Excel). | https://www.dol.gov/agencies/eta/foreign-labor/performance  Under "H-2A", the FY2025 Q4 disclosure file. Direct link if it works: https://www.dol.gov/sites/dolgov/files/ETA/oflc/pdfs/H-2A_Disclosure_Data_FY2025_Q4.xlsx | `data/raw/dol/` |
| DOL-2 | H-2A Addendum B Housing, FY2025 Q4 (Excel). Same page. | Same page | `data/raw/dol/` |
| DOL-3 | H-2A Disclosure Data, FY2026 Q3 (Excel), the current year to date. Same page. | Same page, or https://www.dol.gov/media/H-2A_Disclosure_Data_FY2026_Q3.xlsx | `data/raw/dol/` |
| APHIS-1 | List of Active Licensees and Registrants (Excel). Animal Welfare Act licensees: breeders, dealers, exhibitors, research facilities. | https://www.aphis.usda.gov/animal_welfare/downloads/List-of-Active-Licensees-and-Registrants.xlsx | `data/raw/aphis/` |
| APHIS-2 | Federally Approved Livestock Markets: open the dashboard, choose "report view", export the full list (Excel or CSV) for all states. | https://www.aphis.usda.gov/livestock-poultry-disease/traceability/approved-livestock-markets | `data/raw/aphis/` |
| FAF-1 | Freight Analysis Framework 5, regional database, CSV (the "FAF5.7.1 State and Regional Database"). About 300 MB. | https://faf.ornl.gov/faf5/  Choose the regional (not state) CSV download. | `data/raw/faf/` |
| EFOM-1 | EPA Excess Food Opportunities Map data download 3.1 (zip, about 209 MB). Click Download on the item page. | https://epa.maps.arcgis.com/home/item.html?id=62103e6a6f004217b9ee49fdfd1c2615 | `data/raw/epa-efom/` |
| IOWA-1 | Iowa DNR Animal Feeding Operations: Download, choose CSV or GeoJSON. | https://geodata.iowa.gov/datasets/iowadnr::animal-feeding-operations-download | `data/raw/state-iowa/` |
| ARGONNE-1 | Renewable Natural Gas Database (Excel). | https://www.anl.gov/esia/reference/renewable-natural-gas-database | `data/raw/rng/` |

## Priority C: later layers

| ID | What | Where to click | Put it in |
|---|---|---|---|
| AMS-1 | Packers and Stockyards regulated entity lists (PDFs): market agencies selling on commission, bonded packers, live poultry dealers. | https://www.ams.usda.gov/rules-regulations/packers-and-stockyards-act/regulated-entities | `data/raw/ams-ps/` |
| NPIP-1 | National Poultry Improvement Plan state participant directories. One PDF per state; start with GA, AR, AL, MS, NC, IA, MN, IN, TX, CA. | https://www.poultryimprovement.org/ then find "Participants" by state. Direct pattern: https://www.poultryimprovement.org/documents/ga.pdf (swap the two-letter state code). | `data/raw/npip/` |
| FDA-1 | Interstate Milk Shippers list, most recent quarter (PDF). | https://www.fda.gov/food/federal-state-local-tribal-and-territorial-cooperative-human-food-programs/interstate-milk-shippers-ims-list-printing-archive | `data/raw/fda-ims/` |
| FDA-2 | Interstate Certified Shellfish Shippers List, most recent month (PDF). | https://www.fda.gov/food/federal-state-local-tribal-and-territorial-cooperative-human-food-programs/interstate-certified-shellfish-shippers-list | `data/raw/fda-icssl/` |
| FSIS-4 | Recall API documentation PDF and, if the page shows one, a sample recall export. | https://www.fsis.usda.gov/science-data/developer-resources/recall-api | `data/raw/fsis/docs/` |
| COTTON-1 | Cotton Board gin code list (PDF). | https://www.cottonboard.org/gin-code-list | `data/raw/cotton/` |
| MI-1 | Michigan migrant labor housing camps list, if available by download or by request. | https://www.michigan.gov/mdard/licensing/migrantlaborhousing | `data/raw/state-michigan/` |

## Fetched by script (no action needed)

Census boundaries (done), EIA fuel plants, EPA landfill database, EPA AgSTAR digesters, EPA facility registry and toxics release files, EPA biosolids, FDA renderer inspection list, FDA drug establishments, USDA Rural Development farmworker housing, BIA tribal directory, USACE ports, Census trade by port, USDA ERS atlases, NCES schools, BLS employment, NOAA landings, Cotton ginnings totals, corn wet mill list, Data Liberation Project APHIS inspections, Open Food Facts (excerpts only), FAOSTAT.

## When you are done

After saving a file, record its checksum in that folder's `SHA256SUMS.txt`, note the retrieval date in `data/sources.json`, and run the pipeline.

## Added 2026-09-24 (optional, Priority B)

| ID | What | Where to click | Put it in |
|---|---|---|---|
| EIA-1 | Newer Ethanol Plants and Biodiesel Plants layers from the EIA Energy Atlas (the eia.gov zip files are the January 2021 edition). On each dataset page click Download and choose GeoJSON. Also look for a "Renewable Diesel" layer. | https://atlas.eia.gov/ then search "ethanol plants" and "biodiesel plants" | `data/raw/eia-atlas/` |

## Update, 2026-11-23

- EIA-1 is no longer needed for ethanol. The ethanol layer now comes from EIA's yearly plant capacity reports (2014 to 2025), which download without a browser.
- Still wanted from EIA-1: a current biodiesel plant layer and a renewable diesel layer, if the Energy Atlas offers them.
- Priority A is unchanged. FSIS-1 and FSIS-2 unlock the meat, poultry, and egg plant layer and the package plant-number search, which are built and waiting for the files.

## Update, 2026-11-24

- SNAP-1 is no longer needed. The current SNAP retailer list was read from USDA's own public map service.
- NASS-1 (the Quick Stats key) is no longer needed. The county Census of Agriculture figures come from NASS bulk files.
- IOWA-1 is still wanted. Iowa DNR's own animal feeding operation layer was not found as an open service, and third-party copies were not used.
- Added by direct download from state agencies: North Carolina, Michigan, and Missouri animal-operation permits.
- Still Priority A: FSIS-1 and FSIS-2 (meat, poultry, and egg plants, and package plant-number search), and LFD-1 (the Local Food Directories key for farmers markets and food hubs).

## Update, 2026-11-24, step 5

- FAF-1 is no longer needed. The freight database downloaded directly from Oak Ridge National Laboratory.
- New, Priority B: FSIS-5, the USDA meat and poultry recall list. The FSIS site refuses automated requests. Open https://www.fsis.usda.gov/fsis/api/recall/v/1 in a browser, wait for the page of text to finish loading, and save it with File, Save Page As, into `data/raw/fsis/` under the name `fsis-recalls.json`. FDA recalls, which cover other food, are already on the map.
- Still Priority A: FSIS-1 and FSIS-2, and LFD-1.
- Still wanted: IOWA-1.

## Update, 2026-11-24, step 6

- CENSUS-1 (the Census API key) is not needed for trade by port. The same figures come from Census bulk files that need no key.
- Those bulk files did not finish downloading. The Census download folder slowed down and then stopped answering. The download picks up where it left off when this command is run again from the project folder, and it is safe to run more than once:

  `python3 scripts/fetch/census-port-files.py 2017 2025`

  It can take an hour or more. When it reports "ok" for all 18 files, the port layer can be rebuilt from complete files.
- Until then the port layer is an interim build for 2023 and 2025, without raw hides, raw wool, and raw cotton.
- Still Priority A: FSIS-1 and FSIS-2, and LFD-1. Still wanted: FSIS-5 and IOWA-1.

## Update, 2026-11-24, step 7

- The port layer no longer needs whole files. Each Census port file is sorted by product code, and its first 8 MB holds every farm and food row. The command for that is:

  `python3 scripts/fetch/census-port-files.py 2017 2025 --first 2 --keep-trying`

  It waits five minutes whenever the Census server stops answering and tries again, for up to six hours. Then `python3 scripts/62-trade-ports.py --partial` rebuilds the layer.
- Whole files are still wanted, so each can be checked against a checksum. The same command without `--first 2` fetches them. It is safe to stop and run again.
- Nothing else changed. Still Priority A: FSIS-1 and FSIS-2, and LFD-1. Still wanted: FSIS-5 and IOWA-1.

## Update, 2026-11-27

- FSIS-1 and FSIS-2 are done. The meat, poultry, and egg plant layer and the package plant-number search are built from them.
- Still wanted from the same FSIS page: FSIS-3, the two documentation PDFs, saved into `data/raw/fsis/docs/`. They define the volume classes and the grant date, which the plant panel leaves out or shows without comment until then.
- Still Priority A: LFD-1. Still wanted: FSIS-5 and IOWA-1.
- The Census port files are complete, and nothing more is needed for them.

## Update, 2026-12-01

- LFD-1 is done without a key. The spreadsheets from the directories' data sharing page were enough, and farmers markets and food hubs are on the map.
- FSIS-3 is partly done. The documentation for the establishment supplement and for the inactive directory is in hand. The documentation for the active directory itself was not among the files, so the grant date on the plant panel is still shown without a definition.
- IOWA-1 arrived as `AFO.zip`, an Esri geodatabase. Nothing installed on this Mac reads that format. The same Iowa page offers GeoJSON and CSV downloads, either of which works.
- Also received and not yet used: the inactive plant directory, the SNAP retailer history for 2005 to 2025, three farm-based local food directories, and the list of catfish import houses.
- Still wanted: FSIS-5 (meat and poultry recalls).
