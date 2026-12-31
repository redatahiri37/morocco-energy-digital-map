/* Wattu — Morocco residential PV estimator
 * ------------------------------------------------
 * The engine (CONFIG, PV, Tariff, ROI, Finance, Sizing, Quote, inMorocco) is in
 * engine.js, loaded just before this file and shared with the city pages
 * and the chat assistant. Here:
 *   Geocoder      Nominatim (OSM) address → {lat, lon, label}
 *   PVGIS         EU JRC PVcalc via our Worker → annual + monthly kWh
 *   Chart_        Chart.js wrappers
 *   Roof          footprint geometry, panel layout, OSM building lookup
 *   MapView       Leaflet map, roof overlay, roof drawing
 *   UI            DOM binding, state, transitions
 *   Tooltips, Depth, helpers
 * Analytics lives in analytics.js.
 */

// ── Strings ────────────────────────────────────────
// The page's <html lang> picks the language: solar.wattu.org/ is French,
// /ar/ (Moroccan Arabic) and /en/ are generated from index.html by
// scripts/build-solar-i18n.mjs. Every text this script writes comes from
// here; numbers use NUM_LOCALE (Arabic keeps French formatting, as the
// Arabic city pages do).
const LANG = ["ar", "en", "zgh"].includes(globalThis.document?.documentElement?.lang)
  ? globalThis.document.documentElement.lang : "fr";
