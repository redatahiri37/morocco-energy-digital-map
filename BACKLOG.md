# BACKLOG — Energy × Digital Nexus Map

Kanban for the Morocco Infrastructure Map and its MENA expansion.
Moves top-to-bottom within a column; moves right across columns as work lands.

Last reshuffle: **2026-04-19**.

---

## ✅ Just shipped (v1.5)

- **Planned-line overlay from WBG 2018** — 5 future HV/EHV corridors
  (2 × 225 kV, 3 × 400 kV) merged into the editorial `grid-lines.geojson`
  so they render as purple dashed lines on top of OpenInfraMap's live
  OSM grid. Existing lines are NOT re-ingested — OIM already renders
  them from OSM (fresher than WBG's 2018 frozen dataset).
- **Race-condition fix** — boot now waits for BOTH `loadAllData` AND
  `map.on("load")` before `buildMapLayers`. Latent race masked until
  the 221 KB WBG fetch slowed things down.
- **WBG shapefile → WGS84 GeoJSON pipeline** —
  `scripts/build-transmission-geojson.py` (pyproj, reproducible via
  `WBG_DIR=…`). GeoJSON kept on disk at
  `docs/data/morocco/transmission-lines.geojson` — not rendered,
  reserved as v0.2 calc-engine input (need real geometry for the
  graph, not rendered tiles).
- **v0.2 calc-engine design doc** — `CALC_ENGINE.md` scopes the
  node-capacity model using OSM Overpass as primary + WBG 2018 as
  cross-check. NOT YET BUILT.
- **Tester agent upgrade** — new `GO-STATIC` verdict tier. Static-only
  passes are no longer shippable without browser evidence.

## 🟢 Now — v0.2 in flight

- **Calc engine — phase 1** — build the grid graph offline:
  `scripts/build-grid-graph.py` emits `nodes.geojson` + `edges.json` by
  snapping line endpoints within 500 m, tagging max-kV per node. No UI yet.
- **Calc engine — phase 2** — compute per-node N−1 headroom from SIL
  tables + existing connected generation/load. Precomputed, ships as
  `grid-graph.json` so the browser stays fast.
- **Calc engine — phase 3** — "click anywhere" popup in `app.js`:
  nearest-node distance, headroom MW, dominant kV, 1–5 score.

## ✅ Shipped (v1.4)

- **Tester agent** — `.claude/agents/map-tester.md`. Runs the pre-flight
  checklist; returns GO / NO-GO with evidence. Two-agent loop wired
  into DEBUGGING.md.
- **Button readability pass** — `.ghost-btn` / `.icon-btn` rebuilt
  (text-0 on bg-3, teal hover, focus-visible, light-theme override).
  MapLibre control groups restyled.
- **Mapbox remnants stripped** — `docs/config.example.js` removed,
  legacy `.mapboxgl-*` CSS selectors pruned. Pure MapLibre now.
- **Timeline reverted** — year-slider pulled from UI, parked in "Later"
  with restore pointers to the v1.3 prototype commit.

## ✅ Shipped (v1.3)

- **DC provider legend** — bubbles coloured by operator (N+ONE, inwi,
  Maroc Telecom, Naver×Nvidia, Iozera, gov. sovereign); sidebar legend
  auto-filters to operators actually present in the data.
- **Debugger agent** — `.claude/agents/map-debugger.md`. Auto-invoked on
  bug reports. Refuses to guess; requires console output + one-line
  symptom before it'll touch code.

## ✅ Shipped (v1.2)

- **Black-screen fix** — CARTO vector style swapped for inline raster
  style (dark_all / light_all). Bulletproof.
- **OpenInfraMap vector overlay** — full OSM-sourced transmission grid,
  substations, plants worldwide. No ingest, no maintenance. ODbL.
- **Editorial grid stripped** — dropped 10 hand-traced MV/LV lines.
  We now only carry the 6 strategic features: ES-MA I/II/III, DZ-MA
  (idle), Xlinks UK-MA HVDC, Dakhla-Agadir HVDC. These render in teal
  (operational) or purple-dashed (planned) on top of OIM's grey grid.

## 🟢 Now — in flight this week

- **v1.1 engine swap** — Mapbox GL → MapLibre GL + CARTO dark-matter / positron.
  No token, no URL restriction. Matches the Pawel Czyzak / Ember stack.
- **Styling bundle** — DC radius ∝ `capacity_estimate_mw`;
  planned/announced DCs rendered at lower opacity; Western Sahara
  border filtered out of boundary render.
- **Cross-border interconnectors** — ES–MA I/II (operational, 2×700 MW),
  ES–MA III (planned, 2030), DZ–MA (idle since 2021), Xlinks UK–MA
  HVDC (planned, 2031, 3.6 GW).
- **Public launch prep** — Substack post draft (`MAP_SUBSTACK_POST.md`),
  in-app About modal stays, README updated with new quick-start.

## 🟡 Next — picked up once "Now" ships

- **Data-center pipeline refresh** — fold in operator-by-operator
  breakdown (N+ONE, inwi, Maroc Telecom, Atos, + announced Oracle MA region,
  Microsoft Azure MA region when confirmed). Add provider legend in the
  sidebar (color stripe per operator on the DC row).
- ~~**Substation dataset**~~ — *delivered via OpenInfraMap vector
  overlay in v1.2.* Full OSM `power=substation` coverage comes for
  free; no ingest pipeline needed.
- **DC detail pane** — on click, show `Tier`, `PUE` (if public),
  `cooling` (air / liquid / immersion), `connected_substation_id`.
- ~~**Bilingual UI (FR / EN)**~~ — *shipped 2026-10-18 (PR #95):*
  energy.wattu.org/fr/, built at deploy from `docs/index.html` by
  `scripts/build-map-i18n.mjs` (table: `scripts/map-i18n-fr.mjs`); app.js
  texts in its `T` table, picked by `<html lang>`; FR / EN link in the top
  bar keeps the view.

## 🟡 Next — picked up once "Now" ships

- **Capacity buildout timeline (prototyped in v1.3, reverted)** — year
  slider 2000→2035, filter `commissioning_year <= $year`, fade announced
  features in at their target year. Play button auto-advances. This is
  the Substack headline visual. Implementation already worked; pulled
  to keep v1.3 small. Restore when the Substack post needs it. Files:
  bottom drawer in `index.html`, `.timeline` block in `style.css`,
  `initTimeline()` + `applyYearFilter()` in `app.js`. Git history has
  the full diff under the pre-reverted commit.

## 🔵 Later — data source enhancements

- **OpenGridWorks** — monitor for MENA transmission coverage expansion.
  Currently US-agency data (EIA, HIFLD, EPA); global power plant layer
  (~120 K entries) is worth a one-off cross-check against Layer 1.
  https://opengridworks.com

- **Electricity Maps API** — replace the static electricity-mix chart
  with a live Morocco feed (15-min updates, Morocco available). Requires
  a free-tier API key; check rate limits before wiring into boot path.
  https://app.electricitymaps.com

- **PeeringDB — Maroc IX IXP point** — add Casablanca Internet Exchange
  as a point feature in the digital layer using the PeeringDB JSON API
  (`GET /api/ixlan/?id=2274`). Low lift: one feature, one source.
  https://www.peeringdb.com/ix/2274

- **Gridfinder distribution layer** — import predictive distribution
  lines for remote Morocco regions (southern Atlas, Saharan zones) where
  OSM/OIM coverage is sparse. Arderne et al. 2020, CC BY 4.0. The
  GeoPackage is ~1 GB; crop to a Morocco bounding box before ingest.
  https://zenodo.org/records/3628142

- **Global Transmission Database** (MIT) — cross-validate planned
  corridor geometries against this independent MIT-licensed dataset.
  Useful as a second opinion on the WBG 2018 corridor routing.
  https://github.com/Electricity-Transmission-Database/electricity-transmission-database

- **ITU Interactive Transmission Maps** — terrestrial backbone and
  broadband connectivity for Morocco; strong for developing-region
  policy context. Useful if a "connectivity" layer is ever added.
  https://www.itu.int/en/ITU-D/Technology/Pages/InteractiveTransmissionMaps.aspx

## 🔵 Later — v1.2+ scope
- ~~**Grid-suitability index (Pawel-style 1–5 score)**~~ — *shipped as
  on-click **Site check** (2026-11, see ASSUMPTIONS.md §11): grid
  distance, generation and loads within 50 km, connectivity, PVGIS yield.*
  Still open: a pre-computed per-0.1° raster, cooling-water proximity,
  seismic risk.
- **Layer 5 — renewable potential raster** — Global Solar Atlas GHI +
  Global Wind Atlas capacity factor as colored hillshade overlays.
- **Submarine cable full routes** — right now we only show landings.
  Render 2Africa, ACE, Atlas Offshore full great-circle paths using
  the TeleGeography dataset.
- **MENA expansion — Egypt** — drop `docs/data/egypt/` + one manifest
  entry in `countries.config.js`. Same schema. Primary sources: EETC,
  NREA, GEM, Datacentermap EG.

## 🔵 Later — from the IEA reports (added 2026-11-14)

Source: `editorial-system/Energy_Policies_beyond_IEA_Countries_Morocco.pdf`
(IEA, *Morocco 2019 Review*) and `editorial-system/EnergyandAI.pdf` (IEA,
*Energy and AI*). The Morocco review is from 2019: use it for how the
system works, and check every figure against a current source before it
ships (tariffs have changed, the Algeria gas pipeline closed in 2021, and
the low-voltage decree it calls pending passed as Law 82-21).

### solar.wattu.org (estimator)

- ~~**Electricity-price rise option**~~ — *done 2026-11-17:* 0 / 2 / 4 %
  a year chips on the 25-year gains card (`.rise-chip`, URL `t=`),
  `tariffRise` in `ROI.compute` and `Sizing`. 2 % stays the default (it
  was already `CONFIG.TARIFF_INFLATION_YR`), so the city pages and the
  chat are unchanged. It moves the curve and the suggested size; at a
  given size the payback (year one, today's prices) does not move.
- ~~**Solar water heater tip**~~ — *done 2026-12-04:* « Et l'eau chaude ? »
  card (électricité / butane / déjà solaire), `WaterHeater` in
  `solar/engine.js`. Electric: the kWh saved come off the ONEE bill
  through the tranches (≈ 5 years' payback on a 500 MAD bill, sooner than
  the panels). Butane at 50 MAD: ≈ 20 years, longer than the heater
  lasts; ≈ 8 years without the subsidy. Price 12,000 MAD for 200 L
  (8,500–18,000: lechantier.ma, sba.ma), to re-check from an installer.
- ~~**Farmer mode (solar pumping)**~~ — done: `/pompage/` already is
  this (crop or own volume, well depth, butane/diesel/ONEE replaced, FDA
  grant), in French and Darija. Added English on 2026-12-15, linked from
  the English estimator. The FDA grant terms (30 %, 30,000 MAD cap) date
  from the 2024 programme: re-check with a DPA before relying on them.
- ~~**"Use more at midday" advice**~~ — done 2026-12-15: the « Faites
  tourner à midi » card. It shows the share of production used at home
  and what a kWh is worth against the surplus (lost, or sold at 0.18 MAD
  up to 20 %). Appliance chips (washer, electric water heater, pool pump)
  replace the slider; `LoadShift` in `engine.js` raises the daytime share
  by the kWh moved. Advice only: the main estimate is unchanged. The kWh
  per appliance are assumptions (`CONFIG.LOAD_SHIFT_*`).
- **Summer cooling message** — demand peaks in summer with air
  conditioning, when panels produce the most (review ch. 1 and
  ch. 7). Use it in the hero copy or the monthly chart caption.
- **Green credit lines in the financing comparison** — add MorSEFF-type
  green loans (the review names Banque Populaire and BMCE, ch. 4, Box 4.2)
  if a current retail product and rate can be found.
- **"Cut waste first" step** — an optional checklist (LED, AC setpoint,
  water heater timer) before sizing, so the system isn't sized for
  consumption the user is about to cut. Why: the review calls energy
  efficiency the policy area facing the biggest implementation problems
  (ch. 1).

### energy.wattu.org (map + editorial)

- **Industrial "super-peak" demand response** — tag the industrial sites
  on the map that take ONEE's super-peak tariff (they drop off the
  high-voltage grid during evening peaks in exchange for cheaper off-peak
  power; review ch. 4, "Industry"). Direct evidence for thesis
  sub-claim 3. Needs a current list of sites; the review gives none.
- **Flexibility layer** — group pumped storage, solar-thermal plants with
  storage and the Spain/Portugal links under one "flexibility" toggle,
  with the review's 15 %-variable-renewables-by-2030 figure updated to a
  current source.
- **Data-centre grid-delay context in Site check** — add a line to the
  on-click Site check: the IEA estimates ~20 % of planned data-centre
  projects worldwide risk grid delays, and new transmission takes 4–8
  years (*Energy and AI*, executive summary). Supports "build where the
  grid already is", which is what Site check answers.
- **Counter-argument post** — *Energy and AI*: in emerging economies data
  centres are only ~5 % of electricity demand growth to 2030; air
  conditioning, motors and EVs grow more. Write the piece that faces this
  head-on against the thesis ("compute load is the new industrial load").
- **Energy–water notes** — add dry cooling (solar-thermal plants) and
  renewable-powered desalination to the water layer's notes, from the
  review's energy–water section.

## ⚪ Icebox — ideas to revisit

- Live grid-frequency readout from ENTSO-E (ES adjacent zone as proxy).
- Carbon-intensity overlay (electricityMap API) — API is paid, so deferred.
- 3D buildings around DC clusters (Mapbox `fill-extrusion`) — MapLibre
  supports it; cosmetic.
- Tile-serve the static GeoJSONs as vector tiles via `tippecanoe`
  once counts exceed ~5k features (won't happen in v1.x).
- CSV export button per layer — useful for researchers; low lift.
- Embed mode — `?embed=1` strips topbar/sidebar so the map can iframe
  cleanly into a Substack post.

## 💡 Brainstorm — unsorted ideas

*Things worth discussing before assigning a column. Prune aggressively.*

- **Animated capacity buildout** *(captured in Later as "timeline")* —
  year-by-year generation additions, location-aware. Substack
  headline visual. Confirm format: drawer slider vs autoplay GIF.
- **"What if" scenario toggle** — show MA grid with / without Xlinks, with /
  without DZ–MA interconnector restored.
- **Loss-of-load probability overlay** — needs Aramco / ONEE dispatch
  data that isn't public; probably icebox.
- **Show EU gas LNG terminals on the Iberian side** — Morocco imports
  gas via Medgaz + Maghreb-Europe; a one-screen view of the gas
  corridor explains why the gas plants are where they are.
- **Climate stress layer** — heat-stress days / water-stress index
  at DC locations. Makes the "Morocco as data-center hub" pitch
  honest about cooling constraints.
- **News ticker** — latest 5 press items per layer (RSS → GitHub Action
  → `docs/data/news.json`). Low-maintenance if the feed is stable.
- **Investor-facing view** — same data, different framing:
  sort DCs by `investment_usd`, show a `$/MW` ladder.

---

## How to move a card

Edit this file, commit `chore(backlog): <what changed>`. No separate
tool. If an item grows beyond a one-line blurb, promote it to an issue
on GitHub and link it here.

## Definition of Done per column

- **Now → Next**: merged to `main`, live on GitHub Pages, screenshot
  in the commit or PR body.
- **Next → Later**: scoped with a concrete data source identified.
- **Later → Icebox**: explicit decision *not* to build, with a reason.
