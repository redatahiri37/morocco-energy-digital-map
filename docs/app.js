/* =============================================================
   Energy × Digital Nexus — Infrastructure Map (multi-country)
   Single-file app logic: country switch, layers built from
   countries.config.js by `kind`, KPIs, tooltips, popups, theme,
   methodology modal. MapLibre GL + OpenFreeMap basemap, no token.
   ============================================================= */

(function(){
  "use strict";
  // Deploys add ?v=<commit> to this script's URL (see validate.yml); reuse it
  // on the data files so a phone never mixes new code with cached old data.
  const ASSET_V = (()=>{ try{ return new URL(document.currentScript.src).search; }catch(e){ return ""; } })();
  // Data files are addressed from this script's folder, the site root, not
  // from the page: /fr/ loads the same ./data/ as /.
  const SITE_ROOT = (()=>{ try{ return new URL(".", document.currentScript.src).href; }catch(e){ return location.href; } })();
  const dataUrl = (c, file)=>new URL(c.dataPath + file, SITE_ROOT).href + ASSET_V;

  // ---------- Language ----------
  // The page's <html lang> picks it: energy.wattu.org/ is English, /fr/ is
  // French (built from index.html by scripts/build-map-i18n.mjs). The texts
  // this script writes come from T; numbers follow the language (7.7 / 7,7).
  // Data stays as published: plant names, sources, technology, operators.
  const LANG = document.documentElement.lang === "fr" ? "fr" : "en";
  const LOCALE = LANG === "fr" ? "fr-FR" : "en-GB";
  const FR = LANG === "fr";
  const PCT = FR ? "\u202f%" : "%";      // French sets a narrow space before %
  const COLON = FR ? "\u00a0:" : ":";    // ...and before a colon
  function nfmt(v, max, min){
    return new Intl.NumberFormat(LOCALE, { maximumFractionDigits: max || 0, minimumFractionDigits: min || 0 }).format(v);
  }
  const countryLabel = (c)=>(FR && c.labelFr) || c.label;
  const layerTitle = (L)=>(FR && L.titleFr) || L.title;
  const partnerLabel = (lf)=>(FR && lf.partnerFr) || lf.partner;
  // A config source (or boundary note) in the page's language: countries.config.js
  // keeps the French next to it as sourceFr / noteFr, mix files as source_fr.
  const srcText = (o, k = "source")=>(FR && (o[k + "Fr"] || o[k + "_fr"])) || o[k];
  const T = FR ? {
    soon: "bientôt", live: "direct", updated: "mis à jour",
    groupPower: "Électricité", groupWater: "Eau", groupDemand: "Demande",
    docTitle: (c)=>`Wattu Energy — carte des infrastructures (${c})`,
    credits: (x)=>`Données : ${x} · `,
    issueData: (c)=>`Carte ${c} — correction de données`,
    issueFeature: (c, n)=>`Carte ${c} — correction : ${n}`,
    issueBody: (id)=>`Identifiant : ${id}\n\nCorrection proposée :\n`,
    attribToggle: "Afficher les crédits", dataFrom: "Données",
    inService: "En service", pipeline: "En projet", dcSites: "Data centers", dcPipeline: "Projets data centers",
    dcInvestment: "Investissement DC", sites: "sites", plantsCredit: "centrales : ",
    kpiServiceTip: "Centrales de la carte en exploitation",
    kpiPipelineTip: "Centrales de la carte en construction ou annoncées. « — » : la source ne liste que les centrales construites.",
    mixSrc: "Mix électrique", boundary: "Frontière", basemap: "Fond de carte",
    mixSrcNote: (y)=>`chiffres ${y} ; nationaux, pas une somme de la carte`,
    demandSrc: "Demande nationale", demandNote: "Demande", liveNote: "Direct",
    liveSteps: "pas de 5 minutes, heures dans votre fuseau horaire",
    liveSrc: (p)=>`Flux en direct, liaison ${p}`, liveSrcNote: "toutes les 5 minutes, via le Worker de Wattu",
    liveSrcNet: "flux net, tous câbles confondus", cables: (n)=>`${n} câbles`,
    liveOff: "Indisponible pour le moment", noFlow: "Aucun flux",
    flowIn: (c, p)=>`Import ${p} → ${c}`, flowOut: (c, p)=>`Export ${c} → ${p}`,
    basemapLi: 'MapLibre GL + <a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a>, © contributeurs <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> (ODbL) — public, sans jeton.',
    statusSome: (n, t, pipe)=>`${n} sur ${t} actifs cartographiés ` + (pipe ? "sont en construction, annoncés ou planifiés." : "sont en service."),
    statusNonePipe: "Aucun actif cartographié de ce pays n'est en construction ou annoncé : ses sources ne listent que l'existant.",
    statusNoneService: "Aucun actif cartographié de ce pays n'est indiqué en service.",
    totalGen: (v)=>`${v} TWh produits`, totalCap: (v)=>`${v} GW installés`,
    keyPicked: " — cliquer à nouveau pour tout afficher.", keyPick: " — n'afficher que ces centrales sur la carte.",
    filterLine: (f, n)=>`Carte : ${f} uniquement · ${n} centrale${n > 1 ? "s" : ""} affichée${n > 1 ? "s" : ""}`,
    showAll: "Tout afficher",
    renewables: "Renouvelables", ofGen: "de la production", ofCap: "de la capacité", ofDemand: "de la demande",
    trade: "Échanges", balanced: "Importations et exportations s'équilibrent",
    netImports: "Importations nettes", netExports: "Exportations nettes", co2: "Intensité CO₂",
    coverage: (layer, f, mapped, rest)=>`Couche « ${layer} »${f ? " (" + f + ")" : ""} : ${mapped} en service, ${rest}`,
    coveragePct: (pct, nat)=>`soit ${pct} des ${nat} installés. `,
    coverageOver: (nat)=>`pour ${nat} installés selon Ember. `,
    coverageStorage: (v)=>`Le pompage-turbinage (${v}) n'est pas compté : Ember l'exclut. `,
    gap: (names)=>`La source n'indique aucune capacité pour : ${names}, qui produit pourtant ; cette vue la sous-estime. `,
    source: "Source : ",
    clusterTip: (n, mw)=>`${n} centrales · ${mw}`, clusterHint: "Cliquer pour zoomer",
    fuelShort: { coal:"Charbon", gas:"Gaz", oil:"Fioul", nuclear:"Nucléaire", hydro:"Hydraulique", wind:"Éolien",
                 solar:"Solaire", biomass:"Bioénergie", geothermal:"Géothermie" },
    estDemand: "env.", cableLanding: "Atterrissement de câble sous-marin",
    badgeGen: "Production", badgeOsm: "Production · OpenStreetMap", badgeIndustry: "Consommateur industriel",
    badgeCable: "Câble sous-marin", badgeDC: "Data center", badgeInfra: "Infrastructure", badgeLine: "Ligne de transport",
    capacity: "Puissance", fuel: "Filière", technology: "Technologie", commissioned: "Mise en service", targetYear: "Année visée",
    annualOutput: "Production annuelle", annualOutputNote: (y)=>`estimation WRI, ${y}`,
    sector: "Secteur", estDemandK: "Demande estimée", gridConnection: "Raccordement", precision: "Précision",
    operator: "Opérateur", investment: "Investissement", energised: "Mise sous tension",
    voltage: "Tension", status: "Statut", kind: "Type", hvdcPlanned: "HVDC (prévu)", ac: "Alternatif",
    rawData: "Données brutes", viewOim: "Voir sur OpenInfraMap ↗", fixOsm: "Corriger sur OpenStreetMap ↗",
    reportError: "Signaler une erreur", primarySource: "Source primaire ↗", copyLink: "Copier le lien",
    unnamedOsm: "Centrale sans nom (OSM)", osmSource: "Contributeurs OpenStreetMap via OpenInfraMap",
    layersFailed: (names)=>`Données non chargées\u00a0: ${names}. Rechargez la page pour réessayer.`,
    west: "O", linkCopied: "Lien copié", copyFromBar: "Copiez le lien depuis la barre d'adresse",
    powerPlant: "Centrale", industry: "Industrie", cableShort: "Atterrissement de câble", dataCentre: "Data center",
    line: "Ligne", demand: (mw)=>`~${mw} de demande`,
    currentCountry: "Pays affiché", goCountry: "Aller à ce pays",
    searching: "Recherche dans les autres pays…",
    noMatch: "Aucun résultat parmi les actifs cartographiés. Les centrales OSM ne sont pas cherchables.",
    allCountries: "Tous les pays — vue d'ensemble", docTitleOverview: "Wattu Energy — tous les pays",
    legendRenew: "Renouvelables, part de la production", legendCo2: "CO₂ du secteur électrique par kWh produit",
    overviewNote: (years)=>`Ember, dernière année par pays (${years}). Cliquer sur un pays pour l'ouvrir.`,
    clickToOpen: "Cliquer pour ouvrir", noData: "Pas de données de mix", openCountry: (c)=>`Ouvrir : ${c}`,
    sheetMore: "Afficher plus", sheetLess: "Afficher moins",
    waterCat: { transfer:"Transfert d'eau", dam:"Barrage", desalination:"Dessalement" },
    badgeWater: { transfer:"Autoroute de l'eau", dam:"Barrage", desalination:"Station de dessalement" },
    flow: "Débit", length: "Longueur", pumping: "Pompage", pumpingStations: (n)=>`${n} station${n > 1 ? "s" : ""} de pompage`,
    route: "Trajet", storage: "Retenue", height: "Hauteur", river: "Cours d'eau", purpose: "Usage",
    waterCapacity: "Capacité", plantPower: "Puissance", estLoad: "Charge moyenne estimée",
    estLoadNote: (k)=>`hypothèse ${k} kWh/m³`, energySupply: "Énergie", hm3: "Mm³", hm3yr: "Mm³/an",
    noPlantFigure: "non publiée par site", waterSearch: "Eau",
    lensLabel: "Perspective",
    badgeBasin: "Bassin hydraulique", basinWord: "Bassin", area: "Superficie",
    bDams: "Nouveaux barrages", bHydro: "Centrales hydrauliques", bDesal: "Dessalement",
    bIn: "Reçoit", bOut: "Envoie", bNone: "aucun", bRain: "Pluie 2050 (CMIP6, médiane)",
    bRainV: (a, b)=>`${a} (SSP2-4.5) · ${b} (SSP5-8.5)`, bInflow: "Apports 2050 (élasticité 2–3)",
    bSplit: (a, b)=>`en service ${a} · en chantier ${b} Mm³`, bNote: "Contours approchés à partir de HydroBASINS, pas les limites officielles des agences de bassin. Pluie : moyenne nationale.",
    chTitle: "Remplissage et projections", chTitleInflow: "Apports projetés", chHist: "relevés datés", chMean: "moyenne des relevés",
    chToday: "aujourd'hui", chNoHist: "Pas de relevé historique sourcé pour ce barrage : variation des apports seulement.",
    chNote: (k)=>`Projection indicative : moyenne des relevés × (1 + ε × variation de pluie), ε = 2 à 3 ; barres = fourchette p10–p90 des modèles CMIP6 (moyenne nationale, 2020-2039 et 2040-2059 vs 1995-2014), point = médiane, ε = 2,5. Ne modélise ni la gestion des lâchers ni la demande.`,
    chNoteInflow: "Variation des apports = ε × variation de pluie, ε = 2 à 3 ; barres = fourchette p10–p90 des modèles CMIP6, point = médiane.",
    chSources: "Sources des relevés",
    wTransferOn: "Transferts en service", wTransferPipe: "Transferts prévus",
    wStorageOn: "Nouveaux barrages · en service", wStoragePipe: "Nouveaux barrages · en chantier",
    wDesalOn: "Dessalement · en service", wDesalPipe: "Dessalement · en chantier",
    wLoad: "Charge du dessalement (est.)", wLoadNow: "en service", wLoadAll: "avec les chantiers",
    wOfPeak: (pct)=>`${pct} de la pointe record`,
    wNoFigure: (n)=>`+ ${n} sans chiffre publié`,
    wNote: (k)=>`Sommes des couches eau. Charge moyenne : production des usines de dessalement à ${k} kWh/m³ ; pompage des transferts non compté.`
  } : {
    soon: "soon", live: "live", updated: "updated",
    groupPower: "Electricity", groupWater: "Water", groupDemand: "Demand",
    docTitle: (c)=>`Wattu Energy — ${c} infrastructure map`,
    credits: (x)=>`Data: ${x} · `,
    issueData: (c)=>`${c} map — data correction`,
    issueFeature: (c, n)=>`${c} map — correction: ${n}`,
    issueBody: (id)=>`Feature id: ${id}\n\nSuggested correction:\n`,
    attribToggle: "Toggle attribution", dataFrom: "Data from",
    inService: "In service", pipeline: "Pipeline", dcSites: "Data centres", dcPipeline: "DC pipeline",
    dcInvestment: "DC investment", sites: "sites", plantsCredit: "plants: ",
    kpiServiceTip: "Plants on the map that are operating",
    kpiPipelineTip: "Plants on the map under construction or announced. — means the plant source lists built plants only.",
    mixSrc: "Electricity mix", boundary: "Boundary", basemap: "Basemap",
    mixSrcNote: (y)=>`${y} figures; national, not summed from the map`,
    demandSrc: "National demand", demandNote: "Demand", liveNote: "Live",
    liveSteps: "5-minute steps, times in your time zone",
    liveSrc: (p)=>`Live flow, ${p} link`, liveSrcNote: "every 5 minutes, through Wattu's Worker",
    liveSrcNet: "net flow over all its cables", cables: (n)=>`${n} cables`,
    liveOff: "Unavailable right now", noFlow: "No flow",
    flowIn: (c, p)=>`${c} importing from ${p}`, flowOut: (c, p)=>`${c} exporting to ${p}`,
    basemapLi: 'MapLibre GL + <a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a>, © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors (ODbL) — public, no token required.',
    statusSome: (n, t, pipe)=>`${n} of ${t} mapped assets ` + (pipe ? "are under construction, announced or planned." : "are in service."),
    statusNonePipe: "None of this country's mapped assets is under construction or announced: its sources list built ones only.",
    statusNoneService: "None of this country's mapped assets is listed as in service.",
    totalGen: (v)=>`${v} TWh generated`, totalCap: (v)=>`${v} GW installed`,
    keyPicked: ". Pick again to show every plant.", keyPick: ". Show only these plants on the map.",
    filterLine: (f, n)=>`Map: ${f.toLowerCase()} plants only · ${n} shown`,
    showAll: "Show all",
    renewables: "Renewables", ofGen: "of generation", ofCap: "of capacity", ofDemand: "of demand",
    trade: "Trade", balanced: "Imports and exports balance",
    netImports: "Net imports", netExports: "Net exports", co2: "CO₂ intensity",
    coverage: (layer, f, mapped, rest)=>`${layer} layer${f ? ", " + f.toLowerCase() : ""}: ${mapped} in service, ${rest}`,
    coveragePct: (pct, nat)=>`${pct} of the ${nat} installed. `,
    coverageOver: (nat)=>`against ${nat} installed per Ember. `,
    coverageStorage: (v)=>`Pumped storage (${v}) is not counted: Ember leaves it out. `,
    gap: (names)=>`The source lists no ${names} capacity though it generates power: this view undercounts it. `,
    source: "Source: ",
    clusterTip: (n, mw)=>`${n} plants · ${mw}`, clusterHint: "Click to zoom in",
    fuelShort: { coal:"Coal", gas:"Gas", oil:"Oil", nuclear:"Nuclear", hydro:"Hydro", wind:"Wind",
                 solar:"Solar", biomass:"Bioenergy", geothermal:"Geothermal" },
    estDemand: "est.", cableLanding: "Submarine cable landing",
    badgeGen: "Generation", badgeOsm: "Generation · OpenStreetMap", badgeIndustry: "Industrial consumer",
    badgeCable: "Submarine cable", badgeDC: "Data center", badgeInfra: "Infrastructure", badgeLine: "Transmission line",
    capacity: "Capacity", fuel: "Fuel", technology: "Technology", commissioned: "Commissioned", targetYear: "Target year",
    annualOutput: "Annual output", annualOutputNote: (y)=>`WRI estimate, ${y}`,
    sector: "Sector", estDemandK: "Est. demand", gridConnection: "Grid connection", precision: "Precision",
    operator: "Operator", investment: "Investment", energised: "Energised",
    voltage: "Voltage", status: "Status", kind: "Kind", hvdcPlanned: "HVDC (planned)", ac: "AC",
    rawData: "Raw data", viewOim: "View on OpenInfraMap ↗", fixOsm: "Fix on OpenStreetMap ↗",
    reportError: "Report an error", primarySource: "Primary source ↗", copyLink: "Copy link",
    unnamedOsm: "Unnamed plant (OSM)", osmSource: "OpenStreetMap contributors via OpenInfraMap",
    layersFailed: (names)=>`Data not loaded: ${names}. Reload the page to try again.`,
    west: "W", linkCopied: "Link copied", copyFromBar: "Copy the link from the address bar",
    powerPlant: "Power plant", industry: "Industry", cableShort: "Cable landing", dataCentre: "Data centre",
    line: "Line", demand: (mw)=>`~${mw} demand`,
    currentCountry: "Current country", goCountry: "Go to this country",
    searching: "Searching the other countries…",
    noMatch: "No match in the mapped assets. OSM power plants are not searchable.",
    allCountries: "All countries — overview", docTitleOverview: "Wattu Energy — all countries",
    legendRenew: "Renewables, share of generation", legendCo2: "Power-sector CO₂ per kWh generated",
    overviewNote: (years)=>`Ember, latest year per country (${years}). Click a country to open it.`,
    clickToOpen: "Click to open", noData: "No mix data", openCountry: (c)=>`Open ${c}`,
    sheetMore: "Show more", sheetLess: "Show less",
    waterCat: { transfer:"Water transfer", dam:"Dam", desalination:"Desalination" },
    badgeWater: { transfer:"Water highway", dam:"Dam", desalination:"Desalination plant" },
    flow: "Flow", length: "Length", pumping: "Pumping", pumpingStations: (n)=>`${n} pumping station${n > 1 ? "s" : ""}`,
    route: "Route", storage: "Storage", height: "Height", river: "River", purpose: "Use",
    waterCapacity: "Capacity", plantPower: "Power", estLoad: "Est. average load",
    estLoadNote: (k)=>`assuming ${k} kWh/m³`, energySupply: "Energy", hm3: "million m³", hm3yr: "million m³/yr",
    noPlantFigure: "not published per plant", waterSearch: "Water",
    lensLabel: "Perspective",
    badgeBasin: "Hydraulic basin", basinWord: "Basin", area: "Area",
    bDams: "New dams", bHydro: "Hydro plants", bDesal: "Desalination",
    bIn: "Receives", bOut: "Sends", bNone: "none", bRain: "Rainfall 2050 (CMIP6, median)",
    bRainV: (a, b)=>`${a} (SSP2-4.5) · ${b} (SSP5-8.5)`, bInflow: "Inflow 2050 (elasticity 2–3)",
    bSplit: (a, b)=>`in service ${a} · being built ${b} million m³`, bNote: "Outlines approximated from HydroBASINS, not the official basin-agency limits. Rainfall: national mean.",
    chTitle: "Fill level and projections", chTitleInflow: "Projected inflow", chHist: "dated readings", chMean: "mean of readings",
    chToday: "today", chNoHist: "No sourced fill history for this dam: inflow change only.",
    chNote: (k)=>`Indicative projection: mean of readings × (1 + ε × rainfall change), ε = 2 to 3; bars = p10–p90 range of the CMIP6 models (national mean, 2020-2039 and 2040-2059 vs 1995-2014), dot = median with ε = 2.5. Release rules and demand are not modelled.`,
    chNoteInflow: "Inflow change = ε × rainfall change, ε = 2 to 3; bars = p10–p90 range of the CMIP6 models, dot = median.",
    chSources: "Reading sources",
    wTransferOn: "Transfers in service", wTransferPipe: "Transfers planned",
    wStorageOn: "New dams · in service", wStoragePipe: "New dams · being built",
    wDesalOn: "Desalination · in service", wDesalPipe: "Desalination · being built",
    wLoad: "Desalination load (est.)", wLoadNow: "in service", wLoadAll: "with the pipeline",
    wOfPeak: (pct)=>`${pct} of the record peak`,
    wNoFigure: (n)=>`+ ${n} with no published figure`,
    wNote: (k)=>`Summed from the water layers. Average load: desalination output at ${k} kWh/m³; transfer pumping not counted.`
  };
  // Data values shown as words: fuel, status, precision, Moroccan sectors.
  const FUEL_WORD = FR
    ? { coal:"charbon", gas:"gaz", oil:"fioul", nuclear:"nucléaire", hydro:"hydraulique", wind:"éolien",
        solar:"solaire", biomass:"biomasse", waste:"déchets", geothermal:"géothermie" }
    : {};
  // The mix legend's labels, by fuel key (English keeps mix.json's own).
  const MIX_LABEL = FR
    ? { coal:"Charbon", gas:"Gaz", oil:"Fioul et autres fossiles", nuclear:"Nucléaire", hydro:"Hydraulique",
        wind:"Éolien", solar:"Solaire", biomass:"Bioénergie", geothermal:"Géothermie et autres" }
    : {};
  const STATUS_WORD_ALL = FR
    ? { operational:"en service", construction:"en construction", announced:"annoncé", planned:"planifié", idle:"à l'arrêt" }
    : { operational:"operational", construction:"construction", announced:"announced", planned:"planned", idle:"idle" };
  const PRECISION_WORD = FR ? { exact:"exacte", approximate:"approximative" } : {};
  const SECTOR_WORD = FR
    ? { "phosphates / fertilisers":"phosphates / engrais", "phosphate mining":"mines de phosphate", "cement":"ciment",
        "steel":"acier", "automotive":"automobile", "oil refining":"raffinage", "mining / metallurgy":"mines / métallurgie" }
    : {};
  const word = (table, v)=>Object.hasOwn(table, v) ? table[v] : v;

  // ---------- Config & country manifest ----------
  const DEFAULT_COUNTRY = "morocco";

  // Basemap: OpenFreeMap vector styles — open, no key, no account.
  // (CARTO's free tiles now arrive stamped "API KEY REQUIRED".) Positron
  // for light, Dark for dark: both are low-contrast so the data layers
  // carry the colour. The styles bring their own glyph server, which is
  // where our label fonts come from.
  function basemapStyle(theme){
    return "https://tiles.openfreemap.org/styles/" + (theme === "dark" ? "dark" : "positron");
  }

  // Used only if the OpenFreeMap style itself can't be fetched: a plain
  // background, so the data layers still render instead of nothing at all.
  function fallbackStyle(theme){
    return {
      version: 8,
      glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
      sources: {},
      layers: [{ id:"background", type:"background",
                 paint:{ "background-color": theme === "dark" ? "#070D1A" : "#F5F7FA" } }]
    };
  }

  // Fonts on the OpenFreeMap glyph server. Labels also get their own
  // sources (see addLabelLayer) so a font failure can only hide text,
  // never the points.
  const FONT_REGULAR = ["Noto Sans Regular"];
  const FONT_BOLD    = ["Noto Sans Bold"];

  // OpenInfraMap vector tiles — transmission grid, substations, plants.
  // Data is OSM under ODbL; attribution is mandatory.
  const OIM_TILES = "https://openinframap.org/tiles/{z}/{x}/{y}.pbf";
  const OIM_ATTR  = '<a href="https://openinframap.org" target="_blank" rel="noopener">OpenInfraMap</a> (ODbL)';
  // Our own attribution text. MapLibre's control renders each source's
  // `attribution` as HTML, and the basemap style is third-party JSON
  // fetched at runtime, outside SRI: a tampered style would run script here.
  const ATTRIBUTION =
    '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> ' +
    '<a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> ' +
    T.dataFrom + ' <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · ' +
    OIM_ATTR + ' · <a href="https://maplibre.org/" target="_blank" rel="noopener">MapLibre</a>';
  // Wattu's Worker (solar/proxy): relays live data whose source sends no
  // CORS header, such as REE's Spain–Morocco flow. Listed in docs/_headers.
  const LIVE_API = "https://solar-pvgis.redatahiri.workers.dev";
  const COUNTRIES = window.COUNTRIES || {};
  const ENABLED   = (window.COUNTRIES_ENABLED || ["morocco"]).filter(k=>COUNTRIES[k]);
  const REPO_URL  = "https://github.com/redatahiri37/morocco-energy-digital-map";

  // Fuel colours: each fuel keeps the hue readers expect (coal brown, gas
  // orange, oil crimson, nuclear purple, hydro blue, wind cyan, solar gold,
  // bioenergy green, geothermal pink), its lightness and chroma set per
  // theme so that any two fuels side by side in a country's mix bar stay
  // apart, also for colour-blind readers. scripts/check-map-palette.mjs
  // holds the rules (CI); change a value only with it passing. Waste plants
  // take bioenergy's colour, as in the mix and its filter.
  const FUEL_COLORS = {
    light: { coal:"#7C4E00", gas:"#EC6002", oil:"#C02553", nuclear:"#7C298E", hydro:"#3A69E2",
             wind:"#01A2B6", solar:"#E0AA00", biomass:"#00A039", geothermal:"#E669AB" },
    dark:  { coal:"#895700", gas:"#EF630A", oil:"#C6335B", nuclear:"#A23DB9", hydro:"#4D7FFF",
             wind:"#00A7BB", solar:"#B98D00", biomass:"#328541", geothermal:"#DE62A3" }
  };
  // Water (transfers, dams, desalination) is one teal, its categories told
  // apart by mark: lines with flow arrows, triangles, hexagons.
  // The other point layers are told apart from the plants by shape, not by
  // more hues (the fuels hold the colour wheel): data centres are violet
  // diamonds, cable landings violet rings, industrial sites slate squares
  // (a neutral on purpose). Their operator or sector is in the tooltip and
  // popup. Plant clusters mix fuels, so their bubbles are a neutral too
  // (cluster, with its label ink), apart from the industry slate; so is the
  // halo of plants in the pipeline. Checked by the same script as the fuels.
  const LAYER_COLORS = {
    light: { digital:"#7C3AED", industrial:"#64748B", water:"#00897B", cluster:"#334155", clusterInk:"#FFFFFF" },
    dark:  { digital:"#8B5CF6", industrial:"#94A3B8", water:"#16A085", cluster:"#CBD5E1", clusterInk:"#0B1426" }
  };
  const FUEL_COLOR = {}, LAYER_COLOR = {};   // the current theme's, set by setMapPalette()
  function setMapPalette(){
    const theme = document.body.dataset.theme === "light" ? "light" : "dark";
    Object.assign(FUEL_COLOR, FUEL_COLORS[theme]);
    FUEL_COLOR.waste = FUEL_COLOR.biomass;
    Object.assign(LAYER_COLOR, LAYER_COLORS[theme]);
  }
  // Plant dots: area tracks capacity (radius ∝ √MW, with a floor so a 10 MW
  // plant stays visible) and grows with zoom. plantRadius() is the same curve
  // in JS, for the size key under the layer list.
  const PLANT_R_MIN = 3, PLANT_R_PER_SQRT_MW = 0.3;
  const PLANT_ZOOM_SCALE = [[4, 0.6], [7, 1], [10, 1.3]];
  function zoomScale(zoom){
    const s = PLANT_ZOOM_SCALE;
    if(zoom <= s[0][0]) return s[0][1];
    for(let i = 1; i < s.length; i++){
      if(zoom <= s[i][0]){
        const t = (zoom - s[i-1][0]) / (s[i][0] - s[i-1][0]);
        return s[i-1][1] + t * (s[i][1] - s[i-1][1]);
      }
    }
    return s[s.length-1][1];
  }
  const plantRadius = (mw, zoom)=>zoomScale(zoom) * (PLANT_R_MIN + PLANT_R_PER_SQRT_MW * Math.sqrt(Math.max(0, mw)));
  // The same curve as a MapLibre expression on a feature's MW field; `out`
  // turns the radius into another value (halo radius, label offset).
  function plantRadiusExpr(mwField, out){
    const r = (f)=>["*", f, ["+", PLANT_R_MIN,
      ["*", PLANT_R_PER_SQRT_MW, ["sqrt", ["max", 0, ["to-number", ["get", mwField], 0]]]]]];
    return ["interpolate", ["linear"], ["zoom"], ...PLANT_ZOOM_SCALE.flatMap(([z, f])=>[z, out ? out(r(f)) : r(f)])];
  }
  // Capacity in a cluster or tooltip: "850 MW", "4.2 GW".
  const fmtMW = (mw)=>mw >= 1000 ? short(mw/1000) + " GW" : nfmt(mw) + " MW";

  const GRID_COLOR       = "#E5E4E0";

  // Resolves current theme; called inside buildMapLayers which re-runs on theme change
  const isDark = () => document.body.dataset.theme !== "light";
  const INTERCONNECTOR_COLOR = () => isDark() ? "#60A5FA" : "#1D4ED8";
  const PLANNED_COLOR = "#a37df0";

  // Short operator names for tooltips (countries.config.js → `operators`).
  function operatorShort(op){
    const o = ((COUNTRIES[currentCountry] || {}).operators || []).find(x=>x.key === op);
    return o ? o.short : op;
  }
  const withAlpha = (hex, a)=>`rgba(${[1, 3, 5].map(i=>parseInt(hex.slice(i, i + 2), 16)).join(",")},${a})`;

  // How a point of a layer kind is drawn: on the map, and as its swatch in
  // the panel, tooltip, popup and search. null for the other kinds: plants
  // and lines are discs in the caller's colour.
  function markerOf(kind, p){
    if(kind === "industrial") return { shape:"square", color: LAYER_COLOR.industrial };
    if(kind === "digital") return { shape: p && p.category === "cable_landing" ? "ring" : "diamond", color: LAYER_COLOR.digital };
    if(kind === "water") return { shape: p && p.category === "desalination" ? "hexagon" : p && p.category === "transfer" ? "line" : "triangle", color: LAYER_COLOR.water };
    if(kind === "basin") return { shape:"area", color: LAYER_COLOR.water };
    return null;
  }
  // A swatch span with that shape; a ring takes its colour as a border.
  function markHtml(cls, m){
    if(m.shape === "line") return `<span class="${cls} shape-line" data-bg="${escapeHtml(m.color)}"></span>`;
    if(m.shape === "area") return `<span class="${cls} shape-area" data-border="${escapeHtml(m.color)}"></span>`;
    return m.shape === "ring"
      ? `<span class="${cls} shape-ring" data-border="${escapeHtml(m.color)}"></span>`
      : `<span class="${cls} shape-${m.shape}" data-bg="${escapeHtml(m.color)}"></span>`;
  }

  // Diamonds and squares are SDF icons made here (no sprite file, no font),
  // tinted with icon-color and outlined with icon-halo like the discs'
  // stroke. A new style drops its images, so each build adds them again.
  const SHAPE_PX = 40, SHAPE_HALF = 12;   // image size; the shape's half-size at icon-size 1
  function addShapeImages(){
    for(const shape of ["square", "diamond", "triangle", "hexagon", "arrow"]){
      const id = "shape-" + shape;
      if(map.hasImage(id)) continue;
      const n = SHAPE_PX, c = n / 2, data = new Uint8Array(n * n * 4);
      for(let y = 0; y < n; y++) for(let x = 0; x < n; x++){
        const dx = Math.abs(x + 0.5 - c), dy = Math.abs(y + 0.5 - c);
        // Distance to the edge in pixels, negative inside. MapLibre's SDF
        // puts the edge at 0.75 and reads 8 px per unit: halos need room.
        const d = shapeDistance(shape, x + 0.5 - c, y + 0.5 - c, dx, dy);
        data[(y * n + x) * 4 + 3] = Math.max(0, Math.min(255, Math.round(255 * (0.75 - d / 8))));
      }
      map.addImage(id, { width: n, height: n, data }, { sdf: true });
    }
  }

  // Signed distance (px, negative inside) to the edge of each SDF shape.
  // `x`, `y` from the centre (y down); `dx`, `dy` their absolute values.
  // Triangle and arrow are the max of their edges' half-planes: exact
  // inside, slightly round outside the corners, which a halo hides.
  function shapeDistance(shape, x, y, dx, dy){
    const H = SHAPE_HALF, R3 = Math.sqrt(3) / 2;
    if(shape === "square") return Math.max(dx, dy) - H;
    if(shape === "diamond") return (dx + dy - H) / Math.SQRT2;
    if(shape === "hexagon") return Math.max(dx * R3 + dy / 2, dy) - H * R3 * 1.1;
    if(shape === "triangle"){
      // Point down, like a dam's cross-section seen on the map.
      const yy = y + H * 0.2;
      return Math.max(-yy - H * 0.75, (yy * 0.5 + dx * R3) - H * 0.55);
    }
    // arrow: a chevron ">" pointing right (+x), for symbol-placement "line":
    // distance to its two strokes, minus their half-width.
    const seg = (ax, ay, bx, by)=>{
      const vx = bx - ax, vy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)));
      return Math.hypot(x - ax - t * vx, y - ay - t * vy);
    };
    const tip = H * 0.45, back = -H * 0.45, arm = H * 0.75;
    return Math.min(seg(back, -arm, tip, 0), seg(back, arm, tip, 0)) - H * 0.22;
  }

  // A layer's `kind` in countries.config.js picks its renderer. Every map
  // layer and source id is derived from the config layer id, so any number
  // of layers of any kind can coexist and nothing here names a Moroccan file.
  // The order is the draw order, bottom to top.
  const KINDS = ["oim", "basin", "oim-plants", "grid", "water", "power", "industrial", "digital"];
  const LIVE_KINDS = ["oim", "oim-plants"]; // drawn from OpenInfraMap tiles, no file

  // Rebuilt by buildMapLayers(): map layer id → { dataLayerId, kind, src, role }.
  // role "point" / "line" get hover + click, "cluster" zooms in on click.
  let mapLayers = {};

  // ---------- State ----------
  let map = null;
  let currentCountry = null;
  let layerData      = {};   // id -> GeoJSON
  let damLevels      = null; // countries.config.js damLevels: dated fill readings by feature id
  let rainProj       = null; // countries.config.js rainProjections: CMIP6 rainfall change
  let visibility     = {};   // id -> bool
  let hoveredLayer   = null; // { sourceId, dataLayerId, keepId } while a point is hovered
  let failedLayers   = [];   // layers whose file did not load (drawn empty)
  let boundaryData   = null;
  let mixData        = null;   // national mix (mix.json) of the current country
  let fuelFilter     = null;   // mix fuel key the plant layers are narrowed to, or null
  let lens           = "energy"; // countries.config.js lenses: energy / water / nexus
  let statusView     = "all";  // key of STATUS_VIEWS; kept across country switches
  let selected       = null;   // { layer, id } of the feature whose popup is open, if linkable

  // ---------- DOM refs ----------
  const $ = (sel)=>document.querySelector(sel);
  const tooltip = $("#tooltip");
  const popup   = $("#popup");
  const noTokenCard = $("#noTokenCard");

  // ---------- Theme ----------
  // localStorage throws when site data is blocked; the theme is a
  // convenience and must never stop the map from booting.
  const store = {
    get(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } },
    set(k, v){ try{ localStorage.setItem(k, v); }catch(e){ /* not remembered */ } }
  };
  const savedTheme = store.get("mg.theme") || "dark";
  document.body.dataset.theme = savedTheme;
  setMapPalette();
  $("#themeToggle").addEventListener("click", ()=>{
    const next = document.body.dataset.theme === "dark" ? "light" : "dark";
    document.body.dataset.theme = next;
    store.set("mg.theme", next);
    setMapPalette();
    if(map){
      // Full reload, not a diff: diffing Positron→Dark patches the basemap in
      // place, which drops our layers and never fires "style.load", so they
      // were never rebuilt (empty map after switching theme). Listen first.
      map.once("style.load", ()=>buildMapLayers(currentCountry));
      map.setStyle(basemapStyle(next), { diff:false });
    }
    if(currentCountry){ renderLayerList(currentCountry); renderMix(); }   // swatch and bar colours are theme-aware
    if(overview) renderOverview();
  });

  // ---------- Country selector ----------
  const countrySelect = $("#countrySelect");
  ENABLED.forEach(key=>{
    const o = document.createElement("option");
    o.value = key; o.textContent = countryLabel(COUNTRIES[key]);
    countrySelect.appendChild(o);
  });
  Object.keys(COUNTRIES).filter(k=>!ENABLED.includes(k)).forEach(key=>{
    const o = document.createElement("option");
    o.value = key; o.textContent = `${countryLabel(COUNTRIES[key])} (${T.soon})`;
    o.disabled = true;
    countrySelect.appendChild(o);
  });

  // ---------- Panel collapse ----------
  const layout = document.querySelector(".layout");
  $("#panelCollapse").addEventListener("click", ()=>layout.classList.add("panel-collapsed"));
  $("#panelExpand").addEventListener("click",   ()=>layout.classList.remove("panel-collapsed"));

  ["githubLink","githubContribute","githubFooter"].forEach(id=>{ const el = $("#"+id); if(el) el.href = REPO_URL; });
  const reportErrorFooter = $("#reportErrorFooter");

  // ---------- Methodology modal ----------
  const methModal = $("#methodologyModal");
  // While it is open the rest of the page is inert, so Tab stays inside.
  function setMethodology(open){
    methModal.classList.toggle("hidden", !open);
    for(const el of document.body.children) if(el !== methModal) el.inert = open;
    $(open ? "#methodologyClose" : "#methodologyBtn").focus();
  }
  $("#methodologyBtn").addEventListener("click", ()=>setMethodology(true));
  $("#methodologyClose").addEventListener("click", ()=>setMethodology(false));
  methModal.addEventListener("click", (e)=>{ if(e.target === methModal) setMethodology(false); });

  // ---------- Utility ----------
  // Same markup and classes as MapLibre's compact control, fixed text.
  function staticAttribution(){
    let el;
    return {
      onAdd(){
        el = document.createElement("details");
        el.className = "maplibregl-ctrl maplibregl-ctrl-attrib maplibregl-compact";
        el.open = true;
        el.innerHTML = '<summary class="maplibregl-ctrl-attrib-button" title="' + T.attribToggle + '" aria-label="' + T.attribToggle + '"></summary>' +
          '<div class="maplibregl-ctrl-attrib-inner">' + ATTRIBUTION + '</div>';
        el.firstChild.addEventListener("click", (e)=>{ e.preventDefault(); el.classList.toggle("maplibregl-compact-show"); });
        return el;
      },
      onRemove(){ el.remove(); }
    };
  }
  // Values below go into innerHTML: anything that is not a finite number
  // (a string slipped into the data) renders as "—", never as markup.
  // One decimal, dropped when it is 0: 2.2, 4.
  const short = (x)=>{ const r = Math.round(x * 10) / 10; return nfmt(r, r % 1 ? 1 : 0, r % 1 ? 1 : 0); };
  function fmtInvestment(v){
    v = num(v);
    if(v == null) return "—";
    if(v >= 1e9) return FR ? short(v/1e9) + " Md$" : "$" + short(v/1e9) + "B";
    if(v >= 1e6) return FR ? nfmt(v/1e6) + " M$" : "$" + nfmt(v/1e6) + "M";
    return FR ? nfmt(v) + " $" : "$" + nfmt(v);
  }
  function fmtCap(mw){ mw = num(mw); return mw == null ? "—" : nfmt(mw, 1) + " MW"; }
  function num(v){ return typeof v === "number" && Number.isFinite(v) ? v : null; }
  // Colours go in data-bg / data-border and are applied here, through the
  // DOM: the CSP allows no style="" attribute in HTML (no 'unsafe-inline').
  function paint(root){
    root.querySelectorAll("[data-bg]").forEach(el=>{ el.style.background = el.dataset.bg; });
    root.querySelectorAll("[data-border]").forEach(el=>{ el.style.borderColor = el.dataset.border; });
  }
  // Links only for http(s): HTML escaping does not stop javascript: URLs.
  function safeUrl(u){
    try { const p = new URL(u).protocol; return p === "https:" || p === "http:" ? u : ""; }
    catch(e){ return ""; }
  }
  function issueUrl(title, body){
    return REPO_URL + "/issues/new?title=" + encodeURIComponent(title) +
      (body ? "&body=" + encodeURIComponent(body) : "");
  }
  function escapeHtml(s){ return String(s==null?"":s).replace(/[&<>"']/g,c=>({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c])); }
  function layerConfig(layerId){
    return ((COUNTRIES[currentCountry] || {}).layers || []).find(L=>L.id === layerId);
  }
  function layerKind(layerId){ const L = layerConfig(layerId); return L ? L.kind : "other"; }
  // A grid layer whose features are all planned draws as a dashed purple line.
  function isPlannedGrid(layerId){
    const fc = layerData[layerId];
    return !!fc && fc.features.length > 0 && fc.features.every(f=>f.properties.status === "planned");
  }

  function showMapError(reason){
    noTokenCard.classList.remove("hidden");
    if(reason) console.warn("[MoroccoMap]", reason);
  }

  // ---------- Boot ----------
  // Data + map init race each other. Before v1.5 the fetches were small
  // enough that loadAllData usually beat map.on("load"); the 221 KB WBG
  // transmission file flipped that and buildMapLayers started running
  // against empty layerData, so nothing rendered. Track both readiness
  // signals explicitly and only build when both are true.
  let dataReady = false, mapReady = false;
  // A shared link's view and feature wait for the map and the data.
  let initialView = null, pendingFeature = null, pendingOverview = null;
  function tryBuild(){
    if(!(dataReady && mapReady)) return;
    setSheet(sheetStop);   // phones: the panel is rendered, so the peek is final; the view centres above it
    buildMapLayers(currentCountry);
    if(pendingOverview){ const link = pendingOverview; pendingOverview = null; enterOverview(link); }
    else if(pendingFeature){ openLinkedFeature(pendingFeature, !initialView); pendingFeature = null; }
    if(pendingSite){ const p = pendingSite; pendingSite = null; runSiteDiagnostic(p.lng, p.lat); }
    urlReady = true;
    syncLangLink();
  }

  function boot(){
    const link = readLink();
    const initialCountry = ENABLED.includes(link.country) ? link.country
      : ENABLED.includes(DEFAULT_COUNTRY) ? DEFAULT_COUNTRY : ENABLED[0];
    countrySelect.value = initialCountry;
    currentCountry = initialCountry;
    initialView = link.country === initialCountry ? link.view : null;
    if(link.site && !link.feature && link.country === initialCountry) pendingSite = link.site;
    if(link.overview){
      // The panel shows the overview from the start, not the country first.
      pendingOverview = link;
      countrySelect.value = OVERVIEW_KEY;
      layout.classList.add("is-overview");
    }
    loadAllData(initialCountry).then(committed=>{
      if(committed){
        applyLinkState(link);
        renderPanel(initialCountry);
        pendingFeature = link.feature;
      }
      dataReady = true;
      tryBuild();
    });
    bootMap();
  }

  function bootMap(){
    if(typeof maplibregl === "undefined"){ showMapError("MapLibre GL not loaded"); return; }
    try{
      const c = COUNTRIES[currentCountry];
      map = new maplibregl.Map({
        container: "map",
        style: basemapStyle(document.body.dataset.theme),
        center: initialView ? initialView.center : c.center,
        zoom: initialView ? initialView.zoom : c.zoom,
        attributionControl: false
      });
      map.addControl(new maplibregl.NavigationControl({ showCompass:false }), "bottom-right");
      map.addControl(staticAttribution(), "bottom-left");

      map.on("load", ()=>{ mapReady = true; tryBuild(); });
      map.on("moveend", ()=>syncUrl());
      map.on("dragstart", ()=>setSheet("peek"));   // phones: the map wants the room
      sheetMode();
      let sizeKeyFrame = 0;
      map.on("zoom", ()=>{
        if(sizeKeyFrame) return;
        sizeKeyFrame = requestAnimationFrame(()=>{ sizeKeyFrame = 0; if(currentCountry) renderSizeKey(); });
      });
      map.on("click", (e)=>{
        if(siteMode){ runSiteDiagnostic(e.lngLat.lng, e.lngLat.lat); return; }
        const features = map.queryRenderedFeatures(e.point, { layers: queryableLayers() });
        if(features.length === 0) closePopup();
      });
      let usingFallback = false;
      map.on("error", (e)=>{
        const err = e && e.error;
        console.warn("[MoroccoMap] map error:", err && String(err.message||""));
        // An error before the style has loaded means the basemap style
        // itself failed (the fetch error carries no URL to match on).
        if(!mapReady && !usingFallback && !map.isStyleLoaded()){
          usingFallback = true;
          map.setStyle(fallbackStyle(document.body.dataset.theme));
        }
      });
    } catch(err){
      showMapError(String(err));
    }
  }

  // Panel, KPIs and methodology for a country whose data is loaded.
  function renderPanel(countryKey){
    renderLens();
    renderMix();
    renderStatusNote();
    renderLoadNote();
    renderLayerList(countryKey);
    renderSizeKey();
    renderKPIs(countryKey);
    renderMethodologySources(countryKey);
  }

  // ---------- Data loading ----------
  // Resolves true once the country's data is in place, false if the user
  // switched to another country meanwhile (nothing is committed then).
  async function loadAllData(countryKey){
    const c = COUNTRIES[countryKey];
    // Per-country state starts clean: a country without a boundary file (or
    // without a layer) must not inherit the previous country's. Built in
    // locals and committed at the end, so a slower load for a country the
    // user has already switched away from can't overwrite the newer one.
    const data = {}, vis = {}, failed = [];
    let boundary = null, mix = null, levels = null, rain = null;
    try{
      const r = await fetch(dataUrl(c, "boundary.geojson"));
      if(r.ok) boundary = await r.json();
    } catch(e){ /* no boundary for this country */ }
    if(c.mix){
      try{
        const r = await fetch(dataUrl(c, c.mix));
        if(r.ok) mix = await r.json();
      } catch(e){ console.warn("[MoroccoMap] failed to load", c.mix, e); }
    }
    // Water extras, read by the dam chart and the basin popup.
    const extra = async (file)=>{
      if(!file) return null;
      try{ const r = await fetch(dataUrl(c, file)); return r.ok ? await r.json() : null; }
      catch(e){ console.warn("[MoroccoMap] failed to load", file, e); return null; }
    };
    [levels, rain] = await Promise.all([extra(c.damLevels), extra(c.rainProjections)]);

    const promises = c.layers.map(async (L, idx)=>{
      vis[L.id] = L.visible !== false;
      if(!L.file) return; // OIM or other virtual layers — no fetch needed
      try{
        const res = await fetch(dataUrl(c, L.file));
        if(!res.ok) throw new Error(res.status + " " + L.file);
        const fc = await res.json();
        // Ensure each feature has a stable numeric id — required for feature-state,
        // and the key setDim() addresses it by. Sources must NOT set promoteId:
        // that makes the renderer key features by properties.id instead, and
        // every setFeatureState call in setDim() then silently misses.
        fc.features.forEach((f,i)=>{ if(f.id == null) f.id = idx*10000 + i; });
        data[L.id] = fc;
      } catch(e){
        console.warn("[MoroccoMap] failed to load", L.file, e);
        data[L.id] = { type:"FeatureCollection", features:[] };
        failed.push(L);
      }
    });
    await Promise.all(promises);
    if(countryKey !== currentCountry) return false;
    layerData = data;
    failedLayers = failed;
    visibility = vis;
    boundaryData = boundary;
    mixData = mix;
    damLevels = levels;
    rainProj = rain;
    return true;
  }

  // ---------- Panel: layer list ----------
  function renderLayerList(countryKey){
    const c = COUNTRIES[countryKey];
    const host = $("#layerList");
    host.innerHTML = "";
    // Layers in three groups, in config order within each: what makes and
    // moves electricity, water, and what consumes it.
    const groupOf = (L)=>{
      const k = layerKind(L.id);
      return k === "water" || k === "basin" ? "water" : k === "industrial" || k === "digital" ? "demand" : "power";
    };
    const GROUP_TITLE = { power: T.groupPower, water: T.groupWater, demand: T.groupDemand };
    const order = ["power", "water", "demand"].filter(g=>c.layers.some(L=>groupOf(L) === g));
    const sorted = order.flatMap(g=>c.layers.filter(L=>groupOf(L) === g));
    let lastGroup = null;
    sorted.forEach(L=>{
      const g = groupOf(L);
      if(order.length > 1 && g !== lastGroup){
        const h = document.createElement("h3");
        h.className = "layer-group";
        h.textContent = GROUP_TITLE[g];
        host.appendChild(h);
      }
      lastGroup = g;
      const fc = layerData[L.id] || { features:[] };
      const kind = layerKind(L.id);
      const shown = layerView(L).features.length;
      const planned = kind==="grid" && isPlannedGrid(L.id);
      const dotColor = (
        planned             ? PLANNED_COLOR :
        kind==="grid"       ? INTERCONNECTOR_COLOR() :
        kind==="power"      ? FUEL_COLOR.solar :
        kind==="oim"        ? "#8a877c" :
        kind==="oim-plants" ? OSM_PLANT_SWATCH :
        markerOf(kind) ? markerOf(kind).color : "#999"
      );
      const waterLine = kind==="water" && fc.features.length > 0 && fc.features.every(f=>f.properties.category === "transfer");
      const swatch = waterLine
        ? `<span class="layer-line" data-border="${escapeHtml(LAYER_COLOR.water)}"></span>`
        : kind==="water"
        ? markHtml("layer-dot", markerOf(kind, fc.features[0] && fc.features[0].properties))
        : kind==="grid" || kind==="oim"
        ? `<span class="layer-line${planned ? " dashed" : ""}" data-border="${escapeHtml(dotColor)}"></span>`
        : markHtml("layer-dot", { shape: markerOf(kind) ? markerOf(kind).shape : "disc", color: dotColor });
      const row = document.createElement("label");
      row.className = "layer-row";
      row.dataset.layer = L.id;
      row.title = `${srcText(L)} · ${T.updated} ${L.updated === "live" ? T.live : L.updated}`;
      row.innerHTML = `
        <input type="checkbox" ${visibility[L.id]!==false?"checked":""}>
        <span class="check"></span>
        ${swatch}
        <span class="layer-name">${escapeHtml(layerTitle(L))}</span>
        <span class="layer-count">${LIVE_KINDS.includes(kind) ? T.live : shown === fc.features.length ? nfmt(shown) : `${nfmt(shown)} / ${nfmt(fc.features.length)}`}</span>
      `;
      paint(row);
      row.querySelector("input").addEventListener("change", (e)=>{
        const on = e.target.checked;
        visibility[L.id] = on;
        row.classList.toggle("muted", !on);
        applyLayerVisibility(L.id, on);
        syncUrl();
      });
      if(visibility[L.id] === false) row.classList.add("muted");
      host.appendChild(row);
    });
  }

  // Three reference dots drawn with the map's own curve at the current zoom,
  // so they match the plants on screen. Redrawn as the map zooms.
  const SIZE_KEY_MW = [100, 1000, 5000];
  function renderSizeKey(){
    const host = $("#sizeKey");
    const hasPlants = COUNTRIES[currentCountry].layers.some(L=>L.kind === "power" || L.kind === "oim-plants");
    host.hidden = !hasPlants;
    if(!hasPlants) return;
    const zoom = map ? map.getZoom() : COUNTRIES[currentCountry].zoom;
    const items = $("#sizeKeyItems");
    items.replaceChildren();
    SIZE_KEY_MW.forEach(mw=>{
      const d = 2 * plantRadius(mw, zoom);
      const item = document.createElement("span");
      item.className = "size-key-item";
      const dot = document.createElement("span");
      dot.className = "size-key-dot";
      dot.style.width = dot.style.height = d.toFixed(1) + "px";
      const label = document.createElement("span");
      label.textContent = fmtMW(mw);
      item.append(dot, label);
      items.appendChild(item);
    });
  }

  // All features of every layer of a kind, for this country.
  function featuresOfKind(countryKey, kind){
    return COUNTRIES[countryKey].layers.filter(L=>L.kind === kind)
      .flatMap(L=>(layerData[L.id] || { features:[] }).features);
  }

  // Statuses counted as not yet built in the "Pipeline" tile.
  const PIPELINE_STATUS = ["construction", "announced", "planned"];
  function fmtPower(mw){
    return mw >= 1000 ? `${nfmt(mw/1000, 1, 1)}<small> GW</small>` : `${nfmt(mw)}<small> MW</small>`;
  }

  // Figures summed from the layers on the map, so they follow the fuel picked
  // in the mix legend. National totals are in the Electricity mix above.
  function renderKPIs(countryKey){
    const host = $("#kpiGrid");
    const c = COUNTRIES[countryKey];
    const snap = $("#snapshotSource");
    const credit = (FR && c.snapshotSourceFr) || c.snapshotSource;
    if(snap) snap.textContent = credit ? T.plantsCredit + credit : "";
    const allPlants = featuresOfKind(countryKey, "power");
    const plants = fuelFilter ? allPlants.filter(f=>plantFuels(fuelFilter).includes(f.properties.fuel_type)) : allPlants;
    const fcDC    = { features: featuresOfKind(countryKey, "digital") };
    const mw = (fs)=>fs.reduce((s,f)=>s + (num(f.properties.capacity_mw) || 0), 0);
    const inService = mw(plants.filter(f=>f.properties.status === "operational"));
    const pipeline  = mw(plants.filter(f=>PIPELINE_STATUS.includes(f.properties.status)));
    const dcMW = fcDC.features.reduce((s,f)=>s + (num(f.properties.capacity_estimate_mw) || 0), 0);
    const dcInvest = fcDC.features.reduce((s,f)=>s + (num(f.properties.investment_usd) || 0), 0);
    // A country with no layer of a kind shows "—", not a zero that reads as a finding.
    const hasPower = allPlants.length > 0, hasDC = fcDC.features.length > 0;
    // Sources such as WRI's database list built plants only: no pipeline to show.
    const tracksPipeline = allPlants.some(f=>PIPELINE_STATUS.includes(f.properties.status));
    // Registries such as PeeringDB list sites without MW or investment
    // figures: show the site count and "—" rather than 0.0 GW / $0.
    const hasDCmw = fcDC.features.some(f=>f.properties.capacity_estimate_mw != null);
    const hasDCinv = fcDC.features.some(f=>f.properties.investment_usd != null);
    const NA = "—";
    const d = c.demand, lf = c.liveFlow;
    const fuel = fuelFilter && mixFuel(fuelFilter);
    const prefix = fuel ? escapeHtml(fuelLabel(fuel)) + " · " : "";
    const water = lens !== "energy" ? waterKpis(c) : "";
    if(lens === "water" && water){
      if(snap) snap.textContent = "";
      host.innerHTML = water;
      return;
    }
    host.innerHTML = `
      <div class="kpi" title="${escapeHtml(T.kpiServiceTip)}"><div class="k">${prefix}${T.inService}</div>
        <div class="v">${hasPower ? fmtPower(inService) : NA}</div></div>
      <div class="kpi" title="${escapeHtml(T.kpiPipelineTip)}"><div class="k">${prefix}${T.pipeline}</div>
        <div class="v">${hasPower && tracksPipeline ? fmtPower(pipeline) : NA}</div></div>
      <div class="kpi"><div class="k">${hasDC && !hasDCmw ? T.dcSites : T.dcPipeline}</div>
        <div class="v">${!hasDC ? NA : hasDCmw ? `${nfmt(dcMW/1000, 1, 1)}<small> GW</small>`
                                               : `${nfmt(fcDC.features.length)}<small> ${T.sites}</small>`}</div></div>
      <div class="kpi"><div class="k">${T.dcInvestment}</div>
        <div class="v">${hasDCinv ? fmtInvestment(dcInvest) : NA}</div></div>
      ${d ? d.figures.map((x, i)=>`<div class="kpi${d.figures.length % 2 && i === d.figures.length - 1 ? " wide" : ""}"><div class="k">${escapeHtml((FR && x.labelFr) || x.label)}</div>
        <div class="v">${num(x.value) != null ? `${nfmt(x.value, 1)}<small> ${escapeHtml(x.unit)}</small>` : NA}</div></div>`).join("") : ""}
      ${lf ? `<div class="kpi wide" data-live-flow>${liveFlowMarkup(c)}</div>` : ""}
      ${d || lf ? `<p class="kpi-note micro">
        ${d ? `${T.demandNote}${COLON} <a href="${escapeHtml(safeUrl(d.sourceUrl))}" target="_blank" rel="noopener">${escapeHtml(srcText(d))}</a>` : ""}
        ${d && lf ? "<br>" : ""}
        ${lf ? `${T.liveNote}${COLON} <a href="${escapeHtml(safeUrl(lf.sourceUrl))}" target="_blank" rel="noopener">${escapeHtml(srcText(lf))}</a>, ${T.liveSteps}` : ""}
      </p>` : ""}
      ${water}
    `;
    if(lf) refreshLiveFlow(c);
  }

  // Water figures, summed from the `water` layers: transfers (m³/s), new
  // dams (million m³ of storage), desalination (million m³ a year), each in
  // service and in the pipeline, and the desalination load against the
  // national record peak. "" when the country has no water layer.
  function waterKpis(c){
    const W = featuresOfKind(currentCountry, "water").map(f=>f.properties);
    if(!W.length) return "";
    const pick = (cat, on)=>W.filter(p=>p.category === cat && (on ? p.status === "operational" : PIPELINE_STATUS.includes(p.status)));
    const sum = (ps, k)=>ps.reduce((t, p)=>t + (num(p[k]) || 0), 0);
    const tile = (label, ps, k, unit)=>{
      const missing = ps.filter(p=>num(p[k]) == null).length;
      const v = ps.length - missing ? `${nfmt(sum(ps, k))}<small> ${escapeHtml(unit)}</small>` : "—";
      return `<div class="kpi water"><div class="k">${escapeHtml(label)}</div><div class="v">${v}</div>${missing ? `<div class="when micro">${escapeHtml(T.wNoFigure(missing))}</div>` : ""}</div>`;
    };
    // Average MW from yearly output at DESAL_KWH_PER_M3, for every plant:
    // a published installed power overstates the average draw.
    const load = (ps)=>ps.reduce((t, p)=>t + (num(p.capacity_hm3_yr) != null ? p.capacity_hm3_yr * DESAL_KWH_PER_M3 / 8.76 : 0), 0);
    const now = load(pick("desalination", true)), all = now + load(pick("desalination", false));
    const peak = c.demand && c.demand.figures.find(x=>x.unit === "GW" && num(x.value) != null);
    const share = peak ? fmtShare(100 * all / (peak.value * 1000)) : "";
    return `
      ${tile(T.wTransferOn, pick("transfer", true), "flow_m3s", "m³/s")}
      ${tile(T.wTransferPipe, pick("transfer", false), "flow_m3s", "m³/s")}
      ${tile(T.wStorageOn, pick("dam", true), "storage_hm3", T.hm3)}
      ${tile(T.wStoragePipe, pick("dam", false), "storage_hm3", T.hm3)}
      ${tile(T.wDesalOn, pick("desalination", true), "capacity_hm3_yr", T.hm3yr)}
      ${tile(T.wDesalPipe, pick("desalination", false), "capacity_hm3_yr", T.hm3yr)}
      <div class="kpi wide water"><div class="k">${escapeHtml(T.wLoad)}</div>
        <div class="v">≈ ${nfmt(Math.round(now))}<small> MW ${escapeHtml(T.wLoadNow)}</small> · ${nfmt(Math.round(all))}<small> MW ${escapeHtml(T.wLoadAll)}</small></div>
        ${share ? `<div class="when micro">${escapeHtml(T.wOfPeak(share))}</div>` : ""}</div>
      <p class="kpi-note micro">${escapeHtml(T.wNote(nfmt(DESAL_KWH_PER_M3, 1)))}</p>`;
  }

  // ---------- Live cross-border flow ----------
  // countries.config.js → liveFlow: one figure for the link's cables
  // together, from the Worker (solar/proxy/flow.js). Asked for when shown
  // and kept 5 minutes, the source's own step; a failure is kept as long,
  // so a broken source is not asked again on every click.
  const liveFlowCache = {};   // path → { t, p }
  function fetchLiveFlow(lf){
    const hit = liveFlowCache[lf.path];
    if(hit && Date.now() - hit.t < 300000) return hit.p;
    const p = fetch(LIVE_API + lf.path)
      .then(r=>r.ok ? r.json() : null)
      .then(d=>d && num(d.net_import_mw) != null && !isNaN(Date.parse(d.at)) ? d : null)
      .catch(()=>null);
    liveFlowCache[lf.path] = { t: Date.now(), p };
    return p;
  }
  function liveFlowMarkup(c){
    const n = c.liveFlow.features.length;
    return `<div class="k"><span class="live-dot"></span>${escapeHtml(partnerLabel(c.liveFlow))} ⇄ ${escapeHtml(countryLabel(c))} · ${T.live}${n > 1 ? ` · ${T.cables(n)}` : ""}</div>
      <div class="v" aria-live="polite">…</div>
      <div class="when micro"></div>`;
  }
  // Every live-flow block on the page (KPI tile, open popup) shows the same
  // answer. Text goes in through textContent; the direction is in words,
  // never a sign.
  function refreshLiveFlow(c){
    const lf = c.liveFlow;
    fetchLiveFlow(lf).then(d=>{
      if(COUNTRIES[currentCountry] !== c) return;   // switched country meanwhile
      document.querySelectorAll("[data-live-flow]").forEach(el=>{
        const v = el.querySelector(".v"), when = el.querySelector(".when");
        if(!d){ v.textContent = "—"; when.textContent = T.liveOff; return; }
        const unit = document.createElement("small");
        unit.textContent = " MW";
        v.replaceChildren(nfmt(Math.abs(d.net_import_mw)), unit);
        const at = new Date(d.at), cl = countryLabel(c), pl = partnerLabel(lf);
        when.textContent = (d.net_import_mw > 0 ? T.flowIn(cl, pl) : d.net_import_mw < 0 ? T.flowOut(cl, pl) : T.noFlow) +
          " · " + at.toLocaleTimeString(LOCALE, { hour:"2-digit", minute:"2-digit" });
        when.title = at.toLocaleString(LOCALE);
      });
    });
  }

  // Country name wherever the page names one: tab title, brand line,
  // methodology intro, the data path it cites, and the report-an-error link.
  function renderCountryText(countryKey){
    const c = COUNTRIES[countryKey];
    document.title = T.docTitle(countryLabel(c));
    document.querySelectorAll("[data-country-label]").forEach(el=>{ el.textContent = countryLabel(c); });
    document.querySelectorAll("[data-country-credits]").forEach(el=>{ el.textContent = c.credits ? T.credits(srcText(c, "credits")) : ""; });
    document.querySelectorAll("[data-country-path]").forEach(el=>{ el.textContent = "/docs/" + c.dataPath.replace(/^\.\//, ""); });
    if(reportErrorFooter) reportErrorFooter.href = issueUrl(T.issueData(countryLabel(c)));
  }

  function renderMethodologySources(countryKey){
    const c = COUNTRIES[countryKey];
    renderCountryText(countryKey);
    const host = $("#methodologySources");
    if(!host) return;
    host.innerHTML = c.layers.map(L=>
      `<li><strong>${escapeHtml(layerTitle(L))}${COLON}</strong> ${escapeHtml(srcText(L))} — <a href="${escapeHtml(L.sourceUrl)}" target="_blank" rel="noopener">${escapeHtml(L.sourceUrl)}</a> <span class="micro">(${T.updated} ${escapeHtml(L.updated === "live" ? T.live : L.updated)})</span></li>`
    ).join("") + (mixData ? `<li><strong>${T.mixSrc}${COLON}</strong> ${escapeHtml(srcText(mixData))} — <a href="${escapeHtml(safeUrl(mixData.source_url))}" target="_blank" rel="noopener">${escapeHtml(mixData.source_url)}</a> <span class="micro">(${escapeHtml(T.mixSrcNote(mixData.year))})</span></li>` : "") +
    (c.demand ? `<li><strong>${T.demandSrc}${COLON}</strong> ${escapeHtml(srcText(c.demand))} — <a href="${escapeHtml(safeUrl(c.demand.sourceUrl))}" target="_blank" rel="noopener">${escapeHtml(c.demand.sourceUrl)}</a></li>` : "") +
    (c.liveFlow ? `<li><strong>${escapeHtml(T.liveSrc(partnerLabel(c.liveFlow)))}${COLON}</strong> ${escapeHtml(srcText(c.liveFlow))}, ${T.liveSrcNote} — <a href="${escapeHtml(safeUrl(c.liveFlow.sourceUrl))}" target="_blank" rel="noopener">${escapeHtml(c.liveFlow.sourceUrl)}</a> <span class="micro">(${T.liveSrcNet})</span></li>` : "") +
    (c.boundary ? `<li><strong>${T.boundary}${COLON}</strong> ${escapeHtml(srcText(c.boundary))} — <a href="${escapeHtml(c.boundary.sourceUrl)}" target="_blank" rel="noopener">${escapeHtml(c.boundary.sourceUrl)}</a>${c.boundary.note ? ` <span class="micro">(${escapeHtml(srcText(c.boundary, "note"))})</span>` : ""}</li>` : "") +
    `<li><strong>${T.basemap}${COLON}</strong> ${T.basemapLi}</li>`;
  }

  // ---------- Electricity mix ----------
  // The plant layers are nameplate capacity, and only the plants we map. The
  // mix is the country's own generation and capacity by fuel, from Ember's
  // yearly data (scripts/build-country-mix.py). Its legend is also the colour
  // key for the plant dots: picking a fuel narrows the plant layers to it.
  let mixMeasure = "generation";   // or "capacity"
  // A mix fuel → the plant fuel_type values it covers on the map.
  const MIX_PLANT_FUELS = { biomass: ["biomass", "waste"] };
  const plantFuels = (fuel)=>MIX_PLANT_FUELS[fuel] || [fuel];
  // The fuels a plant cluster sums (waste counts as bioenergy, as in the mix).
  const CLUSTER_FUELS = ["coal", "gas", "oil", "nuclear", "hydro", "wind", "solar", "biomass", "geothermal"];
  const mixFuel = (fuel)=>mixData && mixData.fuels.find(f=>f.fuel === fuel);

  // A layer's data as drawn: narrowed to the picked fuel (plant layers) and
  // to the status view (every layer with a file).
  function layerView(L){
    const fc = layerData[L.id] || { type:"FeatureCollection", features:[] };
    const fuels = fuelFilter && L.kind === "power" ? plantFuels(fuelFilter) : null;
    // Basins are areas, not assets: no status to narrow them by.
    const statuses = L.kind === "basin" ? null : STATUS_VIEWS[statusView].statuses;
    if(!fuels && !statuses) return fc;
    return { type:"FeatureCollection", features: fc.features.filter(f=>
      (!fuels || fuels.includes(f.properties.fuel_type)) &&
      (!statuses || statuses.includes(f.properties.status))) };
  }

  // ---------- Status view ----------
  // "In service" and "Pipeline" match the KPI tiles. Idle assets (a closed
  // interconnector, a stopped plant) show under "All" only.
  const STATUS_VIEWS = {
    all:      { statuses: null },
    service:  { statuses: ["operational"] },
    pipeline: { statuses: ["construction", "announced", "planned"] }
  };
  function renderStatusNote(){
    $("#statusRow").querySelectorAll(".seg-btn").forEach(b=>b.setAttribute("aria-pressed", String(b.dataset.status === statusView)));
    const note = $("#statusNote");
    note.hidden = statusView === "all";
    if(note.hidden) return;
    // Counted by status alone: a fuel picked in the mix doesn't change it.
    const statuses = STATUS_VIEWS[statusView].statuses;
    const all = COUNTRIES[currentCountry].layers.filter(L=>L.file)
      .flatMap(L=>(layerData[L.id] || { features:[] }).features);
    const total = all.length;
    const shown = all.filter(f=>statuses.includes(f.properties.status)).length;
    note.textContent = shown ? T.statusSome(nfmt(shown), nfmt(total), statusView === "pipeline")
      : statusView === "pipeline" ? T.statusNonePipe : T.statusNoneService;
  }
  // A layer whose file failed is drawn empty, which looks like "nothing there".
  function renderLoadNote(){
    const note = $("#loadNote");
    note.hidden = !failedLayers.length;
    note.textContent = note.hidden ? "" : T.layersFailed(failedLayers.map(layerTitle).join(", "));
    if(!note.hidden && sheetOn()) showToast(note.textContent);   // phones: the panel is folded
  }
  function setStatusView(view){
    if(!STATUS_VIEWS[view] || view === statusView) return;
    statusView = view;
    renderStatusNote();
    renderLayerList(currentCountry);
    renderMixFilter();
    if(map && mapReady && dataReady){ hoveredLayer = null; closePopup(); buildMapLayers(currentCountry); }
    syncUrl();
  }
  $("#statusRow").querySelectorAll(".seg-btn").forEach(b=>b.addEventListener("click", ()=>setStatusView(b.dataset.status)));

  // ---------- Lens: Energy / Water / Nexus ----------
  // countries.config.js → lenses: each one a set of layers switched on (none:
  // the layers' own defaults) and, optionally, a fuel the plants narrow to
  // (Water: hydro, next to the dams). Water hides the mix and shows water
  // figures in place of the plant ones; Nexus shows both.
  const lensesOf = (c)=>(c && c.lenses) || [];
  const lensDef = (id)=>lensesOf(COUNTRIES[currentCountry]).find(x=>x.id === id);
  // Whether a layer is on by default in the current lens.
  function lensVisible(L){
    const d = lensDef(lens);
    return d && d.layers ? d.layers.includes(L.id) : L.visible !== false;
  }
  function applyLens(){
    COUNTRIES[currentCountry].layers.forEach(L=>{ visibility[L.id] = lensVisible(L); });
    const d = lensDef(lens);
    fuelFilter = d && d.fuel && mixFuel(d.fuel) ? d.fuel : null;
  }
  function renderLens(){
    const host = $("#lensSection");
    const ls = lensesOf(COUNTRIES[currentCountry]);
    layout.classList.toggle("lens-water", lens === "water");
    host.hidden = !ls.length || overview;
    if(host.hidden){ host.replaceChildren(); return; }
    const d = lensDef(lens);
    host.innerHTML = `
      <div class="seg lens-seg" role="group" aria-label="${escapeHtml(T.lensLabel)}">
        ${ls.map(l=>`<button type="button" class="seg-btn" data-lens="${escapeHtml(l.id)}" aria-pressed="${l.id === lens}">${escapeHtml((FR && l.labelFr) || l.label)}</button>`).join("")}
      </div>
      ${d && (d.note || d.noteFr) ? `<p class="lens-note micro">${escapeHtml((FR && d.noteFr) || d.note)}</p>` : ""}`;
    host.querySelectorAll(".seg-btn").forEach(b=>b.addEventListener("click", ()=>setLens(b.dataset.lens)));
  }
  function setLens(id){
    if(id === lens || !lensDef(id)) return;
    lens = id;
    applyLens();
    renderPanel(currentCountry);
    if(map && mapReady && dataReady){ hoveredLayer = null; buildMapLayers(currentCountry); }
    syncUrl();
  }

  // Shares under 1 % keep a decimal, so a small fuel doesn't read as zero.
  const fmtShare = (v)=>v >= 0.95 ? nfmt(v) + PCT : v >= 0.1 ? nfmt(v, 1, 1) + PCT : v > 0 ? "<" + nfmt(0.1, 1, 1) + PCT : "—";
  const fmtAmount = (v, unit)=>(v >= 100 ? nfmt(v) : v >= 0.1 ? nfmt(v, 1, 1) : "<" + nfmt(0.1, 1, 1)) + " " + unit;
  // A mix fuel's label in the page's language.
  const fuelLabel = (f)=>MIX_LABEL[f.fuel] || f.label;
  // Dark or light text over a fill, by the fill's relative luminance.
  function inkOn(hex){
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
    if(!m) return "#fff";
    const lin = (i)=>{ const v = parseInt(m[1].slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const L = 0.2126 * lin(0) + 0.7152 * lin(2) + 0.0722 * lin(4);
    return L > 0.22 ? "#06101F" : "#FFFFFF";
  }
  // Plant capacity in text: MW under 1 GW, as the tiles show it.
  const fmtGW = (gw)=>gw >= 1 ? fmtAmount(gw, "GW") : nfmt(gw * 1000) + " MW";
  function el(tag, cls, text){
    const e = document.createElement(tag);
    if(cls) e.className = cls;
    if(text != null) e.textContent = text;
    return e;
  }

  // Built with DOM nodes, not HTML strings: every value is data.
  function renderMix(){
    const section = $("#mixSection");
    const m = mixData;
    section.hidden = !m;
    if(!m) return;
    const cap = mixMeasure === "capacity";
    const total = cap ? m.capacity_gw : m.generation_twh;
    const value = (f)=>cap ? f.capacity_gw : f.generation_twh;
    const share = (f)=>cap ? (total ? 100 * f.capacity_gw / total : 0) : f.generation_pct;
    const amount = (f)=>fmtAmount(value(f), cap ? "GW" : "TWh");

    $("#mixYear").textContent = m.year;
    const totalNum = fmtAmount(total, "").trim();
    $("#mixTotal").textContent = cap ? T.totalCap(totalNum) : T.totalGen(totalNum);
    section.querySelectorAll(".seg-btn").forEach(b=>b.setAttribute("aria-pressed", String(b.dataset.measure === mixMeasure)));
    section.classList.toggle("has-filter", !!fuelFilter);
    section.classList.remove("has-hot");   // a tap's hover must not outlive the rebuild

    const bar = $("#mixBar"), legend = $("#mixLegend");
    bar.replaceChildren(); legend.replaceChildren();
    m.fuels.forEach(f=>{
      const color = FUEL_COLOR[f.fuel] || "#888";
      const picked = fuelFilter === f.fuel;
      const tip = `${fuelLabel(f)}${COLON} ${amount(f)}, ${fmtShare(share(f))}`;
      if(value(f) > 0){
        const seg = el("span", "mix-seg" + (picked ? " picked" : ""));
        seg.dataset.fuel = f.fuel;
        seg.title = tip;
        seg.style.flexGrow = String(value(f));
        seg.style.background = color;
        // Fuels with a wide enough share are named on the bar itself, in
        // dark or light ink depending on the fuel colour.
        // Wide shares carry the fuel's name, narrower ones the share alone.
        if(share(f) >= 9){
          const lab = el("span", "mix-seg-label", share(f) >= 25 ? `${fuelLabel(f)} ${fmtShare(share(f))}` : fmtShare(share(f)));
          lab.style.color = inkOn(color);
          seg.appendChild(lab);
        }
        seg.addEventListener("click", ()=>setFuelFilter(f.fuel));
        bar.appendChild(seg);
      }
      const li = el("li");
      const btn = el("button", "mix-key" + (picked ? " picked" : ""));
      btn.type = "button";
      btn.dataset.fuel = f.fuel;
      btn.title = tip + (picked ? T.keyPicked : T.keyPick);
      btn.setAttribute("aria-pressed", String(picked));
      const sw = el("span", "mix-swatch"); sw.style.background = color;
      btn.append(sw, el("span", "mix-label", fuelLabel(f)), el("span", "mix-val", fmtShare(share(f))));
      btn.addEventListener("click", ()=>setFuelFilter(f.fuel));
      li.appendChild(btn);
      legend.appendChild(li);
    });

    renderMixFilter();
    renderMixFacts(m);
    renderMixNote(m, cap);
  }

  // "Showing wind plants only · 12 on the map · Show all"
  function renderMixFilter(){
    const host = $("#mixFilter");
    const f = fuelFilter && mixFuel(fuelFilter);
    host.hidden = !f;
    host.replaceChildren();
    if(!f) return;
    const n = COUNTRIES[currentCountry].layers.filter(L=>L.kind === "power")
      .reduce((s, L)=>s + layerView(L).features.length, 0);
    host.append(el("span", null, T.filterLine(FR ? fuelLabel(f).toLowerCase() : fuelLabel(f), n)));
    const all = el("button", "link-btn", T.showAll);
    all.type = "button";
    all.addEventListener("click", ()=>setFuelFilter(null));
    host.appendChild(all);
  }

  function renderMixFacts(m){
    const dl = $("#mixFacts");
    dl.replaceChildren();
    const row = (k, v)=>{ dl.append(el("dt", null, k), el("dd", null, v)); };
    row(T.renewables, `${fmtShare(m.renewables_pct_generation)} ${T.ofGen}` +
      (m.renewables_pct_capacity != null ? ` · ${fmtShare(m.renewables_pct_capacity)} ${T.ofCap}` : ""));
    const imp = m.net_imports_twh;
    if(imp != null){
      if(Math.abs(imp) < 0.05) row(T.trade, T.balanced);
      else if(imp > 0) row(T.netImports, `${fmtAmount(imp, "TWh")}` +
        (m.demand_twh ? ` · ${fmtShare(100 * imp / m.demand_twh)} ${T.ofDemand}` : ""));
      else row(T.netExports, `${fmtAmount(-imp, "TWh")} · ${fmtShare(100 * -imp / m.generation_twh)} ${T.ofGen}`);
    }
    if(m.co2_intensity_g_per_kwh != null) row(T.co2, `${nfmt(m.co2_intensity_g_per_kwh)} g/kWh`);
  }

  // How much of the national fleet the plant layer holds, a capacity gap in
  // the source if any, and the citation.
  function renderMixNote(m, cap){
    const host = $("#mixNote");
    host.replaceChildren();
    const f = fuelFilter && mixFuel(fuelFilter);
    const keep = f ? plantFuels(f.fuel) : null;
    const inService = featuresOfKind(currentCountry, "power")
      .filter(p=>p.properties.status === "operational" && (!keep || keep.includes(p.properties.fuel_type)));
    const sumMW = (list)=>list.reduce((s, p)=>s + (num(p.properties.capacity_mw) || 0), 0);
    // Ember's hydro leaves pumped storage out: counting it here would
    // overstate coverage.
    const isStorage = (p)=>/pumped/i.test(p.properties.tech || "");
    const storageMW = sumMW(inService.filter(isStorage));
    const mappedMW = sumMW(inService) - storageMW;
    const nationalGW = f ? f.capacity_gw : m.capacity_gw;
    const plantLayer = COUNTRIES[currentCountry].layers.find(L=>L.kind === "power");
    // A national total missing a fuel (capacity_gaps) would overstate coverage.
    const comparable = f ? !m.capacity_gaps.includes(f.fuel) : !m.capacity_gaps.length;
    if(plantLayer && nationalGW > 0 && comparable){
      const pct = 100 * mappedMW / 1000 / nationalGW;
      host.append(el("span", null, T.coverage(layerTitle(plantLayer), f ? (FR ? fuelLabel(f).toLowerCase() : fuelLabel(f)) : "",
        fmtGW(mappedMW / 1000),
        pct <= 100 ? T.coveragePct(nfmt(pct) + PCT, fmtGW(nationalGW)) : T.coverageOver(fmtGW(nationalGW)))));
      if(storageMW > 0) host.append(el("span", null, T.coverageStorage(fmtGW(storageMW / 1000))));
    }
    if(cap && m.capacity_gaps.length){
      const names = m.capacity_gaps.map(g=>fuelLabel(mixFuel(g) || { fuel:g, label:g })).join(", ");
      host.append(el("span", "mix-gap", T.gap(names)));
    }
    host.append(el("span", null, T.source));
    const a = el("a", null, `Ember ${m.year}`);
    a.href = safeUrl(m.source_url); a.target = "_blank"; a.rel = "noopener";
    host.append(a, el("span", null, " (CC BY 4.0)."));
  }

  // Narrows the plant layers to one fuel (null: all). Picking the shown fuel
  // again clears it. Turns the plant layers on, so the pick is visible.
  function setFuelFilter(fuel){
    // The legend is rebuilt: keep keyboard focus on the fuel just used.
    const a = document.activeElement;
    const refocus = a && a.closest && a.closest("#mixSection") ? (fuel || fuelFilter) : null;
    fuelFilter = fuel && fuel !== fuelFilter ? fuel : null;
    const c = COUNTRIES[currentCountry];
    if(fuelFilter) c.layers.filter(L=>L.kind === "power").forEach(L=>{ visibility[L.id] = true; });
    renderMix();
    if(refocus){
      const key = [...document.querySelectorAll("#mixLegend .mix-key")].find(k=>k.dataset.fuel === refocus);
      if(key) key.focus();
    }
    renderLayerList(currentCountry);
    renderKPIs(currentCountry);
    if(map && mapReady && dataReady){ hoveredLayer = null; buildMapLayers(currentCountry); }
    syncUrl();
  }

  $("#mixSection").querySelectorAll(".seg-btn").forEach(b=>b.addEventListener("click", ()=>{
    if(mixMeasure === b.dataset.measure) return;
    mixMeasure = b.dataset.measure;
    renderMix();
    syncUrl();
  }));
  // Hovering a fuel lights it in both the bar and the legend. Pointer only:
  // focus moves back to the legend after a pick, and lighting the focused
  // key would read as a pick that "Show all" just cleared.
  function hotFuel(fuel){
    const section = $("#mixSection");
    section.classList.toggle("has-hot", !!fuel);
    section.querySelectorAll("[data-fuel]").forEach(e=>e.classList.toggle("hot", e.dataset.fuel === fuel));
  }
  $("#mixSection").addEventListener("mouseover", (e)=>{
    const t = e.target.closest && e.target.closest("[data-fuel]");
    hotFuel(t ? t.dataset.fuel : null);
  });
  $("#mixSection").addEventListener("mouseleave", ()=>hotFuel(null));

  // ---------- Layer ID bookkeeping ----------
  // Each data layer produces a set of MapLibre layers, registered in
  // `mapLayers` as they are added, so visibility toggles, click queries and
  // interactions all read the same table.
  function layersFor(dataLayerId){
    return Object.keys(mapLayers).filter(id=>mapLayers[id].dataLayerId === dataLayerId);
  }

  function queryableLayers(){
    // Only interactive (non-cluster, non-halo) layers
    return Object.keys(mapLayers).filter(id=>
      ["point","line","area"].includes(mapLayers[id].role) && map && map.getLayer(id));
  }

  // map.addLayer() plus registration. `src` is the source hover-dim works on
  // (the data source, not the text-only twin); `role` is null for decorative
  // layers (halos, labels) that take no interaction.
  function addLayer(L, spec, role, src){
    map.addLayer(spec);
    mapLayers[spec.id] = { dataLayerId: L.id, src: src || spec.source, role: role || null };
    wireLayer(spec.id);
  }

  // ---------- Build map layers ----------
  // Removes every layer and source this app added (all "lyr-*" / "src-*"),
  // leaving the basemap alone. A source can't be removed while a layer
  // still uses it, so layers go first. Without this, switching country threw
  // on the first addSource and the previous country's data stayed on screen.
  function clearDataLayers(){
    map.getStyle().layers.forEach(l=>{ if(l.id.startsWith("lyr-")) map.removeLayer(l.id); });
    Object.keys(map.getStyle().sources).forEach(id=>{ if(id.startsWith("src-")) map.removeSource(id); });
  }

  function buildMapLayers(countryKey){
    if(!map) return;
    clearDataLayers();
    mapLayers = {};
    if(overview){ buildOverviewLayers(); return; }
    addShapeImages();
    const c = COUNTRIES[countryKey];

    // Each builder call is isolated: if one throws (bad MapLibre
    // expression, missing source, etc.), the rest still render and the
    // error surfaces in the console for the map-debugger agent.
    const safe = (label, fn) => {
      try { fn(); }
      catch(e){ console.error("[MoroccoMap] layer failed:", label, e); }
    };
    const builders = {
      oim:        (L)=>buildOimLayer(L),
      "oim-plants": (L)=>buildOimPlantsLayer(L),
      grid:       (L)=>buildLineLayer(L, layerView(L)),
      power:      (L)=>buildPowerLayer(L, layerView(L)),
      industrial: (L)=>buildIndustrialLayer(L, layerView(L)),
      digital:    (L)=>buildDigitalLayer(L, layerView(L)),
      water:      (L)=>buildWaterLayer(L, layerView(L)),
      basin:      (L)=>buildBasinLayer(L, layerView(L))
    };
    c.layers.filter(L=>!KINDS.includes(L.kind)).forEach(L=>
      console.error("[MoroccoMap] unknown layer kind:", L.id, L.kind));

    KINDS.forEach(kind=>{
      c.layers.filter(L=>L.kind === kind).forEach(L=>safe(L.id, ()=>builders[kind](L)));
      // The country outline sits above the OSM grid, below our own layers.
      if(kind === "oim") safe("boundary", buildBoundaryLayer);
    });

    // Apply visibility from state
    Object.keys(visibility).forEach(id=>applyLayerVisibility(id, visibility[id]));
    if(site) safe("site", drawSiteOverlay);  // style reloads (theme) drop it
  }

  // OpenInfraMap vector overlay — full OSM-sourced transmission grid,
  // substations and plants. Free, ODbL, no API key, worldwide: the same
  // layer works for every country. Drawn below all editorial features so
  // our announced/planned overlays stay on top.
  // One OpenInfraMap tile source, shared by the grid and plant layers.
  const OIM_SRC = "src-oim-tiles";
  function ensureOimSource(){
    if(map.getSource(OIM_SRC)) return;
    map.addSource(OIM_SRC, {
      type: "vector",
      tiles: [OIM_TILES],
      minzoom: 0, maxzoom: 17,
      attribution: OIM_ATTR
    });
  }

  // The status view on OpenInfraMap features: lines, substations and plants
  // carry `construction` (being built) and `disused` (closed) from OSM. An
  // empty list under "All".
  function oimStatusFilters(){
    const tagged = (k)=>["to-boolean", ["coalesce", ["get", k], false]];
    if(statusView === "service") return [["!", tagged("construction")], ["!", tagged("disused")]];
    if(statusView === "pipeline") return [tagged("construction")];
    return [];
  }

  function buildOimLayer(L){
    const src = OIM_SRC, p = "lyr-" + L.id;
    ensureOimSource();
    // Every grid sublayer follows the status view, like the plants.
    const status = oimStatusFilters();
    const addOim = (spec)=>{
      if(status.length) spec.filter = spec.filter ? ["all", spec.filter, ...status] : ["all", ...status];
      addLayer(L, spec);
    };

    // Lines — styled by voltage. OIM exposes a numeric `voltage` (volts).
    // Non-numeric / multi-voltage tags coerce to 0 and fall into LV.
    const voltExpr = ["coalesce", ["to-number", ["get","voltage"]], 0];
    addOim({
      id: p + "-line-lv", type:"line", source:src, "source-layer":"power_line",
      filter:["<", voltExpr, 100000],
      minzoom: 8,
      paint:{ "line-color": isDark() ? "rgba(229,228,224,0.22)" : "rgba(50,50,50,0.25)", "line-width":0.6 }
    });
    addOim({
      id: p + "-line-mv", type:"line", source:src, "source-layer":"power_line",
      filter:["all",[">=",voltExpr,100000],["<",voltExpr,300000]],
      paint:{ "line-color": isDark() ? "rgba(229,228,224,0.55)" : "rgba(50,50,50,0.65)", "line-width":1.0 }
    });
    addOim({
      id: p + "-line-hv", type:"line", source:src, "source-layer":"power_line",
      filter:[">=", voltExpr, 300000],
      paint:{ "line-color": isDark() ? GRID_COLOR : "#3b3b3f", "line-width":1.8, "line-opacity":0.9 }
    });

    // Substations — polygon at high zoom, points at low zoom
    addOim({
      id: p + "-substation-poly", type:"fill", source:src, "source-layer":"power_substation",
      minzoom: 10,
      paint:{
        "fill-color": isDark() ? "rgba(229,228,224,0.15)" : "rgba(50,50,50,0.12)",
        "fill-outline-color": isDark() ? "rgba(229,228,224,0.55)" : "rgba(50,50,50,0.5)"
      }
    });
    addOim({
      id: p + "-substation-pt", type:"circle", source:src, "source-layer":"power_substation_point",
      minzoom: 5,
      paint:{
        "circle-color": isDark() ? "rgba(229,228,224,0.75)" : "rgba(50,50,50,0.7)",
        "circle-radius":["interpolate",["linear"],["zoom"], 5,1.2, 10,3.5],
        "circle-stroke-color": isDark() ? "rgba(0,0,0,0.55)" : "rgba(255,255,255,0.8)",
        "circle-stroke-width":0.5
      }
    });
  }

  // OpenStreetMap power plants, live from OpenInfraMap's power_plant_point
  // layer: every plant OSM mappers have traced, in any country. OIM thins it
  // by size at low zoom (all plants from zoom 8; >250 MW from 7, >500 MW
  // from 6), so it can't feed the KPI totals; those come from the curated
  // `power` layer, drawn above this one.
  // Tile fields: name, output (MW), source (first fuel), construction,
  // disused, start_date.
  const OSM_PLANT_SWATCH = "#b8b4a8";
  // OSM `plant:source` values → our fuel_type.
  const OSM_FUEL = { solar:"solar", wind:"wind", hydro:"hydro", coal:"coal",
                     gas:"gas", oil:"oil", diesel:"oil", nuclear:"nuclear",
                     geothermal:"geothermal", biomass:"biomass", biofuel:"biomass",
                     biogas:"biomass", waste:"waste" };
  function buildOimPlantsLayer(L){
    ensureOimSource();
    const fuelExpr = ["match", ["get","source"]];
    Object.entries(OSM_FUEL).forEach(([osm, fuel])=>fuelExpr.push(osm, FUEL_COLOR[fuel]));
    fuelExpr.push(OSM_PLANT_SWATCH);
    const spec = {
      id: "lyr-" + L.id + "-points", type:"circle", source: OIM_SRC, "source-layer":"power_plant_point",
      layout:{ "circle-sort-key": ["-", ["to-number", ["get","output"], 0]] },
      paint:{
        "circle-color": fuelExpr,
        "circle-radius": plantRadiusExpr("output"),
        "circle-opacity":0.75,
        "circle-stroke-color": isDark() ? "rgba(241,239,233,0.8)" : "rgba(24,24,26,0.7)",
        "circle-stroke-width":1
      }
    };
    const filters = [];
    if(fuelFilter){
      const keep = plantFuels(fuelFilter);
      filters.push(["in", ["get","source"], ["literal", Object.keys(OSM_FUEL).filter(k=>keep.includes(OSM_FUEL[k]))]]);
    }
    filters.push(...oimStatusFilters());
    if(filters.length) spec.filter = ["all", ...filters];
    addLayer(L, spec, "point");
  }

  // Maps an OpenInfraMap plant's tile fields onto the curated power schema,
  // so the tooltip and popup render it like any other plant.
  function osmPlantProps(p, f){
    const [lng, lat] = f.geometry.coordinates;
    return {
      name: p.name || T.unnamedOsm,
      capacity_mw: typeof p.output === "number" ? Math.round(p.output * 10) / 10 : null,
      fuel_type: (Object.hasOwn(OSM_FUEL, p.source) && OSM_FUEL[p.source]) || p.source || "unknown",
      status: p.construction ? "construction" : p.disused ? "idle" : "operational",
      commissioning_year: p.start_date || null,
      source: T.osmSource,
      source_url: `https://openinframap.org/#14/${lat.toFixed(5)}/${lng.toFixed(5)}`,
      osm: true
    };
  }

  // Country outline from <dataPath>/boundary.geojson, if the country has one.
  // Morocco's is a dissolved single polygon (Morocco + Southern Provinces as
  // one territory — no internal border).
  function buildBoundaryLayer(){
    if(!boundaryData) return;
    addOrReplace("src-boundary", { type:"geojson", data: boundaryData });
    map.addLayer({
      id:"lyr-boundary-fill", type:"fill", source:"src-boundary",
      paint:{
        "fill-color": isDark() ? "rgba(255,255,255,0.03)" : "rgba(0,31,77,0.03)",
        "fill-outline-color":"rgba(0,0,0,0)"
      }
    });
    map.addLayer({
      id:"lyr-boundary-line", type:"line", source:"src-boundary",
      paint:{
        "line-color": isDark() ? "rgba(255,255,255,0.35)" : "rgba(0,31,77,0.45)",
        "line-width":1.0,
        "line-dasharray":[3,2]
      }
    });
  }

  function addOrReplace(id, spec){
    if(map.getSource(id)) map.removeSource(id);
    map.addSource(id, spec);
  }

  function buildLineLayer(L, fc){
    // Each grid layer gets its own source + layer ids, so two line layers
    // never clobber each other's data / visibility toggle (OBJ-map-debugger-5).
    const srcId = "src-" + L.id, p = "lyr-" + L.id;
    addOrReplace(srcId, { type:"geojson", data: fc });

    // Editorial overlay — interconnectors, HVDC corridors, planned/idle
    // strategic links. Rendered bold/colored on top of OIM's grey OSM grid
    // so the strategic story pops.
    // Interconnector color: blue family — lines, apart from wind's cyan dots
    const intColor = INTERCONNECTOR_COLOR();
    addLayer(L, { id:p+"-hv", type:"line", source:srcId,
      filter:["all",["==",["get","status"],"operational"],[">=",["get","voltage_kv"],300]],
      paint:{ "line-color": intColor, "line-width":2.6, "line-opacity":0.95 }}, "line");
    addLayer(L, { id:p+"-mv", type:"line", source:srcId,
      filter:["all",["==",["get","status"],"operational"],[">=",["get","voltage_kv"],100],["<",["get","voltage_kv"],300]],
      paint:{ "line-color": intColor, "line-width":1.6, "line-opacity":0.85 }}, "line");
    addLayer(L, { id:p+"-lv", type:"line", source:srcId,
      filter:["all",["==",["get","status"],"operational"],["<",["get","voltage_kv"],100]],
      paint:{ "line-color": intColor, "line-width":1.0, "line-opacity":0.6 }}, "line");
    addLayer(L, { id:p+"-planned", type:"line", source:srcId,
      filter:["==",["get","status"],"planned"],
      paint:{ "line-color":PLANNED_COLOR, "line-width":2.0, "line-opacity":0.95, "line-dasharray":[2,2] }}, "line");
    addLayer(L, { id:p+"-idle", type:"line", source:srcId,
      filter:["==",["get","status"],"idle"],
      paint:{ "line-color":"#8a877c", "line-width":1.6, "line-opacity":0.7, "line-dasharray":[1,2] }}, "line");
  }


  function buildPowerLayer(L, fc){
    const srcId = "src-" + L.id, p = "lyr-" + L.id;

    // Dense national fleets (France, Spain: 1,500+ plants) cluster wider so
    // the bubbles don't tile the whole screen on a phone.
    const dense = fc.features.length > 500;
    // Clusters carry their summed MW, shown instead of a plant count, and
    // the MW of each fuel (as the mix groups them), for the tooltip.
    const mwOf = ["to-number", ["get","capacity_mw"], 0];
    const clusterProperties = { mw: ["+", mwOf] };
    CLUSTER_FUELS.forEach(fuel=>{
      clusterProperties["mw_" + fuel] = ["+", ["case", ["in", ["get","fuel_type"], ["literal", plantFuels(fuel)]], mwOf, 0]];
    });
    const clusterOpts = { cluster: true, clusterMaxZoom: dense ? 7 : 6, clusterRadius: dense ? 60 : 35, clusterProperties };
    addOrReplace(srcId, { type:"geojson", data: fc, ...clusterOpts });
    // Same clustering on a text-only twin, so a font failure can't blank the bubbles.
    addOrReplace(srcId + "-text", { type:"geojson", data: fc, ...clusterOpts });

    // Cluster bubbles: a neutral (they mix fuels), or the picked fuel's
    // colour when the mix legend narrows the layer to one fuel.
    const pickedColor = fuelFilter && FUEL_COLOR[fuelFilter];
    addLayer(L, {
      id: p+"-clusters", type:"circle", source:srcId,
      filter:["has","point_count"],
      paint:{
        "circle-color": pickedColor || LAYER_COLOR.cluster,
        "circle-opacity": pickedColor ? 0.85 : 0.9,
        // Same scale as a plant of the summed MW, never smaller than its
        // label ("999 MW") and capped so a national cluster stays on screen.
        "circle-radius": plantRadiusExpr("mw", (r)=>["max", 21, ["min", 56, r]]),
        "circle-stroke-color": isDark() ? "#070D1A" : "#ffffff",
        "circle-stroke-width":1.5
      }
    }, "cluster");
    addLayer(L, {
      id: p+"-cluster-count", type:"symbol", source:srcId + "-text",
      filter:["has","point_count"],
      layout:{
        // Rounded by hand: same text as fmtMW() ("850 MW", "4.2 GW").
        "text-field": CLUSTER_LABEL,
        "text-font":FONT_BOLD,
        "text-size":9.5,
        "text-allow-overlap":true
      },
      paint:{ "text-color": !pickedColor ? LAYER_COLOR.clusterInk : isLight(pickedColor) ? "#070D1A" : "#FFFFFF" }
    });

    // Halo for announced/construction status
    addLayer(L, {
      id: p+"-halo", type:"circle", source:srcId,
      filter:["all",["!",["has","point_count"]],["in",["get","status"],["literal",["announced","construction"]]]],
      paint:{
        "circle-color": withAlpha(LAYER_COLOR.cluster, 0.25),
        "circle-radius": plantRadiusExpr("capacity_mw", (r)=>["+", r, 4]),
        "circle-blur":0.3
      }
    });

    // Individual plants, colour by fuel, area by capacity. Small plants are
    // drawn last so a large neighbour never hides them.
    addLayer(L, {
      id: p+"-points", type:"circle", source:srcId,
      filter:["!",["has","point_count"]],
      layout:{ "circle-sort-key": ["-", ["to-number", ["get","capacity_mw"], 0]] },
      paint:{
        "circle-color":["match",["get","fuel_type"], ...Object.entries(FUEL_COLOR).flat(), "#888"],
        "circle-radius": plantRadiusExpr("capacity_mw"),
        "circle-stroke-color": POINT_STROKE(),
        "circle-stroke-width":1.5,
        "circle-opacity":[
          "case",
          ["boolean",["feature-state","dim"],false], 0.3,
          0.9
        ]
      }
    }, "point");

    // Labels sit just below each dot, whatever its size.
    addLabelLayer(L, p+"-labels", srcId + "-text", "name", 7, 1.1, ["!",["has","point_count"]], {
      "text-variable-anchor": ["top"],
      "text-radial-offset": plantRadiusExpr("capacity_mw", (r)=>["/", ["+", r, 2], 10.5])
    });
  }

  // Industrial consumers — slate squares; the sector is in tooltip and popup.
  function buildIndustrialLayer(L, data){
    const sourceId = "src-" + L.id, p = "lyr-" + L.id;
    addOrReplace(sourceId, { type:"geojson", data });

    addLayer(L, {
      id: p + "-points", type:"symbol", source: sourceId,
      layout:{
        "icon-image": "shape-square",
        // As large as the discs they replaced (radius 4 → 8 px with zoom).
        "icon-size":["interpolate",["linear"],["zoom"], 4, 0.3, 7, 0.45, 10, 0.6],
        "icon-allow-overlap": true, "icon-ignore-placement": true
      },
      paint:{
        "icon-color": LAYER_COLOR.industrial,
        "icon-halo-color": POINT_STROKE(),
        "icon-halo-width": 1.5,
        "icon-opacity":[
          "case",
          ["boolean",["feature-state","dim"],false], 0.3,
          1
        ]
      }
    }, "point");
    addOrReplace(sourceId + "-text", { type:"geojson", data });
    addLabelLayer(L, p + "-labels", sourceId + "-text", "name", 7, 1.1);
  }

  // "850 MW", "4.2 GW" (French "4,2 GW"): tenths of a GW, split into the
  // whole and the decimal part so the separator follows the language.
  const CLUSTER_TENTHS = ["round", ["/", ["get","mw"], 100]];
  const CLUSTER_LABEL = ["case", [">=", ["get","mw"], 1000],
    ["concat", ["to-string", ["floor", ["/", CLUSTER_TENTHS, 10]]],
      ["case", ["==", ["%", CLUSTER_TENTHS, 10], 0], "", ["concat", FR ? "," : ".", ["to-string", ["%", CLUSTER_TENTHS, 10]]]],
      " GW"],
    ["concat", ["to-string", ["round", ["get","mw"]]], " MW"]];

  // Relative luminance above ~0.18, where dark text out-contrasts white.
  function isLight(hex){
    const [r, g, b] = [1, 3, 5].map(i=>parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(c=>c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18;
  }
  const POINT_STROKE = () => isDark() ? "rgba(0,0,0,0.55)" : "rgba(255,255,255,0.9)";

  // Name labels live on a separate text-only source: MapLibre drops every
  // layer of a source whose glyphs fail to load, and points must survive that.
  // `layout` adds or overrides layout properties; a text-radial-offset
  // replaces the fixed text-offset.
  function addLabelLayer(L, id, sourceId, field, minzoom, offset, filter, layout){
    const spec = {
      id, type:"symbol", source: sourceId, minzoom,
      layout:{
        "text-field":["get", field],
        "text-font":FONT_REGULAR,
        "text-size":10.5,
        "text-offset":[0, offset],
        "text-anchor":"top",
        "text-allow-overlap":false
      },
      paint:{
        "text-color": isDark() ? "#EEF2F8" : "#0A1628",
        "text-halo-color": isDark() ? "rgba(0,0,0,0.85)" : "rgba(255,255,255,0.9)",
        "text-halo-width":1.5
      }
    };
    if(filter) spec.filter = filter;
    if(layout){
      if("text-radial-offset" in layout){ delete spec.layout["text-offset"]; delete spec.layout["text-anchor"]; }
      Object.assign(spec.layout, layout);
    }
    addLayer(L, spec);
  }

  // Water: transfers as teal lines (width by flow, dashed unless in
  // service) with arrows in the direction of flow (first vertex → last);
  // dams as triangles sized by storage, desalination plants as hexagons
  // sized by capacity. Pipeline points get a halo, as elsewhere.
  // French names (`name_fr`) label the French page.
  const featName = (p)=>(FR && p.name_fr) || p.name;
  function buildWaterLayer(L, fc){
    const srcId = "src-" + L.id, p = "lyr-" + L.id, color = LAYER_COLOR.water;
    addOrReplace(srcId, { type:"geojson", data: fc });
    const isLine = ["==", ["get","category"], "transfer"];
    const inService = ["==", ["get","status"], "operational"];
    const width = ["interpolate", ["linear"], ["coalesce", ["get","flow_m3s"], 10], 5, 2.2, 15, 3.2, 45, 5];
    const dim = ["case", ["boolean", ["feature-state","dim"], false], 0.3, 1];
    addLayer(L, { id:p+"-lines", type:"line", source:srcId, filter:["all", isLine, inService],
      layout:{ "line-cap":"round", "line-join":"round" },
      paint:{ "line-color": color, "line-width": width, "line-opacity": 0.95 }}, "line");
    addLayer(L, { id:p+"-lines-pipe", type:"line", source:srcId, filter:["all", isLine, ["!", inService]],
      layout:{ "line-join":"round" },
      paint:{ "line-color": color, "line-width": width, "line-opacity": 0.85, "line-dasharray":[2, 1.5] }}, "line");
    addLayer(L, { id:p+"-arrows", type:"symbol", source:srcId, filter:isLine,
      layout:{ "symbol-placement":"line", "symbol-spacing": 70, "icon-image":"shape-arrow",
               "icon-size":["interpolate",["linear"],["zoom"], 4, 0.3, 8, 0.45], "icon-rotation-alignment":"map",
               "icon-allow-overlap": true, "icon-ignore-placement": true },
      paint:{ "icon-color": color, "icon-halo-color": POINT_STROKE(), "icon-halo-width": 1 }});

    const pts = ["!=", ["get","category"], "transfer"];
    // Size: storage (dams, 10–1,100 million m³) or yearly output (plants).
    const size = ["interpolate", ["linear"], ["sqrt", ["coalesce", ["get","storage_hm3"], ["get","capacity_hm3_yr"], 30]],
      3, 0.35, 10, 0.55, 33, 0.85];
    addLayer(L, { id:p+"-halo", type:"circle", source:srcId,
      filter:["all", pts, ["in", ["get","status"], ["literal", PIPELINE_STATUS]]],
      paint:{ "circle-color": withAlpha(color, 0.22), "circle-radius":14, "circle-blur":0.35 }});
    addLayer(L, { id:p+"-points", type:"symbol", source:srcId, filter:pts,
      layout:{ "icon-image":["case", ["==", ["get","category"], "desalination"], "shape-hexagon", "shape-triangle"],
               // Zoom must be the outer interpolation; storage scales inside it.
               "icon-size":["interpolate",["linear"],["zoom"], 4, ["*", 0.75, size], 7, size, 10, ["*", 1.2, size]],
               "icon-allow-overlap": true, "icon-ignore-placement": true },
      paint:{ "icon-color": color, "icon-halo-color": POINT_STROKE(), "icon-halo-width": 1.5, "icon-opacity": dim }}, "point");
    addOrReplace(srcId + "-text", { type:"geojson", data: fc });
    const labelField = FR ? "label_fr" : "name";
    if(FR) fc.features.forEach(f=>{ f.properties.label_fr = featName(f.properties); });
    addLabelLayer(L, p+"-labels", srcId + "-text", labelField, 6.5, 1.3, pts);
    addLabelLayer(L, p+"-line-labels", srcId + "-text", labelField, 7, 0, isLine,
      { "symbol-placement":"line", "text-anchor":"center", "text-offset":[0, -1], "text-size":10 });
  }

  // Hydraulic basins: a faint teal wash and a dashed outline under every
  // other data layer, named at low zoom. Clicking open ground in a basin
  // opens its popup; a point or line on top keeps its own click.
  function buildBasinLayer(L, fc){
    const srcId = "src-" + L.id, p = "lyr-" + L.id, color = LAYER_COLOR.water;
    addOrReplace(srcId, { type:"geojson", data: fc });
    addLayer(L, { id:p+"-fill", type:"fill", source:srcId,
      paint:{ "fill-color": color, "fill-opacity":["case", ["boolean", ["feature-state","hover"], false], 0.14, 0.05] }}, "area");
    addLayer(L, { id:p+"-outline", type:"line", source:srcId,
      paint:{ "line-color": color, "line-width": 1.1, "line-opacity": 0.7, "line-dasharray":[3, 2] }});
    const labelField = FR ? "label_fr" : "name";
    if(FR) fc.features.forEach(f=>{ f.properties.label_fr = featName(f.properties); });
    addOrReplace(srcId + "-text", { type:"geojson", data: fc });
    addLabelLayer(L, p+"-labels", srcId + "-text", labelField, 4.5, 0, null,
      { "text-size": 11, "text-anchor":"center", "symbol-placement":"point", "text-max-width": 8 });
  }

  function buildDigitalLayer(L, fc){
    const srcId = "src-" + L.id, p = "lyr-" + L.id;
    addOrReplace(srcId, { type:"geojson", data: fc });

    // Halo for announced status (pulsing-style, static render)
    addLayer(L, {
      id: p+"-halo", type:"circle", source: srcId,
      filter:["any",["==",["get","status"],"announced"],["==",["get","status"],"construction"]],
      paint:{
        "circle-color": withAlpha(LAYER_COLOR.digital, 0.22),
        "circle-radius":13,
        "circle-blur":0.35
      }
    });

    // Regular DCs (non-cable): diamonds, sized by capacity, larger ones
    // drawn below smaller ones. Planned/announced DCs render at lower
    // opacity with a lavender outline so the pipeline is visually distinct
    // from energised capacity.
    addLayer(L, {
      id: p+"-points", type:"symbol", source: srcId,
      filter:["!=",["get","category"],"cable_landing"],
      layout:{
        "icon-image": "shape-diamond",
        // The radius the discs had (5 → 22 px), a little larger for a diamond.
        "icon-size":[
          "interpolate",["linear"],
          ["coalesce",["get","capacity_estimate_mw"], 3],
          0, 0.5,
          10, 0.7,
          40, 1.1,
          100, 1.6,
          300, 2.2
        ],
        "symbol-sort-key":["-", 0, ["coalesce",["get","capacity_estimate_mw"], 3]],
        "icon-allow-overlap": true, "icon-ignore-placement": true
      },
      paint:{
        "icon-color": LAYER_COLOR.digital,
        "icon-halo-color":[
          "case",
          ["in",["get","status"],["literal",["announced","construction","planned"]]], "rgba(163,125,240,0.9)",
          POINT_STROKE()
        ],
        "icon-halo-width":1.5,
        "icon-opacity":[
          "case",
          ["boolean",["feature-state","dim"],false], 0.25,
          ["==",["get","status"],"announced"], 0.38,
          ["==",["get","status"],"planned"],   0.38,
          ["==",["get","status"],"construction"], 0.65,
          0.95
        ]
      }
    }, "point");

    // Cable landings — violet rings: hollow, so they read apart from the
    // diamonds and from every filled disc.
    addLayer(L, {
      id: p+"-cables", type:"circle", source: srcId,
      filter:["==",["get","category"],"cable_landing"],
      paint:{
        "circle-color": LAYER_COLOR.digital,
        "circle-opacity": 0,
        "circle-radius":["interpolate",["linear"],["zoom"], 4, 3.5, 10, 6],
        "circle-stroke-color": LAYER_COLOR.digital,
        "circle-stroke-width":2.5,
        "circle-stroke-opacity":["case",["boolean",["feature-state","dim"],false], 0.3, 1]
      }
    }, "point");

    addOrReplace(srcId + "-text", { type:"geojson", data: fc });
    addLabelLayer(L, p+"-labels", srcId + "-text", "name", 7, 1.2);
  }

  // ---------- Layer interactions (hover dim + tooltip + click) ----------
  // Layer-scoped handlers survive setStyle() and removeLayer(), so each map
  // layer id is wired once, the first time a layer with that id and a role is
  // added; re-wiring on every rebuild stacked duplicate handlers. Handlers
  // read `mapLayers` when they fire, so they always act on the current
  // country's layer of that id, and do nothing once it is gone.
  const wiredLayers = new Set();
  function wireLayer(id){
    if(!mapLayers[id].role || wiredLayers.has(id)) return;
    wiredLayers.add(id);
    const current = ()=>mapLayers[id];

    // An area (basin) under a point or line yields to it: both layers' handlers fire.
    const coveredByAsset = (e)=>map.queryRenderedFeatures(e.point, { layers: queryableLayers()
      .filter(l=>mapLayers[l].role === "point" || mapLayers[l].role === "line") }).length > 0;
    map.on("mousemove", id, (e)=>{
      const m = current(); const f = e.features[0];
      if(!m || !f) return;
      if(m.role === "area"){
        if(coveredByAsset(e)){ setAreaHover(null); return; }
        map.getCanvas().style.cursor = "pointer";
        setAreaHover({ src: m.src, id: f.id });
        showAreaTooltip(f, e.point);
        return;
      }
      map.getCanvas().style.cursor = "pointer";
      if(m.role === "point"){
        setHoverDim(m.src, m.dataLayerId, f.id);
        showPointTooltip(m.dataLayerId, f, e.point);
      } else if(m.role === "line"){
        showLineTooltip(f, e.point, m.dataLayerId);
      } else if(m.role === "cluster"){
        showClusterTooltip(f, e.point);
      }
    });
    map.on("mouseleave", id, ()=>{
      if(!current()) return;
      if(current().role === "area") setAreaHover(null);
      map.getCanvas().style.cursor = "";
      clearHoverDim();
      hideTooltip();
    });
    map.on("click", id, (e)=>{
      const m = current(); const f = e.features[0];
      if(!m || !f || siteMode) return;  // Site check: the map-level handler takes the click
      if(m.role === "cluster"){
        // Cluster click → zoom in (MapLibre 4: getClusterExpansionZoom returns a promise)
        map.getSource(m.src).getClusterExpansionZoom(f.properties.cluster_id)
          .then(zoom=>map.easeTo({ center: f.geometry.coordinates, zoom }))
          .catch(()=>{});
        return;
      }
      if(m.role === "area"){
        if(coveredByAsset(e)) return;
        openBasinPopup(m.dataLayerId, f);
        return;
      }
      e.originalEvent.stopPropagation();
      if(m.role === "point"){
        openPointPopup(m.dataLayerId, f);
        map.easeTo({ center: f.geometry.coordinates, zoom: Math.max(map.getZoom(), 7), duration: 600 });
      } else if(m.role === "line"){
        openLinePopup(m.dataLayerId, f);
        if(sheetOn()) map.easeTo({ center: e.lngLat, duration: 400 });   // above the popup
      }
    });
  }

  // Highlight of the basin under the cursor (feature-state "hover").
  let areaHover = null;
  function setAreaHover(h){
    if(areaHover && (!h || h.id !== areaHover.id) && map.getSource(areaHover.src))
      map.setFeatureState({ source: areaHover.src, id: areaHover.id }, { hover: false });
    if(h && map.getSource(h.src)) map.setFeatureState({ source: h.src, id: h.id }, { hover: true });
    areaHover = h;
  }

  // ---------- Hover dim: set `dim=true` on all OTHER features in a layer ----------
  function setDim(sourceId, dataLayerId, keepId, dim){
    const fc = layerData[dataLayerId];
    if(!fc || !map.getSource(sourceId)) return;   // live tiles, or a removed source
    fc.features.forEach(f=>{
      if(f.id != null && f.id !== keepId) map.setFeatureState({ source: sourceId, id: f.id }, { dim });
    });
  }
  function setHoverDim(sourceId, dataLayerId, keepId){
    const h = hoveredLayer;
    if(h && h.sourceId === sourceId && h.keepId === keepId) return;
    clearHoverDim();
    setDim(sourceId, dataLayerId, keepId, true);
    hoveredLayer = { sourceId, dataLayerId, keepId };
  }
  function clearHoverDim(){
    if(!hoveredLayer) return;
    const { sourceId, dataLayerId } = hoveredLayer;
    setDim(sourceId, dataLayerId, null, false);
    hoveredLayer = null;
  }

  function applyLayerVisibility(dataLayerId, on){
    if(!map) return;
    const ids = layersFor(dataLayerId);
    ids.forEach(id=>{
      if(map.getLayer(id)) map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
    });
  }

  // ---------- Tooltip ----------
  function showPointTooltip(dataLayerId, f, point){
    let p = f.properties || {};
    let kind = layerKind(dataLayerId);
    if(kind === "oim-plants"){ p = osmPlantProps(p, f); kind = "power"; }
    let metric = "";
    if(kind === "power")           metric = `${fmtCap(p.capacity_mw)} · ${word(FUEL_WORD, p.fuel_type) || ""}`;
    else if(kind === "industrial") metric = `${word(SECTOR_WORD, p.sector) || ""} · ${T.estDemand} ${fmtCap(p.estimated_demand_mw)}`;
    else if(kind === "digital"){
      if(p.category === "cable_landing"){
        metric = [T.cableLanding, p.operator].filter(Boolean).join(" · ");
      } else {
        metric = [operatorShort(p.operator),
                  p.capacity_estimate_mw != null ? fmtCap(p.capacity_estimate_mw) : "",
                  word(STATUS_WORD_ALL, p.status)].filter(Boolean).join(" · ");
      }
    }
    else if(kind === "water") metric = waterMetric(p);
    const mark = markerOf(kind, p);
    tooltip.innerHTML = `
      <div class="tt-name">${mark ? markHtml("tt-dot", mark) : ""}${escapeHtml(kind === "water" ? featName(p) : p.name)}</div>
      <div class="tt-metric">${escapeHtml(metric)}</div>
      <div class="tt-meta">
        ${safeUrl(p.source_url) ? `<a href="${escapeHtml(p.source_url)}" target="_blank" rel="noopener">${escapeHtml(p.source || "—")}</a>` : escapeHtml(p.source || "—")}
        ${p.commissioning_year || p.year ? " · " + escapeHtml(p.commissioning_year || p.year) : ""}
      </div>`;
    paint(tooltip);
    positionTooltip(point);
  }
  // "Dam · 1,070 million m³ · construction": the tooltip line of a water feature.
  function waterMetric(p, noStatus){
    const size = p.category === "transfer" ? (num(p.flow_m3s) != null ? `${nfmt(p.flow_m3s)} m³/s` : "")
      : p.category === "dam" ? (num(p.storage_hm3) != null ? `${nfmt(p.storage_hm3)} ${T.hm3}` : "")
      : num(p.capacity_hm3_yr) != null ? `${nfmt(p.capacity_hm3_yr)} ${T.hm3yr}` : "";
    return [T.waterCat[p.category], size, noStatus ? "" : word(STATUS_WORD_ALL, p.status)].filter(Boolean).join(" · ");
  }
  function showLineTooltip(f, point, dataLayerId){
    const p = f.properties || {};
    if(layerKind(dataLayerId) === "water"){ showPointTooltip(dataLayerId, f, point); return; }
    tooltip.innerHTML = `
      <div class="tt-name">${escapeHtml(p.name)}</div>
      <div class="tt-metric">${escapeHtml(p.voltage_kv)} kV · ${escapeHtml(word(STATUS_WORD_ALL, p.status) || "")}</div>
      <div class="tt-meta">${safeUrl(p.source_url) ? `<a href="${escapeHtml(p.source_url)}" target="_blank" rel="noopener">${escapeHtml(p.source || "—")}</a>` : escapeHtml(p.source || "—")}</div>`;
    positionTooltip(point);
  }
  // "Wind 62% · Solar 30% · Hydro 8%": a cluster's three largest fuels by
  // MW, since its bubble is a neutral. Empty under the fuel filter, where
  // the bubble already wears that fuel's colour.
  function clusterMix(p){
    const total = num(p.mw) || 0;
    const parts = CLUSTER_FUELS.map(f=>[f, num(p["mw_" + f]) || 0]).filter(([, mw])=>mw > 0).sort((a, b)=>b[1] - a[1]);
    if(!total || !parts.length || fuelFilter) return "";
    return parts.slice(0, 3).map(([f, mw])=>`${T.fuelShort[f]} ${fmtShare(100 * mw / total)}`).join(" · ");
  }
  function showClusterTooltip(f, point){
    const p = f.properties || {};
    tooltip.innerHTML = `
      <div class="tt-name">${escapeHtml(T.clusterTip(nfmt(num(p.point_count) || 0), fmtMW(num(p.mw) || 0)))}</div>
      ${clusterMix(p) ? `<div class="tt-metric">${escapeHtml(clusterMix(p))}</div>` : ""}
      <div class="tt-meta">${T.clusterHint}</div>`;
    positionTooltip(point);
  }
  // `point` is in map pixels, and the tooltip sits in .map-wrap with the
  // map: no page offset to add (that put it a panel's width to the right).
  function positionTooltip(point){
    tooltip.style.left = point.x + "px";
    tooltip.style.top  = point.y + "px";
    tooltip.style.display = "block";
  }
  function hideTooltip(){ tooltip.style.display = "none"; }

  // ---------- Popup ----------
  function openPointPopup(dataLayerId, f){
    if(layerKind(dataLayerId) === "water") return openWaterPopup(dataLayerId, f);
    clearSite();
    let p = f.properties || {};
    // OSM plants have no stable id of ours: the link keeps the view only.
    selected = layerKind(dataLayerId) !== "oim-plants" && p.id != null ? { layer: dataLayerId, id: String(p.id) } : null;
    let kind = layerKind(dataLayerId);
    if(kind === "oim-plants"){ p = osmPlantProps(p, f); kind = "power"; }
    const badgeClass = kind === "power" ? "power" : kind === "industrial" ? "industrial" : kind === "digital" ? "digital" : "grid";
    const badgeLabel = kind === "power" ? (p.osm ? T.badgeOsm : T.badgeGen)
                     : kind === "industrial" ? T.badgeIndustry
                     : kind === "digital" ? (p.category === "cable_landing" ? T.badgeCable : T.badgeDC)
                     : T.badgeInfra;

    let stats = "";
    if(kind === "power"){
      stats = `
        <div class="cell"><div class="k">${T.capacity}</div><div class="v">${fmtCap(p.capacity_mw)}</div></div>
        <div class="cell"><div class="k">${T.fuel}</div><div class="v cap">${escapeHtml(word(FUEL_WORD, p.fuel_type))}</div></div>
        <div class="cell"><div class="k">${T.technology}</div><div class="v sm">${escapeHtml(p.tech || "—")}</div></div>
        <div class="cell"><div class="k">${p.status==="operational" ? T.commissioned : T.targetYear}</div><div class="v">${escapeHtml(p.commissioning_year || "—")}</div></div>`;
      // Dams: a typical year's output (WRI's estimate), next to the capacity.
      if(num(p.annual_generation_gwh) != null) stats += `
        <div class="cell"><div class="k">${T.annualOutput}</div><div class="v">≈ ${escapeHtml(nfmt(p.annual_generation_gwh))} GWh</div>${num(p.annual_generation_year) != null ? `<div class="micro">${escapeHtml(T.annualOutputNote(p.annual_generation_year))}</div>` : ""}</div>`;
    } else if(kind === "industrial"){
      stats = `
        <div class="cell"><div class="k">${T.sector}</div><div class="v sm">${escapeHtml(word(SECTOR_WORD, p.sector))}</div></div>
        <div class="cell"><div class="k">${T.estDemandK}</div><div class="v">${fmtCap(p.estimated_demand_mw)}</div></div>
        <div class="cell"><div class="k">${T.gridConnection}</div><div class="v xs">${escapeHtml(p.grid_connection || "—")}</div></div>
        <div class="cell"><div class="k">${T.precision}</div><div class="v cap">${escapeHtml(word(PRECISION_WORD, p.precision) || "—")}</div></div>`;
    } else if(kind === "digital"){
      stats = `
        <div class="cell"><div class="k">${T.operator}</div><div class="v sm">${escapeHtml(p.operator || "—")}</div></div>
        <div class="cell"><div class="k">${T.capacity}</div><div class="v">${p.capacity_estimate_mw!=null ? fmtCap(p.capacity_estimate_mw) : "—"}</div></div>
        <div class="cell"><div class="k">${T.investment}</div><div class="v">${fmtInvestment(p.investment_usd)}</div></div>
        <div class="cell"><div class="k">${p.status==="operational" ? T.energised : T.targetYear}</div><div class="v">${escapeHtml(p.year || "—")}</div></div>`;
    }

    const [lng, lat] = f.geometry.coordinates;
    const deg = (v)=>nfmt(Math.abs(v), 2, 2) + (FR ? "° " : "°");
    const coords = `${deg(lat)}${lat>=0?"N":"S"}, ${deg(lng)}${lng>=0?"E":T.west}`;

    const mark = markerOf(badgeClass, p)
      || { shape:"disc", color: badgeClass==='power' ? (FUEL_COLOR[p.fuel_type] || FUEL_COLOR.solar) : GRID_COLOR };

    $("#popupBadge").innerHTML = `<span class="badge ${badgeClass}">${markHtml("dot", mark)}${badgeLabel}</span>`;
    paint($("#popupBadge"));
    $("#popupBody").innerHTML = `
      <h1 class="pop-title">${escapeHtml(p.name)}</h1>
      <div class="pop-sub">${p.region ? escapeHtml(p.region) + " · " : ""}${coords}</div>
      <span class="status-pill ${escapeHtml(p.status || "operational")}"><span class="dot"></span><span class="sp-word">${escapeHtml(word(STATUS_WORD_ALL, p.status || "operational"))}</span></span>
      <div class="stat-grid">${stats}</div>
      ${kind === "power" && !p.osm && p.fuel_type === "hydro" && !/pumped/i.test(p.tech || "") ? damChart(p.id) : ""}
      <div class="source-row">
        <span class="src">${escapeHtml(p.source || "—")}${p.vintage ? " · " + escapeHtml(p.vintage) : ""}</span>
        ${safeUrl(p.source_url) ? `<a href="${escapeHtml(p.source_url)}" target="_blank" rel="noopener">source ↗</a>` : ""}
      </div>
      <details>
        <summary>${T.rawData}</summary>
        <pre class="raw-json">${escapeHtml(JSON.stringify(p, null, 2))}</pre>
      </details>
      <div class="pop-actions">
        ${p.osm
          // OSM data is fixed at the source, where every map using it benefits.
          ? `<a href="${escapeHtml(safeUrl(p.source_url))}" target="_blank" rel="noopener">${T.viewOim}</a>
             <a href="https://www.openstreetmap.org/#map=17/${f.geometry.coordinates[1].toFixed(5)}/${f.geometry.coordinates[0].toFixed(5)}" target="_blank" rel="noopener">${T.fixOsm}</a>`
          : `<a href="${escapeHtml(issueUrl(T.issueFeature(countryLabel(COUNTRIES[currentCountry]), p.name), T.issueBody(p.id || p.name)))}" target="_blank" rel="noopener">${T.reportError}</a>
        ${safeUrl(p.source_url) ? `<a href="${escapeHtml(p.source_url)}" target="_blank" rel="noopener">${T.primarySource}</a>` : ""}`}
        ${selected ? `<button type="button" class="pop-share">${T.copyLink}</button>` : ""}
      </div>`;
    wirePopupShare();
    popup.classList.add("open");
    sheetForPopup();
    popup.setAttribute("aria-hidden","false");
    popup.inert = false;
    syncUrl();
  }

  function openLinePopup(dataLayerId, f){
    if(layerKind(dataLayerId) === "water") return openWaterPopup(dataLayerId, f);
    if(layerKind(dataLayerId) === "basin") return openBasinPopup(dataLayerId, f);
    clearSite();
    const p = f.properties || {};
    selected = p.id != null ? { layer: dataLayerId, id: String(p.id) } : null;
    $("#popupBadge").innerHTML = `<span class="badge grid"><span class="dot" data-bg="${escapeHtml(GRID_COLOR)}"></span>${T.badgeLine}</span>`;
    const c = COUNTRIES[currentCountry];
    const live = c.liveFlow && c.liveFlow.features.includes(p.id);
    paint($("#popupBadge"));
    $("#popupBody").innerHTML = `
      <h1 class="pop-title">${escapeHtml(p.name)}</h1>
      <div class="pop-sub">${escapeHtml(p.voltage_kv)} kV</div>
      <span class="status-pill ${escapeHtml(p.status || "operational")}"><span class="dot"></span><span class="sp-word">${escapeHtml(word(STATUS_WORD_ALL, p.status || "operational"))}</span></span>
      ${live ? `<div class="live-flow" data-live-flow>${liveFlowMarkup(c)}
        <div class="micro">${T.source}<a href="${escapeHtml(safeUrl(c.liveFlow.sourceUrl))}" target="_blank" rel="noopener">${escapeHtml(srcText(c.liveFlow))}</a></div></div>` : ""}
      <div class="stat-grid">
        <div class="cell"><div class="k">${T.voltage}</div><div class="v">${escapeHtml(p.voltage_kv)} kV</div></div>
        <div class="cell"><div class="k">${T.status}</div><div class="v cap">${escapeHtml(word(STATUS_WORD_ALL, p.status))}</div></div>
        <div class="cell"><div class="k">${T.precision}</div><div class="v cap">${escapeHtml(word(PRECISION_WORD, p.precision || "approximate"))}</div></div>
        <div class="cell"><div class="k">${T.kind}</div><div class="v">${p.kind === "hvdc_planned" ? T.hvdcPlanned : T.ac}</div></div>
      </div>
      <div class="source-row">
        <span class="src">${escapeHtml(p.source || "—")}</span>
        ${safeUrl(p.source_url) ? `<a href="${escapeHtml(p.source_url)}" target="_blank" rel="noopener">source ↗</a>` : ""}
      </div>
      <details>
        <summary>${T.rawData}</summary>
        <pre class="raw-json">${escapeHtml(JSON.stringify(p, null, 2))}</pre>
      </details>
      <div class="pop-actions">
        <a href="${escapeHtml(issueUrl(T.issueFeature(countryLabel(COUNTRIES[currentCountry]), p.name)))}" target="_blank" rel="noopener">${T.reportError}</a>
        ${selected ? `<button type="button" class="pop-share">${T.copyLink}</button>` : ""}
      </div>`;
    wirePopupShare();
    popup.classList.add("open");
    sheetForPopup();
    popup.setAttribute("aria-hidden","false");
    popup.inert = false;
    syncUrl();
    if(live) refreshLiveFlow(c);
  }

  // Desalination with no stated power: average load from its yearly output
  // at a typical seawater reverse-osmosis figure (intake to storage).
  const DESAL_KWH_PER_M3 = 3.5;
  function openWaterPopup(dataLayerId, f){
    clearSite();
    const p = f.properties || {};
    selected = p.id != null ? { layer: dataLayerId, id: String(p.id) } : null;
    const mark = markerOf("water", p);
    const cell = (k, v, note)=>`<div class="cell"><div class="k">${k}</div><div class="v sm">${v}</div>${note ? `<div class="micro">${escapeHtml(note)}</div>` : ""}</div>`;
    const n = (v, unit)=>num(v) != null ? `${escapeHtml(nfmt(v))} ${unit}` : "—";
    const when = cell(p.status === "operational" ? T.commissioned : T.targetYear, escapeHtml(p.year || "—"));
    let stats = "";
    if(p.category === "transfer"){
      stats = cell(T.flow, n(p.flow_m3s, "m³/s")) + cell(T.length, n(p.length_km, "km")) +
        cell(T.pumping, num(p.pumping_mva) != null ? n(p.pumping_mva, "MVA") : num(p.pumping_stations) != null ? escapeHtml(T.pumpingStations(p.pumping_stations)) : "—",
             num(p.pumping_mva) != null && num(p.pumping_stations) != null ? T.pumpingStations(p.pumping_stations) : "") + when;
      if(p.from_basin || p.to_basin) stats += cell(T.route, `${escapeHtml(p.from_basin || "—")} → ${escapeHtml(p.to_basin || "—")}`);
    } else if(p.category === "dam"){
      stats = cell(T.storage, n(p.storage_hm3, T.hm3)) + cell(T.height, n(p.height_m, "m")) +
        cell(T.river, escapeHtml(p.river || "—")) + when;
      if(p.purpose) stats += cell(T.purpose, escapeHtml((FR && p.purpose_fr) || p.purpose));
    } else {
      const cap = num(p.capacity_hm3_yr);
      // million m³/yr × kWh/m³ = GWh/yr; / 8.76 = average MW.
      const est = cap != null ? cap * DESAL_KWH_PER_M3 / 8.76 : null;
      stats = cell(T.waterCapacity, cap != null ? n(cap, T.hm3yr) : escapeHtml(T.noPlantFigure)) +
        (num(p.power_mw) != null ? cell(T.plantPower, n(p.power_mw, "MW"))
          : cell(T.estLoad, est != null ? `≈ ${escapeHtml(nfmt(Math.round(est)))} MW` : "—", est != null ? T.estLoadNote(nfmt(DESAL_KWH_PER_M3, 1)) : "")) +
        cell(T.operator, escapeHtml(p.operator || "—")) + when;
      if(p.energy_supply) stats += cell(T.energySupply, escapeHtml((FR && p.energy_supply_fr) || p.energy_supply));
    }
    stats += cell(T.precision, escapeHtml(word(PRECISION_WORD, p.precision || "approximate")));
    $("#popupBadge").innerHTML = `<span class="badge water">${markHtml("dot", mark)}${escapeHtml(T.badgeWater[p.category] || "")}</span>`;
    paint($("#popupBadge"));
    $("#popupBody").innerHTML = `
      <h1 class="pop-title">${escapeHtml(featName(p))}</h1>
      <div class="pop-sub">${escapeHtml(p.region || "")}</div>
      <span class="status-pill ${escapeHtml(p.status || "operational")}"><span class="dot"></span><span class="sp-word">${escapeHtml(word(STATUS_WORD_ALL, p.status || "operational"))}</span></span>
      <div class="stat-grid">${stats}</div>
      ${p.note ? `<p class="pop-note">${escapeHtml((FR && p.note_fr) || p.note)}</p>` : ""}
      ${p.category === "dam" ? damChart(p.id) : ""}
      <div class="source-row">
        <span class="src">${escapeHtml(p.source || "—")}</span>
        ${safeUrl(p.source_url) ? `<a href="${escapeHtml(p.source_url)}" target="_blank" rel="noopener">source ↗</a>` : ""}
      </div>
      <details>
        <summary>${T.rawData}</summary>
        <pre class="raw-json">${escapeHtml(JSON.stringify(p, null, 2))}</pre>
      </details>
      <div class="pop-actions">
        <a href="${escapeHtml(issueUrl(T.issueFeature(countryLabel(COUNTRIES[currentCountry]), p.name), T.issueBody(p.id || p.name)))}" target="_blank" rel="noopener">${T.reportError}</a>
        ${safeUrl(p.source_url) ? `<a href="${escapeHtml(p.source_url)}" target="_blank" rel="noopener">${T.primarySource}</a>` : ""}
        ${selected ? `<button type="button" class="pop-share">${T.copyLink}</button>` : ""}
      </div>`;
    wirePopupShare();
    popup.classList.add("open");
    sheetForPopup();
    popup.setAttribute("aria-hidden","false");
    popup.inert = false;
    syncUrl();
  }


  // ---------- Geometry helpers (basins) ----------
  // Every [lng, lat] of a geometry, whatever its nesting.
  function geomPoints(g){
    const out = [];
    const walk = (c)=>{ if(typeof c[0] === "number") out.push(c); else c.forEach(walk); };
    walk(g.coordinates);
    return out;
  }
  // Ray casting on each ring; holes count by parity.
  function pointInGeom(pt, g){
    const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
    const [x, y] = pt;
    return polys.some(rings=>{
      let inside = false;
      rings.forEach(ring=>{
        for(let i = 0, j = ring.length - 1; i < ring.length; j = i++){
          const [xi, yi] = ring[i], [xj, yj] = ring[j];
          if((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
        }
      });
      return inside;
    });
  }
  // The water and hydro assets of the current country that sit in a basin.
  function basinAssets(g){
    const inG = (f)=>f.geometry && f.geometry.type === "Point" && pointInGeom(f.geometry.coordinates, g);
    const W = featuresOfKind(currentCountry, "water");
    const transfers = W.filter(f=>f.properties.category === "transfer");
    const ends = (f)=>{ const pts = geomPoints(f.geometry); return [pts[0], pts[pts.length - 1]]; };
    return {
      dams: W.filter(f=>f.properties.category === "dam" && inG(f)).map(f=>f.properties),
      desal: W.filter(f=>f.properties.category === "desalination" && inG(f)).map(f=>f.properties),
      hydro: featuresOfKind(currentCountry, "power").filter(f=>f.properties.fuel_type === "hydro" && inG(f)).map(f=>f.properties),
      inflows: transfers.filter(f=>{ const [a, b] = ends(f); return pointInGeom(b, g) && !pointInGeom(a, g); }).map(f=>f.properties),
      outflows: transfers.filter(f=>{ const [a, b] = ends(f); return pointInGeom(a, g) && !pointInGeom(b, g); }).map(f=>f.properties)
    };
  }

  // ---------- Rainfall projections → inflow and fill ----------
  // rain-projections.json: change_pct[year][ssp] = { p10, median, p90 }, in %
  // of 1995-2014. Inflow responds ε times as much as rainfall (ε = 2–3,
  // the range for semi-arid catchments), floored at −100 %.
  const ELASTICITY = [2, 3], ELASTICITY_MID = 2.5;
  const SSPS = ["ssp245", "ssp585"];
  function inflowRange(year, ssp){
    const c = rainProj && rainProj.change_pct && rainProj.change_pct[year] && rainProj.change_pct[year][ssp];
    if(!c) return null;
    const vals = [];
    ["p10", "median", "p90"].forEach(k=>ELASTICITY.forEach(e=>{ if(num(c[k]) != null) vals.push(Math.max(-100, e * c[k])); }));
    return vals.length ? { lo: Math.min(...vals), hi: Math.max(...vals), mid: Math.max(-100, ELASTICITY_MID * c.median) } : null;
  }
  const fmtSigned = (v)=>(v > 0 ? "+" : v < 0 ? "−" : "") + nfmt(Math.abs(v), 0) + PCT;

  // ---------- Dam chart ----------
  // Inline SVG: dated fill readings (dam-levels.json) and, at 2030 and 2050,
  // the projected mean fill (mean of readings × (1 + inflow change)) for the
  // two scenarios. Without readings: the projected inflow change alone.
  const decimalYear = (d)=>{
    const [y, m, day] = String(d).split("-").map(Number);
    return y + ((m || 7) - 1) / 12 + ((day || 15) - 1) / 365;
  };
  function damChart(id){
    if(!rainProj) return "";
    const lv = damLevels && damLevels[id];
    const series = lv && Array.isArray(lv.series) ? lv.series.filter(r=>num(r.fill_pct) != null).sort((a, b)=>decimalYear(a.date) - decimalYear(b.date)) : [];
    const has = series.length >= 2;
    const W = 320, H = 168, L = 34, R = 10, Tp = 12, B = 26;
    const x0 = has ? Math.floor(Math.min(...series.map(r=>decimalYear(r.date)))) - 1 : 2024, x1 = 2053;
    const ink = isDark() ? "#9AA6B8" : "#5B6576", grid = isDark() ? "rgba(255,255,255,0.08)" : "rgba(10,22,40,0.08)";
    const cHist = LAYER_COLOR.water, cSsp = { ssp245: isDark() ? "#7FB8FF" : "#2F5FD0", ssp585: isDark() ? "#FF8A4C" : "#C2410C" };
    const X = (v)=>L + (v - x0) / (x1 - x0) * (W - L - R);
    let yMin, yMax, Y, body = "", ticks;
    const proj = [];
    if(has){
      const mean = series.reduce((t, r)=>t + r.fill_pct, 0) / series.length;
      ["2030", "2050"].forEach(yr=>SSPS.forEach(ssp=>{
        const r = inflowRange(yr, ssp); if(!r) return;
        const f = (v)=>Math.max(0, mean * (1 + v / 100));
        proj.push({ yr: +yr, ssp, lo: f(r.lo), hi: f(r.hi), mid: f(r.mid) });
      }));
      yMin = 0; yMax = Math.max(100, ...series.map(r=>r.fill_pct), ...proj.map(p=>p.hi));
      yMax = Math.ceil(yMax / 25) * 25;
      Y = (v)=>Tp + (1 - (v - yMin) / (yMax - yMin)) * (H - Tp - B);
      ticks = []; for(let v = 0; v <= yMax; v += yMax > 100 ? 50 : 25) ticks.push(v);
      body += `<line x1="${L}" x2="${X(2026.9)}" y1="${Y(mean).toFixed(1)}" y2="${Y(mean).toFixed(1)}" stroke="${ink}" stroke-dasharray="3 3" stroke-width="1"/>`;
      body += `<polyline fill="none" stroke="${cHist}" stroke-width="1.6" points="${series.map(r=>`${X(decimalYear(r.date)).toFixed(1)},${Y(r.fill_pct).toFixed(1)}`).join(" ")}"/>`;
      body += series.map(r=>`<circle cx="${X(decimalYear(r.date)).toFixed(1)}" cy="${Y(r.fill_pct).toFixed(1)}" r="2.6" fill="${cHist}"><title>${escapeHtml(r.date)} · ${escapeHtml(nfmt(r.fill_pct, 1))}${PCT}</title></circle>`).join("");
      body += `<text x="${L + 3}" y="${(Y(mean) - 4).toFixed(1)}" fill="${ink}" font-size="9">${escapeHtml(T.chMean)} ${escapeHtml(nfmt(mean, 0))}${PCT}</text>`;
    } else {
      ["2030", "2050"].forEach(yr=>SSPS.forEach(ssp=>{
        const r = inflowRange(yr, ssp); if(r) proj.push({ yr: +yr, ssp, lo: r.lo, hi: r.hi, mid: r.mid });
      }));
      if(!proj.length) return "";
      yMin = Math.min(-80, Math.floor(Math.min(...proj.map(p=>p.lo)) / 20) * 20);
      yMax = Math.max(20, Math.ceil(Math.max(...proj.map(p=>p.hi)) / 20) * 20);
      Y = (v)=>Tp + (1 - (v - yMin) / (yMax - yMin)) * (H - Tp - B);
      ticks = []; for(let v = yMin; v <= yMax; v += 20) ticks.push(v);
      body += `<line x1="${L}" x2="${W - R}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="${ink}" stroke-width="1"/>`;
    }
    const tickLabel = (v)=>has ? `${nfmt(v)}${PCT}` : fmtSigned(v);
    const axis = ticks.map(v=>`<line x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="${grid}"/><text x="${L - 4}" y="${(Y(v) + 3).toFixed(1)}" fill="${ink}" font-size="9" text-anchor="end">${escapeHtml(tickLabel(v))}</text>`).join("");
    const years = (has ? [x0 + 1, 2026, 2030, 2050] : [2030, 2050]).filter((v, i, a)=>a.indexOf(v) === i);
    const xAxis = years.map(v=>`<text x="${X(v).toFixed(1)}" y="${H - 8}" fill="${ink}" font-size="9" text-anchor="middle">${v}</text>`).join("");
    const today = `<line x1="${X(2026.9).toFixed(1)}" x2="${X(2026.9).toFixed(1)}" y1="${Tp}" y2="${H - B}" stroke="${ink}" stroke-width="0.8" stroke-dasharray="1 2"/>`;
    const bars = proj.map(pr=>{
      const xc = X(pr.yr) + (pr.ssp === "ssp245" ? -5 : 5), c = cSsp[pr.ssp];
      const tip = `${pr.yr} · ${pr.ssp === "ssp245" ? "SSP2-4.5" : "SSP5-8.5"} · ${has ? `${nfmt(pr.lo, 0)}–${nfmt(pr.hi, 0)}${PCT}` : `${fmtSigned(pr.lo)} à ${fmtSigned(pr.hi)}`}`;
      return `<g><title>${escapeHtml(tip)}</title><line x1="${xc}" x2="${xc}" y1="${Y(pr.hi).toFixed(1)}" y2="${Y(pr.lo).toFixed(1)}" stroke="${c}" stroke-width="5" stroke-linecap="round" opacity="0.45"/><circle cx="${xc}" cy="${Y(pr.mid).toFixed(1)}" r="3.2" fill="${c}"/></g>`;
    }).join("");
    const legend = `<div class="ch-legend micro">${has ? `<span><i data-bg="${escapeHtml(cHist)}"></i>${escapeHtml(T.chHist)}</span>` : ""}<span><i data-bg="${escapeHtml(cSsp.ssp245)}"></i>SSP2-4.5</span><span><i data-bg="${escapeHtml(cSsp.ssp585)}"></i>SSP5-8.5</span></div>`;
    const sources = has ? `<details class="ch-sources"><summary class="micro">${escapeHtml(T.chSources)} (${series.length})</summary><ul class="micro">${series.map(r=>`<li>${escapeHtml(r.date)} · ${escapeHtml(nfmt(r.fill_pct, 1))}${PCT} · ${safeUrl(r.source_url) ? `<a href="${escapeHtml(r.source_url)}" target="_blank" rel="noopener">${escapeHtml(r.source)}</a>` : escapeHtml(r.source)}</li>`).join("")}</ul></details>` : "";
    return `<figure class="dam-chart">
      <figcaption class="ch-title">${escapeHtml(has ? T.chTitle : T.chTitleInflow)}</figcaption>
      <svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${escapeHtml(has ? T.chTitle : T.chTitleInflow)}">${axis}${has ? today : ""}${body}${bars}${xAxis}</svg>
      ${legend}
      ${has ? "" : `<p class="micro ch-note">${escapeHtml(T.chNoHist)}</p>`}
      <p class="micro ch-note">${escapeHtml(has ? T.chNote() : T.chNoteInflow)} <a href="${escapeHtml(safeUrl(rainProj.source_url))}" target="_blank" rel="noopener">CMIP6 ↗</a></p>
      ${sources}
    </figure>`;
  }

  // ---------- Basin tooltip and popup ----------
  function showAreaTooltip(f, point){
    const p = f.properties || {};
    tooltip.innerHTML = `
      <div class="tt-name">${markHtml("tt-dot", markerOf("basin"))}${escapeHtml(featName(p))}</div>
      <div class="tt-metric">${escapeHtml(T.badgeBasin)}${num(p.area_km2) != null ? " · " + escapeHtml(nfmt(p.area_km2)) + " km²" : ""}</div>`;
    paint(tooltip);
    positionTooltip(point);
  }
  function openBasinPopup(dataLayerId, f){
    clearSite();
    const p = f.properties || {};
    selected = p.id != null ? { layer: dataLayerId, id: String(p.id) } : null;
    // The rendered feature's geometry is tiled; the loaded one is whole.
    const full = (layerData[dataLayerId] || { features:[] }).features.find(x=>x.properties.id === p.id) || f;
    const a = basinAssets(full.geometry);
    const cell = (k, v, note)=>`<div class="cell"><div class="k">${k}</div><div class="v sm">${v}</div>${note ? `<div class="micro">${escapeHtml(note)}</div>` : ""}</div>`;
    const sum = (ps, k)=>ps.reduce((t, x)=>t + (num(x[k]) || 0), 0);
    const on = a.dams.filter(d=>d.status === "operational"), pipe = a.dams.filter(d=>PIPELINE_STATUS.includes(d.status));
    const damsV = a.dams.length ? escapeHtml(`${nfmt(a.dams.length)} · ${nfmt(sum(a.dams, "storage_hm3"))} ${T.hm3}`) : escapeHtml(T.bNone);
    const damsNote = a.dams.length ? T.bSplit(nfmt(sum(on, "storage_hm3")), nfmt(sum(pipe, "storage_hm3"))) : "";
    const list = (ts)=>ts.length ? ts.map(t=>`${escapeHtml(featName(t))}${num(t.flow_m3s) != null ? ` (${escapeHtml(nfmt(t.flow_m3s))} m³/s)` : ""}`).join("<br>") : escapeHtml(T.bNone);
    const r245 = rainProj && rainProj.change_pct && rainProj.change_pct["2050"];
    const inf = inflowRange("2050", "ssp245"), inf585 = inflowRange("2050", "ssp585");
    let stats = cell(T.area, num(p.area_km2) != null ? `${escapeHtml(nfmt(p.area_km2))} km²` : "—") +
      cell(T.bDams, damsV, damsNote.trim()) +
      cell(T.bHydro, a.hydro.length ? escapeHtml(`${nfmt(a.hydro.length)} · ${fmtMW(sum(a.hydro, "capacity_mw"))}`) : escapeHtml(T.bNone)) +
      cell(T.bDesal, a.desal.length ? escapeHtml(`${nfmt(a.desal.length)} · ${a.desal.some(d=>num(d.capacity_hm3_yr) != null) ? `${nfmt(sum(a.desal, "capacity_hm3_yr"))} ${T.hm3yr}` : T.noPlantFigure}`) : escapeHtml(T.bNone),
           a.desal.some(d=>num(d.capacity_hm3_yr) == null) && a.desal.some(d=>num(d.capacity_hm3_yr) != null) ? T.wNoFigure(a.desal.filter(d=>num(d.capacity_hm3_yr) == null).length) : "") +
      cell(T.bIn, list(a.inflows)) + cell(T.bOut, list(a.outflows));
    if(r245) stats += cell(T.bRain, escapeHtml(T.bRainV(fmtSigned(r245.ssp245.median), fmtSigned(r245.ssp585.median)))) +
      cell(T.bInflow, inf && inf585 ? escapeHtml(T.bRainV(fmtSigned(inf.mid), fmtSigned(inf585.mid))) : "—");
    $("#popupBadge").innerHTML = `<span class="badge water">${markHtml("dot", markerOf("basin"))}${escapeHtml(T.badgeBasin)}</span>`;
    paint($("#popupBadge"));
    $("#popupBody").innerHTML = `
      <h1 class="pop-title">${escapeHtml(featName(p))}</h1>
      <div class="pop-sub">${escapeHtml(T.badgeBasin)}</div>
      <div class="stat-grid">${stats}</div>
      <p class="pop-note">${escapeHtml(T.bNote)}</p>
      <div class="source-row">
        <span class="src">${escapeHtml(p.source || "—")}</span>
        ${safeUrl(p.source_url) ? `<a href="${escapeHtml(p.source_url)}" target="_blank" rel="noopener">source ↗</a>` : ""}
      </div>
      <div class="pop-actions">
        <a href="${escapeHtml(issueUrl(T.issueFeature(countryLabel(COUNTRIES[currentCountry]), p.name), T.issueBody(p.id || p.name)))}" target="_blank" rel="noopener">${T.reportError}</a>
        ${selected ? `<button type="button" class="pop-share">${T.copyLink}</button>` : ""}
      </div>`;
    paint($("#popupBody"));
    wirePopupShare();
    popup.classList.add("open");
    sheetForPopup();
    popup.setAttribute("aria-hidden","false");
    popup.inert = false;
    syncUrl();
  }

  function closePopup(){
    clearSite();
    const wasOpen = popup.classList.contains("open");
    popup.classList.remove("open");
    popup.setAttribute("aria-hidden","true");
    // Slid off screen, not removed: inert keeps its buttons out of the Tab
    // order. Focus inside it would be lost, so it goes back to the map.
    const hadFocus = popup.contains(document.activeElement);
    popup.inert = true;
    if(hadFocus && map) map.getCanvas().focus({ preventScroll: true });
    selected = null;
    if(wasOpen){ syncMapPad(); syncUrl(); }
  }
  function wirePopupShare(){
    paint($("#popupBody"));   // swatches drawn from data-bg / data-border (no inline style in the HTML)
    const b = popup.querySelector(".pop-share");
    if(b) b.addEventListener("click", shareView);
  }

  // ---------- Shareable link ----------
  // The view lives in the URL hash, so a link reopens the same map:
  //   #country=france&map=7.20/45.7600/4.8400&status=pipeline&fuel=wind
  //    &measure=capacity&layers=power-plants,oim-grid&feature=power-plants:ppm-fr-2265
  // Defaults are left out. Written with replaceState (no history entry per
  // pan); a pasted or edited hash is applied on hashchange.
  let urlReady = false;      // false until a shared link has been applied
  const LINK_SAFE = (v)=>encodeURIComponent(v).replace(/%2C/g, ",").replace(/%2F/g, "/").replace(/%3A/g, ":");

  function readLink(){
    const q = new URLSearchParams(location.hash.replace(/^#/, ""));
    const link = { country: q.get("country"), status: q.get("status"), fuel: q.get("fuel"),
                   measure: q.get("measure"), layers: null, view: null, feature: null,
                   overview: q.get("view") === "overview", metric: q.get("metric"), lens: q.get("lens") };
    const v = (q.get("map") || "").split("/").map(Number);
    if(v.length === 3 && v.every(Number.isFinite) && Math.abs(v[1]) <= 90 && Math.abs(v[2]) <= 180)
      link.view = { zoom: Math.min(Math.max(v[0], 1), 18), center: [v[2], v[1]] };
    if(q.has("layers")) link.layers = q.get("layers").split(",").filter(Boolean);
    const f = q.get("feature");
    if(f && f.includes(":")){ const i = f.indexOf(":"); link.feature = { layer: f.slice(0, i), id: f.slice(i + 1) }; }
    const sv = (q.get("site") || "").split(",").map(Number);
    if(sv.length === 2 && sv.every(Number.isFinite) && Math.abs(sv[0]) <= 90 && Math.abs(sv[1]) <= 180)
      link.site = { lat: sv[0], lng: sv[1] };
    return link;
  }

  // Filters and layer choices from a link, for the country now loaded.
  // Unknown values fall back to the defaults.
  function applyLinkState(link){
    statusView = STATUS_VIEWS[link.status] ? link.status : "all";
    mixMeasure = link.measure === "capacity" ? "capacity" : "generation";
    lens = link.lens && lensDef(link.lens) ? link.lens : "energy";
    applyLens();
    fuelFilter = link.fuel && mixFuel(link.fuel) ? link.fuel : null;
    if(link.layers) COUNTRIES[currentCountry].layers.forEach(L=>{ visibility[L.id] = link.layers.includes(L.id); });
  }

  function writeLink(){
    const c = COUNTRIES[currentCountry];
    const mapPart = ()=>{ const ctr = map.getCenter(); return ["map", `${map.getZoom().toFixed(2)}/${ctr.lat.toFixed(4)}/${ctr.lng.toFixed(4)}`]; };
    // #view=overview&map=…&metric=co2
    if(overview){
      const parts = [["view", "overview"]];
      if(map) parts.push(mapPart());
      if(overviewMetric !== "renewables") parts.push(["metric", overviewMetric]);
      return "#" + parts.map(([k, v])=>`${k}=${LINK_SAFE(v)}`).join("&");
    }
    const parts = [["country", currentCountry]];
    if(map) parts.push(mapPart());
    if(lens !== "energy") parts.push(["lens", lens]);
    if(statusView !== "all") parts.push(["status", statusView]);
    if(fuelFilter) parts.push(["fuel", fuelFilter]);
    if(mixMeasure !== "generation") parts.push(["measure", mixMeasure]);
    if(c.layers.some(L=>(visibility[L.id] !== false) !== lensVisible(L)))
      parts.push(["layers", c.layers.filter(L=>visibility[L.id] !== false).map(L=>L.id).join(",")]);
    if(selected) parts.push(["feature", `${selected.layer}:${selected.id}`]);
    else if(site) parts.push(["site", `${site.lat.toFixed(4)},${site.lng.toFixed(4)}`]);
    return "#" + parts.map(([k, v])=>`${k}=${LINK_SAFE(v)}`).join("&");
  }
  function syncUrl(force){
    if(!urlReady && !force) return;
    const hash = writeLink();
    if(hash !== location.hash){
      try{ history.replaceState(null, "", hash); } catch(e){ /* sandboxed frame: the link stays as it was */ }
    }
    syncLangLink();
  }
  // The other language's page opens on the same view: fr/#country=… ↔ ../#country=…
  const langLink = $("#langLink");
  function syncLangLink(){ if(langLink) langLink.href = langLink.dataset.path + location.hash; }

  // Opens the popup of a linked feature; `fly` centres the map on it when the
  // link carried no view of its own.
  // `smooth` animates the move (search); a link jumps. Returns false when
  // the feature isn't in the loaded data.
  function linkedFeature(ref){
    const L = layerConfig(ref.layer);
    const fc = layerData[ref.layer];
    const f = L && L.file && fc && fc.features.find(x=>String(x.properties.id) === ref.id);
    return f ? { L, f } : null;
  }
  function openLinkedFeature(ref, fly, smooth){
    const hit = linkedFeature(ref);
    if(!hit) return false;
    const { L, f } = hit;
    if(f.geometry.type !== "Point"){
      openLinePopup(L.id, f);
      if(fly){
        const pts = geomPoints(f.geometry);
        const lng = pts.map(p=>p[0]), lat = pts.map(p=>p[1]);
        map.fitBounds([[Math.min(...lng), Math.min(...lat)], [Math.max(...lng), Math.max(...lat)]], { padding: 60, duration: smooth ? 1200 : 0 });
      }
    } else {
      openPointPopup(L.id, f);
      const view = { center: f.geometry.coordinates, zoom: Math.max(map.getZoom(), 8) };
      if(fly) smooth ? map.flyTo({ ...view, speed: 1.2, curve: 1.4 }) : map.jumpTo(view);
    }
    return true;
  }

  // Makes a feature visible before going to it: its layer on, and a fuel or
  // status filter that hides it lifted. Returns whether anything changed.
  function revealFeature(ref){
    const hit = linkedFeature(ref);
    if(!hit) return false;
    const { L, f } = hit;
    let changed = false;
    if(visibility[L.id] === false){ visibility[L.id] = true; changed = true; }
    if(fuelFilter && L.kind === "power" && !plantFuels(fuelFilter).includes(f.properties.fuel_type)){ fuelFilter = null; changed = true; }
    const statuses = STATUS_VIEWS[statusView].statuses;
    if(statuses && !statuses.includes(f.properties.status)){ statusView = "all"; changed = true; }
    return changed;
  }

  // Share: the system sheet on phones, the clipboard elsewhere.
  const toast = $("#toast");
  let toastTimer = 0;
  function showToast(text){
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(()=>{ toast.hidden = true; }, 2600);
  }
  async function shareView(){
    syncUrl(true);
    const url = location.href;
    if(navigator.share && matchMedia("(hover: none)").matches){
      try{ await navigator.share({ title: document.title, url }); return; }
      catch(e){ if(e && e.name === "AbortError") return; }
    }
    try{ await navigator.clipboard.writeText(url); showToast(T.linkCopied); }
    catch(e){ showToast(T.copyFromBar); }
  }
  $("#shareBtn").addEventListener("click", shareView);

  // A link pasted into this tab, or an edited hash.
  window.addEventListener("hashchange", ()=>{
    syncLangLink();
    if(location.hash === writeLink()) return;
    const link = readLink();
    if(link.overview){
      if(!overview){ enterOverview(link); return; }
      overviewMetric = OVERVIEW_METRICS[link.metric] ? link.metric : "renewables";
      renderOverview();
      if(map && mapReady){ buildMapLayers(currentCountry); if(link.view) map.jumpTo(link.view); }
      return;
    }
    if(overview){ switchCountry(ENABLED.includes(link.country) ? link.country : currentCountry, link); return; }
    if(ENABLED.includes(link.country) && link.country !== currentCountry){ switchCountry(link.country, link); return; }
    closePopup();
    applyLinkState(link);
    renderPanel(currentCountry);
    if(map && mapReady && dataReady){
      hoveredLayer = null;
      buildMapLayers(currentCountry);
      if(link.view) map.jumpTo(link.view);
      if(link.feature) openLinkedFeature(link.feature, !link.view);
      else if(link.site) runSiteDiagnostic(link.site.lng, link.site.lat);
    }
  });
  $("#popupClose").addEventListener("click", closePopup);
  document.addEventListener("keydown", (e)=>{
    // "/" jumps to the search box, unless the user is typing somewhere.
    if(e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey &&
       !/^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName || "")){
      e.preventDefault();
      searchInput.focus();
      return;
    }
    if(e.key !== "Escape") return;
    if(!methModal.classList.contains("hidden")) setMethodology(false);
    else if(siteMode) setSiteMode(false);
    else closePopup();
  });

  // ---------- Site check ----------
  // Click anywhere in "Site check" mode → a screening read-out for a
  // data-centre site: distance to the HV grid, generation and large loads
  // within 50 km, connectivity, solar resource, and a 1–5 score. Built from
  // the map's own data plus PVGIS: a first filter, not a grid-connection
  // study. Weights and thresholds live here and in ASSUMPTIONS.md §11.
  // The open diagnostic is in the link: #country=…&site=<lat>,<lng>.
  const SITE_RADIUS_KM = 50;
  const SITE_ZOOM      = 8.5;   // OIM tiles carry HV lines and substations here
  const PVGIS_URL      = LIVE_API + "/pvcalc";
  const SITE_RENEW     = ["solar", "wind", "hydro", "geothermal", "biomass"];
  const SITE_CRITERIA = [
    // steps: the value at or past which the score is 5, 4, 3, 2 (else 1)
    { key:"grid",         weight:0.35, steps:[5, 15, 30, 60],          dir:"below" },
    { key:"generation",   weight:0.20, steps:[1000, 500, 200, 50],      dir:"above" },
    { key:"connectivity", weight:0.25, steps:null,                      dir:null },
    { key:"solar",        weight:0.20, steps:[1900, 1700, 1500, 1300], dir:"above" }
  ];
  const CABLE_STEPS = [25, 75, 150, 300], DC_STEPS = [10, 30, 75, 150];
  const SITE_COLOR = () => isDark() ? "#22D3EE" : "#0E7490";
  const ST = FR ? {
    badge: "Diagnostic de site", title: "Pré-étude de site", hint: "Cliquez sur la carte pour évaluer un site",
    crit: { grid:"Accès réseau", generation:"Production proche", connectivity:"Connectivité", solar:"Gisement solaire" },
    unit: { grid:"km jusqu'à une ligne ≥225 kV", generation:"MW en service à moins de 50 km",
            connectivity:"atterrissement de câble ≤25/75/150/300 km · DC ≤10/30/75/150 km", solar:"kWh/kWp/an (PVGIS)" },
    verdict: ["Non noté", "Faible", "Contraint", "Correct", "Favorable"],
    analysing: "analyse…", analysingAll: "Analyse en cours…",
    scored: (p)=>`Indicateur de pré-étude · ${p} des poids notés`,
    outside: (c)=>`Hors du contour ${c} : les données de la carte s'arrêtent à la frontière, ce résultat est incomplet.`,
    toLine: "jusqu'à ≥225 kV", noneWithin: (d)=>`aucune à moins de ${d}`, noGrid: "pas de donnée réseau",
    refLine: (a, b, s)=>`≥225 kV : <b>${a}</b> · 400 kV : <b>${b}</b> <span class="micro">(${s})</span>`,
    oimOff: "Activez la couche Réseau de transport pour ajouter les lignes et postes OSM en direct.",
    oimDown: (ref)=>"Les tuiles du réseau OSM ne se sont pas chargées" + (ref ? " ; note fondée sur le réseau de référence seul." : " et ce pays n'a pas de réseau de référence : l'accès réseau n'est pas noté."),
    oimLine: (v)=>`Ligne OSM ≥200 kV : <b>${v}</b>`,
    oimSub: (hv, n, kv, d)=>`Poste${hv ? " ≥200 kV" : ""} le plus proche : <b>${n}</b>${kv ? ` (${kv} kV)` : ""} · <b>${d}</b>`,
    oimNoSub: (d)=>`Aucun poste HT à moins de ${d} <span class="micro">(tuiles chargées)</span>`,
    planned: (n, d)=>`Ligne planifiée : ${n} · <b>${d}</b>`,
    noPlants: "pas de données de centrales", noPlantNear: "Aucune centrale suivie en service à moins de 50 km",
    renew: (p)=>`${p} renouvelable · `, pipeline: (mw)=>`+ ${mw} MW en construction ou planifiés`,
    cable: (n, d)=>`Atterrissement de câble : <b>${n}</b> · <b>${d}</b>`, noCable: "Aucun atterrissement de câble dans les données",
    dc: (n, d)=>`Data center en service le plus proche : <b>${n}</b> · <b>${d}</b>`, noDc: "Aucun data center en service dans les données",
    connShort: (c, d)=>[c && "câble " + c, d && "DC " + d].filter(Boolean).join(" · ") || "isolé", noDigital: "pas de données numériques",
    solarSetup: (t)=>`Fixe, plein sud, inclinaison ${t}°, pertes 14 %`, irr: (v)=>` · irradiation dans le plan ${v} kWh/m²/an`,
    unavailable: "indisponible", pvgisDown: (e)=>`PVGIS n'a pas répondu (${e}) ; noté sans.`,
    context: "Contexte", loads: (mw, l)=>`<b>Gros consommateurs à moins de 50 km :</b> ~${mw} MW — ${l}`,
    dcs: (n, mw)=>`<b>Data centers à moins de 50 km :</b> ${n}${mw ? ` · ${mw} MW, projets annoncés inclus` : ""}`,
    how: "Comment la note est calculée",
    howIntro: "Chaque critère est noté de 1 à 5 selon des seuils fixes ; la note est leur moyenne pondérée sur les critères notés. L'accès réseau est obligatoire.",
    howSteps: (dir, s)=>`5 / 4 / 3 / 2 à ${dir === "below" ? "≤" : "≥"} ${s} `,
    howLimits: "Distances à vol d'oiseau. Les tracés de lignes sont indicatifs ; lignes et postes OSM proviennent des tuiles chargées autour du site. La capacité disponible des postes n'est pas publique et <b>n'est pas</b> évaluée : à confirmer avec le gestionnaire du réseau.",
    copySummary: "Copier le résumé", copied: "Résumé copié", summaryHead: (c, k)=>`Pré-étude de site Wattu — ${c} (${k})`,
    summaryScore: (v, w)=>`Note : ${v}/5 (${w}) — indicateur de pré-étude, pas une étude de raccordement`
  } : {
    badge: "Site diagnostic", title: "Site screening", hint: "Click the map to screen a site",
    crit: { grid:"Grid access", generation:"Generation nearby", connectivity:"Connectivity", solar:"Solar resource" },
    unit: { grid:"km to ≥225 kV line", generation:"MW operating within 50 km",
            connectivity:"cable landing ≤25/75/150/300 km · DC ≤10/30/75/150 km", solar:"kWh/kWp/yr (PVGIS)" },
    verdict: ["Not scored", "Weak", "Constrained", "Workable", "Strong"],
    analysing: "analysing…", analysingAll: "Analysing…",
    scored: (p)=>`Screening indicator · ${p} of weights scored`,
    outside: (c)=>`Outside ${c}'s outline: the map's data stops at the border, so this read-out is incomplete.`,
    toLine: "to ≥225 kV", noneWithin: (d)=>`none within ${d}`, noGrid: "no grid data",
    refLine: (a, b, s)=>`≥225 kV: <b>${a}</b> · 400 kV: <b>${b}</b> <span class="micro">(${s})</span>`,
    oimOff: "Turn on the Transmission grid layer to add live OSM lines and substations.",
    oimDown: (ref)=>"Live OSM grid tiles did not load" + (ref ? "; scored on the reference grid only." : " and this country has no reference grid file, so grid access can't be scored."),
    oimLine: (v)=>`OSM ≥200 kV line: <b>${v}</b>`,
    oimSub: (hv, n, kv, d)=>`Nearest${hv ? " ≥200 kV" : ""} substation: <b>${n}</b>${kv ? ` (${kv} kV)` : ""} · <b>${d}</b>`,
    oimNoSub: (d)=>`No HV substation within ${d} <span class="micro">(loaded tiles)</span>`,
    planned: (n, d)=>`Planned line: ${n} · <b>${d}</b>`,
    noPlants: "no plant data", noPlantNear: "No tracked operating plant within 50 km",
    renew: (p)=>`${p} renewable · `, pipeline: (mw)=>`+ ${mw} MW under construction / planned`,
    cable: (n, d)=>`Cable landing: <b>${n}</b> · <b>${d}</b>`, noCable: "No cable landing in the data",
    dc: (n, d)=>`Nearest operating DC: <b>${n}</b> · <b>${d}</b>`, noDc: "No operating data centre in the data",
    connShort: (c, d)=>[c && "cable " + c, d && "DC " + d].filter(Boolean).join(" · ") || "remote", noDigital: "no digital data",
    solarSetup: (t)=>`Fixed, south-facing, ${t}° tilt, 14 % losses`, irr: (v)=>` · in-plane irradiation ${v} kWh/m²/yr`,
    unavailable: "unavailable", pvgisDown: (e)=>`PVGIS did not answer (${e}); scored without it.`,
    context: "Context", loads: (mw, l)=>`<b>Large loads within 50 km:</b> ~${mw} MW — ${l}`,
    dcs: (n, mw)=>`<b>Data centres within 50 km:</b> ${n}${mw ? ` · ${mw} MW incl. announced` : ""}`,
    how: "How the score works",
    howIntro: "Each criterion scores 1–5 against fixed thresholds; the score is their weighted mean over the criteria that could be scored. Grid access is required.",
    howSteps: (dir, s)=>`5 / 4 / 3 / 2 at ${dir === "below" ? "≤" : "≥"} ${s} `,
    howLimits: "Distances are straight-line. Line data is indicative, not survey-grade; OSM lines and substations come from the tiles loaded around the site. Spare capacity at a substation is not public and is <b>not</b> assessed — confirm with the TSO.",
    copySummary: "Copy summary", copied: "Summary copied", summaryHead: (c, k)=>`Wattu site screening — ${c} (${k})`,
    summaryScore: (v, w)=>`Score: ${v}/5 (${w}) — screening indicator, not a grid-connection study`
  };

  let siteMode  = false;
  let site      = null;   // { lng, lat, seq, stat, oim, solar, … } for the open diagnostic
  let siteSeq   = 0;
  let pendingSite = null; // a link's site, opened once the map and data are in
  const siteGridCache = {};  // country → Promise<FeatureCollection|null>
  const solarCache    = {};  // "lat,lng" (2 dp) → Promise<{ yield, irr }>

  function stepScore(v, steps, dir){
    if(v == null) return null;
    for(let i = 0; i < steps.length; i++){
      if(dir === "below" ? v <= steps[i] : v >= steps[i]) return 5 - i;
    }
    return 1;
  }
  function fmtKm(km){
    if(km == null) return "—";
    if(km < 1) return "<1 km";
    return nfmt(km, km < 10 ? 1 : 0, km < 10 ? 1 : 0) + " km";
  }
  function fmtScore(v){ return v == null ? "—" : nfmt(v, v % 1 ? 1 : 0, v % 1 ? 1 : 0); }
  function fmtCoord(lat, lng){
    return `${nfmt(Math.abs(lat), 4, 4)}°${lat>=0?"N":"S"}, ${nfmt(Math.abs(lng), 4, 4)}°${lng>=0?"E":(FR?"O":"W")}`;
  }
  // Voltage from any of: 225, "225", "225000", "400000;225000" → kV.
  function toKv(v){
    const n = parseFloat(String(v == null ? "" : v).split(/[;,]/)[0]);
    if(!Number.isFinite(n) || n <= 0) return null;
    return n > 2000 ? n / 1000 : n;
  }

  // Local flat projection around the site, in km. Good to well under 1 %
  // over the few hundred km this works at.
  function projector(lng0, lat0){
    const kx = 111.320 * Math.cos(lat0 * Math.PI / 180), ky = 110.574;
    return {
      to:   ([lng, lat]) => [(lng - lng0) * kx, (lat - lat0) * ky],
      from: ([x, y])     => [lng0 + x / kx, lat0 + y / ky]
    };
  }
  function lineParts(g){
    if(!g) return [];
    if(g.type === "LineString") return [g.coordinates];
    if(g.type === "MultiLineString") return g.coordinates;
    return [];
  }
  // Representative point: the point itself, or a polygon's vertex mean.
  function pointOf(g){
    if(!g) return null;
    if(g.type === "Point") return g.coordinates;
    const ring = g.type === "Polygon" ? g.coordinates[0]
               : g.type === "MultiPolygon" ? g.coordinates[0][0] : null;
    if(!ring || !ring.length) return null;
    const s = ring.reduce((a, c)=>[a[0] + c[0], a[1] + c[1]], [0, 0]);
    return [s[0] / ring.length, s[1] / ring.length];
  }
  // Nearest point on any line: { km, at:[lng,lat], f }.
  function nearestOnLines(features, s, keep){
    const P = projector(s.lng, s.lat);
    let best = null;
    features.forEach(f=>{
      if(keep && !keep(f)) return;
      lineParts(f.geometry).forEach(part=>{
        for(let i = 1; i < part.length; i++){
          const a = P.to(part[i-1]), b = P.to(part[i]);
          const dx = b[0] - a[0], dy = b[1] - a[1], len2 = dx*dx + dy*dy;
          const t = len2 ? Math.max(0, Math.min(1, -(a[0]*dx + a[1]*dy) / len2)) : 0;
          const q = [a[0] + t*dx, a[1] + t*dy], km = Math.hypot(q[0], q[1]);
          if(!best || km < best.km) best = { km, at: P.from(q), f };
        }
      });
    });
    return best;
  }
  // Every point feature with its distance, nearest first.
  function byDistance(features, s, keep){
    const P = projector(s.lng, s.lat);
    return features.filter(f=>!keep || keep(f)).map(f=>{
      const c = pointOf(f.geometry);
      if(!c) return null;
      const q = P.to(c);
      return { f, km: Math.hypot(q[0], q[1]), at: c };
    }).filter(Boolean).sort((a, b)=>a.km - b.km);
  }
  function inRing([x, y], ring){
    let inside = false;
    for(let i = 0, j = ring.length - 1; i < ring.length; j = i++){
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  // True when the country has no outline file: nothing to test against.
  function inCountry(lng, lat){
    if(!boundaryData) return true;
    return boundaryData.features.some(f=>{
      const g = f.geometry || {};
      const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
      return polys.some(p=>inRing([lng, lat], p[0]) && !p.slice(1).some(h=>inRing([lng, lat], h)));
    });
  }
  function circle(lng, lat, km, n){
    const P = projector(lng, lat), ring = [];
    for(let i = 0; i <= n; i++){
      const a = 2 * Math.PI * i / n;
      ring.push(P.from([km * Math.cos(a), km * Math.sin(a)]));
    }
    return ring;
  }

  // Optional per-country reference grid (countries.config.js → siteGrid):
  // a national line file read only by Site check, fetched on first use.
  function loadSiteGrid(countryKey){
    const c = COUNTRIES[countryKey];
    if(!c.siteGrid) return Promise.resolve(null);
    if(!siteGridCache[countryKey]){
      siteGridCache[countryKey] = fetch(dataUrl(c, c.siteGrid.file))
        .then(r=>r.ok ? r.json() : null)
        .catch(()=>null)
        .then(fc=>{ if(!fc) delete siteGridCache[countryKey]; return fc; });
    }
    return siteGridCache[countryKey];
  }

  // Specific yield of 1 kWp fixed, south-facing, tilt ≈ latitude, 14 % losses.
  function siteTilt(lat){ return Math.min(45, Math.round(Math.abs(lat))); }
  function fetchSolar(lat, lng){
    const key = lat.toFixed(2) + "," + lng.toFixed(2);
    if(!solarCache[key]){
      const q = new URLSearchParams({
        lat: lat.toFixed(4), lon: lng.toFixed(4), peakpower: "1", loss: "14",
        angle: String(siteTilt(lat)), aspect: lat >= 0 ? "0" : "180",
        mountingplace: "free", outputformat: "json"
      });
      solarCache[key] = fetch(PVGIS_URL + "?" + q)
        .then(r=>r.json().catch(()=>({})).then(j=>{
          if(!r.ok) throw new Error(j.error || ("HTTP " + r.status));
          const t = j.outputs && j.outputs.totals && j.outputs.totals.fixed;
          if(!t || num(t.E_y) == null) throw new Error("unexpected PVGIS response");
          return { yield: t.E_y, irr: num(t["H(i)_y"]) };
        }))
        .catch(e=>{ delete solarCache[key]; throw e; });
    }
    return solarCache[key];
  }

  // Everything computed from the curated layers and the reference grid.
  function analyseStatic(s, refGrid){
    const r = {};
    if(refGrid){
      const existing = refGrid.features.filter(f=>f.properties.status !== "planned");
      r.ref225 = nearestOnLines(existing, s, f=>(toKv(f.properties.voltage_kv) || 0) >= 220);
      r.ref400 = nearestOnLines(existing, s, f=>(toKv(f.properties.voltage_kv) || 0) >= 380);
    }
    const planned = (refGrid ? refGrid.features : []).concat(featuresOfKind(currentCountry, "grid"))
      .filter(f=>f.properties.status === "planned");
    r.planned = nearestOnLines(planned, s);

    const near = (kind)=>byDistance(featuresOfKind(currentCountry, kind), s)
      .filter(x=>x.km <= SITE_RADIUS_KM);
    const plants = near("power");
    const op = plants.filter(x=>x.f.properties.status === "operational");
    const sumMw = (xs, field)=>xs.reduce((t, x)=>t + (num(x.f.properties[field]) || 0), 0);
    r.gen = {
      mw: sumMw(op, "capacity_mw"),
      renewMw: sumMw(op.filter(x=>SITE_RENEW.includes(x.f.properties.fuel_type)), "capacity_mw"),
      pipelineMw: sumMw(plants.filter(x=>x.f.properties.status !== "operational" && x.f.properties.status !== "idle"), "capacity_mw"),
      top: op.slice().sort((a, b)=>(num(b.f.properties.capacity_mw) || 0) - (num(a.f.properties.capacity_mw) || 0)).slice(0, 3),
      hasLayer: featuresOfKind(currentCountry, "power").length > 0
    };
    const loads = near("industrial");
    r.loads = { mw: sumMw(loads, "estimated_demand_mw"), list: loads.slice(0, 3) };

    const digital = featuresOfKind(currentCountry, "digital");
    const isCable = (f)=>f.properties.category === "cable_landing";
    r.cable = byDistance(digital, s, isCable)[0] || null;
    r.hasCables = digital.some(isCable);
    const dcs = byDistance(digital, s, f=>!isCable(f));
    r.dc = dcs.find(x=>x.f.properties.status === "operational") || null;
    const dcNear = dcs.filter(x=>x.km <= SITE_RADIUS_KM);
    r.dcNear = { count: dcNear.length, mw: sumMw(dcNear, "capacity_estimate_mw") };
    r.hasDCs = dcs.length > 0;
    return r;
  }

  // Live OSM grid from the OpenInfraMap tiles currently loaded. Only covers
  // what the viewport has fetched, so the search radius is reported.
  function analyseOim(s){
    if(!map || !map.getSource(OIM_SRC)) return { off: true };
    const gridLayer = ((COUNTRIES[currentCountry] || {}).layers || []).find(L=>L.kind === "oim");
    if(gridLayer && visibility[gridLayer.id] === false) return { off: true };
    const lines = map.querySourceFeatures(OIM_SRC, { sourceLayer: "power_line" });
    const subs  = map.querySourceFeatures(OIM_SRC, { sourceLayer: "power_substation_point" })
      .concat(map.querySourceFeatures(OIM_SRC, { sourceLayer: "power_substation" }));
    // Nothing at all came back: the tiles failed, not an empty grid.
    if(!lines.length && !subs.length) return { unavailable: true };
    const b = map.getBounds(), P = projector(s.lng, s.lat);
    const reach = Math.min(
      Math.abs(P.to([b.getWest(), s.lat])[0]), Math.abs(P.to([b.getEast(), s.lat])[0]),
      Math.abs(P.to([s.lng, b.getSouth()])[1]), Math.abs(P.to([s.lng, b.getNorth()])[1]));
    const within = (x)=>x && x.km <= reach ? x : null;
    return {
      reach,
      hv: within(nearestOnLines(lines, s, f=>(toKv(f.properties.voltage) || 0) >= 200)),
      sub: within(byDistance(subs, s, f=>(toKv(f.properties.voltage) || 0) >= 60)[0] || null),
      sub225: within(byDistance(subs, s, f=>(toKv(f.properties.voltage) || 0) >= 200)[0] || null)
    };
  }

  function siteScores(s){
    const sc = {}, st = s.stat || {};
    const gridKm = [st.ref225, s.oim && s.oim.hv].filter(Boolean).map(x=>x.km);
    sc.grid = gridKm.length ? stepScore(Math.min(...gridKm), SITE_CRITERIA[0].steps, "below") : null;
    sc.generation = st.gen && st.gen.hasLayer ? stepScore(st.gen.mw, SITE_CRITERIA[1].steps, "above") : null;
    const conn = [
      st.hasCables ? stepScore(st.cable ? st.cable.km : null, CABLE_STEPS, "below") : null,
      st.hasDCs    ? (st.dc ? stepScore(st.dc.km, DC_STEPS, "below") : 1) : null
    ].filter(v=>v != null);
    sc.connectivity = conn.length ? conn.reduce((a, b)=>a + b, 0) / conn.length : null;
    sc.solar = s.solar && s.solar.ok ? stepScore(s.solar.yield, SITE_CRITERIA[3].steps, "above") : null;
    // Weighted mean over the criteria that could be scored; no grid, no verdict.
    let w = 0, t = 0;
    SITE_CRITERIA.forEach(c=>{ if(sc[c.key] != null){ w += c.weight; t += c.weight * sc[c.key]; } });
    sc.overall = sc.grid != null && w ? t / w : null;
    sc.coverage = w;
    return sc;
  }
  function verdict(v){
    return ST.verdict[v == null ? 0 : v >= 4 ? 4 : v >= 3 ? 3 : v >= 2 ? 2 : 1];
  }

  // ---- overlay: 50 km ring, site pin, dashed links to the nearest grid ----
  function drawSiteOverlay(){
    if(!map || !site || !map.isStyleLoaded()) return;
    const feats = [{ type:"Feature", properties:{ role:"ring" },
      geometry:{ type:"Polygon", coordinates:[circle(site.lng, site.lat, SITE_RADIUS_KM, 72)] } }];
    const link = (x, role)=>{
      if(!x) return;
      feats.push({ type:"Feature", properties:{ role },
        geometry:{ type:"LineString", coordinates:[[site.lng, site.lat], x.at] } });
      feats.push({ type:"Feature", properties:{ role: role + "-end" }, geometry:{ type:"Point", coordinates:x.at } });
    };
    const st = site.stat || {}, oim = site.oim || {};
    link([st.ref225, oim.hv].filter(Boolean).sort((a, b)=>a.km - b.km)[0], "grid");
    link(oim.sub225 || oim.sub, "sub");
    feats.push({ type:"Feature", properties:{ role:"site" }, geometry:{ type:"Point", coordinates:[site.lng, site.lat] } });
    const data = { type:"FeatureCollection", features: feats };
    if(map.getSource("src-site")){ map.getSource("src-site").setData(data); return; }
    map.addSource("src-site", { type:"geojson", data });
    const col = SITE_COLOR();
    const role = (r)=>["==", ["get","role"], r];
    map.addLayer({ id:"lyr-site-ring-fill", type:"fill", source:"src-site", filter: role("ring"),
      paint:{ "fill-color": col, "fill-opacity": 0.06 } });
    map.addLayer({ id:"lyr-site-ring", type:"line", source:"src-site", filter: role("ring"),
      paint:{ "line-color": col, "line-width": 1.2, "line-opacity": 0.8, "line-dasharray":[2, 2] } });
    map.addLayer({ id:"lyr-site-links", type:"line", source:"src-site",
      filter:["any", role("grid"), role("sub")],
      paint:{ "line-color": col, "line-width": 1.6, "line-dasharray":[1.5, 1.5] } });
    map.addLayer({ id:"lyr-site-ends", type:"circle", source:"src-site",
      filter:["any", role("grid-end"), role("sub-end")],
      paint:{ "circle-radius": 4, "circle-color": isDark() ? "#070D1A" : "#FFFFFF",
              "circle-stroke-color": col, "circle-stroke-width": 2 } });
    map.addLayer({ id:"lyr-site-pin", type:"circle", source:"src-site", filter: role("site"),
      paint:{ "circle-radius": 7, "circle-color": col,
              "circle-stroke-color": isDark() ? "#070D1A" : "#FFFFFF", "circle-stroke-width": 2.5 } });
  }
  function removeSiteOverlay(){
    if(!map || !map.getStyle()) return;
    ["lyr-site-pin","lyr-site-ends","lyr-site-links","lyr-site-ring","lyr-site-ring-fill"]
      .forEach(id=>{ if(map.getLayer(id)) map.removeLayer(id); });
    if(map.getSource("src-site")) map.removeSource("src-site");
  }
  // Called whenever another popup replaces the diagnostic, or it closes.
  function clearSite(){
    if(!site) return;
    site = null;
    removeSiteOverlay();
  }

  // ---- mode toggle ----
  const siteBtn = $("#siteBtn"), siteHint = $("#siteHint"), mapWrap = $(".map-wrap");
  function setSiteMode(on){
    siteMode = on && !overview;
    if(siteBtn) siteBtn.setAttribute("aria-pressed", String(siteMode));
    if(siteHint) siteHint.hidden = !siteMode;
    if(mapWrap) mapWrap.classList.toggle("site-mode", siteMode);
    if(siteMode) hideTooltip();
  }
  if(siteBtn) siteBtn.addEventListener("click", ()=>setSiteMode(!siteMode));

  // ---- run ----
  function runSiteDiagnostic(lng, lat){
    if(!map || overview) return;
    const seq = ++siteSeq;
    selected = null;
    removeSiteOverlay();
    site = { lng, lat, seq, inside: inCountry(lng, lat), stat: null, oim: null, solar: { pending: true } };
    hideTooltip();
    drawSiteOverlay();
    renderSite();
    syncUrl();
    const live = ()=>site && site.seq === seq;

    loadSiteGrid(currentCountry).then(ref=>{
      if(!live()) return;
      site.refAvailable = !!ref;
      site.stat = analyseStatic(site, ref);
      drawSiteOverlay(); renderSite();
    });

    fetchSolar(lat, lng)
      .then(v=>{ if(live()){ site.solar = Object.assign({ ok: true }, v); renderSite(); } })
      .catch(e=>{ if(live()){ site.solar = { ok: false, error: String(e && e.message || e) }; renderSite(); } });

    // Bring the tiles around the site in, then read the live OSM grid. On a
    // phone the map is already padded above the popup (syncMapPad); on a
    // desktop the popup covers the right 384 px, so the site goes left of it.
    let done = false;
    const readOim = ()=>{
      if(done || !live()) return;
      done = true;
      site.oim = analyseOim(site);
      drawSiteOverlay(); renderSite();
    };
    map.easeTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), SITE_ZOOM),
                 offset: sheetOn() ? [0, 0] : [-192, 0], duration: 700 });
    map.once("idle", readOim);
    setTimeout(readOim, 6000);  // slow tiles: score with what has arrived
  }

  // ---- render ----
  function siteRows(s){
    const st = s.stat, oim = s.oim, pend = `<span class="site-pending">${ST.analysing}</span>`;
    const name = (x)=>escapeHtml(x && x.f && x.f.properties && x.f.properties.name || "—");
    const mw = (v)=>nfmt(Math.round(v));
    const rows = {};

    if(!st && !oim) rows.grid = { value: pend, detail: "" };
    else {
      const best = [st && st.ref225, oim && oim.hv].filter(Boolean).sort((a, b)=>a.km - b.km)[0];
      const d = [];
      if(st && s.refAvailable)
        d.push(ST.refLine(fmtKm(st.ref225 && st.ref225.km), fmtKm(st.ref400 && st.ref400.km),
                          escapeHtml(srcText(COUNTRIES[currentCountry].siteGrid))));
      if(!oim) d.push(pend);
      else if(oim.off) d.push(`<span class="micro">${ST.oimOff}</span>`);
      else if(oim.unavailable) d.push(`<span class="micro">${ST.oimDown(s.refAvailable)}</span>`);
      else {
        d.push(ST.oimLine(oim.hv ? fmtKm(oim.hv.km) : ST.noneWithin(fmtKm(oim.reach))));
        const sub = oim.sub225 || oim.sub, kv = sub && toKv(sub.f.properties.voltage);
        d.push(sub ? ST.oimSub(!!oim.sub225, name(sub), kv ? Math.round(kv) : null, fmtKm(sub.km))
                   : ST.oimNoSub(fmtKm(oim.reach)));
      }
      if(st && st.planned) d.push(ST.planned(name(st.planned), fmtKm(st.planned.km)));
      rows.grid = { value: best ? fmtKm(best.km) + " " + ST.toLine
                         : oim && oim.reach ? ST.noneWithin(fmtKm(oim.reach)) : ST.noGrid,
                    detail: d.join("<br>") };
    }

    if(!st) rows.generation = { value: pend, detail: "" };
    else if(!st.gen.hasLayer) rows.generation = { value: ST.noPlants, detail: "" };
    else {
      const g = st.gen;
      rows.generation = {
        value: `${mw(g.mw)} MW`,
        detail: (g.mw ? ST.renew(nfmt(Math.round(100 * g.renewMw / g.mw)) + PCT) : "") +
          (g.top.length ? g.top.map(x=>`${name(x)} (${fmtCap(x.f.properties.capacity_mw)}, ${escapeHtml(word(FUEL_WORD, x.f.properties.fuel_type))})`).join(", ")
                        : ST.noPlantNear) +
          (g.pipelineMw ? "<br>" + ST.pipeline(mw(g.pipelineMw)) : "")
      };
    }

    if(!st) rows.connectivity = { value: pend, detail: "" };
    else {
      const d = [];
      if(st.hasCables) d.push(st.cable ? ST.cable(name(st.cable), fmtKm(st.cable.km)) : ST.noCable);
      if(st.hasDCs) d.push(st.dc ? ST.dc(name(st.dc), fmtKm(st.dc.km)) : ST.noDc);
      rows.connectivity = { value: d.length ? ST.connShort(st.cable && fmtKm(st.cable.km), st.dc && fmtKm(st.dc.km)) : ST.noDigital,
                            detail: d.join("<br>") };
    }

    const so = s.solar || {};
    rows.solar = so.pending ? { value: pend, detail: "" }
      : so.ok ? { value: `${nfmt(Math.round(so.yield))} kWh/kWp`,
                  detail: ST.solarSetup(siteTilt(s.lat)) + (so.irr ? ST.irr(nfmt(Math.round(so.irr))) : "") + " · PVGIS (EU JRC)" }
      : { value: ST.unavailable, detail: `<span class="micro">${ST.pvgisDown(escapeHtml(so.error || "error"))}</span>` };
    return rows;
  }

  function renderSite(){
    if(!site) return;
    const s = site, sc = siteScores(s), rows = siteRows(s), st = s.stat;
    const allIn = st && s.oim && !s.solar.pending;
    const bar = (v)=>`<span class="site-bar"><span class="site-bar-fill" data-w="${v == null ? 0 : Math.round(v / 5 * 100)}"></span></span>`;
    const pct = (w)=>nfmt(Math.round(w * 100)) + PCT;

    const crit = SITE_CRITERIA.map(c=>`
      <div class="site-crit">
        <div class="site-crit-head">
          <span class="site-crit-name">${ST.crit[c.key]} <span class="micro">${pct(c.weight)}</span></span>
          <span class="site-crit-score">${sc[c.key] == null ? "—" : fmtScore(sc[c.key]) + "<small>/5</small>"}</span>
        </div>
        ${bar(sc[c.key])}
        <div class="site-crit-value">${rows[c.key].value}</div>
        ${rows[c.key].detail ? `<div class="site-crit-detail">${rows[c.key].detail}</div>` : ""}
      </div>`).join("");

    const ctx = [];
    if(st){
      if(st.loads.list.length) ctx.push(`<li>${ST.loads(nfmt(Math.round(st.loads.mw)), st.loads.list.map(x=>escapeHtml(x.f.properties.name)).join(", "))}</li>`);
      if(st.dcNear.count) ctx.push(`<li>${ST.dcs(st.dcNear.count, st.dcNear.mw ? nfmt(Math.round(st.dcNear.mw)) : "")}</li>`);
    }

    $("#popupBadge").innerHTML = `<span class="badge site"><span class="dot" data-bg="${escapeHtml(SITE_COLOR())}"></span>${ST.badge}</span>`;
    paint($("#popupBadge"));
    $("#popupBody").innerHTML = `
      <h1 class="pop-title">${ST.title}</h1>
      <div class="pop-sub">${fmtCoord(s.lat, s.lng)}</div>
      ${s.inside ? "" : `<div class="site-warn">${ST.outside(escapeHtml(countryLabel(COUNTRIES[currentCountry])))}</div>`}
      <div class="site-score">
        <div class="site-score-v">${sc.overall == null ? "—" : nfmt(sc.overall, 1, 1)}<small>/5</small></div>
        <div>
          <div class="site-score-label">${verdict(sc.overall)}${allIn || sc.overall == null ? "" : "…"}</div>
          <div class="micro">${allIn ? ST.scored(pct(sc.coverage)) : ST.analysingAll}</div>
        </div>
      </div>
      ${crit}
      ${ctx.length ? `<h3 class="site-h">${ST.context}</h3><ul class="site-ctx">${ctx.join("")}</ul>` : ""}
      <details>
        <summary>${ST.how}</summary>
        <div class="site-method">
          <p>${ST.howIntro}</p>
          <ul>${SITE_CRITERIA.map(c=>`<li><b>${ST.crit[c.key]}</b> (${pct(c.weight)})${COLON} ${c.steps ? ST.howSteps(c.dir, c.steps.map(v=>nfmt(v)).join(" / ")) : ""}${ST.unit[c.key]}</li>`).join("")}</ul>
          <p>${ST.howLimits}</p>
        </div>
      </details>
      <div class="pop-actions">
        <button type="button" class="site-copy">${ST.copySummary}</button>
        <button type="button" class="pop-share">${T.copyLink}</button>
      </div>`;
    $("#popupBody").querySelectorAll("[data-w]").forEach(el=>{ el.style.width = el.dataset.w + "%"; });
    popup.querySelector(".site-copy").addEventListener("click", async ()=>{
      try{ await navigator.clipboard.writeText(siteSummary(s, sc, rows)); showToast(ST.copied); }
      catch(e){ showToast(T.copyFromBar); }
    });
    wirePopupShare();
    const wasOpen = popup.classList.contains("open");
    popup.classList.add("open");
    popup.setAttribute("aria-hidden","false");
    popup.inert = false;
    if(!wasOpen) sheetForPopup();
  }

  function siteSummary(s, sc, rows){
    const strip = (h)=>{ const d = document.createElement("div"); d.innerHTML = h.replace(/<br>/g, "\n   "); return d.textContent; };
    syncUrl(true);
    return [
      ST.summaryHead(fmtCoord(s.lat, s.lng), countryLabel(COUNTRIES[currentCountry])),
      ST.summaryScore(sc.overall == null ? "—" : nfmt(sc.overall, 1, 1), verdict(sc.overall)),
      ...SITE_CRITERIA.map(c=>`- ${ST.crit[c.key]} [${fmtScore(sc[c.key])}/5]${COLON} ${strip(rows[c.key].value)}${rows[c.key].detail ? "\n   " + strip(rows[c.key].detail) : ""}`),
      location.href
    ].join("\n");
  }

  // ---------- Country switch ----------
  // ---------- Search ----------
  // Names (and operator, sector, region, fuel) of every mapped asset in every
  // country, plus country names. The other countries' files load on the
  // first keystroke, not on page load. OSM plants are live tiles: not indexed.
  const searchInput = $("#searchInput"), searchResults = $("#searchResults");
  const norm = (v)=>String(v == null ? "" : v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const SEARCH_MAX = 8;
  // Only statuses worth flagging in a result line: operating is the default.
  const STATUS_WORD = FR
    ? { construction:"en construction", announced:"annoncé", planned:"planifié", idle:"à l'arrêt" }
    : { construction:"under construction", announced:"announced", planned:"planned", idle:"idle" };

  function searchEntries(countryKey, data){
    const c = COUNTRIES[countryKey];
    return c.layers.filter(L=>L.file && data[L.id]).flatMap(L=>data[L.id].features.map(f=>{
      const p = f.properties || {};
      if(p.id == null || !p.name) return null;
      const mw = num(p.capacity_mw) ?? num(p.capacity_estimate_mw) ?? num(p.estimated_demand_mw);
      const what = L.kind === "power" ? [T.powerPlant, word(FUEL_WORD, p.fuel_type)]
        : L.kind === "industrial" ? [word(SECTOR_WORD, p.sector) || T.industry]
        : L.kind === "digital" ? [p.category === "cable_landing" ? T.cableShort : T.dataCentre, p.operator]
        : L.kind === "water" ? [waterMetric(p, true)]
        : L.kind === "basin" ? [T.basinWord]
        : [num(p.voltage_kv) != null ? `${T.line} · ${p.voltage_kv} kV` : T.line];
      // Industry carries an estimated demand, not a capacity.
      const size = mw == null || L.kind === "grid" || L.kind === "water" ? "" : L.kind === "industrial" ? T.demand(fmtMW(mw)) : fmtMW(mw);
      const meta = [...what, size, STATUS_WORD[p.status], countryLabel(c)].filter(Boolean).join(" · ");
      // What the swatch needs, not its colour: the index outlives a theme switch.
      const mark = { kind: L.kind, category: p.category, fuel: p.fuel_type };
      const shown = L.kind === "water" || L.kind === "basin" ? featName(p) : p.name;
      return { country: countryKey, layer: L.id, id: String(p.id), name: String(shown), meta, mark, mw: mw || 0,
               nameN: norm(shown), hay: norm([p.name, p.name_fr, T.waterCat && T.waterCat[p.category], p.river, p.operator, p.sector, word(SECTOR_WORD, p.sector), p.region,
                                               p.fuel_type, word(FUEL_WORD, p.fuel_type)].filter(Boolean).join(" ")) };
    })).filter(Boolean);
  }
  async function loadSearchEntries(key){
    const c = COUNTRIES[key], data = {};
    await Promise.all(c.layers.filter(L=>L.file).map(async L=>{
      try{ const r = await fetch(dataUrl(c, L.file)); if(r.ok) data[L.id] = await r.json(); }
      catch(e){ /* that layer isn't searchable this time */ }
    }));
    return searchEntries(key, data);
  }
  let allEntries = null, allEntriesLoading = null;
  function ensureSearchIndex(){
    if(!allEntriesLoading){
      allEntriesLoading = Promise.all(ENABLED.map(loadSearchEntries)).then(lists=>{
        allEntries = lists.flat();
        if(searchInput.value.trim()) runSearch();
      });
    }
  }

  // Every word must match; name starts first, the current country next,
  // then the larger asset.
  function rankEntries(entries, q){
    const words = q.split(/\s+/).filter(Boolean);
    return entries.map(e=>{
      if(!words.every(w=>e.hay.includes(w))) return null;
      const score = (e.nameN.startsWith(q) ? 100 : e.nameN.includes(" " + q) ? 60 : e.nameN.includes(q) ? 40 : 10)
        + (e.country === currentCountry ? 30 : 0) + Math.min(20, 5 * Math.log10(1 + e.mw));
      return { e, score };
    }).filter(Boolean).sort((a, b)=>b.score - a.score).slice(0, SEARCH_MAX).map(x=>x.e);
  }

  let searchOptions = [], activeOption = -1;
  function runSearch(){
    const q = norm(searchInput.value.trim());
    if(q.length < 2){ closeResults(); return; }
    ensureSearchIndex();
    // Both names match ("spain" on the French page too); the page's is shown.
    const countries = ENABLED.filter(k=>norm(COUNTRIES[k].label + " " + (COUNTRIES[k].labelFr || "")).includes(q))
      .map(k=>({ country: k, isCountry: true, name: countryLabel(COUNTRIES[k]), meta: k === currentCountry ? T.currentCountry : T.goCountry }));
    const pool = allEntries || searchEntries(currentCountry, layerData);
    searchOptions = [...countries, ...rankEntries(pool, q)].slice(0, SEARCH_MAX);
    activeOption = searchOptions.length ? 0 : -1;
    renderResults(q, !allEntries);
  }

  // A result's swatch in the current theme's colours.
  function entryMark(m){
    return markerOf(m.kind, { category: m.category })
      || { shape:"disc", color: m.kind === "power" ? FUEL_COLOR[m.fuel] || "#888" : INTERCONNECTOR_COLOR() };
  }

  // Name with the match marked, as DOM nodes.
  function markedName(name, q){
    const span = el("span", "so-name");
    const n = norm(name), i = n.indexOf(q);
    // Positions only line up when folding accents kept the length.
    if(i < 0 || n.length !== name.length){ span.textContent = name; return span; }
    span.append(document.createTextNode(name.slice(0, i)), el("mark", null, name.slice(i, i + q.length)),
                document.createTextNode(name.slice(i + q.length)));
    return span;
  }

  function renderResults(q, partial){
    searchResults.replaceChildren();
    searchOptions.forEach((o, i)=>{
      const li = el("li", "search-opt" + (o.isCountry ? " is-country" : ""));
      li.id = "search-opt-" + i;
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", String(i === activeOption));
      const dot = el("span", "so-dot");
      const m = o.isCountry ? null : entryMark(o.mark);
      if(o.isCountry) dot.textContent = "→";
      else if(m.shape === "ring"){ dot.classList.add("shape-ring"); dot.style.borderColor = m.color; }
      else { dot.classList.add("shape-" + m.shape); dot.style.background = m.color; }
      const text = el("span", "so-text");
      text.append(markedName(o.name, q), el("span", "so-meta", o.meta));
      li.append(dot, text);
      li.addEventListener("mousedown", (e)=>e.preventDefault());   // keep focus in the box
      li.addEventListener("click", ()=>chooseResult(o));
      searchResults.appendChild(li);
    });
    if(!searchOptions.length || partial){
      searchResults.appendChild(el("li", "search-note", partial
        ? T.searching
        : T.noMatch));
    }
    searchResults.hidden = false;
    searchInput.setAttribute("aria-expanded", "true");
    searchInput.setAttribute("aria-activedescendant", activeOption >= 0 ? "search-opt-" + activeOption : "");
  }
  function closeResults(){
    searchResults.hidden = true;
    searchResults.replaceChildren();
    searchOptions = []; activeOption = -1;
    searchInput.setAttribute("aria-expanded", "false");
    searchInput.removeAttribute("aria-activedescendant");
  }
  function moveActive(step){
    if(!searchOptions.length) return;
    activeOption = (activeOption + step + searchOptions.length) % searchOptions.length;
    searchResults.querySelectorAll(".search-opt").forEach((li, i)=>li.setAttribute("aria-selected", String(i === activeOption)));
    searchInput.setAttribute("aria-activedescendant", "search-opt-" + activeOption);
    const li = $("#search-opt-" + activeOption);
    if(li) li.scrollIntoView({ block: "nearest" });
  }

  // Goes to a result: the country, or the asset with its popup, lifting any
  // filter that would hide it.
  async function chooseResult(o){
    closeResults();
    if(sheetOn()){ searchInput.blur(); setSheet("peek"); }   // phones: keyboard down, map up
    if(o.isCountry){
      searchInput.value = "";
      if(o.country !== currentCountry || overview) await switchCountry(o.country, null);
      return;
    }
    searchInput.value = o.name;
    const ref = { layer: o.layer, id: o.id };
    if(o.country !== currentCountry || overview){
      await switchCountry(o.country, { status: statusView, measure: mixMeasure, fuel: null, layers: null,
                                       view: null, feature: ref, reveal: true, smooth: true });
      focusPopup();
      return;
    }
    if(revealFeature(ref)){
      renderPanel(currentCountry);
      if(map && mapReady && dataReady){ hoveredLayer = null; buildMapLayers(currentCountry); }
    }
    if(map && mapReady) openLinkedFeature(ref, true, true);
    focusPopup();
  }
  // Opened from the search box, the card takes the focus: it sits far from
  // the box in the Tab order, and a screen reader would not know it opened.
  function focusPopup(){
    if(popup.classList.contains("open")) popup.focus({ preventScroll: true });
  }

  let searchTimer = 0;
  searchInput.addEventListener("input", ()=>{ clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, 80); });
  searchInput.addEventListener("focus", ()=>{ setSheet("full"); ensureSearchIndex(); if(searchInput.value.trim()) runSearch(); });
  searchInput.addEventListener("blur", ()=>setTimeout(closeResults, 120));
  searchInput.addEventListener("keydown", (e)=>{
    if(e.key === "ArrowDown"){ e.preventDefault(); if(searchResults.hidden) runSearch(); else moveActive(1); }
    else if(e.key === "ArrowUp"){ e.preventDefault(); moveActive(-1); }
    else if(e.key === "Enter"){ if(activeOption >= 0){ e.preventDefault(); chooseResult(searchOptions[activeOption]); } }
    else if(e.key === "Escape"){
      // Clear the box first; the page's own Escape (close popup) comes next time.
      if(!searchResults.hidden || searchInput.value){ e.stopPropagation(); searchInput.value = ""; closeResults(); }
    }
  });

  // ---------- Overview: every country at once ----------
  // "All countries" in the menu: each country's outline filled by one figure
  // of its national mix (renewables share of generation, or CO₂ intensity),
  // and the panel ranks the countries with their generation bars. A click on
  // a country, on the map or in the list, opens it.
  const OVERVIEW_KEY = "overview";          // its value in the country menu
  let overview = false;
  let overviewMetric = "renewables";
  const OVERVIEW_METRICS = {
    renewables: { get: (m)=>m.renewables_pct_generation, max: 100, desc: true, fmt: (v)=>fmtShare(v) },
    co2:        { get: (m)=>m.co2_intensity_g_per_kwh,   max: 800, desc: false, fmt: (v)=>nfmt(v) + " g/kWh" }
  };
  // Sequential blue (the dataviz reference ramp, steps 100 → 700). Zero
  // recedes into the map: palest on the light basemap, darkest on the dark
  // one, so "more" always stands out.
  const SEQ_BLUE = ["#cde2fb", "#86b6ef", "#3987e5", "#1c5cab", "#0d366b"];
  const seqRamp = ()=>isDark() ? SEQ_BLUE.slice().reverse() : SEQ_BLUE;
  const hexRgb = (h)=>[1, 3, 5].map(i=>parseInt(h.slice(i, i + 2), 16));
  // The fill's colour for a value, as the map interpolates it (linear RGB).
  function rampColor(v, max){
    const r = seqRamp(), t = Math.max(0, Math.min(1, v / max)) * (r.length - 1);
    const i = Math.min(r.length - 2, Math.floor(t)), f = t - i, a = hexRgb(r[i]), b = hexRgb(r[i + 1]);
    return `rgb(${a.map((x, k)=>Math.round(x + (b[k] - x) * f)).join(",")})`;
  }
  // Every country with data, framed together (Spain's Canaries to Ethiopia).
  const OVERVIEW_BOUNDS = ENABLED.map(k=>COUNTRIES[k].bounds).filter(Boolean).reduce((b, c)=>[
    [Math.min(b[0][0], c[0][0]), Math.min(b[0][1], c[0][1])], [Math.max(b[1][0], c[1][0]), Math.max(b[1][1], c[1][1])]
  ]);

  const ovOption = document.createElement("option");
  ovOption.value = OVERVIEW_KEY; ovOption.textContent = T.allCountries;
  const ovRule = document.createElement("option");
  ovRule.disabled = true; ovRule.textContent = "──────────";
  countrySelect.insertBefore(ovRule, countrySelect.firstChild);
  countrySelect.insertBefore(ovOption, ovRule);

  // [{ key, mix, boundary }] for every enabled country, loaded on first use.
  let overviewData = null, overviewLoading = null;
  function loadOverviewData(){
    if(!overviewLoading){
      overviewLoading = Promise.all(ENABLED.map(async key=>{
        const c = COUNTRIES[key];
        const get = async (file)=>{
          try{ const r = await fetch(dataUrl(c, file)); return r.ok ? await r.json() : null; }
          catch(e){ return null; }
        };
        const [mix, boundary] = await Promise.all([c.mix ? get(c.mix) : null, get("boundary.geojson")]);
        return { key, mix, boundary };
      })).then(list=>{ overviewData = list; return list; });
    }
    return overviewLoading;
  }
  const overviewIndex = (key)=>overviewData ? overviewData.findIndex(d=>d.key === key) : -1;
  const overviewValue = (d)=>d.mix ? num(OVERVIEW_METRICS[overviewMetric].get(d.mix)) : null;

  // One feature per country (its outline's polygons as one MultiPolygon, id
  // = its index, for the hover state) and one label point at its centre.
  function buildOverviewLayers(){
    if(!overviewData) return;
    overviewHover = null;
    const m = OVERVIEW_METRICS[overviewMetric];
    const shapes = [], labels = [];
    overviewData.forEach((d, i)=>{
      const c = COUNTRIES[d.key], v = overviewValue(d);
      const polys = ((d.boundary && d.boundary.features) || []).flatMap(f=>
        !f.geometry ? [] : f.geometry.type === "Polygon" ? [f.geometry.coordinates]
        : f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : []);
      if(polys.length) shapes.push({ type:"Feature", id: i, properties: { key: d.key, value: v == null ? 0 : v, has: v != null },
                                     geometry: { type:"MultiPolygon", coordinates: polys } });
      labels.push({ type:"Feature", properties: { text: v == null ? countryLabel(c) : `${countryLabel(c)}\n${m.fmt(v)}` },
                    geometry: { type:"Point", coordinates: c.center } });
    });
    addOrReplace("src-overview", { type:"geojson", data: { type:"FeatureCollection", features: shapes } });
    addOrReplace("src-overview-labels", { type:"geojson", data: { type:"FeatureCollection", features: labels } });
    const r = seqRamp(), hot = ["boolean", ["feature-state", "hover"], false];
    map.addLayer({ id:"lyr-overview-fill", type:"fill", source:"src-overview", paint:{
      "fill-color": ["case", ["get", "has"],
        ["interpolate", ["linear"], ["get", "value"], 0, r[0], m.max / 4, r[1], m.max / 2, r[2], m.max * 3 / 4, r[3], m.max, r[4]],
        isDark() ? "#2a3446" : "#d9dde3"],
      "fill-opacity": ["case", hot, 0.95, 0.8] } });
    map.addLayer({ id:"lyr-overview-line", type:"line", source:"src-overview", paint:{
      "line-color": ["case", hot, isDark() ? "#22D3EE" : "#0E7490", isDark() ? "rgba(255,255,255,0.45)" : "rgba(0,31,77,0.45)"],
      "line-width": ["case", hot, 2.5, 0.8] } });
    map.addLayer({ id:"lyr-overview-labels", type:"symbol", source:"src-overview-labels",
      layout:{ "text-field":["get", "text"], "text-font": FONT_BOLD, "text-size": 11.5, "text-line-height": 1.15 },
      paint:{ "text-color": isDark() ? "#EEF2F8" : "#0A1628",
              "text-halo-color": isDark() ? "rgba(0,0,0,0.85)" : "rgba(255,255,255,0.9)", "text-halo-width": 1.5 } });
    wireOverview();
  }

  // A country lit on the map and in the list together.
  let overviewHover = null;
  function setOverviewHover(id){
    if(overviewHover === id) return;
    const src = map && map.getSource("src-overview");
    if(src && overviewHover != null) map.setFeatureState({ source:"src-overview", id: overviewHover }, { hover: false });
    overviewHover = id;
    if(src && id != null) map.setFeatureState({ source:"src-overview", id }, { hover: true });
    document.querySelectorAll("#overviewList .ov-row").forEach(row=>
      row.classList.toggle("hot", id != null && overviewIndex(row.dataset.key) === id));
  }

  function showOverviewTooltip(key, point){
    const d = overviewData[overviewIndex(key)], m = d && d.mix;
    const top = m ? m.fuels.slice().sort((a, b)=>b.generation_pct - a.generation_pct).slice(0, 3)
      .map(f=>`${fuelLabel(f)} ${fmtShare(f.generation_pct)}`).join(" · ") : "";
    const lines = !m ? [T.noData] : [
      `${T.renewables}${COLON} ${fmtShare(m.renewables_pct_generation)} ${T.ofGen}`,
      m.co2_intensity_g_per_kwh != null ? `${T.co2}${COLON} ${nfmt(m.co2_intensity_g_per_kwh)} g/kWh` : ""
    ].filter(Boolean);
    tooltip.innerHTML = `
      <div class="tt-name">${escapeHtml(countryLabel(COUNTRIES[key]))}${m ? " · " + escapeHtml(m.year) : ""}</div>
      <div class="tt-metric">${lines.map(escapeHtml).join("<br>")}</div>
      ${top ? `<div class="tt-meta">${escapeHtml(top)}</div>` : ""}
      <div class="tt-meta">${escapeHtml(T.clickToOpen)}</div>`;
    positionTooltip(point);
  }

  // Layer-scoped handlers outlive the layers' removal: wired once.
  let overviewWired = false;
  function wireOverview(){
    if(overviewWired) return;
    overviewWired = true;
    map.on("mousemove", "lyr-overview-fill", (e)=>{
      const f = e.features[0];
      if(!overview || !f) return;
      map.getCanvas().style.cursor = "pointer";
      setOverviewHover(f.id);
      showOverviewTooltip(f.properties.key, e.point);
    });
    map.on("mouseleave", "lyr-overview-fill", ()=>{
      if(!overview) return;
      map.getCanvas().style.cursor = "";
      setOverviewHover(null);
      hideTooltip();
    });
    map.on("click", "lyr-overview-fill", (e)=>{
      const f = e.features[0];
      if(overview && f){ hideTooltip(); map.getCanvas().style.cursor = ""; switchCountry(f.properties.key, null); }
    });
  }

  // The panel: metric, colour key, countries ranked with their generation mix.
  function renderOverview(){
    const section = $("#overviewSection");
    section.hidden = !overview;
    layout.classList.toggle("is-overview", overview);
    if(!overview || !overviewData) return;
    const m = OVERVIEW_METRICS[overviewMetric];
    section.querySelectorAll(".seg-btn").forEach(b=>b.setAttribute("aria-pressed", String(b.dataset.metric === overviewMetric)));

    const legend = $("#overviewLegend");
    legend.replaceChildren();
    const bar = el("span", "ov-legend-bar");
    bar.style.background = `linear-gradient(to right, ${seqRamp().join(", ")})`;
    const scale = el("span", "ov-legend-scale");
    // fmtShare writes a zero share as "—"; the scale's ends are numbers.
    const end = (v)=>overviewMetric === "co2" ? m.fmt(v) : nfmt(v) + PCT;
    scale.append(el("span", null, end(0)), el("span", null, end(m.max)));
    legend.append(el("span", "ov-legend-title", overviewMetric === "co2" ? T.legendCo2 : T.legendRenew), bar, scale);

    const list = $("#overviewList");
    list.replaceChildren();
    overviewData.map(d=>({ d, v: overviewValue(d) }))
      .sort((a, b)=>(a.v == null) - (b.v == null) || (m.desc ? b.v - a.v : a.v - b.v))
      .forEach(({ d, v })=>{
        const name = countryLabel(COUNTRIES[d.key]);
        const btn = el("button", "ov-row");
        btn.type = "button";
        btn.dataset.key = d.key;
        btn.title = T.openCountry(name);
        const sw = el("span", "ov-swatch");
        sw.style.background = v == null ? (isDark() ? "#2a3446" : "#d9dde3") : rampColor(v, m.max);
        const head = el("span", "ov-head");
        head.append(sw, el("span", "ov-name", name), el("span", "ov-val", v == null ? "—" : m.fmt(v)));
        const mini = el("span", "ov-bar");
        mini.setAttribute("aria-hidden", "true");
        (d.mix ? d.mix.fuels : []).filter(f=>f.generation_pct > 0).forEach(f=>{
          const seg = el("span");
          seg.style.flexGrow = String(f.generation_pct);
          seg.style.background = FUEL_COLOR[f.fuel] || "#888";
          mini.appendChild(seg);
        });
        btn.append(head, mini);
        btn.addEventListener("click", ()=>{ setSheet("peek"); switchCountry(d.key, null); });
        btn.addEventListener("mouseenter", ()=>setOverviewHover(overviewIndex(d.key)));
        btn.addEventListener("mouseleave", ()=>setOverviewHover(null));
        const li = el("li");
        li.appendChild(btn);
        list.appendChild(li);
      });

    const years = overviewData.filter(d=>d.mix).map(d=>d.mix.year);
    const lo = Math.min(...years), hi = Math.max(...years);
    $("#overviewNote").textContent = T.overviewNote(lo === hi ? String(lo) : `${lo}–${hi}`);
  }

  // `link`: a shared link to the overview (its metric and view), if any.
  async function enterOverview(link){
    setSiteMode(false);
    overview = true;
    if(link && OVERVIEW_METRICS[link.metric]) overviewMetric = link.metric;
    countrySelect.value = OVERVIEW_KEY;
    closePopup();
    hideTooltip();
    hoveredLayer = null;
    layout.classList.add("is-overview");
    document.title = T.docTitleOverview;
    await loadOverviewData();
    if(!overview) return;                  // a country was picked meanwhile
    renderOverview();
    setSheet(sheetStop);                   // phones: the frame below needs the new peek
    if(map && mapReady){
      buildMapLayers(currentCountry);       // draws the overview while it is on
      if(link && link.view) map.jumpTo(link.view);
      else map.fitBounds(OVERVIEW_BOUNDS, { padding: 24, duration: link ? 0 : 900 });
    }
    syncUrl();
  }
  function leaveOverview(){
    if(!overview) return;
    setOverviewHover(null);
    overview = false;
    layout.classList.remove("is-overview");
    $("#overviewSection").hidden = true;
  }
  $("#overviewSection").querySelectorAll(".seg-btn").forEach(b=>b.addEventListener("click", ()=>{
    if(overviewMetric === b.dataset.metric) return;
    overviewMetric = b.dataset.metric;
    renderOverview();
    if(map && mapReady) buildMapLayers(currentCountry);
    syncUrl();
  }));

  // ---------- Sheet (phones) ----------
  // Below 900 px, landscape phones aside, the panel is a sheet over the
  // bottom of the map (style.css, same query). Three stops: "peek" shows the
  // search box and the mix bar (the overview's colour key), "half" and
  // "full" the rest. A tap on the grip goes up a stop, and from the top back
  // to peek; the grip drags, and in peek the whole sheet does.
  const SHEET_MQ = matchMedia("(max-width: 900px) and (min-height: 501px), (max-width: 900px) and (orientation: portrait)");
  const panelEl = $("#panel"), sheetHandle = $("#sheetHandle");
  const SHEET_STOPS = ["peek", "half", "full"];
  let sheetStop = "peek", sheetPad = 0;
  const sheetOn = ()=>SHEET_MQ.matches;
  function sheetHeights(){
    const H = layout.clientHeight;
    // Shown, not just un-`hidden`: the water lens hides the mix through CSS
    // (style.css .lens-water), and a hidden anchor measures 0, which made
    // the peek negative and left the sheet stuck over the whole map.
    const shown = (sel)=>{ const el = $(sel); return el && el.getClientRects().length ? el : null; };
    const anchor = overview ? $("#overviewLegend") : shown("#mixBar") || shown("#lensSection") || $(".search-section");
    // The anchor's bottom, measured from the top of the sheet's content.
    const below = anchor.getBoundingClientRect().bottom - panelEl.getBoundingClientRect().top + panelEl.scrollTop;
    const peek = Math.round(Math.max(64, Math.min(H * 0.45, below + 12)));
    return { peek, half: Math.max(peek, Math.round(H * 0.55)), full: H - 12 };
  }
  function setSheet(stop){
    if(!sheetOn()) return;
    sheetStop = stop;
    // Raised, the sheet is what the user wants to see: the popup would cover it.
    if(stop !== "peek" && popup.classList.contains("open")) closePopup();
    const h = sheetHeights();
    layout.style.setProperty("--sheet-h", h[stop] + "px");
    layout.style.setProperty("--sheet-peek", h.peek + "px");
    panelEl.classList.toggle("is-peek", stop === "peek");
    if(stop === "peek") panelEl.scrollTop = 0;
    sheetHandle.setAttribute("aria-expanded", String(stop !== "peek"));
    sheetHandle.setAttribute("aria-label", stop === "full" ? T.sheetLess : T.sheetMore);
    syncMapPad();
  }
  // The map's bottom padding: what the peek, or an open popup, covers on a
  // phone. Camera moves (flyTo, easeTo, fitBounds) centre in the part left
  // free. It changes without moving what is on screen, and not during a
  // camera move (jumpTo would cut it short) unless `now`: then at its end.
  let mapPadWaits = false;
  function syncMapPad(now){
    if(!map) return;
    if(map.isMoving() && !now){
      if(!mapPadWaits){ mapPadWaits = true; map.once("moveend", ()=>{ mapPadWaits = false; syncMapPad(); }); }
      return;
    }
    const bottom = !sheetOn() ? 0 : popup.classList.contains("open") ? popup.offsetHeight + 8 : sheetHeights().peek;
    if(Math.abs(bottom - sheetPad) <= 2) return;
    sheetPad = bottom;
    const padding = { top:0, right:0, left:0, bottom };
    // Until the first view is built, its centre (country or link) goes in
    // the free part instead.
    if(!urlReady){ map.setPadding(padding); return; }
    const box = map.getContainer();
    map.jumpTo({ center: map.unproject([box.clientWidth / 2, (box.clientHeight - bottom) / 2]), padding });
  }
  // A popup lowers the sheet, and the map pads up to the popup's top: the
  // camera move that follows (tap, search, link) centres the feature there.
  function sheetForPopup(){
    if(!sheetOn()) return;
    setSheet("peek");
    syncMapPad(true);
  }
  // Called when the window crosses the query, and once the map exists.
  function sheetMode(){
    if(sheetOn()){ setSheet(sheetStop); return; }
    layout.style.removeProperty("--sheet-h");
    layout.style.removeProperty("--sheet-peek");
    panelEl.classList.remove("is-peek");
    syncMapPad();
  }
  SHEET_MQ.addEventListener("change", sheetMode);
  window.addEventListener("resize", ()=>{ if(sheetOn()) setSheet(sheetStop); });
  // The peek follows what it shows: mix rendered, overview on or off, language.
  const sheetObserver = new ResizeObserver(()=>{ if(sheetOn()) setSheet(sheetStop); });
  [".search-section", "#lensSection", "#mixSection", "#overviewSection"].forEach(s=>sheetObserver.observe($(s)));
  sheetHandle.addEventListener("click", ()=>{
    setSheet(SHEET_STOPS[(SHEET_STOPS.indexOf(sheetStop) + 1) % SHEET_STOPS.length]);
  });

  // Dragging. A move under 6 px is a tap. On release the sheet settles on
  // the nearest stop, or one further in the direction of a flick.
  let sheetDrag = null, sheetDragEnd = -1;
  panelEl.addEventListener("pointerdown", (e)=>{
    if(!sheetOn() || e.button > 0) return;
    if(sheetStop !== "peek" && !sheetHandle.contains(e.target)) return;   // the content scrolls
    sheetDrag = { id: e.pointerId, y0: e.clientY, h0: panelEl.getBoundingClientRect().height,
                  y: e.clientY, t: e.timeStamp, v: 0, moved: false };
  });
  // On the window: a mouse isn't captured until it has moved, and the
  // first move upwards already leaves the sheet.
  window.addEventListener("pointermove", (e)=>{
    const d = sheetDrag;
    if(!d || e.pointerId !== d.id) return;
    if(!d.moved){
      if(Math.abs(e.clientY - d.y0) < 6) return;
      d.moved = true;
      panelEl.setPointerCapture(e.pointerId);
      panelEl.classList.add("is-dragging");
    }
    const h = sheetHeights();
    layout.style.setProperty("--sheet-h", Math.max(h.peek * 0.6, Math.min(h.full, d.h0 - (e.clientY - d.y0))) + "px");
    if(e.timeStamp > d.t){ d.v = (e.clientY - d.y) / (e.timeStamp - d.t); d.y = e.clientY; d.t = e.timeStamp; }
  });
  const endSheetDrag = (e)=>{
    const d = sheetDrag;
    if(!d || e.pointerId !== d.id) return;
    sheetDrag = null;
    if(!d.moved) return;
    sheetDragEnd = e.timeStamp;
    panelEl.classList.remove("is-dragging");
    const h = sheetHeights(), now = panelEl.getBoundingClientRect().height;
    let stop = SHEET_STOPS.reduce((a, b)=>Math.abs(h[b] - now) < Math.abs(h[a] - now) ? b : a);
    const v = e.timeStamp - d.t > 120 ? 0 : d.v;   // held still before letting go: no flick
    if(v < -0.4) stop = SHEET_STOPS.find(s=>h[s] > now + 1) || "full";               // flick up
    else if(v > 0.4) stop = SHEET_STOPS.slice().reverse().find(s=>h[s] < now - 1) || "peek"; // flick down
    setSheet(stop);
  };
  window.addEventListener("pointerup", endSheetDrag);
  window.addEventListener("pointercancel", endSheetDrag);
  // The click that ends a drag is not a tap on what lies under the finger.
  panelEl.addEventListener("click", (e)=>{
    if(e.timeStamp - sheetDragEnd < 400){ e.stopPropagation(); e.preventDefault(); }
  }, true);
  // Keyboard: Tab onto something below the peek raises the sheet. The
  // browser has scrolled it into view by then, so the scroll tells.
  panelEl.addEventListener("focusin", (e)=>{
    if(sheetOn() && sheetStop === "peek" && e.target !== searchInput
       && (panelEl.scrollTop > 0 || e.target.getBoundingClientRect().bottom > panelEl.getBoundingClientRect().bottom)) setSheet("half");
  });

  // `link`: the shared link being applied, if the switch comes from one.
  async function switchCountry(key, link){
    if(!ENABLED.includes(key)) return;
    leaveOverview();
    currentCountry = key;
    countrySelect.value = key;
    const c = COUNTRIES[key];
    closePopup();
    hideTooltip();
    hoveredLayer = null;
    fuelFilter = null;
    lens = "energy";
    if(!(await loadAllData(key))) return; // superseded by a later switch
    if(overview) return;                  // the overview was picked meanwhile
    if(link) applyLinkState(link);
    if(link && link.reveal && link.feature) revealFeature(link.feature);
    renderPanel(key);
    setSheet(sheetStop);                   // phones: the flight below needs the new peek
    if(map && mapReady){
      if(link && link.view) map.jumpTo(link.view);
      buildMapLayers(key);
      const opened = !!(link && link.feature) && openLinkedFeature(link.feature, !link.view, link.smooth);
      if(!opened && link && link.site) runSiteDiagnostic(link.site.lng, link.site.lat);
      else if(!opened && !(link && link.view)) map.flyTo({ center: c.center, zoom: c.zoom, speed: 0.8, curve: 1.4 });
    } else if(link){
      pendingFeature = link.feature;
    }
    syncUrl();
  }
  countrySelect.addEventListener("change", (e)=>{
    if(e.target.value === OVERVIEW_KEY) enterOverview(null);
    else switchCountry(e.target.value, null);
  });

  boot();
})();