const NUM_LOCALE = LANG === "en" ? "en-US" : "fr-FR";
const arYears = (n) => n <= 10 ? "سنين" : "عام";
const arPanels = (n, plus = "") => n === 1 && !plus ? "بلاكة وحدة" : n === 2 && !plus ? "جوج بلاكات" : `${n}${plus} ${n <= 10 ? "بلاكات" : "بلاكة"}`;
const I18N = {
  fr: {
    acceptLanguage: "fr",
    mad: "MAD", madWc: "MAD/Wc", madMonth: "MAD/mois", kwc: "kWc", tonnes: "t",
    months: ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Août", "Sept", "Oct", "Nov", "Déc"],
    yearLabel: (y) => "An " + y,
    layers: { satellite: "Satellite", plan: "Plan (OSM)" },
    pvgisConnect: "Connexion au service PVGIS impossible — vérifiez votre réseau et réessayez.",
    geoUnavailable: "La géolocalisation n'est pas disponible sur cet appareil. Entrez votre adresse.",
    geoLocating: "Localisation…",
    geoButton: "Utiliser ma position",
    geoOutside: "Votre position semble hors du Maroc. Entrez une adresse marocaine.",
    myPosition: "Ma position",
    geoDenied: "Localisation refusée. Autorisez-la dans votre navigateur, ou entrez votre adresse.",
    geoNotFound: "Position introuvable pour le moment. Entrez votre adresse.",
    shareText: (s) => `Toit solaire : environ ${s} MAD économisés par an, d'après Wattu.`,
    shareTitle: "Mon estimation solaire — Wattu",
    linkCopied: "Lien copié", share: "Partager", copyPrompt: "Copiez ce lien :",
    addrNotFound: "Adresse introuvable sur OpenStreetMap. Essayez la rue et la ville.",
    geocodeError: "La recherche d'adresse ne répond pas. Réessayez dans un instant.",
    cityName: "name",
    roofCityHint: (city) => `Vous avez choisi une ville, pas une adresse\u00a0: zoomez jusqu'à votre maison, puis « Dessiner mon toit » et cliquez sur ses coins. D'ici là, les chiffres valent pour le centre de ${city}.`,
    searching: "Recherche…", estimate: "Estimer",
    quickNoCity: "Choisissez votre ville.", quickNoBill: "Entrez le montant de l'électricité sur votre facture, en dirhams.",
    roofSearching: "Recherche du bâtiment sur OpenStreetMap…",
    roofNone: "Aucun bâtiment trouvé à cette adresse sur OpenStreetMap. Cliquez sur « Dessiner mon toit » et placez les coins de votre toit sur la carte.",
    roofDrawHint: "Cliquez sur chaque coin de votre toit, puis « Terminer ».",
    roofSrcOsm: "d'après OpenStreetMap", roofSrcDrawn: "toit dessiné",
    panels: (n, plus = "") => `${n}${plus} panneaux`,
    instSub: (n, m2) => `${n} panneau${n > 1 ? "x" : ""} · ${m2} m²`,
    roofInfo: (w, setback) => `Panneaux de ${w} Wc, ${setback} m de marge sur les bords, rangées espacées pour éviter l'ombre.`,
    roofWarn: (have, needed) => `Votre toit ne permet que ${have} des ${needed} panneaux de cette installation.`,
    loading: ["Analyse du gisement solaire…", "Interrogation de PVGIS (Commission européenne)…", "Calcul de votre rentabilité…"],
    consumptionHint: (k) => `soit environ ${k} kWh par mois`,
    peakpowerHint: (n, w, m2) => `${n} panneaux de ${w} Wc, ≈ ${m2} m²`,
    capexHint: (v) => `Investissement total : ${v}`,
    pvgisFallback: (city) => `⚠ Service de calcul momentanément indisponible — estimation approximative basée sur la ville de ${city}.`,
    years: (y) => `${y} ans`,
    finCashNet: (v) => `Économie an 1 : ${v}`,
    amortized: (y) => `Amorti en ${y} ans`,
    notAmortized: (n) => `Non amorti sur ${n} ans`,
    finLoanSavings: (v, m) => `Économies PV : ${v} MAD/mois, moins ${m} d'entretien`,
    cashflowPositive: (v) => `Cash-flow positif dès le 1er mois : +${v} MAD/mois`,
    effortNet: (a, yrs, b) => `Effort net ${a} MAD/mois pendant ${yrs} ans, puis +${b} MAD/mois`,
    rateNote: (r, y) => `${r} % sur ${y} ans`,
    co2Line: (t, f) => `Soit environ ${t} t de CO₂ évitées par an (réseau ONEE\u00a0: ${f} kg par kWh).`,
    view3d: "Voir en 3D", view2d: "Vue 2D", loading3d: "Chargement…",
    view3dError: "La vue 3D n'est pas disponible sur cet appareil\u00a0; la vue 2D et les chiffres restent valables.",
    hourLabel: (h, m) => `${h} h${m ? " " + String(m).padStart(2, "0") : ""}`, sunDown: "soleil couché",
    storeysOsm: "d'après OpenStreetMap", storeysAssumed: "supposé",
    srSummary: (s, bill, capex, pay) => `Économies estimées : ${s} dirhams par an, pour une facture de ${bill} par mois. Investissement : ${capex}. ${pay}.`,
    sayBill: (v) => `${v} MAD par mois`, sayDegrees: (a) => `${a} degrés`, sayCost: (v) => `${v} MAD par Wc`,
    aspect: { south: "Sud", east: "Est", west: "Ouest", off: (a, dir) => `${a}° ${dir} du Sud` },
    verdictGo: (y) => `Ça vaut le coup : l'installation est remboursée en ${y}.`,
    verdictMaybe: (y) => `À étudier : il faut ${y} pour rembourser l'installation.`,
    verdictWait: (y) => y ? `Pas encore rentable chez vous : il faut ${y} pour rembourser l'installation.` : "Pas rentable chez vous à ce prix : les économies ne remboursent pas l'installation.",
    verdictCost: (c) => ` Cela le devient avec un devis sous ${c} MAD/Wc`,
    verdictBill: (b) => `, ou une facture d'au moins ${b} par mois.`,
    trancheLine: (m, v) => `${m} mois sur 12 passent dans une tranche moins chère : chaque kWh solaire consommé vous évite ${v} MAD.`,
    profileHint: (lo, hi) => `Les panneaux produisent le jour. Selon la réponse : de ${lo} à ${hi} économisés par an.`,
    swh: {
      electricFaster: (s, y, pv) => `Commencez par l'eau chaude : un chauffe-eau solaire économiserait environ ${s} par an et serait remboursé en ${y}, plus vite que les panneaux (${pv}).`,
      electric: (s, y, pv) => `Un chauffe-eau solaire économiserait environ ${s} par an et serait remboursé en ${y} (les panneaux : ${pv}).`,
      electricBill: (k, b) => `Il retirerait environ ${k} kWh par mois de votre consommation : votre facture passerait à environ ${b}. Si vous faites les deux, simulez les panneaux sur cette facture.`,
      butane: (n, s, y, bottle) => `Avec le butane à ${bottle} la bouteille, un chauffe-eau solaire vous ferait acheter environ ${n} bouteilles de moins par an (${s}) : remboursé en ${y}.`,
      butaneLong: (life) => ` C'est plus que sa durée de vie (environ ${life} ans) : au prix subventionné, le gaz reste moins cher.`,
      electricLong: (life) => ` C'est plus que sa durée de vie (environ ${life} ans).`,
      butaneUnsub: (bottle, y) => `Sans la subvention de l'État (environ ${bottle} la bouteille), il serait remboursé en ${y}.`,
      solar: "Votre eau chaude est déjà solaire : les panneaux ci-dessus ne concernent que l'électricité.",
    },
    midday: {
      now: (pct, v) => `Aujourd'hui, environ ${pct} % de votre production sert chez vous. Chaque kWh utilisé chez vous vaut environ ${v} MAD ; le surplus est perdu.`,
      nowExport: (pct, v, x) => `Aujourd'hui, environ ${pct} % de votre production sert chez vous. Chaque kWh utilisé chez vous vaut environ ${v} MAD ; revendu, ${x} MAD, et seulement jusqu'à 20 % de la production.`,
      gain: (k, pa, pb, g, ya, yb) => `En déplaçant environ ${k} kWh par jour vers midi, ${pb} % de votre production servirait chez vous au lieu de ${pa} % : ${g} de plus par an, et l'installation remboursée en ${yb} au lieu de ${ya}.`,
      gainShort: (k, pa, pb, g) => `En déplaçant environ ${k} kWh par jour vers midi, ${pb} % de votre production servirait chez vous au lieu de ${pa} % : ${g} de plus par an.`,
      small: (g) => `Peu d'effet ici (environ ${g} par an) : vos panneaux sont déjà presque tous utilisés chez vous.`,
    },
    quote: {
      low: (c, lo) => `${c} MAD/Wc : sous les prix habituels (à partir de ${lo}). Vérifiez ce qui est compris : marque des panneaux, onduleur, compteur, garantie.`,
      fair: (c, lo, hi) => `${c} MAD/Wc : dans les prix du marché (${lo} à ${hi}).`,
      high: (c, lo, hi) => `${c} MAD/Wc : dans le haut du marché (${lo} à ${hi}). Demandez ce qui le justifie, et un autre devis.`,
      over: (c, hi) => `${c} MAD/Wc : au-dessus des prix du marché (${hi} au plus). Demandez d'autres devis.`,
      roi: (s, pay) => `Chez vous, ce devis économiserait environ ${s} par an. ${pay}.`,
      size: (kw) => `Pour votre facture, la taille la plus avantageuse sur 25 ans est ${kw}.`,
    },
  },
  ar: {
    acceptLanguage: "ar,fr",
    mad: "درهم", madWc: "درهم/واط", madMonth: "درهم/الشهر", kwc: "kWc", tonnes: "طن",
    months: ["يناير", "فبراير", "مارس", "أبريل", "ماي", "يونيو", "يوليوز", "غشت", "شتنبر", "أكتوبر", "نونبر", "دجنبر"],
    yearLabel: (y) => "العام " + y,
    layers: { satellite: "ساتليت", plan: "خريطة (OSM)" },
    pvgisConnect: "ما قدرناش نتاصلو ب PVGIS — شوف الإنترنت ديالك وعاود جرب.",
    geoUnavailable: "تحديد البلاصة ما متوفرش فهاد الجهاز. دخل العنوان ديالك.",
    geoLocating: "كنقلبو على البلاصة…",
    geoButton: "استعمل البلاصة ديالي",
    geoOutside: "البلاصة ديالك باينة برا المغرب. دخل عنوان فالمغرب.",
    myPosition: "البلاصة ديالي",
    geoDenied: "ما سمحتيش بتحديد البلاصة. سمح بيه فالمتصفح ديالك، ولا دخل العنوان ديالك.",
    geoNotFound: "ما لقيناش البلاصة دابا. دخل العنوان ديالك.",
    shareText: (s) => `سطح شمسي: تقريبا ${s} درهم كتوفرهم فالعام، حسب Wattu.`,
    shareTitle: "الحساب الشمسي ديالي — Wattu",
    linkCopied: "تنسخ الرابط", share: "بارطاجي", copyPrompt: "نسخ هاد الرابط:",
    addrNotFound: "ما لقيناش هاد العنوان فـ OpenStreetMap. جرب الزنقة والمدينة.",
    geocodeError: "البحث على العنوان ما كيجاوبش دابا. عاود جرب من بعد شوية.",
    cityName: "name_ar",
    roofCityHint: (city) => `ختاريتي مدينة، ماشي عنوان: قرّب الخريطة حتى لدارك، ومن بعد « رسم السطح ديالي » وكليكي على الزوايا ديالو. حتى لداك الساعة، الأرقام كتخص وسط ${city}.`,
    searching: "كنقلبو…", estimate: "حسب",
    quickNoCity: "ختار المدينة ديالك.", quickNoBill: "كتب ثمن الضو اللي فالفاتورة ديالك، بالدرهم.",
    roofSearching: "كنقلبو على الدار فـ OpenStreetMap…",
    roofNone: "ما لقينا حتى دار فهاد العنوان فـ OpenStreetMap. كليكي على « رسم السطح ديالي » وحط الزوايا ديال السطح على الخريطة.",
    roofDrawHint: "كليكي على كل زاوية من السطح ديالك، ومن بعد « ساليت ».",
    roofSrcOsm: "من OpenStreetMap", roofSrcDrawn: "السطح اللي رسمتي",
    panels: (n, plus = "") => arPanels(n, plus),
    instSub: (n, m2) => `${arPanels(n)} · ${m2} م²`,
    roofInfo: (w, setback) => `بلاكات ديال ${w} واط، ${setback} م ديال الهامش فالجناب، وصفوف متباعدين باش ما يكونش الظل.`,
    roofWarn: (have, needed) => `السطح ديالك كيساع غير ${have} من ${needed} ديال البلاكات ديال هاد التركيب.`,
    loading: ["كنحللو الشمس فالبلاصة ديالك…", "كنسولو PVGIS (المفوضية الأوروبية)…", "كنحسبو شحال غادي تربح…"],
    consumptionHint: (k) => `يعني تقريبا ${bidi(k + " kWh")} فالشهر`,
    peakpowerHint: (n, w, m2) => `${arPanels(n)} ديال ${w} واط، ≈ ${m2} م²`,
    capexHint: (v) => `الثمن الكامل ديال التركيب: ${v}`,
    pvgisFallback: (city) => `⚠ خدمة الحساب ما خدامةش دابا — تقدير تقريبي على حساب مدينة ${{ "Casablanca": "الدار البيضاء", "Rabat": "الرباط", "Marrakech": "مراكش", "Ouarzazate": "ورزازات", "Tanger": "طنجة", "Agadir": "أكادير", "Fès": "فاس", "Oujda": "وجدة", "Laâyoune": "العيون", "Errachidia": "الرشيدية" }[city] || city}.`,
    years: (y, n) => `${y} ${arYears(n)}`,
    finCashNet: (v) => `التوفير فالعام الأول: ${v}`,
    amortized: (y, n) => `كترجع فلوسك ف${y} ${arYears(n)}`,
    notAmortized: (n) => `ما كترجعش الفلوس ف${n} عام`,
    finLoanSavings: (v, m) => `التوفير ديال البلاكات: ${v} درهم/الشهر، ناقص ${m} ديال الصيانة`,
    cashflowPositive: (v) => `رابح من الشهر الأول: +${v} درهم/الشهر`,
    effortNet: (a, yrs, b) => `كتزيد ${a} درهم/الشهر لمدة ${yrs} ${arYears(yrs)}، ومن بعد +${b} درهم/الشهر`,
    rateNote: (r, y) => `${r}% على ${y} ${arYears(y)}`,
    co2Line: (t, f) => `يعني تقريبا ${t} طن ديال CO₂ اللي ما كتخرجش فالعام (شبكة ONEE: ${f} كلغ لكل ${bidi("kWh")}).`,
    view3d: "شوف ب 3D", view2d: "رجع ل 2D", loading3d: "كنحملو…",
    view3dError: "العرض ب 3D ما خدامش فهاد الجهاز؛ العرض ب 2D والأرقام مازال صالحين.",
    hourLabel: (h, m) => `${h}:${String(m).padStart(2, "0")}`, sunDown: "الشمس غربات",
    storeysOsm: "من OpenStreetMap", storeysAssumed: "تقديري",
    srSummary: (s, bill, capex, pay) => `التوفير المتوقع: ${s} درهم فالعام، لفاتورة ديال ${bill} فالشهر. الثمن ديال التركيب: ${capex}. ${pay}.`,
    sayBill: (v) => `${v} درهم فالشهر`, sayDegrees: (a) => `${a} درجة`, sayCost: (v) => `${v} درهم للواط`,
    aspect: { south: "الجنوب", east: "الشرق", west: "الغرب", off: (a, dir) => `الجنوب، ${a}° لجهة ${dir}` },
    verdictGo: (y) => `كتستاهل: التركيب كيرجع فلوسو ف${y}.`,
    verdictMaybe: (y) => `خاصها تتدرس: التركيب كيرجع فلوسو ف${y}.`,
    verdictWait: (y) => y ? `مازال ما كتربحش عندك: خاص ${y} باش ترجع فلوس التركيب.` : "ما كتربحش عندك بهاد الثمن: التوفير ما كيرجعش فلوس التركيب.",
    verdictCost: (c) => ` كتولي مربحة بدوفي تحت ${bidi(c)} درهم للواط`,
    verdictBill: (b) => `، ولا بفاتورة ديال ${b} فالشهر على الأقل.`,
    trancheLine: (m, v) => `${m} شهور من 12 كيهبطو لشطر رخص: كل ${bidi("kWh")} شمسي كتستهلكو كيوفر عليك ${bidi(v)} درهم.`,
    profileHint: (lo, hi) => `البلاكات كتنتج فالنهار. على حساب الجواب: من ${lo} حتى ل${hi} كتوفرهم فالعام.`,
    swh: {
      electricFaster: (s, y, pv) => `بدا بالماء السخون: سخان شمسي غادي يوفر ليك تقريبا ${s} فالعام ويرجع فلوسو ف${y}، أسرع من البلاكات (${pv}).`,
      electric: (s, y, pv) => `سخان شمسي غادي يوفر ليك تقريبا ${s} فالعام ويرجع فلوسو ف${y} (البلاكات: ${pv}).`,
      electricBill: (k, b) => `غادي ينقص تقريبا ${k} ${bidi("kWh")} فالشهر من الاستهلاك ديالك: الفاتورة غادي تولي تقريبا ${b}. إلا درتي بجوج، حسب البلاكات على هاد الفاتورة.`,
      butane: (n, s, y, bottle) => `مع الغاز ب${bottle} للبوطة، السخان الشمسي غادي يخليك تشري تقريبا ${n} ديال البوطات قل فالعام (${s}): كيرجع فلوسو ف${y}.`,
      butaneLong: (life) => ` هادشي كثر من العمر ديالو (تقريبا ${life} عام): بالثمن المدعم، الغاز باقي أرخص.`,
      electricLong: (life) => ` هادشي كثر من العمر ديالو (تقريبا ${life} عام).`,
      butaneUnsub: (bottle, y) => `بلا الدعم ديال الدولة (تقريبا ${bottle} للبوطة)، كان غادي يرجع فلوسو ف${y}.`,
      solar: "الماء السخون عندك ديجا بالشمس: البلاكات اللي فوق كتخص غير الضو.",
    },
    midday: {
      now: (pct, v) => `دابا، تقريبا ${bidi(pct + " %")} من الإنتاج ديالك كيتستعمل فالدار. كل ${bidi("kWh")} كتستعملو فالدار كيسوا تقريبا ${bidi(v)} درهم؛ والفايض كيضيع.`,
      nowExport: (pct, v, x) => `دابا، تقريبا ${bidi(pct + " %")} من الإنتاج ديالك كيتستعمل فالدار. كل ${bidi("kWh")} كتستعملو فالدار كيسوا تقريبا ${bidi(v)} درهم؛ إلا بعتيه، ${bidi(x)} درهم، وغير حتى ل ${bidi("20 %")} من الإنتاج.`,
      gain: (k, pa, pb, g, ya, yb) => `إلا دوزتي تقريبا ${bidi(k + " kWh")} فالنهار للوقت ديال الظهر، ${bidi(pb + " %")} من الإنتاج ديالك غادي يتستعمل فالدار بلاصة ${bidi(pa + " %")}: ${g} زايدين فالعام، والتركيب كيرجع فلوسو ف${yb} بلاصة ${ya}.`,
      gainShort: (k, pa, pb, g) => `إلا دوزتي تقريبا ${bidi(k + " kWh")} فالنهار للوقت ديال الظهر، ${bidi(pb + " %")} من الإنتاج ديالك غادي يتستعمل فالدار بلاصة ${bidi(pa + " %")}: ${g} زايدين فالعام.`,
      small: (g) => `ماشي فرق كبير هنا (تقريبا ${g} فالعام): البلاكات ديالك ديجا كيتستعملو تقريبا كاملين فالدار.`,
    },
    quote: {
      low: (c, lo) => `${bidi(c)} درهم للواط: تحت الأثمنة المعروفة (من ${bidi(lo)}). شوف شنو داخل فيه: ماركة البلاكات، الأوندولور، الكونتور، الضمانة.`,
      fair: (c, lo, hi) => `${bidi(c)} درهم للواط: فالأثمنة ديال السوق (من ${bidi(lo)} حتى ل${bidi(hi)}).`,
      high: (c, lo, hi) => `${bidi(c)} درهم للواط: فالفوق ديال السوق (من ${bidi(lo)} حتى ل${bidi(hi)}). سول علاش، وطلب دوفي آخر.`,
      over: (c, hi) => `${bidi(c)} درهم للواط: فوق الأثمنة ديال السوق (${bidi(hi)} على الأكثر). طلب دوفيات خرين.`,
      roi: (s, pay) => `فدارك، هاد الدوفي غادي يوفر تقريبا ${s} فالعام. ${pay}.`,
      size: (kw) => `للفاتورة ديالك، أحسن حجم على 25 عام هو ${kw}.`,
    },
  },
  // Tamazight (Standard Moroccan Amazigh, Tifinagh): first draft, to be
  // reviewed by a native speaker. Numbers keep French formatting.
  zgh: {
    acceptLanguage: "fr",
    mad: "MAD", madWc: "MAD/Wc", madMonth: "MAD/ⴰⵢⵢⵓⵔ", kwc: "kWc", tonnes: "t",
    months: ["ⵉⵏⵏ", "ⴱⵕⴰ", "ⵎⴰⵕ", "ⵉⴱⵔ", "ⵎⴰⵢ", "ⵢⵓⵏ", "ⵢⵓⵍ", "ⵖⵓⵛ", "ⵛⵓⵜ", "ⴽⵜⵓ", "ⵏⵓⵡ", "ⴷⵓⵊ"],
    yearLabel: (y) => "ⴰⵙⴳⴳⵯⴰⵙ " + y,
    layers: { satellite: "Satellite", plan: "ⵜⴰⴽⴰⵕⴹⴰ (OSM)" },
    pvgisConnect: "ⵓⵔ ⵏⵣⵎⵉⵔ ⴰⴷ ⵏⵏⵔⵣⵎ PVGIS — ⵥⵕ ⴰⵥⵟⵟⴰ ⵏⵏⴽ ⵜⴰⵍⵙⴷ.",
    geoUnavailable: "ⴰⴷⵖⴰⵔ ⵓⵔ ⵉⵍⵍⵉ ⴳ ⵓⵎⴰⵙⵙ ⴰ. ⴰⵔⵓ ⵜⴰⵏⵙⴰ ⵏⵏⴽ.",
    geoLocating: "ⴰⵔ ⵏⵙⵉⴳⴳⵉⵍ ⴰⴷⵖⴰⵔ…",
    geoButton: "ⵙⵙⵎⵔⵙ ⴰⴷⵖⴰⵔ ⵉⵏⵓ",
    geoOutside: "ⴰⴷⵖⴰⵔ ⵏⵏⴽ ⵉⴱⴰⵢⵏ ⴱⵕⵕⴰ ⵏ ⵍⵎⵖⵔⵉⴱ. ⴰⵔⵓ ⵜⴰⵏⵙⴰ ⴳ ⵍⵎⵖⵔⵉⴱ.",
    myPosition: "ⴰⴷⵖⴰⵔ ⵉⵏⵓ",
    geoDenied: "ⵜⴰⴳⵢⴷ ⴰⴷⵖⴰⵔ. ⴰⵊⵊ ⵜ ⴳ ⵓⵎⵙⵙⵓⴳⴳⵔ ⵏⵏⴽ, ⵏⵖ ⴰⵔⵓ ⵜⴰⵏⵙⴰ ⵏⵏⴽ.",
    geoNotFound: "ⵓⵔ ⵏⵓⴼⵉ ⴰⴷⵖⴰⵔ ⵖⵉⵍⴰ. ⴰⵔⵓ ⵜⴰⵏⵙⴰ ⵏⵏⴽ.",
    shareText: (s) => `ⴰⵙⵇⵇⵓⴼ ⵏ ⵜⴼⵓⴽⵜ: ⵎⴰⵙ ${s} MAD ⵏ ⵓⵔⴱⴰⵃ ⴳ ⵓⵙⴳⴳⵯⴰⵙ, ⵙ Wattu.`,
    shareTitle: "ⴰⵙⵙⵉⴹⵏ ⵉⵏⵓ ⵏ ⵜⴼⵓⴽⵜ — Wattu",
    linkCopied: "ⵉⵜⵜⵓⵙⵏⵖⵍ ⵓⵙⵖⵏ", share: "ⴱⴹⵓ", copyPrompt: "ⵙⵏⵖⵍ ⴰⵙⵖⵏ ⴰ:",
    addrNotFound: "ⵓⵔ ⵏⵓⴼⵉ ⵜⴰⵏⵙⴰ ⴰⴷ ⴳ OpenStreetMap. ⴰⵔⵎ ⴰⴱⵔⵉⴷ ⴷ ⵜⵎⴷⵉⵏⵜ.",
    geocodeError: "ⴰⵔⵣⵣⵓ ⵅⴼ ⵜⵏⵙⴰ ⵓⵔ ⵉⵔⴰⵔⴰ ⵖⵉⵍⴰ. ⵄⴰⵡⴷ ⴷⴼⴼⵉⵔ ⴽⵔⴰ ⵏ ⵜⵙⵉⵏⵉⵜⵉⵏ.",
    cityName: "name",
    roofCityHint: (city) => `ⵜⵙⵜⵉⴷ ⵜⴰⵎⴷⵉⵏⵜ, ⵓⵔ ⵜⴳⵉ ⵜⴰⵏⵙⴰ: ⵙⵎⵖⵔ ⵜⴰⴽⴰⵕⴹⴰ ⴰⵔ ⵜⴰⴷⴷⴰⵔⵜ ⵏⵏⴽ, ⵙ ⴷⴰⵔⵜ « ⵙⵓⵏⵖ ⴰⵙⵇⵇⵓⴼ ⵉⵏⵓ » ⴷ ⴽⵍⵉⴽⵉ ⵅⴼ ⵜⵉⵖⵎⵔⵉⵏ ⵏⵏⵙ. ⴰⵔ ⴷⵉⵖ, ⵉⵎⴹⴰⵏⵏ ⵉ ⵜⵏⵎⵎⴰⵙⵜ ⵏ ${city}.`,
    searching: "ⴰⵔ ⵏⵔⵣⵣⵓ…", estimate: "ⵙⵙⵉⴹⵏ",
    quickNoCity: "ⵙⵜⵉ ⵜⴰⵎⴷⵉⵏⵜ ⵏⵏⴽ.", quickNoBill: "ⵜⴰⴼⴰⴽⵜⵓⵔⵜ ⵏ ⵜⴼⴰⵡⵜ ⵏⵏⴽ, ⵙ ⴷⴷⵔⵀⵎ.",
    roofSearching: "ⴰⵔ ⵏⵔⵣⵣⵓ ⵅⴼ ⵜⴷⴷⴰⵔⵜ ⴳ OpenStreetMap…",
    roofNone: "ⵓⵔ ⵏⵓⴼⵉ ⵜⴰⴷⴷⴰⵔⵜ ⴳ ⵜⵏⵙⴰ ⴰⴷ ⴳ OpenStreetMap. ⴽⵍⵉⴽⵉ ⵅⴼ « ⵙⵓⵏⵖ ⴰⵙⵇⵇⵓⴼ ⵉⵏⵓ » ⵜⴳⴷ ⵜⵉⵖⵎⵔⵉⵏ ⵏ ⵓⵙⵇⵇⵓⴼ ⴳ ⵜⴽⴰⵕⴹⴰ.",
    roofDrawHint: "ⴽⵍⵉⴽⵉ ⵅⴼ ⴽⵓ ⵜⵉⵖⵎⵔⵜ ⵏ ⵓⵙⵇⵇⵓⴼ ⵏⵏⴽ, ⵙ ⴷⴰⵔⵜ « ⵉⴽⵎⵍ ».",
    roofSrcOsm: "ⵙⴳ OpenStreetMap", roofSrcDrawn: "ⴰⵙⵇⵇⵓⴼ ⵍⵍⵉ ⵜⵙⵓⵏⵖⴷ",
    panels: (n, plus = "") => `${n}${plus} ⵏ ⵜⵉⵍⵓⵃⵉⵏ`,
    instSub: (n, m2) => `${n} ⵏ ⵜⵉⵍⵓⵃⵉⵏ · ${m2} m²`,
    roofInfo: (w, setback) => `ⵜⵉⵍⵓⵃⵉⵏ ⵏ ${w} Wc, ${setback} m ⵏ ⵜⵉⵙⴳⴰ, ⵜⵉⴳⵓⵔⵉⵡⵉⵏ ⵉⴱⵄⴷⵏ ⴰⴼⴰⴷ ⵓⵔ ⵉⵍⵍⵉ ⵓⵎⴰⵍⵓ.`,
    roofWarn: (have, needed) => `ⴰⵙⵇⵇⵓⴼ ⵏⵏⴽ ⵉⵙⵙⵓⴷⵓⵙ ⵖⴰⵙ ${have} ⵙⴳ ${needed} ⵏ ⵜⵉⵍⵓⵃⵉⵏ ⵏ ⵓⵙⵔⵙ ⴰ.`,
    loading: ["ⴰⵙⵙⵉⴹⵏ ⵏ ⵜⴼⵓⴽⵜ ⴳ ⵓⴷⵖⴰⵔ ⵏⵏⴽ…", "ⴰⵔ ⵏⵙⵇⵙⴰ PVGIS (ⵜⴰⵎⵙⵙⵓⴳⵔⵜ ⵜⴰⵎⴰⵔⵓⴱⵉⵜ)…", "ⴰⵔ ⵏⵙⵙⵉⴹⵉⵏ ⴰⵔⴱⴰⵃ ⵏⵏⴽ…"],
    consumptionHint: (k) => `ⵎⴰⵙ ${k} kWh ⴳ ⵡⴰⵢⵢⵓⵔ`,
    peakpowerHint: (n, w, m2) => `${n} ⵏ ⵜⵉⵍⵓⵃⵉⵏ ⵏ ${w} Wc, ≈ ${m2} m²`,
    capexHint: (v) => `ⴰⵜⵉⴳ ⴰⴽⴽ ⵏ ⵓⵙⵔⵙ: ${v}`,
    pvgisFallback: (city) => `⚠ ⴰⵎⴰⵙⵙ ⵏ ⵓⵙⵙⵉⴹⵏ ⵓⵔ ⵉⵍⵍⵉ ⵖⵉⵍⴰ — ⴰⵙⵙⵉⴹⵏ ⴰⵎⵇⵔⴰⴱ ⵙ ⵜⵎⴷⵉⵏⵜ ⵏ ${city}.`,
    years: (y) => `${y} ⵏ ⵉⵙⴳⴳⵯⵓⵙⴰ`,
    finCashNet: (v) => `ⴰⵔⴱⴰⵃ ⵏ ⵓⵙⴳⴳⵯⴰⵙ ⴰⵎⵣⵡⴰⵔⵓ: ${v}`,
    amortized: (y) => `ⵜⵓⵖⴰⵍⵉⵏ ⵏ ⵉⵇⵔⵉⴹⵏ ⴳ ${y} ⵏ ⵉⵙⴳⴳⵯⵓⵙⴰ`,
    notAmortized: (n) => `ⵓⵔ ⴷ ⴽⵔⵔⵏ ⵉⵇⵔⵉⴹⵏ ⴳ ${n} ⵏ ⵉⵙⴳⴳⵯⵓⵙⴰ`,
    finLoanSavings: (v, m) => `ⴰⵔⴱⴰⵃ ⵏ ⵜⴼⵓⴽⵜ: ${v} − ${m} (entretien) MAD/ⴰⵢⵢⵓⵔ`,
    cashflowPositive: (v) => `ⴰⵔⴱⴰⵃ ⵙⴳ ⵡⴰⵢⵢⵓⵔ ⴰⵎⵣⵡⴰⵔⵓ: +${v} MAD/ⴰⵢⵢⵓⵔ`,
    effortNet: (a, yrs, b) => `ⵜⵔⵏⵓⴷ ${a} MAD/ⴰⵢⵢⵓⵔ ⵅⴼ ${yrs} ⵏ ⵉⵙⴳⴳⵯⵓⵙⴰ, ⵙ ⴷⴰⵔⵜ +${b} MAD/ⴰⵢⵢⵓⵔ`,
    rateNote: (r, y) => `${r}% ⵅⴼ ${y} ⵏ ⵉⵙⴳⴳⵯⵓⵙⴰ`,
    co2Line: (t, f) => `ⵎⴰⵙ ${t} t ⵏ CO₂ ⵍⵍⵉ ⵓⵔ ⵉⵜⵜⴼⴼⵖⵏ ⴳ ⵓⵙⴳⴳⵯⴰⵙ (ⴰⵥⵟⵟⴰ ⵏ ONEE: ${f} kg ⵉ kWh).`,
    view3d: "ⵥⵕ ⵙ 3D", view2d: "ⵥⵕ ⵙ 2D", loading3d: "ⴰⵔ ⵏⵙⵙⴽⵛⴰⵎ…",
    view3dError: "ⴰⵙⵎⴰⵍ ⵙ 3D ⵓⵔ ⵉⵍⵍⵉ ⴳ ⵓⵎⴰⵙⵙ ⴰ; ⴰⵙⵎⴰⵍ ⵙ 2D ⴷ ⵉⵎⴹⴰⵏⵏ ⵇⵇⵉⵎⵏ ⵜⵜⵡⴰⵎⵏⵏ.",
    hourLabel: (h, m) => `${h}:${String(m).padStart(2, "0")}`, sunDown: "ⵜⴽⵛⵎ ⵜⴼⵓⴽⵜ",
    storeysOsm: "ⵙⴳ OpenStreetMap", storeysAssumed: "ⵉⵜⵜⵓⵙⵙⵉⴹⵏ",
    srSummary: (s, bill, capex, pay) => `ⴰⵔⴱⴰⵃ ⵍⵍⵉ ⵉⵜⵜⵓⵙⵙⵉⴹⵏⵏ: ${s} ⴷⴷⵔⵀⵎ ⴳ ⵓⵙⴳⴳⵯⴰⵙ, ⵉ ⵜⴼⴰⴽⵜⵓⵔⵜ ⵏ ${bill} ⴳ ⵡⴰⵢⵢⵓⵔ. ⴰⵜⵉⴳ ⵏ ⵓⵙⵔⵙ: ${capex}. ${pay}.`,
    sayBill: (v) => `${v} MAD ⴳ ⵡⴰⵢⵢⵓⵔ`, sayDegrees: (a) => `${a} ⵏ ⵜⴼⵔⴽⵉⵡⵉⵏ`, sayCost: (v) => `${v} MAD ⵉ Wc`,
    aspect: { south: "ⴰⵏⵥⵓⵍ", east: "ⴰⴳⵎⵎⵓⴹ", west: "ⴰⵜⵔⵉⵎ", off: (a, dir) => `ⴰⵏⵥⵓⵍ, ${a}° ⵙ ${dir}` },
    verdictGo: (y) => `ⵉⵃⵍⴰ: ⵜⵓⵖⴰⵍⵉⵏ ⵏ ⵉⵇⵔⵉⴹⵏ ⴳ ${y}.`,
    verdictMaybe: (y) => `ⵉⵅⵚⵚⴰ ⴰⴷ ⵉⵜⵜⵓⵙⵙⵉⴹⵏ: ⵜⵓⵖⴰⵍⵉⵏ ⵏ ⵉⵇⵔⵉⴹⵏ ⴳ ${y}.`,
    verdictWait: (y) => y ? `ⵓⵔ ⵜⴰ ⵉⵃⵍⵉ ⵖⵓⵔⴽ: ⵜⵓⵖⴰⵍⵉⵏ ⵏ ⵉⵇⵔⵉⴹⵏ ⴳ ${y}.` : "ⵓⵔ ⵉⵃⵍⵉ ⵖⵓⵔⴽ ⵙ ⵡⴰⵜⵉⴳ ⴰ: ⴰⵔⴱⴰⵃ ⵓⵔ ⴷ ⵉⵔⵔⵉ ⴰⵜⵉⴳ ⵏ ⵓⵙⵔⵙ.",
    verdictCost: (c) => ` ⴰⴷ ⵉⵃⵍⵓ ⵙ ⵡⴰⵜⵉⴳ ⴷⴷⴰⵡ ${c} MAD/Wc`,
    verdictBill: (b) => `, ⵏⵖ ⵙ ⵜⴼⴰⴽⵜⵓⵔⵜ ⵏ ${b} ⴳ ⵡⴰⵢⵢⵓⵔ.`,
    trancheLine: (m, v) => `${m} ⵏ ⵉⵢⵢⵉⵔⵏ ⴳ 12 ⴰⵔ ⵜⵜⴰⴷⵔⵏ ⵙ ⵡⴰⵜⵉⴳ ⵉⵔⵅⵙⵏ: ⴽⵓ kWh ⵏ ⵜⴼⵓⴽⵜ ⴰⵔ ⴰⴽ ⵉⵜⵜⴰⵊⵊⴰ ${v} MAD.`,
    profileHint: (lo, hi) => `ⵜⵉⵍⵓⵃⵉⵏ ⴰⵔ ⵙⵙⵓⴼⵓⵖⵏⵜ ⴳ ⵡⴰⵙⵙ. ⵙ ⵜⵎⵔⴰⵔⵓⵜ: ⵙⴳ ${lo} ⴰⵔ ${hi} ⵏ ⵓⵔⴱⴰⵃ ⴳ ⵓⵙⴳⴳⵯⴰⵙ.`,
    swh: {
      electricFaster: (s, y, pv) => `ⵙⵏⵜⵉ ⵙ ⵡⴰⵎⴰⵏ ⵉⵃⵎⴰⵏ: ⴰⵙⵙⵃⵎⵓ ⵏ ⵜⴼⵓⴽⵜ ⴰⴷ ⴰⴽ ⵉⴼⴽ ⵎⴰⵙ ${s} ⵏ ⵓⵔⴱⴰⵃ ⴳ ⵓⵙⴳⴳⵯⴰⵙ, ⵜⵓⵖⴰⵍⵉⵏ ⵏ ⵉⵇⵔⵉⴹⵏ ⴳ ${y}, ⵓⴳⴳⴰⵔ ⵏ ⵜⵉⵍⵓⵃⵉⵏ (${pv}).`,
      electric: (s, y, pv) => `ⴰⵙⵙⵃⵎⵓ ⵏ ⵜⴼⵓⴽⵜ ⴰⴷ ⴰⴽ ⵉⴼⴽ ⵎⴰⵙ ${s} ⵏ ⵓⵔⴱⴰⵃ ⴳ ⵓⵙⴳⴳⵯⴰⵙ, ⵜⵓⵖⴰⵍⵉⵏ ⵏ ⵉⵇⵔⵉⴹⵏ ⴳ ${y} (ⵜⵉⵍⵓⵃⵉⵏ: ${pv}).`,
      electricBill: (k, b) => `ⴰⴷ ⵉⵙⵎⵥⵥⵉ ⵎⴰⵙ ${k} kWh ⴳ ⵡⴰⵢⵢⵓⵔ: ⵜⴰⴼⴰⴽⵜⵓⵔⵜ ⴰⴷ ⵜⴳ ⵎⴰⵙ ${b}. ⵎⴰ ⵜⴳⵉⴷ ⵙⵉⵏ, ⵙⵙⵉⴹⵏ ⵜⵉⵍⵓⵃⵉⵏ ⵙ ⵜⴼⴰⴽⵜⵓⵔⵜ ⴰ.`,
      butane: (n, s, y, bottle) => `ⵙ ⵓⴱⵓⵜⴰⵏ ⵙ ${bottle} ⵉ ⵜⵇⵔⵄⵜ, ⴰⵙⵙⵃⵎⵓ ⵏ ⵜⴼⵓⴽⵜ ⴰⴷ ⴰⴽ ⵉⵙⵎⵥⵥⵉ ⵎⴰⵙ ${n} ⵏ ⵜⵇⵔⵄⵉⵏ ⴳ ⵓⵙⴳⴳⵯⴰⵙ (${s}): ⵜⵓⵖⴰⵍⵉⵏ ⵏ ⵉⵇⵔⵉⴹⵏ ⴳ ${y}.`,
      butaneLong: (life) => ` ⵓⴳⴳⴰⵔ ⵏ ⵜⵓⴷⵔⵜ ⵏⵏⵙ (ⵎⴰⵙ ${life} ⵏ ⵉⵙⴳⴳⵯⵓⵙⴰ): ⵙ ⵡⴰⵜⵉⴳ ⵍⵍⵉ ⵉⵜⵜⵓⵙⵏⵓⵔⵏ, ⴰⴱⵓⵜⴰⵏ ⵉⵇⵇⵉⵎ ⵉⵔⵅⵙ.`,
      electricLong: (life) => ` ⵓⴳⴳⴰⵔ ⵏ ⵜⵓⴷⵔⵜ ⵏⵏⵙ (ⵎⴰⵙ ${life} ⵏ ⵉⵙⴳⴳⵯⵓⵙⴰ).`,
      butaneUnsub: (bottle, y) => `ⴱⵍⴰ ⴰⵙⵏⵓⵔⵏ ⵏ ⵜⵏⴱⴹⴰⵏⵜ (ⵎⴰⵙ ${bottle} ⵉ ⵜⵇⵔⵄⵜ), ⵜⵓⵖⴰⵍⵉⵏ ⵏ ⵉⵇⵔⵉⴹⵏ ⴳ ${y}.`,
      solar: "ⴰⵎⴰⵏ ⵉⵃⵎⴰⵏ ⵏⵏⴽ ⵙ ⵜⴼⵓⴽⵜ ⴷⴳ: ⵜⵉⵍⵓⵃⵉⵏ ⴰⴷ ⵖⴰⵙ ⵉ ⵜⴰⴼⴰⵡⵜ.",
    },
    midday: {
      now: (pct, v) => `ⴰⵙⵙⴰ, ⵎⴰⵙ ${pct} % ⵏ ⵓⵙⵢⴰⴼⵓ ⵏⵏⴽ ⴰⵔ ⵉⵜⵜⵓⵙⵎⵔⴰⵙ ⴳ ⵜⴰⴷⴷⴰⵔⵜ. ⴽⵓ kWh ⵍⵍⵉ ⵜⵙⵎⵔⴰⵙⴷ ⴳ ⵜⴰⴷⴷⴰⵔⵜ ⵉⵙⵡⴰ ⵎⴰⵙ ${v} MAD; ⴰⵙⵓⵜⵜⵓⵔ ⴰⵔ ⵉⵜⵜⵕⵥⴰ.`,
      nowExport: (pct, v, x) => `ⴰⵙⵙⴰ, ⵎⴰⵙ ${pct} % ⵏ ⵓⵙⵢⴰⴼⵓ ⵏⵏⴽ ⴰⵔ ⵉⵜⵜⵓⵙⵎⵔⴰⵙ ⴳ ⵜⴰⴷⴷⴰⵔⵜ. ⴽⵓ kWh ⵍⵍⵉ ⵜⵙⵎⵔⴰⵙⴷ ⴳ ⵜⴰⴷⴷⴰⵔⵜ ⵉⵙⵡⴰ ⵎⴰⵙ ${v} MAD; ⵉⵜⵜⵓⵣⵏⵣⴰ ⵙ ${x} MAD, ⴰⵔ 20 % ⵏ ⵓⵙⵢⴰⴼⵓ ⵅⴰⵙ.`,
      gain: (k, pa, pb, g, ya, yb) => `ⵎⴰ ⵜⵙⵎⵓⵜⵜⵉⴷ ⵎⴰⵙ ${k} kWh ⴳ ⵡⴰⵙⵙ ⵙ ⵜⵉⵣⵉ ⵏ ⵜⵣⵡⴰⵔⵏⵉⵏ, ${pb} % ⵏ ⵓⵙⵢⴰⴼⵓ ⴰⴷ ⵉⵜⵜⵓⵙⵎⵔⴰⵙ ⴳ ⵜⴰⴷⴷⴰⵔⵜ ⴳ ⵓⵎⴽⴰⵏ ⵏ ${pa} %: ${g} ⵢⵓⴳⴳⴰⵔⵏ ⴳ ⵓⵙⴳⴳⵯⴰⵙ, ⵜⵓⵖⴰⵍⵉⵏ ⵏ ⵉⵇⵔⵉⴹⵏ ⴳ ${yb} ⴳ ⵓⵎⴽⴰⵏ ⵏ ${ya}.`,
      gainShort: (k, pa, pb, g) => `ⵎⴰ ⵜⵙⵎⵓⵜⵜⵉⴷ ⵎⴰⵙ ${k} kWh ⴳ ⵡⴰⵙⵙ ⵙ ⵜⵉⵣⵉ ⵏ ⵜⵣⵡⴰⵔⵏⵉⵏ, ${pb} % ⵏ ⵓⵙⵢⴰⴼⵓ ⴰⴷ ⵉⵜⵜⵓⵙⵎⵔⴰⵙ ⴳ ⵜⴰⴷⴷⴰⵔⵜ ⴳ ⵓⵎⴽⴰⵏ ⵏ ${pa} %: ${g} ⵢⵓⴳⴳⴰⵔⵏ ⴳ ⵓⵙⴳⴳⵯⴰⵙ.`,
      small: (g) => `ⵓⵔ ⵉⴳⵉ ⵎⴰⵢⴷ ⵉⵎⵇⵇⵓⵔⵏ ⴷⴰ (ⵎⴰⵙ ${g} ⴳ ⵓⵙⴳⴳⵯⴰⵙ): ⵜⵉⵍⵓⵃⵉⵏ ⵏⵏⴽ ⴰⵔ ⵜⵜⵓⵙⵎⵔⴰⵙⵏⵜ ⵎⴰⵙ ⴰⴽⴽⵯ ⴳ ⵜⴰⴷⴷⴰⵔⵜ.`,
    },
    quote: {
      low: (c, lo) => `${c} MAD/Wc: ⴷⴷⴰⵡ ⵉⵜⵉⴳⵏ ⵉⵜⵜⵡⴰⵙⵙⵏⵏ (ⵙⴳ ${lo}). ⵥⵕ ⵎⴰⴷ ⴳⵉⵙ ⵉⵍⵍⴰⵏ.`,
      fair: (c, lo, hi) => `${c} MAD/Wc: ⴳ ⵉⵜⵉⴳⵏ ⵏ ⵓⴳⴰⴷⴰⵣ (${lo} ⴰⵔ ${hi}).`,
      high: (c, lo, hi) => `${c} MAD/Wc: ⴳ ⵓⴼⵍⵍⴰ ⵏ ⵉⵜⵉⴳⵏ ⵏ ⵓⴳⴰⴷⴰⵣ (${lo} ⴰⵔ ${hi}). ⵙⵇⵙⴰ ⵎⴰⵅ, ⵜⵙⵙⵓⵜⵔⴷ ⴰⵜⵉⴳ ⵢⴰⴹⵏ.`,
      over: (c, hi) => `${c} MAD/Wc: ⵏⵏⵉⴳ ⵉⵜⵉⴳⵏ ⵏ ⵓⴳⴰⴷⴰⵣ (${hi}). ⵙⵙⵓⵜⵔ ⵉⵜⵉⴳⵏ ⵢⴰⴹⵏ.`,
      roi: (s, pay) => `ⵖⵓⵔⴽ, ⴰⵜⵉⴳ ⴰ ⴰⴷ ⴰⴽ ⵉⴼⴽ ⵎⴰⵙ ${s} ⵏ ⵓⵔⴱⴰⵃ ⴳ ⵓⵙⴳⴳⵯⴰⵙ. ${pay}.`,
      size: (kw) => `ⵉ ⵜⴼⴰⴽⵜⵓⵔⵜ ⵏⵏⴽ, ⴰⵙⵔⵙ ⵢⵓⴼⵏ ⴳ 25 ⵏ ⵉⵙⴳⴳⵯⵓⵙⴰ ⵉⴳⴰ ${kw}.`,
    },
  },
  en: {
    acceptLanguage: "en,fr",
    mad: "MAD", madWc: "MAD/Wp", madMonth: "MAD/month", kwc: "kWp", tonnes: "t",
    months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    yearLabel: (y) => "Year " + y,
    layers: { satellite: "Satellite", plan: "Map (OSM)" },
    pvgisConnect: "Could not reach the PVGIS service — check your connection and try again.",
    geoUnavailable: "Location is not available on this device. Enter your address.",
    geoLocating: "Locating…",
    geoButton: "Use my location",
    geoOutside: "Your location seems to be outside Morocco. Enter a Moroccan address.",
    myPosition: "My location",
    geoDenied: "Location refused. Allow it in your browser, or enter your address.",
    geoNotFound: "Location not found for now. Enter your address.",
    shareText: (s) => `Solar roof: about ${s} MAD saved a year, according to Wattu.`,
    shareTitle: "My solar estimate — Wattu",
    linkCopied: "Link copied", share: "Share", copyPrompt: "Copy this link:",
    addrNotFound: "Address not found on OpenStreetMap. Try the street and the city.",
    geocodeError: "The address search is not responding. Try again in a moment.",
    cityName: "name_en",
    roofCityHint: (city) => `You picked a city, not an address: zoom in to your house, then “Draw my roof” and click its corners. Until then, the figures are for central ${city}.`,
    searching: "Searching…", estimate: "Estimate",
    quickNoCity: "Pick your city.", quickNoBill: "Enter the electricity amount on your bill, in dirhams.",
    roofSearching: "Looking for the building on OpenStreetMap…",
    roofNone: "No building found at this address on OpenStreetMap. Click “Draw my roof” and place your roof's corners on the map.",
    roofDrawHint: "Click each corner of your roof, then “Done”.",
    roofSrcOsm: "from OpenStreetMap", roofSrcDrawn: "drawn roof",
    panels: (n, plus = "") => `${n}${plus} panels`,
    instSub: (n, m2) => `${n} panel${n > 1 ? "s" : ""} · ${m2} m²`,
    roofInfo: (w, setback) => `${w} Wp panels, ${setback} m margin at the edges, rows spaced to avoid shade.`,
    roofWarn: (have, needed) => `Your roof only fits ${have} of the ${needed} panels of this system.`,
    loading: ["Analysing the sunshine at your address…", "Querying PVGIS (European Commission)…", "Working out your payback…"],
    consumptionHint: (k) => `about ${k} kWh a month`,
    peakpowerHint: (n, w, m2) => `${n} panels of ${w} Wp, ≈ ${m2} m²`,
    capexHint: (v) => `Total investment: ${v}`,
    pvgisFallback: (city) => `⚠ Calculation service briefly unavailable — approximate estimate based on ${{ "Marrakech": "Marrakesh", "Tanger": "Tangier", "Fès": "Fez", "Laâyoune": "Laayoune" }[city] || city}.`,
    years: (y) => `${y} years`,
    finCashNet: (v) => `Year-1 savings: ${v}`,
    amortized: (y) => `Pays back in ${y} years`,
    notAmortized: (n) => `Does not pay back within ${n} years`,
    finLoanSavings: (v, m) => `Solar savings: ${v} MAD/month, less ${m} for upkeep`,
    cashflowPositive: (v) => `Cash-positive from month one: +${v} MAD/month`,
    effortNet: (a, yrs, b) => `Net cost ${a} MAD/month for ${yrs} years, then +${b} MAD/month`,
    rateNote: (r, y) => `${r}% over ${y} years`,
    co2Line: (t, f) => `That is about ${t} t of CO₂ avoided a year (ONEE grid: ${f} kg per kWh).`,
    view3d: "View in 3D", view2d: "2D view", loading3d: "Loading…",
    view3dError: "The 3D view is not available on this device; the 2D view and the figures still hold.",
    hourLabel: (h, m) => `${h}:${String(m).padStart(2, "0")}`, sunDown: "sun down",
    storeysOsm: "from OpenStreetMap", storeysAssumed: "assumed",
    srSummary: (s, bill, capex, pay) => `Estimated savings: ${s} dirhams a year, for a bill of ${bill} a month. Investment: ${capex}. ${pay}.`,
    sayBill: (v) => `${v} MAD a month`, sayDegrees: (a) => `${a} degrees`, sayCost: (v) => `${v} MAD per Wp`,
    aspect: { south: "South", east: "East", west: "West", off: (a, dir) => `${a}° ${dir} of South` },
    verdictGo: (y) => `Worth it: the system pays for itself in ${y}.`,
    verdictMaybe: (y) => `Worth a closer look: the system takes ${y} to pay for itself.`,
    verdictWait: (y) => y ? `Not worth it yet for you: the system takes ${y} to pay for itself.` : "Not worth it for you at this price: the savings do not repay the system.",
    verdictCost: (c) => ` It becomes worth it with a quote under ${c} MAD/Wp`,
    verdictBill: (b) => `, or a bill of at least ${b} a month.`,
    trancheLine: (m, v) => `${m} months out of 12 drop into a cheaper tranche: each solar kWh you use saves you ${v} MAD.`,
    profileHint: (lo, hi) => `Panels produce in daytime. Depending on the answer: ${lo} to ${hi} saved a year.`,
    swh: {
      electricFaster: (s, y, pv) => `Start with hot water: a solar water heater would save about ${s} a year and pay for itself in ${y}, sooner than the panels (${pv}).`,
      electric: (s, y, pv) => `A solar water heater would save about ${s} a year and pay for itself in ${y} (the panels: ${pv}).`,
      electricBill: (k, b) => `It would take about ${k} kWh a month off your consumption: your bill would drop to about ${b}. If you do both, simulate the panels on that bill.`,
      butane: (n, s, y, bottle) => `With butane at ${bottle} a bottle, a solar water heater would save you about ${n} bottles a year (${s}): it pays for itself in ${y}.`,
      butaneLong: (life) => ` That is longer than it lasts (about ${life} years): at the subsidised price, gas stays cheaper.`,
      electricLong: (life) => ` That is longer than it lasts (about ${life} years).`,
      butaneUnsub: (bottle, y) => `Without the state subsidy (about ${bottle} a bottle), it would pay for itself in ${y}.`,
      solar: "Your hot water is already solar: the panels above are for electricity only.",
    },
    midday: {
      now: (pct, v) => `Today, about ${pct} % of your production is used at home. Each kWh used at home is worth about ${v} MAD; the surplus is lost.`,
      nowExport: (pct, v, x) => `Today, about ${pct} % of your production is used at home. Each kWh used at home is worth about ${v} MAD; sold, ${x} MAD, and only up to 20 % of the production.`,
      gain: (k, pa, pb, g, ya, yb) => `By moving about ${k} kWh a day to midday, ${pb} % of your production would be used at home instead of ${pa} %: ${g} more a year, and the system paid back in ${yb} instead of ${ya}.`,
      gainShort: (k, pa, pb, g) => `By moving about ${k} kWh a day to midday, ${pb} % of your production would be used at home instead of ${pa} %: ${g} more a year.`,
      small: (g) => `Little effect here (about ${g} a year): your panels are already almost all used at home.`,
    },
    quote: {
      low: (c, lo) => `${c} MAD/Wp: below usual prices (from ${lo}). Check what is included: panel brand, inverter, meter, warranty.`,
      fair: (c, lo, hi) => `${c} MAD/Wp: within market prices (${lo} to ${hi}).`,
      high: (c, lo, hi) => `${c} MAD/Wp: at the top of the market (${lo} to ${hi}). Ask what justifies it, and get another quote.`,
      over: (c, hi) => `${c} MAD/Wp: above market prices (${hi} at most). Get other quotes.`,
      roi: (s, pay) => `For your home, this quote would save about ${s} a year. ${pay}.`,
      size: (kw) => `For your bill, the best size over 25 years is ${kw}.`,
    },
  },
};
const STR = I18N[LANG];
// A number followed by a Latin unit ("2,5 kWc") is read right to left in
// Arabic and comes out reversed ("kWc 2,5"): isolate it as left-to-right.
const bidi = (s) => LANG === "ar" ? `\u2066${s}\u2069` : s;

