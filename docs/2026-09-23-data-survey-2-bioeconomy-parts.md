# Survey 2, categories 1-7: upstream / input-side facilities (raw sub-report, 2026-09-23)

## 1. Livestock auction markets

- BEST: APHIS Federally Approved Livestock Markets dashboard (nightly, national, contact info, downloadable report; JS, needs browser): https://www.aphis.usda.gov/livestock-poultry-disease/traceability/approved-livestock-markets
- AMS Packers & Stockyards regulated entities (PDF, city/state, 403 to scripts): https://www.ams.usda.gov/rules-regulations/packers-and-stockyards-act/regulated-entities
- MARS API auction reports (eAuth key): https://marsapi.ams.usda.gov/services/v1.2/reports
- Kentucky Stockyards GIS points: https://opengisdata.ky.gov/datasets/kentucky-stockyards ; Iowa auctions HTML: https://iowaagriculture.gov/agricultural-diversification-market-development-bureau/iowa-livestock-auctions

## 2. Hatcheries

- BEST: NPIP participant directories, one PDF per state, addresses + capacity: https://www.poultryimprovement.org/documents/{xx}.pdf (e.g. ia.pdf, ga.pdf); database itself login-only.
- NASS Hatchery Production: state counts only.

## 3. Feed mills / pet food