// ── Geocoder (Nominatim) ───────────────────────────
const Geocoder = {
  async search(query) {
    if (!query || query.length < 3) return [];
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("q", query);
    url.searchParams.set("format", "json");
    url.searchParams.set("countrycodes", "ma");
    url.searchParams.set("limit", "5");
    url.searchParams.set("addressdetails", "1");
    const res = await fetch(url, {
      headers: { "Accept-Language": STR.acceptLanguage },
    });
    if (!res.ok) throw new Error("Geocoding failed");
    const data = await res.json();
    return data.map(d => ({
      lat: parseFloat(d.lat),
      lon: parseFloat(d.lon),
      label: d.display_name,
      short: this.shortLabel(d),
    }));
  },
  shortLabel(d) {
    const a = d.address || {};
    const parts = [
      a.road || a.pedestrian || a.neighbourhood,
      a.suburb || a.city_district,
      a.city || a.town || a.village || a.county,
    ].filter(Boolean);
    return parts.length ? parts.join(", ") : d.display_name.split(",").slice(0, 2).join(",");
  },
};

// ── PVGIS ──────────────────────────────────────────
// Fetched once per (lat, lon, angle, aspect) at 1 kWc — PVcalc output is
// linear in peakpower, so any system size scales locally with zero network.
const PVGIS = {
  ...PV,   // scale() and the offline fallback, from engine.js
  async fetchPerKw({ lat, lon, angle, aspect }) {
    const params = new URLSearchParams({
      lat: lat.toFixed(4),
      lon: lon.toFixed(4),
      peakpower: "1",
      loss: String(CONFIG.PVGIS_LOSS),
      angle: String(angle),
      aspect: String(aspect),
      mountingplace: CONFIG.PVGIS_MOUNTING,
      outputformat: "json",
    });
    const url = `${CONFIG.PVGIS_WORKER_URL}?${params}`;
    let res;
    try {
      res = await fetch(url);
    } catch (_) {
      throw new Error(STR.pvgisConnect);
    }
    if (!res.ok) {
      // Worker errors carry { error: "<message fr>", status } — surface the message.
      let message = `PVGIS indisponible (HTTP ${res.status})`;
      try {
        const body = await res.json();
        if (body && body.error) message = body.error;
      } catch (_) { /* non-JSON body — keep generic message */ }
      throw new Error(message);
    }
    const data = await res.json();
    const totals = data?.outputs?.totals?.fixed;
    const monthly = data?.outputs?.monthly?.fixed;
    if (!totals || !monthly) throw new Error("PVGIS: unexpected response");
    return {
      yieldPerKw: totals.E_y,                      // kWh/kWc/year
      monthlyPerKw: monthly.map(m => m.E_m),       // 12 values, kWh/kWc/month
      radiationAnnual: totals["H(i)_y"],           // kWh/m²/year
    };
  },
};