- BEST: FDA medicated feed mill licenses (XLSX, ~970 mills, street addresses): https://animaldrugsatfda.fda.gov/adafda/app/search/public/medicatedFeedExcelBySiteName/LicensesbySiteName
- FDA Inspections Dashboard (XLSX; Product Type = Veterinary; city-level): https://datadashboard.fda.gov/oii/cd/inspections.htm
- State licensee lookups: TX OTSC, IA (https://www.idalsdata.org/iowadata/feed.cfm, stale 2019; new portal https://iowadeptag.my.site.com/s/searchlicense), MN, IN (search-only).

## 4. Fertilizer / ammonia / biosolids

- BEST biosolids: ECHO Biosolids Annual Report CSVs (addresses, tonnage, land application): https://echo.epa.gov/tools/data-downloads/biosolids-annual-report-download-summary ; facility file https://echo.epa.gov/tools/data-downloads/biosolids-download-summary
- BEST ammonia/fertilizer mfg: TRI Basic Data, NAICS 3253xx, chemical = Ammonia (geocoded).
- EPA CDR 2024 CSVs (site-level ammonia manufacture): https://www.epa.gov/chemical-data-reporting/access-chemical-data-reporting-data
- USGS MCS nitrogen (16 companies / 35 plants): https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-nitrogen.pdf

## 5. Seed

- No national source. Iowa seed companies HTML (348): https://data.iowaagriculture.gov/licensing_lists/seeddealers/ ; AOSCA 50 agencies index: https://aosca.org/seed-certifying-agencies/u-s-vested-member-agencies/

## 6. Veterinary biologics / animal drugs

- APHIS CVB product codebook PDF (licensees + establishment numbers): https://www.aphis.usda.gov/sites/default/files/currentprodcodebook.pdf
- FDA DECRS ZIP (all registered drug establishments, addresses, daily; animal not flagged): https://www.fda.gov/drugs/drug-approvals-and-databases/drug-establishments-current-registration-site-decrs
- Green Book (sponsors only): https://animaldrugsatfda.fda.gov/adafda/views/

## 7. Custom-exempt / state plants

- No FSIS custom-exempt list; state lists only. Iowa model list (276 plants, class codes incl. CUST): https://data.iowaagriculture.gov/licensing_lists/meatpoultry/

Cross-cutting: national + addressed + bulk + verified = ECHO biosolids, TRI (geocoded), DECRS, FDA medicated feed XLSX, FDA inspections XLSX, CDR. PDF-locked = NPIP, P&S, CVB, USGS. Needs browser = APHIS markets dashboard, all ams.usda.gov. Only TRI and KY stockyards ship coordinates.

# Survey 2, categories 8-14: byproducts / industrial / waste (raw sub-report, 2026-09-23)

## 8. Rendering

- BEST: FDA BSE/Ruminant Feed Inspections firms CSV (national, street addresses, Firm Type incl. renderers; 4.2 MB): https://www.accessdata.fda.gov/scripts/bseinspect/bseinspections.csv ; help https://www.accessdata.fda.gov/scripts/BSEInspect/view/bse_help.cfm
- NARA directory links dead (404). CDFA CA rendering license search: https://apps1.cdfa.ca.gov/IKG/Transporters.aspx . Texas has no rendering license.

## 9. Hides / wool / leather

- APHIS VSPS Approved Establishments search (tannery hides, wool, heparin, serum quarantine): https://vsapps.aphis.usda.gov/vsps/public/AESearch.do?method=unspecified
- ASI wool buyers directory: https://www.sheepusa.org/contacts/wool-pelt/wool-buyers ; US scouring = Bollman (San Angelo TX), Chargeurs (Jamestown SC), Columbia (Pendleton OR).
- Tanneries: use ECHO/FRS NAICS 316110. LHCA has no public member list.

## 10. Gelatin / heparin / serum

- Hand-curate ~10 sites: GMIA members Gelita (Sergeant Bluff IA), PB Leiner (Davenport IA), Rousselot (Mukwonago WI, Dubuque IA), Nitta; no open heparin/serum list.

## 11. Manure digesters / RNG

- BEST: EPA AgSTAR Livestock Anaerobic Digester Database XLSX (~400 operational; animal type, biogas use, status; city/county): https://www.epa.gov/sites/default/files/2020-10/agstar-livestock-ad-database.xlsx ; page https://www.epa.gov/agstar/livestock-anaerobic-digester-database
- Argonne RNG database .xls (403 to scripts): https://www.anl.gov/esia/reference/renewable-natural-gas-database
- RNG Coalition map (view only, 604 operational N. America July 2026).

## 12. Corn wet mills / cotton gins / cottonseed

- Corn Refiners Association 24 plants (city/state): https://corn.org/about-cra/member-company-locations/
- Cotton Board 2025 Gin Code List PDF (~420 gins): https://www.cottonboard.org/gin-code-list
- NASS Cotton Ginnings 2025 (419 gins by county): https://esmis.nal.usda.gov/sites/default/release-files/795901/ctgnan26.txt
- Cottonseed mills: hand-enter (~12).

## 13. Wood / pellets (optional)

- EIA-63C Table 1 CSV densified biomass plants (~90, name+state): https://www.eia.gov/biofuels/biomass/csv/EIA_63C_Table_1.csv
- USFS mill locations (1999/2005, stale): https://www.frames.gov/catalog/7731

## 14. Landfills / food waste / compost

- BEST: EPA LMOP composite XLSX (2,600+ landfills, lat/lon, PD; Sept 2024): https://www.epa.gov/lmop/lmop-landfill-and-project-database
- EPA Excess Food Opportunities Map 3.1 bulk GDB (209 MB; 960k generators incl. food manufacturers, 15k recipients incl. composters/AD): https://epa.maps.arcgis.com/home/item.html?id=62103e6a6f004217b9ee49fdfd1c2615 ; CAUTION terms: "Data should be used only for Food Recovery purposes promoted by EPA SMM"; generator layers from Dun & Bradstreet -> likely not redistributable. Recipient layers safest.
- EPA Disaster Debris Recovery Tool via HIFLD Next (20k facilities incl. composters, points): https://hifld.publicenvirodata.org/collections/hifld/datasets/epa-disaster-debris-recovery-data
- BioCycle 2023 composting list PDF (200): https://www.biocycle.net/wp-content/uploads/2023/08/CompostFacilityListByState.pdf

Cross-cutting: builder-ready with coords = LMOP, EFOM recipients, DDRT composters. Needs geocoding = FDA BSE, AgSTAR, CRA, EIA-63C, gin list. Hand-curate = gelatin, wool scouring, heparin/serum, cottonseed, tanneries. Staleness: AgSTAR June 2024, LMOP Sept 2024.

# Survey 2, categories 15-18: animals outside the food chain (raw sub-report, 2026-09-23)

## 15. APHIS Animal Care licensees / registrants

- Active Licensees and Registrants xlsx (verified live, ~798 KB): https://www.aphis.usda.gov/animal_welfare/downloads/List-of-Active-Licensees-and-Registrants.xlsx -- all AWA classes (A breeders, B dealers, C exhibitors, R research, T carriers, H handlers); street addresses; needs geocoding; UNLINKED legacy URL, archive immediately.
- Public Search Tool (no bulk export): https://aphis.my.site.com/PublicSearchTool/s/
- Data Liberation Project inspections CSVs (daily, CC BY-SA 4.0): https://github.com/data-liberation-project/aphis-inspection-reports -- inspections.csv, inspections-species.csv, citations, narratives; ~80k reports since 2014; dedupe by web_customerNumber.
- Research facility annual usage summary (national totals only): https://www.aphis.usda.gov/awa/research-facility-report/annual-summary
  Best: xlsx + DLP inspections join.

## 16. Fur, horse export, zoos

- NASS Mink report (discontinued Aug 2025; last July 2025, 2024 data): state pelt counts only. No legitimate farm-location list; skip activist lists.
- Horse export: APHIS Mexico border ports PDF https://www.aphis.usda.gov/sites/default/files/mx_borderports.pdf ; AMS report 3629 weekly counts; Mexico currently bans US slaughter horses (screwworm).
- Zoos: APHIS Class C exhibitors from xlsx (complete); AZA list via Wikipedia (CC BY-SA) https://en.wikipedia.org/wiki/List_of_AZA_member_zoos_and_aquariums ; ZAA https://zooassociation.org/accredited-facilities

## 17. Aquaculture and seafood

- 2023 Census of Aquaculture (Dec 2024; state-level only): https://www.nass.usda.gov/Publications/AgCensus/2022/Online_Resources/Aquaculture/index.php
- FDA ICSSL monthly PDF (only national addressed shellfish dealer list): https://www.fda.gov/food/federal-state-local-tribal-and-territorial-cooperative-human-food-programs/interstate-certified-shellfish-shippers-list ; app https://www.hfpappexternal.fda.gov/scripts/shellfish/sh/shellfish.cfm
- NOAA SIP approved establishments (PDF links rotate): https://www.fisheries.noaa.gov/resource/document/us-department-commerce-approved-establishments
- NOAA FOSS landings by state (CSV export): https://foss.nmfs.noaa.gov/ ; legacy per-port landings https://www.st.nmfs.noaa.gov/st1/commercial/landings/lport_hist.html (geocode port names)
- MarineCadastre Aquaculture lease polygons (has geometry): https://hub.marinecadastre.gov/datasets/aquaculture
- Maine DMR leases (best state example): https://dmr-maine.opendata.arcgis.com/
- Florida Aquaculture Atlas (ArcGIS Experience, data by request): https://experience.arcgis.com/experience/00ad5ac144a9437ea94a6a809bbe9ef7/

## 18. Wildlife Services PDR (state-level context only)

- https://www.aphis.usda.gov/wildlife-services/publications/pdr -- PDR G animals killed/dispersed by species, state, method; JS tables, no CSV.

Cross-cutting: only three true national address lists here (APHIS xlsx, DLP inspections, ICSSL). Fetch-hostile: aza.org, ArcGIS Hub, APHIS tools, NOAA S3 PDFs.

# Survey 2, categories 19-21: governance, inspection infrastructure, farmworkers, tribal (raw sub-report, 2026-09-23)

## 19. Federal / state infrastructure

- FSIS: 9 OFO district offices + 3 labs, hand-key from https://www.fsis.usda.gov/contactus/fsis-offices/office-field-operations-ofo (403 to scripts).
- APHIS NAHLN lab list PDF (65 labs, street addresses, Sept 2026): https://www.aphis.usda.gov/sites/default/files/all-nahln-lab-list.pdf
- APHIS undocumented contacts CSV (~400 rows, VS/PPQ): https://www.aphis.usda.gov/aphis-custom-functions/ajax-contacts-csv/21846
- ARS ~103 locations: scrape A-Z pages https://www.ars.usda.gov/people-locations/find-a-location/ ; LTAR 18 sites geodatabase https://ltar.ars.usda.gov/data/data-access/
- Land-grant universities (~111): Wikipedia list https://en.wikipedia.org/wiki/List_of_land-grant_universities joined to NCES IPEDS HD file (has lat/lon).
- Extension county offices: no national dataset (~2,900); use county-centroid proxy.
- USDA Service Centers (~2,300): farmers.gov locator only https://www.farmers.gov/working-with-us/service-center-locator ; 2014 data.gov file dead.
- NRCS Plant Materials Centers: 25, hand-key.
- State vets: USAHA SAHO PDF https://usaha.org/wp-content/uploads/2026/02/STATE_ANIMAL_HEALTH_OFFICIALS.pdf ; state ag depts: hand-key 54.

## 20. Farmworkers

- BEST: DOL OFLC H-2A Disclosure Data xlsx (per application: employer, NAICS, WORKSITE_ADDRESS/CITY/STATE/ZIP/COUNTY, HOUSING_* address, TOTAL_WORKERS_H-2A_CERTIFIED). FY2025 Q4: https://www.dol.gov/sites/dolgov/files/ETA/oflc/pdfs/H-2A_Disclosure_Data_FY2025_Q4.xlsx ; FY2026 Q3: https://www.dol.gov/media/H-2A_Disclosure_Data_FY2026_Q3.xlsx ; landing https://www.dol.gov/agencies/eta/foreign-labor/performance . FY2025: 24,725 applications, 398,258 positions certified. Quarterly files are cumulative. Addendum B Housing / Employment files hold extra sites.
- H-2B disclosure (meat/seafood processing SOCs): https://www.dol.gov/media/H-2B_Disclosure_Data_FY2026_Q3.xlsx
- WHD WHISARD compliance actions (h2a__, mspa__ columns): https://catalog.data.gov/dataset/wage-and-hour-division-compliance-action-data
- USDA RD Section 514/515 housing CSV with lat/lon (Labor_Housing_Type 1 = on-farm FLH, 2 = off-farm): https://www.sc.egov.usda.gov/data/files/MFH_Section_515/ActiveProjects/mfhd_active_projects.csv
- State migrant housing registries: WA DOH GIS https://geo.wa.gov/datasets/WADOH::temporary-worker-housing/about ; OR OSHA ALH CSV https://www4.cbs.state.or.us/ex/imd/reports/rpt/index.cfm?ProgID=ALH6304 ; NC DOL Excel https://www.labor.nc.gov/ncdol-migrant-housing-registration-and-certification-report ; MI on request.
- NASS Farm Labor (regional), NAWS (6 regions): context only.

## 21. Tribal

- BIA Tribal Leaders Directory GeoJSON (587 tribes, HQ points, weekly): https://onemap-bia-geospatial.hub.arcgis.com/api/download/v1/items/3c6ae1b6fa9f414cbd36758905b196c3/geojson?layers=0
- FDPIR ITO list: no download (fna.usda.gov 403). IAC members: https://www.indianag.org/membership

Cross-cutting: bulk + current = H-2A/H-2B xlsx, WHISARD csv, RD housing csv (lat/lon), BIA GeoJSON (lat/lon), NAHLN PDF. Does not exist nationally: Extension offices, Service Center bulk, ARS export, FDPIR sites.