// ── Chart wrappers ─────────────────────────────────
const CHART_INK = "#5A6577", CHART_GRID = "#EEF1F5";
const Chart_ = {
  // Brand type on every chart; called once Chart.js is there.
  init() {
    if (typeof Chart === "undefined" || !Chart.defaults) return;
    Chart.defaults.font.family = getComputedStyle(document.documentElement).getPropertyValue("--w-font-ui").trim() || "system-ui";
    Chart.defaults.color = CHART_INK;
  },
  monthly: null,
  cashflow: null,

  renderMonthly(monthlyKwh) {
    const ctx = document.getElementById("monthly-chart").getContext("2d");
    if (this.monthly) this.monthly.destroy();
    this.monthly = new Chart(ctx, {
      type: "bar",
      data: {
        labels: STR.months,
        datasets: [{
          data: monthlyKwh,
          backgroundColor: (c) => {
            // Sunrise gradient down each bar
            const { chartArea, ctx: g } = c.chart;
            if (!chartArea) return "#FF6B35";
            const grad = g.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
            grad.addColorStop(0, "#FFB347");
            grad.addColorStop(1, "#FF6B35");
            return grad;
          },
          borderRadius: 6,
          maxBarThickness: 34,
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { callbacks: {
          label: (c) => bidi(`${Math.round(c.parsed.y)} kWh`),
        }}},
        scales: {
          x: { grid: { display: false }, border: { display: false }, ticks: { color: CHART_INK } },
          y: { grid: { color: CHART_GRID }, border: { display: false }, ticks: { color: CHART_INK, callback: v => bidi(v + " kWh") } },
        },
      },
    });
  },

  renderCashflow(cashflow) {
    const ctx = document.getElementById("cashflow-chart").getContext("2d");
    if (this.cashflow) this.cashflow.destroy();
    this.cashflow = new Chart(ctx, {
      type: "line",
      data: {
        labels: cashflow.map(c => STR.yearLabel(c.year)),
        datasets: [{
          data: cashflow.map(c => Math.round(c.cumulative)),
          borderColor: "#001F4D",
          borderWidth: 2.5,
          backgroundColor: (c) => {
            const { chartArea, ctx: g } = c.chart;
            if (!chartArea) return "rgba(0,31,77,0.08)";
            const grad = g.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
            grad.addColorStop(0, "rgba(255,107,53,0.22)");
            grad.addColorStop(1, "rgba(0,31,77,0.02)");
            return grad;
          },
          fill: true,
          tension: 0.15,
          pointRadius: 0,
          pointHoverRadius: 4,
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: {
            label: (c) => `${c.parsed.y.toLocaleString(NUM_LOCALE)} ${STR.mad}`,
          }},
        },
        scales: {
          x: { grid: { display: false }, border: { display: false }, ticks: { color: CHART_INK, maxTicksLimit: 8 } },
          y: {
            grid: { color: CHART_GRID },
            border: { display: false },
            ticks: { color: CHART_INK, callback: v => bidi((v/1000).toFixed(0) + "k") },
          },
        },
      },
    });
  },
};

// ── Roof geometry ──────────────────────────────────
// Pure functions on a building footprint. Coordinates are projected to a
// local plane in metres (x east, y north) around the footprint, which is
// accurate to well under 1% at house scale.
const Roof = {
  origin(latlngs) {
    const lat = latlngs.reduce((s, p) => s + p[0], 0) / latlngs.length;
    const lon = latlngs.reduce((s, p) => s + p[1], 0) / latlngs.length;
    return { lat, lon, mx: 111320 * Math.cos(lat * Math.PI / 180), my: 110540 };
  },
  toLocal(latlngs, o) {
    return latlngs.map(([lat, lon]) => [(lon - o.lon) * o.mx, (lat - o.lat) * o.my]);
  },
  toLatLng(pts, o) {
    return pts.map(([x, y]) => [o.lat + y / o.my, o.lon + x / o.mx]);
  },
  // Shoelace formula, m²
  area(pts) {
    let a = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      a += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
    }
    return Math.abs(a) / 2;
  },
  contains(pts, [x, y]) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  },
  distToEdges(pts, [x, y]) {
    let best = Infinity;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, ay] = pts[j], [bx, by] = pts[i];
      const dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
    }
    return best;
  },
  // Every panel position that fits on the roof, rows facing `aspect`
  // (PVGIS convention: 0 = south, -90 = east, 90 = west) at `tilt` degrees.
  // Returns local-metre rectangles, ordered row by row from the sunny edge.
  layout(pts, { aspect = 0, tilt = 0 } = {}) {
    const a = aspect * Math.PI / 180, t = tilt * Math.PI / 180;
    const f = [-Math.sin(a), -Math.cos(a)];   // facing direction (south = [0,-1])
    const u = [Math.cos(a), -Math.sin(a)];    // along the row
    const toUV = ([x, y]) => [x * u[0] + y * u[1], x * f[0] + y * f[1]];
    const fromUV = (uu, vv) => [uu * u[0] + vv * f[0], uu * u[1] + vv * f[1]];
    const W = CONFIG.PANEL_W_M;
    const depth = CONFIG.PANEL_L_M * Math.cos(t);
    const shadow = CONFIG.PANEL_L_M * Math.sin(t) / Math.tan(CONFIG.ROW_SHADOW_SUN_ELEV_DEG * Math.PI / 180);
    const pitch = depth + shadow;
    const sb = CONFIG.ROOF_SETBACK_M;
    const uv = pts.map(toUV);
    const minU = Math.min(...uv.map(p => p[0])), maxU = Math.max(...uv.map(p => p[0]));
    const minV = Math.min(...uv.map(p => p[1])), maxV = Math.max(...uv.map(p => p[1]));
    const ok = (p) => this.contains(pts, p) && this.distToEdges(pts, p) >= sb - 1e-6;
    const panels = [];
    // Start from the sunny edge (largest v = furthest toward the facing direction)
    rows:
    for (let v = maxV - sb; v - depth >= minV + sb - 1e-6; v -= pitch) {
      for (let uu = minU + sb; uu + W <= maxU - sb + 1e-6; uu += W + 0.02) {
        const rect = [fromUV(uu, v), fromUV(uu + W, v), fromUV(uu + W, v - depth), fromUV(uu, v - depth)];
        if (rect.every(ok)) panels.push(rect);
        if (panels.length >= CONFIG.MAX_PANEL_SLOTS) break rows;
      }
    }
    return panels;
  },
  // OSM building around a point: the one containing it, else the nearest
  // within the search radius. Resolves to [[lat, lon], …] or null.
  async findBuilding(lat, lon) {
    const r = CONFIG.BUILDING_SEARCH_RADIUS_M;
    const q = `[out:json][timeout:10];way["building"](around:${r},${lat},${lon});out geom;`;
    const res = await fetch(CONFIG.OVERPASS_URL, {
      method: "POST",
      body: "data=" + encodeURIComponent(q),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
    if (!res.ok) throw new Error("Overpass " + res.status);
    const ways = ((await res.json()).elements || [])
      .filter(e => e.type === "way" && e.geometry && e.geometry.length >= 4)
      .map(e => ({
        w: e.geometry.slice(0, -1).map(g => [g.lat, g.lon]),   // drop the closing vertex
        levels: this.levelsOf(e.tags),
      }));
    if (!ways.length) return null;
    const o = { lat, lon, mx: 111320 * Math.cos(lat * Math.PI / 180), my: 110540 };
    const scored = ways.map(way => {
      const pts = this.toLocal(way.w, o);
      return { ...way, inside: this.contains(pts, [0, 0]), d: this.distToEdges(pts, [0, 0]) };
    });
    const hit = scored.find(s => s.inside) || scored.sort((a, b) => a.d - b.d)[0];
    return { latlngs: hit.w, levels: hit.levels };
  },
  // Storeys from OSM tags (building:levels, else height), or null.
  levelsOf(tags = {}) {
    const n = parseInt(tags["building:levels"], 10);
    if (n >= 1 && n <= 60) return n;
    const h = parseFloat(tags.height);
    if (h >= 2 && h <= 200) return Math.max(1, Math.round(h / CONFIG.STOREY_M));
    return null;
  },
  // Convex hull (monotone chain), counter-clockwise.
  hull(pts) {
    const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = (list) => {
      const h = [];
      for (const q of list) {
        while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop();
        h.push(q);
      }
      h.pop();
      return h;
    };
    return half(p).concat(half([...p].reverse()));
  },
  // Sutherland–Hodgman: the part of `poly` inside the convex CCW polygon `clip`.
  clipConvex(poly, clip) {
    let out = poly;
    for (let i = 0; i < clip.length && out.length; i++) {
      const a = clip[i], b = clip[(i + 1) % clip.length];
      const inside = (q) => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) >= 0;
      const cut = (p1, p2) => {
        const dx = p2[0] - p1[0], dy = p2[1] - p1[1];
        const den = (b[0] - a[0]) * dy - (b[1] - a[1]) * dx;
        const t = ((b[0] - a[0]) * (a[1] - p1[1]) - (b[1] - a[1]) * (a[0] - p1[0])) / (den || 1e-12);
        return [p1[0] + t * dx, p1[1] + t * dy];
      };
      const src = out;
      out = [];
      for (let j = 0; j < src.length; j++) {
        const cur = src[j], prev = src[(j + src.length - 1) % src.length];
        if (inside(cur)) {
          if (!inside(prev)) out.push(cut(prev, cur));
          out.push(cur);
        } else if (inside(prev)) out.push(cut(prev, cur));
      }
    }
    return out;
  },
};

// ── Sun position ───────────────────────────────────
// Elevation and azimuth (degrees, azimuth from north, clockwise) at `lat`
// on day `doy`, `hour` in solar time. Cooper's declination: well under a
// degree off, plenty for a picture of shadows.
const Sun = {
  DAYS: { winter: 355, equinox: 80, summer: 172 },
  position(lat, doy, hour) {
    const rad = Math.PI / 180;
    const decl = 23.44 * Math.sin(2 * Math.PI * (284 + doy) / 365) * rad;
    const H = 15 * (hour - 12) * rad, phi = lat * rad;
    const sinAlt = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(H);
    const alt = Math.asin(sinAlt);
    const cosAz = (Math.sin(decl) - sinAlt * Math.sin(phi)) / (Math.cos(alt) * Math.cos(phi));
    let az = Math.acos(Math.max(-1, Math.min(1, cosAz))) / rad;
    if (H > 0) az = 360 - az;   // afternoon: west of south
    return { alt: alt / rad, az };
  },
};

// ── Map (Leaflet) ──────────────────────────────────
const MapView = {
  map: null,
  marker: null,
  // zoom 18 shows one house; a city picked from the list opens wider so
  // the visitor can find their street.
  set(lat, lon, label, zoom = 18) {
    if (!this.map) {
      this.map = L.map("map", { zoomControl: true, attributionControl: true })
        .setView([lat, lon], zoom);
      // Default: satellite (Esri World Imagery — token-free, roof-level detail
      // so the user recognises their own house). OSM plan as the alternative.
      const satellite = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        {
          maxZoom: 21, maxNativeZoom: 19,   // upscale so a house fills the map
          attribution: "Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics",
        }
      ).addTo(this.map);
      const osm = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 21, maxNativeZoom: 19,
        attribution: "© OpenStreetMap contributors",
      });
      L.control.layers(
        { [STR.layers.satellite]: satellite, [STR.layers.plan]: osm },
        null,
        { position: "topright" }
      ).addTo(this.map);
    } else {
      this.map.setView([lat, lon], zoom);
    }
    if (this.marker) this.marker.remove();
    this.marker = L.marker([lat, lon]).addTo(this.map);
    if (label) {
      const text = document.createElement("span");
      text.textContent = label;   // OSM data: text, never HTML
      this.marker.bindPopup(text);
    }
    this.clearRoof();
    // Fix stale size when shown after being hidden
    setTimeout(() => this.map.invalidateSize(), 100);
  },

  // Roof outline + panels. Layers are kept so each recalc replaces them.
  roofLayer: null,
  panelLayer: null,
  clearRoof() {
    if (this.marker) this.marker.setOpacity(1);
    if (this.roofLayer) this.roofLayer.remove();
    if (this.panelLayer) this.panelLayer.remove();
    this.roofLayer = this.panelLayer = null;
  },
  // panelsLatLng: the proposed installation; slotsLatLng: every other place
  // a panel fits, drawn faintly so the roof's full potential is visible.
  showRoof(latlngs, panelsLatLng, slotsLatLng = [], { fit = false } = {}) {
    if (!this.map) return;
    this.clearRoof();
    this.roofLayer = L.polygon(latlngs, {
      color: "#FF6B35", weight: 2.5, fillColor: "#FF6B35", fillOpacity: 0.12, interactive: false,
    }).addTo(this.map);
    // The outline marks the address; the pin would only hide the panels.
    if (this.marker) this.marker.setOpacity(0);
    const rect = (r, style) => L.polygon(r, { interactive: false, ...style });
    this.panelLayer = L.layerGroup([
      ...slotsLatLng.map(r => rect(r, { color: "#ffffff", weight: 0.8, opacity: 0.85, fillColor: "#4ade80", fillOpacity: 0.35 })),
      ...panelsLatLng.map(r => rect(r, { color: "#bfdbfe", weight: 1, fillColor: "#1e3a8a", fillOpacity: 0.95 })),
    ]).addTo(this.map);
    // Zoom 20 rather than 21: Esri imagery stops at 19, so 21 is very blurry.
    if (fit) this.map.fitBounds(this.roofLayer.getBounds(), { padding: [24, 24], maxZoom: 20 });
  },

  // "Dessiner mon toit": clicks add corners; finish() closes the polygon.
  draw: null,
  startDraw(onDone) {
    if (!this.map) return;
    this.cancelDraw();
    this.clearRoof();
    const pts = [], marks = [];
    const line = L.polyline([], { color: "#FF6B35", weight: 2, dashArray: "4 4", interactive: false }).addTo(this.map);
    const dots = L.layerGroup().addTo(this.map);
    const onClick = (e) => {
      pts.push([e.latlng.lat, e.latlng.lng]);
      line.setLatLngs(pts);
      marks.push(L.circleMarker(e.latlng, { radius: 4, color: "#FF6B35", fillOpacity: 1, interactive: false }).addTo(dots));
      if (this.draw.onChange) this.draw.onChange(pts.length);
    };
    this.map.on("click", onClick);
    this.map.getContainer().classList.add("drawing");
    this.map.doubleClickZoom.disable();
    this.draw = { pts, marks, line, dots, onClick, onDone, onChange: null };
    return this.draw;
  },
  // A finger that slipped: remove the last corner placed.
  undoDraw() {
    if (!this.draw || !this.draw.pts.length) return;
    this.draw.pts.pop();
    this.draw.line.setLatLngs(this.draw.pts);
    this.draw.dots.removeLayer(this.draw.marks.pop());
    if (this.draw.onChange) this.draw.onChange(this.draw.pts.length);
  },
  finishDraw() {
    if (!this.draw) return;
    const { pts, onDone } = this.draw;
    this.cancelDraw();
    if (pts.length >= 3) onDone(pts);
  },
  cancelDraw() {
    if (!this.draw) return;
    const { line, dots, onClick } = this.draw;
    this.map.off("click", onClick);
    line.remove();
    dots.remove();
    this.map.getContainer().classList.remove("drawing");
    this.map.doubleClickZoom.enable();
    this.draw = null;
  },
};

// ── 3D view (MapLibre) ─────────────────────────────
// The roof as a block, the proposed panels tilted on their frames and the
// shadows they cast for a chosen day and solar hour. MapLibre extrudes flat
// prisms only, so each tilted panel is drawn as a stair of thin strips,
// which reads as a slope at house scale. Shadows are drawn on the roof
// (clipped to its convex hull), not on the ground or the neighbours.
const View3D = {
  map: null,
  open: false,
  day: "winter",
  hour: 12,
  storeys: null,   // the visitor's choice; null = OSM's or the default
  _lib: null,

  // MapLibre and its stylesheet, once, checked against their hashes.
  loadLib() {
    if (this._lib) return this._lib;
    this._lib = new Promise((resolve, reject) => {
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = CONFIG.MAPLIBRE_CSS.url;
      css.integrity = CONFIG.MAPLIBRE_CSS.sri;
      document.head.appendChild(css);
      const js = document.createElement("script");
      js.src = CONFIG.MAPLIBRE_JS.url;
      js.integrity = CONFIG.MAPLIBRE_JS.sri;
      js.onload = () => window.maplibregl ? resolve(window.maplibregl) : reject(new Error("maplibre missing"));
      js.onerror = () => { this._lib = null; reject(new Error("maplibre load failed")); };
      document.head.appendChild(js);
    });
    return this._lib;
  },

  storeysNow() {
    return this.storeys || (State.roof && State.roof.levels) ||
      (Copro.on ? Copro.DEFAULT_STOREYS : CONFIG.DEFAULT_STOREYS);
  },

  async show() {
    if (!State.roof) return;
    const btn = $("view3d-btn"), label = $("view3d-label");
    btn.disabled = true;
    label.textContent = STR.loading3d;
    let gl;
    try { gl = await this.loadLib(); }
    catch (e) {
      console.warn("[3d]", e);
      btn.disabled = false;
      label.textContent = STR.view3d;
      UI.setRoofInfo(STR.view3dError);
      return;
    }
    if (!State.roof) { btn.disabled = false; label.textContent = STR.view3d; return; }
    $("map").hidden = true;
    $("map3d").hidden = false;
    $("sun-bar").hidden = false;
    $("roof-legend").hidden = true;   // outline and free places are plan-view marks
    this.open = true;
    try {
      if (!this.map) this.create(gl);
      else this.map.resize();
    } catch (e) {
      // No WebGL (old phone, disabled GPU): back to the plan view.
      console.warn("[3d]", e);
      this.close();
      UI.setRoofInfo(STR.view3dError);
      btn.disabled = false;
      return;
    }
    btn.disabled = false;
    btn.setAttribute("aria-pressed", "true");
    label.textContent = STR.view2d;
    this.update({ frame: true });
  },

  close() {
    if (!this.open) return;
    this.open = false;
    $("map3d").hidden = true;
    $("sun-bar").hidden = true;
    $("map").hidden = false;
    $("roof-legend").hidden = !State.roof;
    $("view3d-label").textContent = STR.view3d;
    $("view3d-btn").setAttribute("aria-pressed", "false");
    if (MapView.map) MapView.map.invalidateSize();
  },

  create(gl) {
    const empty = { type: "FeatureCollection", features: [] };
    const extrusion = (id, color, opacity) => ({
      id, type: "fill-extrusion", source: id,
      paint: {
        "fill-extrusion-color": color,
        "fill-extrusion-base": ["get", "base"],
        "fill-extrusion-height": ["get", "height"],
        "fill-extrusion-opacity": opacity,
      },
    });
    this.map = new gl.Map({
      container: "map3d",
      style: {
        version: 8,
        sources: {
          sat: {
            type: "raster", tileSize: 256, maxzoom: 19,
            tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
            attribution: "Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics",
          },
          building: { type: "geojson", data: empty },
          shadows: { type: "geojson", data: empty },
          panels: { type: "geojson", data: empty },
        },
        layers: [
          { id: "bg", type: "background", paint: { "background-color": "#DCE3EA" } },
          { id: "sat", type: "raster", source: "sat" },
          extrusion("building", "#D9C8A9", 0.95),
          extrusion("shadows", "#0A1628", 0.42),
          extrusion("panels", "#1E3A8A", 1),
        ],
      },
      maxZoom: 21, maxPitch: 60,
      attributionControl: { compact: true },
    });
    this.map.addControl(new gl.NavigationControl({ visualizePitch: true }), "top-left");
    this.map.on("error", (e) => console.warn("[3d]", e && e.error));
    this._ready = new Promise(r => this.map.once("load", r));
  },

  // The roof, the proposed panels and the shadows they cast on it, in the
  // roof's local metres. Shared by this view and the AR models (ar.js).
  geometry() {
    const info = UI.roofLayout();
    if (!info) return null;
    const p = State.params, rad = Math.PI / 180;
    const roofH = this.storeysNow() * CONFIG.STOREY_M;
    const needed = Sizing.panels(p.peakpower);
    const panels = info.panels.slice(0, needed);
    const rise = CONFIG.PANEL_L_M * Math.sin(p.angle * rad);
    const front = CONFIG.RACK_FRONT_M;
    const roofPts = Roof.toLocal(State.roof.latlngs, info.o);
    const sun = Sun.position(info.o.lat, Sun.DAYS[this.day], this.hour);
    const shadows = [];
    if (sun.alt > 1) {
      // Away from the sun, h / tan(elevation) metres for a point h above the roof.
      const k = 1 / Math.tan(sun.alt * rad);
      const d = [-Math.sin(sun.az * rad), -Math.cos(sun.az * rad)];
      const off = (q, h) => [q[0] + d[0] * h * k, q[1] + d[1] * h * k];
      const hull = Roof.hull(roofPts);
      for (const [A, B, C, D] of panels) {
        const quad = [off(A, front), off(B, front), off(C, front + rise), off(D, front + rise)];
        const onRoof = Roof.clipConvex(Roof.hull(quad), hull);
        if (onRoof.length >= 3) shadows.push(onRoof);
      }
    }
    return { o: info.o, sun, roofH, roofPts, panels, rise, front, shadows };
  },

  // The same as GeoJSON for MapLibre, in [lon, lat].
  features() {
    const g = this.geometry();
    if (!g) return null;
    const { sun, roofH, roofPts, rise, front } = g;
    const ring = (pts) => { const ll = Roof.toLatLng(pts, g.o).map(([la, lo]) => [lo, la]); return [[...ll, ll[0]]]; };
    const feat = (pts, base, height) => ({ type: "Feature", properties: { base, height }, geometry: { type: "Polygon", coordinates: ring(pts) } });
    const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

    // Corners A, B: the low front edge (toward the sun); D, C: the back.
    const N = rise > 0 ? 10 : 1;
    const strips = [];
    for (const [A, B, C, D] of g.panels) {
      for (let i = 0; i < N; i++) {
        const s0 = i / N, s1 = (i + 1) / N;
        const z0 = roofH + front + rise * s0;
        strips.push(feat([lerp(A, D, s0), lerp(B, C, s0), lerp(B, C, s1), lerp(A, D, s1)], z0, z0 + rise / N + 0.05));
      }
    }
    const shadows = g.shadows.map(s => feat(s, roofH + 0.02, roofH + 0.05));
    return {
      sun, roofH,
      building: { type: "FeatureCollection", features: [feat(roofPts, 0, roofH)] },
      panels: { type: "FeatureCollection", features: strips },
      shadows: { type: "FeatureCollection", features: shadows },
    };
  },

  async update({ frame = false } = {}) {
    if (!this.open || !this.map) return;
    this.renderControls();
    await this._ready;
    if (!this.open) return;
    const f = this.features();
    if (!f) { this.close(); return; }
    for (const id of ["building", "panels", "shadows"]) this.map.getSource(id).setData(f[id]);
    // Shading follows the sun, never so low that the roof goes dark.
    if (f.sun.alt > 1) this.map.setLight({ anchor: "map", position: [1.5, f.sun.az, Math.min(60, 90 - f.sun.alt)], intensity: 0.4 });
    if (frame) {
      const ll = State.roof.latlngs;
      const lons = ll.map(q => q[1]), lats = ll.map(q => q[0]);
      const bounds = [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]];
      const cam = this.map.cameraForBounds(bounds, { padding: 40 });
      if (!cam) return;   // no room to fit (container not laid out)
      const zoom = Math.min(cam.zoom - 1, 20), pitch = 45;
      // MapLibre centres the view on the ground; the subject is the roof,
      // roofH higher, so the ground point is pushed down by most of that
      // height on screen. Bearing: facing the panels, three-quarter angle.
      const pxPerM = 512 * 2 ** zoom / (40075016.686 * Math.cos(cam.center.lat * Math.PI / 180));
      this.map.easeTo({
        center: cam.center, zoom, pitch, bearing: State.params.aspect - 25, duration: 0,
        offset: [0, 0.6 * f.roofH * pxPerM * Math.sin(pitch * Math.PI / 180)],
      });
    }
  },

  renderControls() {
    document.querySelectorAll("#sun-bar .seg-btn").forEach(b => {
      const on = b.dataset.day === this.day;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", String(on));
    });
    const h = Math.floor(this.hour), m = Math.round((this.hour - h) * 60);
    const info = State.roof ? Roof.origin(State.roof.latlngs) : null;
    const down = info && Sun.position(info.lat, Sun.DAYS[this.day], this.hour).alt <= 1;
    $("sun-hour-val").textContent = STR.hourLabel(h, m) + (down ? " · " + STR.sunDown : "");
    $("sun-hour").setAttribute("aria-valuetext", $("sun-hour-val").textContent);
    const n = this.storeysNow();
    $("storeys-val").textContent = String(n);
    $("storeys-minus").disabled = n <= 1;
    $("storeys-plus").disabled = n >= CONFIG.MAX_STOREYS;
    $("storeys-src").textContent = this.storeys ? "" : (State.roof && State.roof.levels ? STR.storeysOsm : STR.storeysAssumed);
  },

  init() {
    $("view3d-btn").addEventListener("click", () => {
      if (this.open) { this.close(); return; }
      Analytics.once("param_change:view_3d", "param_change", { field: "view_3d" });
      this.show();
    });
    document.querySelectorAll("#sun-bar .seg-btn").forEach(b => b.addEventListener("click", () => {
      Analytics.once("param_change:sun_day", "param_change", { field: "sun_day" });
      this.day = b.dataset.day;
      this.update();
    }));
    const hourSoon = debounce(() => this.update(), 60);
    $("sun-hour").addEventListener("input", (e) => {
      Analytics.once("param_change:sun_hour", "param_change", { field: "sun_hour" });
      this.hour = parseFloat(e.target.value);
      this.renderControls();
      hourSoon();
    });
    const step = (dn) => {
      Analytics.once("param_change:storeys", "param_change", { field: "storeys" });
      this.storeys = Math.max(1, Math.min(CONFIG.MAX_STOREYS, this.storeysNow() + dn));
      this.update();
      if (Copro.on) UI.recalc();   // the building mode splits the roof by storey
    };
    $("storeys-minus").addEventListener("click", () => step(-1));
    $("storeys-plus").addEventListener("click", () => step(1));
    // The PDF shows the plan view: a WebGL canvas does not print reliably.
    window.addEventListener("beforeprint", () => this.close());
  },
};

// ── UI ─────────────────────────────────────────────
const State = {
  location: null,   // { lat, lon, label }
  params: {
    bill: 500,      // MAD/month — the primary user input (the city pages' reference home)
    peakpower: 3,
    angle: CONFIG.DEFAULT_ANGLE,
    aspect: CONFIG.DEFAULT_ASPECT,
    cost: CONFIG.DEFAULT_COST_MAD_PER_WC,
    exportAllowed: false,
    profile: CONFIG.DEFAULT_PROFILE,   // who is home in daytime (engine.js › SELF_USE_PROFILES)
    tariffRise: CONFIG.TARIFF_INFLATION_YR, // yearly ONEE price rise, one of CONFIG.TARIFF_RISE_OPTIONS
    midday: [],       // appliances run at midday (« Faites tourner à midi »): engine.js › LoadShift.APPLIANCES
    waterHeat: null,  // how the home heats water: "electric" | "butane" | "solar" | null (not asked yet)
  },
  sizeAuto: true,   // auto-recommend peakpower from the bill until user overrides
  sizeMode: "best", // which of the two proposed sizes: "best" (most value) or "quick" (shortest payback)
  options: null,    // { quick, best } for the current bill, roof and price
  billTouched: false, // until the visitor sets their bill, the headline says which bill it assumes
  candidates: [],   // every geocoder match for the last typed address
  roof: null,       // { latlngs, src: "osm" | "drawn" } — building footprint, if known
  roofSearch: 0,    // id of the latest building lookup, so a stale one is ignored
  pvSeq: 0,         // id of the latest PVGIS request, so a late older one is dropped
  pvPendingKey: null, // key of the PVGIS request in flight, so it is not sent twice
  pvFitRoof: false, // a recalc that waited on that request wanted the map fitted to the roof
  lastPvKey: null,
  lastPerKw: null,  // cached 1 kWc PVGIS response for current (loc, angle, aspect)
  heroAnimated: false,
  savings: 0,       // last annual savings shown, for the share text
};

const $ = (id) => document.getElementById(id);
// Picked as a city, not an address: its centre is nobody's roof.
// `centre` says so for a city opened from a link.
const isCityCentre = (loc) => loc.src === "city" || loc.src === "quick" || !!loc.centre;

const UI = {
  init() {
    // Step 1
    $("address-form").addEventListener("submit", (e) => {
      e.preventDefault();
      this.handleAddressSubmit();
    });
    $("address-input").addEventListener("input", () => Analytics.once("address_input", "address_input"));

    // City and bill first: a chip or the list picks the city, the form
    // sends both. The address form below it is the optional, roof-exact way.
    document.querySelectorAll(".chip").forEach(chip => {
      chip.addEventListener("click", () => {
        this.pickQuickCity({ lat: parseFloat(chip.dataset.lat), lon: parseFloat(chip.dataset.lon), label: chip.dataset.label }, chip);
      });
    });
    $("quick-city-other").addEventListener("change", (e) => {
      const c = this._cityList && this._cityList[e.target.value];
      this.pickQuickCity(c ? { lat: c.lat, lon: c.lon, label: c.name } : null, null);
    });
    $("quick-bill").addEventListener("input", () => {
      Analytics.once("param_change:quick_bill", "param_change", { field: "quick_bill" });
      $("quick-error").hidden = true;
    });
    $("quick-form").addEventListener("submit", (e) => {
      e.preventDefault();
      this.handleQuickSubmit();
    });
    this.loadCities();

    // Step 2 params
    const recalcSoon = debounce(() => this.recalc(), 300);
    ["peakpower", "angle", "aspect", "cost"].forEach(id => {
      const input = $(id);
      input.addEventListener("input", () => {
        // once() per field: a slider fires continuously, and what we want to
        // know is whether anyone touches it at all, not how many pixels.
        Analytics.once("param_change:" + id, "param_change", { field: id });
        State.params[id] = parseFloat(input.value);
        if (id === "peakpower") this.setSizeAuto(false);
        this.renderParamLabels();
        if (id === "angle" || id === "aspect") recalcSoon();
        else this.recalc();
      });
    });
    // Roof: draw / finish / clear
    $("roof-draw-btn").addEventListener("click", () => {
      Analytics.once("roof_draw", "roof", { src: "draw_start" });
      View3D.close();   // corners are placed on the plan view
      const d = MapView.startDraw((pts) => {
        State.roof = { latlngs: pts, src: "drawn" };
        Analytics.track("roof", { src: "drawn" });
        // A city picked from the list stood in for the address: the roof
        // now says where the house is, so production is fetched there.
        if (isCityCentre(State.location)) {
          const o = Roof.origin(pts);
          State.location = { ...State.location, lat: o.lat, lon: o.lon };
          $("coords-label").textContent = coordsText(o.lat, o.lon);
        }
        this.setRoofDrawing(false);
        this.recalc({ fitRoof: true });
      });
      if (!d) return;
      d.onChange = (n) => {
        $("roof-done-btn").disabled = n < 3;
        $("roof-undo-btn").disabled = n < 1;
      };
      this.setRoofDrawing(true);
    });
    $("roof-undo-btn").addEventListener("click", () => MapView.undoDraw());
    $("roof-done-btn").addEventListener("click", () => MapView.finishDraw());
    $("roof-cancel-btn").addEventListener("click", () => {
      MapView.cancelDraw();
      this.setRoofDrawing(false);
      this.recalc();
    });

    $("size-auto-reset").addEventListener("click", () => {
      Analytics.once("param_change:size_reset", "param_change", { field: "size_reset" });
      this.setSizeAuto(true);
      this.recalc();
    });
    document.querySelectorAll(".rise-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        Analytics.once("param_change:rise", "param_change", { field: "rise" });
        State.params.tariffRise = parseFloat(chip.dataset.rise) / 100;
        this.syncChoices();
        this.recalc();
      });
    });
    document.querySelectorAll(".midday-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        Analytics.once("param_change:midday", "param_change", { field: "midday" });
        const k = chip.dataset.load, m = State.params.midday;
        State.params.midday = m.includes(k) ? m.filter(x => x !== k) : [...m, k];
        this.syncChoices();
        this.renderMidday();
      });
    });
    document.querySelectorAll(".swh-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        Analytics.once("param_change:water_heat", "param_change", { field: "water_heat" });
        State.params.waterHeat = chip.dataset.swh;
        this.syncChoices();
        this.renderWaterHeater();
        this.renderMidday();
      });
    });
    $("export-toggle").addEventListener("change", (e) => {
      Analytics.once("param_change:export", "param_change", { field: "export" });
      State.params.exportAllowed = e.target.checked;
      this.recalc();
    });

    // Bill — slider + presets
    $("bill").addEventListener("input", () => {
      Analytics.once("param_change:bill", "param_change", { field: "bill" });
      State.billTouched = true;
      State.params.bill = parseFloat($("bill").value);
      this.syncBillPresets();
      this.renderParamLabels();
      recalcSoon();
    });
    document.querySelectorAll(".bill-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        Analytics.once("param_change:bill_chip", "param_change", { field: "bill_chip" });
        State.billTouched = true;
        State.params.bill = parseFloat(chip.dataset.bill);
        $("bill").value = State.params.bill;
        this.syncBillPresets();
        this.renderParamLabels();
        this.recalc();
      });
    });

    // « En journée, quelqu'un est à la maison ? »
    document.querySelectorAll(".profile-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        Analytics.once("param_change:profile", "param_change", { field: "profile" });
        State.params.profile = chip.dataset.profile;
        this.syncChoices();
        this.recalc();
      });
    });
    // The two proposed sizes: picking one returns to automatic sizing.
    document.querySelectorAll(".size-opt").forEach(btn => {
      btn.addEventListener("click", () => {
        Analytics.once("param_change:size_mode", "param_change", { field: "size_mode" });
        State.sizeMode = btn.dataset.size;
        this.setSizeAuto(true);
        this.syncChoices();
        this.recalc();
      });
    });
    // A quote in hand
    $("quote-form").addEventListener("submit", (e) => {
      e.preventDefault();
      Analytics.once("param_change:quote_check", "param_change", { field: "quote_check" });
      this.renderQuote();
    });
    $("quote-apply").addEventListener("click", () => {
      Analytics.once("param_change:quote_apply", "param_change", { field: "quote_apply" });
      const q = this.readQuote();
      if (!q) return;
      // Through the sliders, so the values are clamped to their ranges.
      $("peakpower").value = q.kw;
      $("cost").value = q.perWc;
      State.params.peakpower = parseFloat($("peakpower").value);
      State.params.cost = parseFloat($("cost").value);
      this.setSizeAuto(false);
      this.renderParamLabels();
      this.recalc();
      $("location-label").focus({ preventScroll: false });
    });

    // « c'est la vôtre ? » under the headline: take the visitor to the bill.
    $("hero-bill-btn").addEventListener("click", () => {
      Analytics.once("param_change:bill_ask", "param_change", { field: "bill_ask" });
      const block = document.querySelector(".bill-block");
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      block.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
      $("bill").focus({ preventScroll: true });
      block.classList.remove("flash");
      void block.offsetWidth;   // restart the highlight
      block.classList.add("flash");
    });

    // Back, in the page or the browser's (Android's back gesture included),
    // returns to the address. Entering the results from the address pushes
    // a history entry (syncUrl push); a shared link opens without one, so
    // Back there still leads to wherever the link was.
    $("back-btn").addEventListener("click", () => {
      if (history.state && history.state.wattu === "results") { history.back(); return; }
      this.leaveResults();
      try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* ignore */ }
    });
    window.addEventListener("popstate", () => {
      const inResults = $("step2").classList.contains("active");
      const hasEstimate = new URLSearchParams(location.hash.slice(1)).has("lat");
      // "#about" (Méthode) is an in-page anchor, not a way out of the results.
      if (inResults && !location.hash) this.leaveResults();
      else if (!inResults && hasEstimate) this.restoreFromUrl();
    });
    $("city-select").addEventListener("change", (e) => {
      const c = this._cityList && this._cityList[e.target.value];
      if (!c) return;
      e.target.value = "";   // back on this page, the same city can be picked again
      State.candidates = [];
      this.setLocationAndGo({ lat: c.lat, lon: c.lon, label: c.name, src: "city" });
    });
    $("geo-btn").addEventListener("click", () => this.useMyPosition());
    $("share-btn").addEventListener("click", () => this.share());
    $("print-btn").addEventListener("click", () => window.print());
    $("print-btn-2").addEventListener("click", () => window.print());
    this.syncUrlSoon = debounce(() => this.syncUrl(), 400);

    this.renderParamLabels();
    this.restoreFromUrl();
  },

  setSizeAuto(on) {
    State.sizeAuto = on;
    $("size-auto-badge").hidden = !on;
    $("size-auto-reset").hidden = on;
  },

  // Pressed state of the daytime chips and of the two sizes.
  syncChoices() {
    document.querySelectorAll(".profile-chip").forEach(c => {
      const on = c.dataset.profile === State.params.profile;
      c.classList.toggle("active", on);
      c.setAttribute("aria-pressed", String(on));
    });
    document.querySelectorAll(".rise-chip").forEach(c => {
      const on = Math.abs(parseFloat(c.dataset.rise) / 100 - State.params.tariffRise) < 1e-9;
      c.classList.toggle("active", on);
      c.setAttribute("aria-pressed", String(on));
    });
    // No electric water heater to move when the water is heated otherwise.
    const noHeater = State.params.waterHeat === "butane" || State.params.waterHeat === "solar";
    if (noHeater) State.params.midday = State.params.midday.filter(k => k !== "heater");
    document.querySelectorAll(".midday-chip").forEach(c => {
      const on = State.params.midday.includes(c.dataset.load);
      c.hidden = noHeater && c.dataset.load === "heater";
      c.classList.toggle("active", on);
      c.setAttribute("aria-pressed", String(on));
    });
    document.querySelectorAll(".swh-chip").forEach(c => {
      const on = c.dataset.swh === State.params.waterHeat;
      c.classList.toggle("active", on);
      c.setAttribute("aria-pressed", String(on));
    });
    document.querySelectorAll(".size-opt").forEach(b => {
      const on = State.sizeAuto && b.dataset.size === State.sizeMode;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", String(on));
    });
  },

  // « Et l'eau chaude ? »: a solar water heater against the home's electric
  // or butane one (engine.js › WaterHeater), next to the panels' payback.
  renderWaterHeater() {
    const src = State.params.waterHeat;
    $("swh-result").hidden = !src;
    if (!src) return;
    const W = STR.swh, verdict = $("swh-verdict"), detail = $("swh-detail");
    const yrs = (y) => isFinite(y) ? STR.years(fmtDec(y), y) : "—";
    // The panels' payback, or « non amorti sur 25 ans » past their lifetime.
    const pvYrs = (y) => {
      if (ROI.paysBack(y)) return STR.years(fmtDec(y), y);
      const t = STR.notAmortized(CONFIG.LIFETIME_YR);
      return t.charAt(0).toLocaleLowerCase(document.documentElement.lang || undefined) + t.slice(1);
    };
    detail.hidden = src === "solar";
    if (src === "solar") {
      verdict.textContent = W.solar;
      verdict.className = "quote-verdict fair";
      return;
    }
    const r = WaterHeater.compute({ source: src, monthlyKwh: Tariff.kwhFromBill(State.params.bill) });
    if (src === "electric") {
      const pv = State.pvPaybackYr;
      // « Start with hot water » only when the heater pays back within its
      // own lifetime, and sooner than the panels (or they never do).
      const pays = ROI.paysBack(r.paybackYr, CONFIG.SWH_LIFETIME_YR);
      const faster = pays && (!ROI.paysBack(pv) || r.paybackYr < pv);
      verdict.textContent = (faster ? W.electricFaster : W.electric)(fmtMAD(r.savedMAD), yrs(r.paybackYr), pvYrs(pv))
        + (pays ? "" : W.electricLong(CONFIG.SWH_LIFETIME_YR));
      verdict.className = "quote-verdict " + (faster ? "fair" : "low");
      detail.textContent = W.electricBill(fmtNum(r.savedKwh / 12), fmtMAD(r.billAfterMAD));
    } else {
      const long = !ROI.paysBack(r.paybackYr, CONFIG.SWH_LIFETIME_YR);
      verdict.textContent = W.butane(fmtNum(r.bottles), fmtMAD(r.savedMAD), yrs(r.paybackYr), fmtMAD(CONFIG.BUTANE_BOTTLE_MAD))
        + (long ? W.butaneLong(CONFIG.SWH_LIFETIME_YR) : "");
      verdict.className = "quote-verdict " + (long ? "low" : "fair");
      detail.textContent = W.butaneUnsub(fmtMAD(CONFIG.BUTANE_BOTTLE_UNSUBSIDISED_MAD), yrs(r.paybackUnsubsidisedYr));
    }
  },

  // « Faites tourner à midi »: what this system's surplus is worth, and
  // what running the chosen appliances at midday adds (engine.js › LoadShift).
  // Advice only: the estimate above stays on the daytime answer.
  renderMidday() {
    const a = State.midday;
    if (!a) return;
    const p = State.params, M = STR.midday;
    const pct = (r) => fmtNum(Math.round(r * 100));
    const v = fmtDec(Math.round(a.roi.selfKwhValueMAD * 100) / 100, { digits: 2 });
    $("midday-now").textContent = p.exportAllowed
      ? M.nowExport(pct(a.roi.selfRatio), v, fmtDec(CONFIG.EXPORT_PRICE_MAD_PER_KWH, { digits: 2 }))
      : M.now(pct(a.roi.selfRatio), v);
    this.syncChoices();
    const chosen = p.midday;
    $("midday-result").hidden = chosen.length === 0;
    if (!chosen.length) return;
    const r = LoadShift.compute({ ...a.args, appliances: chosen });
    const yrs = (y) => isFinite(y) ? STR.years(fmtDec(y), y) : "—";
    const gain = fmtMAD(Math.round(r.gainMAD / 10) * 10);
    const verdict = $("midday-verdict");
    const small = r.gainMAD < CONFIG.LOAD_SHIFT_SMALL_GAIN_MAD;
    // The kWh that actually move (capped), and paybacks only when both are
    // within the panels' lifetime: never « 23 ans au lieu de 39 ».
    const k = fmtDec(r.movedKwhDay), pa = pct(r.selfRatioBefore), pb = pct(r.selfRatioAfter);
    verdict.textContent = small ? M.small(gain)
      : ROI.paysBack(r.paybackBefore) && ROI.paysBack(r.paybackAfter)
        ? M.gain(k, pa, pb, gain, yrs(r.paybackBefore), yrs(r.paybackAfter))
        : M.gainShort(k, pa, pb, gain);
    verdict.className = "quote-verdict " + (small ? "low" : "fair");
  },

  // The quote typed in the form, or null: { kw, priceMAD, perWc, level }.
  readQuote() {
    const kw = parseFloat($("quote-kw").value), priceMAD = parseFloat($("quote-price").value);
    const q = Quote.check({ kw, priceMAD });
    return q ? { kw, priceMAD, ...q } : null;
  },
  renderQuote() {
    const q = this.readQuote();
    if (!q || !State.lastPerKw) { $("quote-result").hidden = true; return; }
    const c = fmtDec(q.perWc), lo = fmtDec(CONFIG.COST_LOW_MAD_PER_WC, { trim: true });
    const fair = fmtDec(CONFIG.COST_FAIR_MAD_PER_WC, { trim: true }), hi = fmtDec(CONFIG.COST_HIGH_MAD_PER_WC, { trim: true });
    const Q = STR.quote;
    const verdict = $("quote-verdict");
    verdict.textContent = q.level === "low" ? Q.low(c, lo) : q.level === "fair" ? Q.fair(c, lo, fair)
      : q.level === "high" ? Q.high(c, fair, hi) : Q.over(c, hi);
    verdict.className = "quote-verdict " + q.level;
    const p = State.params;
    const roi = ROI.compute({
      pv: PVGIS.scale(State.lastPerKw, q.kw), monthlyConsumption: Tariff.kwhFromBill(p.bill),
      capexMAD: q.priceMAD, exportAllowed: p.exportAllowed, profile: p.profile, tariffRise: p.tariffRise,
    });
    // A payback past the panels' lifetime is no payback at all (as in the results).
    $("quote-roi").textContent = Q.roi(fmtMAD(roi.annualSavingsMAD), ROI.paysBack(roi.paybackYr)
      ? STR.amortized(fmtDec(roi.paybackYr), roi.paybackYr) : STR.notAmortized(CONFIG.LIFETIME_YR));
    const best = State.options && State.options.best.kw;
    $("quote-size").hidden = !(best && Math.abs(best - q.kw) >= 1);
    if (best) $("quote-size").textContent = Q.size(bidi(fmtDec(best, { trim: true }) + " " + STR.kwc));
    $("quote-result").hidden = false;
  },

  // "Utiliser ma position": on a phone, standing at home, this is the most
  // precise address there is — and the roof lookup then lands on the house.
  useMyPosition() {
    this.clearStep1Error();
    if (!("geolocation" in navigator)) {
      this.showStep1Error(STR.geoUnavailable);
      return;
    }
    const btn = $("geo-btn"), label = $("geo-btn-label");
    btn.disabled = true;
    label.textContent = STR.geoLocating;
    const reset = () => { btn.disabled = false; label.textContent = STR.geoButton; };
    navigator.geolocation.getCurrentPosition((pos) => {
      reset();
      const { latitude: lat, longitude: lon } = pos.coords;
      if (!inMorocco(lat, lon)) {
        this.showStep1Error(STR.geoOutside);
        return;
      }
      State.candidates = [];
      this.setLocationAndGo({ lat, lon, label: STR.myPosition, src: "geoloc" });
    }, (err) => {
      reset();
      this.showStep1Error(err.code === 1
        ? STR.geoDenied
        : STR.geoNotFound);
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  },

  // The estimate lives in the URL hash, so it can be shared, bookmarked or
  // reopened as is. A hash never reaches a server, our analytics included.
  // The address label (n) is added only when the visitor shares: otherwise
  // the home address would sit in browser history for nothing.
  syncUrl({ withLabel = false, push = false } = {}) {
    if (!State.location || !$("step2").classList.contains("active")) return;
    const p = State.params, l = State.location;
    const q = new URLSearchParams({
      lat: l.lat.toFixed(5), lon: l.lon.toFixed(5),
      f: p.bill, a: p.angle, o: p.aspect, c: p.cost,
    });
    if (!State.sizeAuto) q.set("p", p.peakpower);
    else if (State.sizeMode === "quick") q.set("s", "q");   // "m" is the building mode's (copro.js)
    if (p.profile !== CONFIG.DEFAULT_PROFILE) q.set("h", p.profile);
    if (p.exportAllowed) q.set("x", "1");
    if (p.tariffRise !== CONFIG.TARIFF_INFLATION_YR) q.set("t", Math.round(p.tariffRise * 100));
    Copro.toUrl(q);
    // A city's centre, with no roof drawn: whoever opens the link must not get
    // the size of whatever building stands there. A city's name is not private.
    const centre = isCityCentre(l) && !State.roof;
    if (centre) q.set("v", "1");
    if ((withLabel || centre) && l.label) q.set("n", l.label.slice(0, 120));
    // Safari throws past ~100 calls in 30 s; a lost update is harmless.
    // replaceState keeps the entry's state, so Back still knows it.
    try {
      if (push) history.pushState({ wattu: "results" }, "", "#" + q.toString());
      else history.replaceState(history.state, "", "#" + q.toString());
    } catch (e) { /* ignore */ }
  },

  restoreFromUrl() {
    const q = new URLSearchParams(location.hash.slice(1));
    const lat = parseFloat(q.get("lat")), lon = parseFloat(q.get("lon"));
    if (!inMorocco(lat, lon)) return;
    // Every value goes through its slider, so it is clamped and snapped
    // to the slider's own range and step.
    const take = (key, id, param) => {
      if (!q.has(key) || !Number.isFinite(parseFloat(q.get(key)))) return;
      $(id).value = q.get(key);
      State.params[param] = parseFloat($(id).value);
    };
    take("f", "bill", "bill");
    take("a", "angle", "angle");
    take("o", "aspect", "aspect");
    take("c", "cost", "cost");
    if (q.has("p")) {
      take("p", "peakpower", "peakpower");
      this.setSizeAuto(false);
    }
    // Links shared before "s" existed carry m=q.
    State.sizeMode = q.get("s") === "q" || q.get("m") === "q" ? "quick" : "best";
    State.params.profile = Object.hasOwn(CONFIG.SELF_USE_PROFILES, q.get("h")) ? q.get("h") : CONFIG.DEFAULT_PROFILE;
    // Only a rise the page offers: a link cannot make up its own.
    const rise = parseFloat(q.get("t")) / 100;
    State.params.tariffRise = CONFIG.TARIFF_RISE_OPTIONS.find(r => Math.abs(r - rise) < 1e-9) ?? CONFIG.TARIFF_INFLATION_YR;
    this.syncChoices();
    State.params.exportAllowed = q.get("x") === "1";
    $("export-toggle").checked = State.params.exportAllowed;
    Copro.fromUrl(q);
    this.syncBillPresets();
    this.renderParamLabels();
    State.candidates = [];
    // A link can carry any text: keep it short and plain so it cannot pass
    // for a message from us (phone numbers, offers…).
    const label = (q.get("n") || "").replace(/[^\p{L}\p{N} ,.'’()-]/gu, "").replace(/(\d[\s.-]*){8,}/g, "").slice(0, 120).trim();
    const centre = q.get("v") === "1";
    this.setLocationAndGo({ lat, lon, label: label || (centre ? coordsText(lat, lon) : ""), src: "link", centre });
  },

  async share() {
    this.syncUrl({ withLabel: true });
    const url = location.href;
    const text = STR.shareText(fmtNum(State.savings));
    const btnLabel = $("share-btn-label");
    try {
      if (navigator.share) {
        await navigator.share({ title: STR.shareTitle, text, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      $("share-btn").classList.add("done");
      btnLabel.textContent = STR.linkCopied;
      setTimeout(() => { $("share-btn").classList.remove("done"); btnLabel.textContent = STR.share; }, 2000);
    } catch (e) {
      if (e && e.name === "AbortError") return;   // share sheet dismissed
      window.prompt(STR.copyPrompt, url);
    }
  },

  showStep1Error(msg) {
    const el = $("step1-error");
    el.textContent = msg;
    el.hidden = false;
  },
  clearStep1Error() { $("step1-error").hidden = true; $("city-fallback").hidden = true; },

  // OpenStreetMap misses many Moroccan addresses (derbs, new lotissements).
  // Rather than a dead end: pick the city, then draw the roof on the map.
  // The list is the city pages' own (data/cities.json); if it cannot be
  // read, the offline fallback cities do.
  async showCityFallback() {
    $("city-fallback").hidden = false;
    await this.loadCities();
  },

  // Fills both city lists: the landing's (« Votre ville… ») and the
  // fallback shown when an address is not found. Loaded once.
  loadCities() {
    this._citiesLoading ??= this._loadCities();
    return this._citiesLoading;
  },
  async _loadCities() {
    let list;
    try {
      // From the site root: /ar/ and /en/ load the same file.
      const res = await fetch("/data/cities.json");
      if (!res.ok) throw new Error("cities " + res.status);
      list = (await res.json()).cities.map(c => ({ name: c[STR.cityName] || c.name, lat: c.lat, lon: c.lon }));
    } catch (e) {
      list = PVGIS.FALLBACK_CITIES.map(c => ({ name: c.name, lat: c.lat, lon: c.lon }));
    }
    list = list.filter(c => inMorocco(c.lat, c.lon)).sort((a, b) => a.name.localeCompare(b.name, LANG));
    this._cityList = list;
    for (const select of [$("city-select"), $("quick-city-other")]) {
      list.forEach((c, i) => {
        const o = document.createElement("option");
        o.value = String(i);
        o.textContent = c.name;
        select.appendChild(o);
      });
    }
  },

  pickQuickCity(city, chip) {
    this._quickCity = city;
    document.querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", String(c === chip)));
    if (chip) $("quick-city-other").value = "";
    $("quick-error").hidden = true;
    if (city && !$("quick-bill").value) $("quick-bill").focus();   // next field
  },

  // The bill typed on the landing, or null. The bill slider clamps it.
  quickBill() {
    const v = parseFloat($("quick-bill").value);
    return Number.isFinite(v) && v > 0 ? v : null;
  },

  applyQuickBill() {
    const v = this.quickBill();
    if (v === null) return;
    $("bill").value = String(v);
    State.params.bill = parseFloat($("bill").value);
    State.billTouched = true;
    this.syncBillPresets();
    this.renderParamLabels();
  },

  handleQuickSubmit() {
    const city = this._quickCity, bill = this.quickBill();
    if (!city || bill === null) {
      const el = $("quick-error");
      el.textContent = city ? STR.quickNoBill : STR.quickNoCity;
      el.hidden = false;
      (city ? $("quick-bill") : document.querySelector(".chip")).focus();
      return;
    }
    State.candidates = [];
    this.setLocationAndGo({ ...city, src: "quick" });
  },

  // Other matches for the typed address, shown in step 2 so a visitor sent
  // to the wrong "Rue de la Liberté" can switch in one tap.
  renderAlternatives(current) {
    const box = $("alt-addresses");
    const others = State.candidates
      .filter(c => c.lat !== current.lat || c.lon !== current.lon).slice(0, 4);
    box.hidden = !others.length;
    box.querySelectorAll("button").forEach(b => b.remove());
    others.forEach(c => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "alt-btn";
      b.textContent = c.short;
      b.title = c.label;
      b.addEventListener("click", () => this.setLocationAndGo({ ...c, src: "alternative" }));
      box.appendChild(b);
    });
  },

  async handleAddressSubmit() {
    this.clearStep1Error();
    const q = $("address-input").value.trim();
    if (!q) return;
    $("estimate-btn").disabled = true;
    $("estimate-btn").textContent = STR.searching;
    try {
      const results = await Geocoder.search(q);
      if (!results.length) {
        // The query itself is never sent — only the fact that it failed.
        Analytics.track("geocode_fail", { src: "no_result" });
        this.showStep1Error(STR.addrNotFound);
        this.showCityFallback();
        return;
      }
      State.candidates = results;
      await this.setLocationAndGo(results[0]);
    } catch (e) {
      Analytics.track("geocode_fail", { src: "error" });
      this.showStep1Error(STR.geocodeError);
      this.showCityFallback();
    } finally {
      $("estimate-btn").disabled = false;
      $("estimate-btn").textContent = STR.estimate;
    }
  },

  async setLocationAndGo(loc) {
    // Activation — the single most important number in the funnel: how many
    // visitors get an actual estimate. Coordinates are coarsened to ~11 km
    // and the typed address is never transmitted.
    Analytics.setStep(2);
    Analytics.track("estimate", {
      src: loc.src || "typed",
      lat: Analytics.coarse(loc.lat),
      lon: Analytics.coarse(loc.lon),
    });
    const fromLanding = $("step1").classList.contains("active");
    if (fromLanding) this.applyQuickBill();   // typed on the landing, whatever the route
    State.location = loc;
    this.renderAlternatives(loc);
    State.heroAnimated = false;   // replay the count-up for a new address
    this.goToStep(2);
    if (fromLanding && loc.src !== "link") this.syncUrl({ push: true });
    $("location-label").textContent = loc.label || `${loc.lat.toFixed(3)}, ${loc.lon.toFixed(3)}`;
    // The results' heading takes the focus: the button pressed is gone, and
    // a screen reader now says where the estimate is for.
    $("location-label").focus({ preventScroll: true });
    $("coords-label").textContent = coordsText(loc.lat, loc.lon);
    MapView.cancelDraw();
    this.setRoofDrawing(false);
    State.roof = null;
    State.pvFitRoof = false;   // the previous address's roof is gone
    // A new building: its own height, or the default (a shared link keeps its own).
    View3D.storeys = loc.src === "link" ? Copro.linkStoreys : null;
    if (isCityCentre(loc)) {
      // A city centre is nobody's roof: no building lookup, the visitor
      // finds the house and draws it.
      MapView.set(loc.lat, loc.lon, loc.label, 15);
      State.roofSearch++;
      this.setRoofInfo(STR.roofCityHint(loc.label));
    } else {
      MapView.set(loc.lat, loc.lon, loc.label);
      this.detectRoof(loc);   // runs alongside the PVGIS call; recalcs when it lands
    }
    await this.recalc({ force: true });
  },

  // Look up the building under the address in OpenStreetMap. Never blocks
  // the estimate: if it fails or finds nothing, the user can draw the roof.
  async detectRoof(loc) {
    const id = ++State.roofSearch;
    this.setRoofInfo(STR.roofSearching);
    let found = null;
    try { found = await Roof.findBuilding(loc.lat, loc.lon); }
    catch (e) { console.warn("[roof] building lookup failed", e); }
    if (id !== State.roofSearch || State.location !== loc) return;   // superseded
    if (State.roof && State.roof.src === "drawn") return;              // user drew meanwhile
    Analytics.track("roof", { src: found ? "osm" : "none" });
    if (found) {
      State.roof = { latlngs: found.latlngs, levels: found.levels, src: "osm" };
      this.recalc({ fitRoof: true });
    } else {
      this.setRoofInfo(STR.roofNone);
    }
  },

  // Text only, with an optional warning in front: never parsed as HTML.
  setRoofInfo(text, warn = "") {
    const el = $("roof-info");
    el.textContent = text;
    if (warn) {
      const w = document.createElement("span");
      w.className = "roof-warn";
      w.textContent = warn;
      el.prepend(w, " ");
    }
  },

  setRoofDrawing(on) {
    $("roof-draw-btn").hidden = on;
    $("roof-done-btn").hidden = !on;
    $("roof-undo-btn").hidden = !on;
    $("roof-cancel-btn").hidden = !on;
    $("roof-done-btn").disabled = true;
    $("roof-undo-btn").disabled = true;
    if (on) this.setRoofInfo(STR.roofDrawHint);
  },

  // Footprint area and the panels that fit for the current tilt/orientation.
  roofLayout() {
    if (!State.roof) return null;
    const { latlngs } = State.roof;
    const o = Roof.origin(latlngs);
    const pts = Roof.toLocal(latlngs, o);
    const panels = Roof.layout(pts, { aspect: State.params.aspect, tilt: State.params.angle });
    return {
      o, panels,
      areaM2: Roof.area(pts),
      capacityKw: panels.length * CONFIG.PANEL_KWP,
      capped: panels.length >= CONFIG.MAX_PANEL_SLOTS,
    };
  },

  // Roof card: map overlay, potential score, stat tiles. `m` carries the
  // numbers the score needs (target size, yield, payback).
  renderRoof(info, m, { fit = false } = {}) {
    const on = !!info;
    ["roof-summary", "roof-stats", "view3d-btn", "ar-btn"].forEach(id => { $(id).hidden = !on; });
    $("roof-legend").hidden = !on || View3D.open;
    if (!on) { View3D.close(); return; }
    View3D.update();   // follows size, tilt and orientation while open
    const p = State.params;
    const needed = Sizing.panels(p.peakpower);
    const toLL = r => Roof.toLatLng(r, info.o);
    MapView.showRoof(State.roof.latlngs,
      info.panels.slice(0, needed).map(toLL), info.panels.slice(needed).map(toLL), { fit });

    // Score: three transparent 0–100 notes, explained in the "?" tooltip.
    const clamp = x => Math.max(0, Math.min(100, Math.round(x)));
    const notes = {
      // In a building, the roof note is this flat's share of the roof.
      roof: clamp(100 * (Copro.on ? info.capacityKw / Copro.units() : info.capacityKw) / Math.max(m.targetKw, 0.5)),
      sun: clamp(100 * (m.yieldPerKw - 1200) / (1900 - 1200)),
      roi: isFinite(m.paybackYr) ? clamp(100 * (15 - m.paybackYr) / (15 - 4)) : 0,
    };
    const score = Math.round((notes.roof + notes.sun + notes.roi) / 3);
    const tone = v => v >= 70 ? "good" : v >= 45 ? "fair" : "low";
    $("roof-score").textContent = score;
    const ring = $("roof-ring"), C = 2 * Math.PI * 52;
    ring.style.strokeDasharray = `${C * score / 100} ${C}`;
    ring.setAttribute("class", "ring-fg " + tone(score));
    for (const [k, v] of Object.entries(notes)) {
      const bar = $("bar-" + k);
      bar.style.width = v + "%";
      bar.className = tone(v);
      $("val-" + k).textContent = v;
    }

    const shown = Math.min(needed, info.panels.length);
    $("st-area").textContent = `${fmtNum(info.areaM2)} m²`;
    $("st-area-sub").textContent = State.roof.src === "osm" ? STR.roofSrcOsm : STR.roofSrcDrawn;
    const plus = info.capped ? "+" : "";
    $("st-max").textContent = bidi(`${fmtNum(info.capacityKw)}${plus} ${STR.kwc}`);
    $("st-max-sub").textContent = STR.panels(info.panels.length, plus);
    $("st-inst").textContent = bidi(`${fmtDec(p.peakpower, { trim: true })} ${STR.kwc}`);
    $("st-inst-sub").textContent = STR.instSub(shown, fmtNum(shown * CONFIG.PANEL_W_M * CONFIG.PANEL_L_M));

    this.setRoofInfo(
      STR.roofInfo(CONFIG.PANEL_KWP * 1000, CONFIG.ROOF_SETBACK_M),
      needed > info.panels.length ? STR.roofWarn(info.panels.length, needed) : "");
  },

  setHeroLoading(on) {
    $("hero-loading").hidden = !on;
    $("hero-content").hidden = on;
    if (on) {
      const msgs = STR.loading;
      let i = 0;
      $("hero-loading-msg").textContent = msgs[0];
      clearInterval(this._loadingTicker);
      this._loadingTicker = setInterval(() => {
        i = (i + 1) % msgs.length;
        const el = $("hero-loading-msg");
        if (el) el.textContent = msgs[i];
      }, 1100);
    } else {
      clearInterval(this._loadingTicker);
    }
  },

  // Back to the address: a roof being drawn is dropped with the results.
  leaveResults() {
    View3D.close();
    MapView.cancelDraw();
    this.setRoofDrawing(false);
    this.goToStep(1);
  },

  goToStep(n) {
    $("step1").classList.toggle("active", n === 1);
    $("step2").classList.toggle("active", n === 2);
    if (n === 1) window.scrollTo({ top: 0, behavior: "smooth" });
  },

  syncBillPresets() {
    document.querySelectorAll(".bill-chip").forEach(c => {
      const on = parseFloat(c.dataset.bill) === State.params.bill;
      c.classList.toggle("active", on);
      c.setAttribute("aria-pressed", String(on));
    });
  },

  renderParamLabels() {
    const p = State.params;
    const consumption = Tariff.kwhFromBill(p.bill);
    $("bill-val").textContent = fmtMAD(p.bill);
    $("bill-consumption-hint").textContent =
      STR.consumptionHint(fmtNum(consumption));
    $("peakpower-val").textContent = bidi(fmtDec(p.peakpower) + " " + STR.kwc);
    const nPanels = Sizing.panels(p.peakpower);
    $("peakpower-hint").textContent =
      STR.peakpowerHint(nPanels, CONFIG.PANEL_KWP * 1000, Math.round(nPanels * CONFIG.PANEL_W_M * CONFIG.PANEL_L_M));
    $("angle-val").textContent = p.angle + "°";
    $("aspect-val").textContent = aspectLabel(p.aspect);
    $("cost-val").textContent = fmtDec(p.cost) + " " + STR.madWc;
    $("next-cost").textContent = fmtDec(p.cost, { trim: true }) + " " + STR.madWc;
    $("capex-tip-cost").textContent = fmtDec(p.cost, { trim: true }) + " " + STR.madWc;
    const capex = p.peakpower * 1000 * p.cost;
    $("capex-hint").textContent = STR.capexHint(fmtMAD(capex));
    $("hero-bill").textContent = fmtMAD(p.bill);
    $("hero-bill-ask").hidden = State.billTouched;
    // What a screen reader says for each slider: the value with its unit.
    const say = {
      bill: STR.sayBill(fmtNum(p.bill)),
      peakpower: fmtDec(p.peakpower, { trim: true }) + " " + STR.kwc,
      angle: STR.sayDegrees(p.angle),
      aspect: aspectLabel(p.aspect),
      cost: STR.sayCost(fmtDec(p.cost)),
    };
    for (const [id, text] of Object.entries(say)) $(id).setAttribute("aria-valuetext", text);
  },

  async recalc({ force = false, fitRoof = false } = {}) {
    if (!State.location) return;
    const p = State.params;
    // PVGIS is fetched at 1 kWc per (lat, lon, angle, aspect); size and bill
    // changes scale locally with zero network.
    const key = [
      State.location.lat.toFixed(4),
      State.location.lon.toFixed(4),
      p.angle, p.aspect,
    ].join("|");

    if (key !== State.lastPvKey && key === State.pvPendingKey && !force) {
      // This location and orientation are already being fetched: that call
      // renders with the current params when it lands. A second fetch would
      // only discard the first (and, with it, a pending zoom to the roof).
      if (fitRoof) State.pvFitRoof = true;
      return;
    }
    if (!force && key === State.lastPvKey && State.pvPendingKey) {
      // Back to the orientation already loaded while another was being
      // fetched: drop that request, or its reply would replace these figures.
      State.pvSeq++;
      State.pvPendingKey = null;
      this.setHeroLoading(false);
    }
    if (force || key !== State.lastPvKey) {
      const seq = ++State.pvSeq;
      State.pvPendingKey = key;
      this.setHeroLoading(true);
      let perKw;
      try {
        perKw = await PVGIS.fetchPerKw({
          lat: State.location.lat,
          lon: State.location.lon,
          angle: p.angle,
          aspect: p.aspect,
        });
        $("step2-error").hidden = true;
      } catch (e) {
        console.error(e);
        Analytics.track("pvgis_fallback", {});
        // Degrade to the nearest-city estimate rather than a dead end.
        perKw = PVGIS.fallbackPerKw(State.location.lat, State.location.lon);
      }
      // A newer request (new address or orientation) owns the result now;
      // an older response arriving late must not overwrite it.
      if (seq !== State.pvSeq) return;
      State.pvPendingKey = null;
      State.lastPerKw = perKw;
      State.lastPvKey = key;
      this.setHeroLoading(false);
    }
    if (!State.lastPerKw) return;

    // Approximate-mode notice (fallback data in use), cleared once PVGIS answers again
    const approx = !!State.lastPerKw.approximate;
    $("hero-approx").hidden = !approx;
    $("hero-source").hidden = approx;
    if (approx) {
      $("hero-approx").textContent = STR.pvgisFallback(State.lastPerKw.referenceCity);
    }

    // Derive consumption from the bill; auto-size the system if not overridden
    const consumption = Tariff.kwhFromBill(p.bill);
    const roofInfo = this.roofLayout();
    // The two sizes worth proposing. Never more than the roof holds (when
    // the roof is known), nor, in a building, more than this flat's share.
    const sizing = { perKw: State.lastPerKw, monthlyKwh: consumption, costPerWc: p.cost, profile: p.profile, exportAllowed: p.exportAllowed, tariffRise: p.tariffRise };
    const roofMax = Math.min(roofInfo ? roofInfo.capacityKw : Infinity, Copro.capKw(roofInfo));
    const options = State.options = Sizing.options({ ...sizing, roofMaxKw: roofMax });
    // What the home would take with no roof limit: the roof note's yardstick.
    const targetKw = isFinite(roofMax) ? Sizing.options(sizing).best.kw : options.best.kw;
    if (State.sizeAuto) {
      p.peakpower = options[State.sizeMode].kw;
      $("peakpower").value = p.peakpower;
      this.renderParamLabels();
    }
    const two = options.quick.kw !== options.best.kw;
    $("size-options").hidden = !two;
    if (two) {
      for (const mode of ["best", "quick"]) {
        const o = options[mode];
        $("size-opt-" + mode).textContent = bidi(fmtDec(o.kw, { trim: true }) + " " + STR.kwc) + " · " +
          (ROI.paysBack(o.roi.paybackYr) ? STR.years(fmtDec(o.roi.paybackYr), o.roi.paybackYr) : "—");
      }
    }
    this.syncChoices();

    const pv = PVGIS.scale(State.lastPerKw, p.peakpower);
    const capexMAD = p.peakpower * 1000 * p.cost;
    const roi = ROI.compute({
      pv,
      monthlyConsumption: consumption,
      capexMAD,
      exportAllowed: p.exportAllowed,
      profile: p.profile,
      tariffRise: p.tariffRise,
    });
    const fit = fitRoof || State.pvFitRoof;
    State.pvFitRoof = false;
    this.renderRoof(roofInfo, { targetKw, yieldPerKw: State.lastPerKw.yieldPerKw, paybackYr: roi.paybackYr }, { fit });
    Copro.render({ roofInfo, yieldPerKw: State.lastPerKw.yieldPerKw, monthlyKwh: consumption, peakpower: p.peakpower });

    // Hero
    const savings = Math.round(roi.annualSavingsMAD);
    State.savings = savings;
    countUp($("hero-savings"), savings, State.heroAnimated ? 0 : 900);
    State.heroAnimated = true;
    $("chip-size").textContent = bidi(fmtDec(p.peakpower, { trim: true }) + " " + STR.kwc);
    $("chip-production").textContent = bidi(fmtNum(pv.annualKwh) + " kWh");
    // A payback past the panels' lifetime is no payback at all.
    const paysBack = ROI.paysBack(roi.paybackYr);
    $("chip-payback").textContent = paysBack ? STR.years(fmtDec(roi.paybackYr), roi.paybackYr) : "—";
    $("chip-capex").textContent = fmtMAD(capexMAD);
    // Verdict: worth it, worth a look, or not yet, and then under which
    // price or from which bill it would be.
    // Past the lifetime, the verdict says it does not pay back, with no figure.
    const paybackText = paysBack ? STR.years(fmtDec(roi.paybackYr), roi.paybackYr) : "";
    const verdict = Sizing.verdict(roi.paybackYr);
    let verdictText = verdict === "go" ? STR.verdictGo(paybackText) : verdict === "maybe" ? STR.verdictMaybe(paybackText) : STR.verdictWait(paybackText);
    if (verdict === "wait") {
      const cost = Sizing.breakEvenCostPerWc({ kw: p.peakpower, roi });
      const bill = Sizing.breakEvenBill({ ...sizing, roofMaxKw: roofMax, ...(State.sizeAuto ? { mode: State.sizeMode } : { kw: p.peakpower }) });
      verdictText += STR.verdictCost(fmtDec(Math.floor(cost * 10) / 10)) + (bill && bill > p.bill ? STR.verdictBill(fmtMAD(bill)) : ".");
    }
    $("hero-verdict").textContent = verdictText;
    $("hero-verdict").className = "hero-verdict " + verdict;
    $("hero-verdict").hidden = false;
    // The tranche effect, when the solar brings some months down a tranche.
    $("hero-tranche").hidden = roi.monthsDownATranche === 0;
    $("hero-tranche").textContent = STR.trancheLine(roi.monthsDownATranche, fmtDec(Math.round(roi.selfKwhValueMAD * 100) / 100, { digits: 2 }));
    // What the daytime answer changes, at this size.
    const savingsFor = (profile) => ROI.compute({ pv, monthlyConsumption: consumption, capexMAD, exportAllowed: p.exportAllowed, profile }).annualSavingsMAD;
    $("profile-hint").textContent = STR.profileHint(fmtNum(savingsFor("away")), fmtMAD(savingsFor("home")));
    if (!$("quote-result").hidden) this.renderQuote();
    State.pvPaybackYr = roi.paybackYr;
    this.renderWaterHeater();
    State.midday = { roi, args: { pv, monthlyConsumption: consumption, capexMAD, exportAllowed: p.exportAllowed, profile: p.profile, tariffRise: p.tariffRise } };
    this.renderMidday();

    const co2Tons = roi.co2Kg / 1000;
    $("co2-line").textContent = STR.co2Line(fmtDec(co2Tons), CONFIG.CO2_KG_PER_KWH.toLocaleString(NUM_LOCALE));

    // One sentence for screen readers, once the numbers settle.
    clearTimeout(this._srTimer);
    this._srTimer = setTimeout(() => {
      $("sr-summary").textContent = STR.srSummary(fmtNum(savings), fmtMAD(p.bill), fmtMAD(capexMAD),
        paysBack ? STR.amortized(fmtDec(roi.paybackYr), roi.paybackYr) : STR.notAmortized(CONFIG.LIFETIME_YR));
    }, 1000);

    // Financing card
    const loanMonthly = Finance.monthlyPayment(capexMAD, CONFIG.LOAN_APR, CONFIG.LOAN_YEARS);
    const pvMonthlySavings = roi.annualSavingsMAD / 12;
    const opexMonthly = capexMAD * CONFIG.OPEX_PCT_CAPEX_YR / 12;
    const cashflowY1 = roi.annualSavingsMAD - opexMonthly * 12;
    setAmount($("fin-cash-capex"), fmtNum(capexMAD), STR.mad);
    $("fin-cash-net").textContent = STR.finCashNet(fmtMAD(cashflowY1));
    $("fin-cash-payback").textContent = paysBack
      ? STR.amortized(fmtDec(roi.paybackYr), roi.paybackYr)
      : STR.notAmortized(CONFIG.LIFETIME_YR);

    setAmount($("fin-loan-monthly"), fmtNum(loanMonthly), STR.madMonth);
    $("fin-loan-savings").textContent = STR.finLoanSavings(fmtNum(pvMonthlySavings), fmtNum(opexMonthly));
    const balance = pvMonthlySavings - opexMonthly - loanMonthly;
    if (balance >= 0) {
      $("fin-loan-note").textContent = STR.cashflowPositive(fmtNum(balance));
    } else {
      const after = CONFIG.LOAN_YEARS;
      $("fin-loan-note").textContent = STR.effortNet(fmtNum(-balance), after, fmtNum(pvMonthlySavings - opexMonthly));
    }
    $("fin-rate-note").textContent =
      STR.rateNote((CONFIG.LOAN_APR * 100).toFixed(0), CONFIG.LOAN_YEARS);

    // Queued before the charts render: if Chart.js failed to load from its
    // CDN the calls below throw, and that is precisely the session we most
    // want recorded. Debounced so a slider drag reports the value the
    // visitor settled on, not every intermediate frame.
    clearTimeout(this._outcomeTimer);
    this._outcomeTimer = setTimeout(() => {
      Analytics.track("outcome", {
        bill: p.bill,
        kwp: p.peakpower,
        payback: isFinite(roi.paybackYr) ? Math.round(roi.paybackYr * 10) / 10 : 0,
        savings: Math.round(roi.annualSavingsMAD),
      });
    }, 2500);

    this.syncUrlSoon();
    Chart_.renderMonthly(pv.monthlyKwh);
    Chart_.renderCashflow(roi.cashflow);
  },
};

// ── Help tooltips ──────────────────────────────────
// Hover handles desktop. Touch needs an explicit toggle: :focus behaviour on
// buttons is inconsistent across mobile browsers, so tapping must not depend
// on it. Tap opens, tapping again / elsewhere / Escape closes.
// On desktop a tip is placed against the viewport (position: fixed), so a
// card with overflow: hidden or the scrolling summary column can't clip it,
// and it is clamped inside the window. Phones keep the CSS bottom sheet.
const Tooltips = {
  desktop: window.matchMedia("(min-width: 901px) and (hover: hover)"),
  place(btn) {
    const tip = btn.querySelector(".tip");
    if (!tip) return;
    if (!this.desktop.matches) { tip.removeAttribute("style"); tip.classList.remove("below"); return; }
    const r = btn.getBoundingClientRect();
    Object.assign(tip.style, {
      position: "fixed", width: "max-content", maxWidth: Math.min(260, innerWidth - 24) + "px",
      transform: "none", bottom: "auto",
    });
    const w = tip.offsetWidth, h = tip.offsetHeight;
    const left = Math.max(12, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 12));
    const above = r.top - h - 10 >= 8;
    tip.style.left = left + "px";
    tip.style.top = (above ? r.top - h - 10 : r.bottom + 10) + "px";
    tip.style.setProperty("--arrow-x", (r.left + r.width / 2 - left) + "px");
    tip.classList.toggle("below", !above);
  },
  closeAll(except) {
    document.querySelectorAll(".help.open").forEach(h => { if (h !== except) h.classList.remove("open"); });
  },
  init() {
    const placeFrom = (e) => { const b = e.target.closest && e.target.closest(".help"); if (b) this.place(b); };
    document.addEventListener("mouseover", placeFrom);
    document.addEventListener("focusin", placeFrom);
    document.addEventListener("click", (e) => {
      const btn = e.target.closest(".help");
      this.closeAll(btn);
      if (btn) {
        e.preventDefault();
        this.place(btn);
        btn.classList.toggle("open");
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.closeAll();
    });
    // A fixed tip would float away from its button on scroll.
    window.addEventListener("scroll", () => this.closeAll(), { passive: true, capture: true });
  },
};

// ── Helpers ────────────────────────────────────────
function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}
function countUp(el, target, ms) {
  // Cancel any in-flight animation so a newer value can never be overwritten
  // by a stale animation frame.
  if (el._raf) cancelAnimationFrame(el._raf);
  if (el._timer) clearTimeout(el._timer);
  el._raf = null;

  // rAF does not fire in background tabs, and animation is unwanted when the
  // user asks for reduced motion — in both cases land the value directly.
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!ms || reduceMotion || document.hidden) {
    el.textContent = fmtNum(target);
    return;
  }

  const t0 = performance.now();
  const ease = x => 1 - Math.pow(1 - x, 3);   // ease-out cubic
  const tick = (now) => {
    const x = Math.min(1, (now - t0) / ms);
    el.textContent = fmtNum(target * ease(x));
    el._raf = x < 1 ? requestAnimationFrame(tick) : null;
  };
  el._raf = requestAnimationFrame(tick);

  // Safety net: if rAF is throttled or suspended mid-flight, the headline
  // number must still end on the real value rather than a partial one.
  el._timer = setTimeout(() => {
    if (el._raf) { cancelAnimationFrame(el._raf); el._raf = null; }
    el.textContent = fmtNum(target);
  }, ms + 150);
}
function fmtNum(n) {
  return Math.round(n).toLocaleString(NUM_LOCALE);
}
// One decimal with a French decimal comma: 2,5 · 10,2. Whole values drop
// the ",0" when `trim` is set (3 kWc, not 3,0 kWc).
function fmtDec(n, { trim = false, digits = 1 } = {}) {
  return n.toLocaleString(NUM_LOCALE, { minimumFractionDigits: trim && Number.isInteger(n) ? 0 : digits, maximumFractionDigits: digits });
}
function fmtMAD(n) {
  return fmtNum(n) + " " + STR.mad;
}
function coordsText(lat, lon) {
  return `${lat.toFixed(4)}°N, ${Math.abs(lon).toFixed(4)}°${lon < 0 ? "W" : "E"}`;
}
function aspectLabel(a) {
  const A = STR.aspect;
  if (a === 0) return A.south;
  if (a === -90) return A.east;
  if (a === 90) return A.west;
  return A.off(Math.abs(a), a < 0 ? A.east : A.west);
}
// "12 345 MAD", the unit in its own span as in the page's markup.
function setAmount(el, value, unit) {
  const u = document.createElement("span");
  u.className = "unit";
  u.textContent = unit;
  el.replaceChildren(value + " ", u);
}

// Which sections visitors actually reach. Answers "is the financing card
// worth the space it takes?" without anyone having to guess.
const Depth = {
  init() {
    if (!("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        Analytics.once("depth:" + en.target.dataset.depth, "depth", { section: en.target.dataset.depth });
        io.unobserve(en.target);
      });
    }, { threshold: 0.01 });
    document.querySelectorAll("[data-depth]").forEach(el => io.observe(el));
  },
};

// Installer showcase: shuffled on each visit so no listed company holds the
// top slot, and outbound clicks counted (company id only) to know whether
// the section is used. Selection method: INSTALLERS.md.
const Installers = {
  init() {
    const list = $("installers-list");
    if (!list) return;
    const items = [...list.children];
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    items.forEach(li => list.appendChild(li));
    list.addEventListener("click", (e) => {
      const a = e.target.closest("a[data-installer]");
      if (a) Analytics.track("installer_click", { src: a.dataset.installer });
    });
  },
};

// Boot. Every script tag is `defer`, so on DOMContentLoaded Leaflet, Chart.js
// and analytics.js are already there; "load" would also wait for images.
document.addEventListener("DOMContentLoaded", () => {
  Analytics.init();
  Chart_.init();
  Copro.init(() => UI.recalc());   // before UI.init: a shared link may carry the mode
  UI.init();
  View3D.init();
  AR.init();
  Tooltips.init();
  Depth.init();
  Installers.init();
});
