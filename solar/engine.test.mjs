// Engine tests: node solar/engine.test.mjs (no framework, no install).
import engine from "./engine.js";
const { CONFIG, PV, Tariff, ROI, Sizing, Quote, WaterHeater, LoadShift } = engine;

let failed = 0;
const ok = (name, cond, detail = "") => {
  console.log(`${cond ? "PASS" : "FAIL"} — ${name}${cond || !detail ? "" : "  " + detail}`);
  if (!cond) failed++;
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

// ── Tariff: progressive up to 150 kWh, selective above ────────────────
ok("120 kWh: each tranche at its price", near(Tariff.monthBill(120), 100 * 0.9010 + 20 * 1.0732));
ok("150 kWh: still progressive", near(Tariff.monthBill(150), 100 * 0.9010 + 50 * 1.0732));
ok("170 kWh: whole month in tranche 3", near(Tariff.monthBill(170), 170 * 1.0732));
ok("250 kWh: whole month in tranche 4", near(Tariff.monthBill(250), 250 * 1.1676));
ok("tolerance: 210 kWh stays in tranche 3, 211 moves", near(Tariff.monthBill(210), 210 * 1.0732) && near(Tariff.monthBill(211), 211 * 1.1676));
ok("tolerance: 310 / 311 and 510 / 511", near(Tariff.monthBill(310), 310 * 1.1676) && near(Tariff.monthBill(311), 311 * 1.3817)
  && near(Tariff.monthBill(510), 510 * 1.3817) && near(Tariff.monthBill(511), 511 * 1.5958));
ok("bounds as the distributors print them", [2, 3, 4, 5].map(i => Tariff.trancheBounds(i)).map(b => `${b.from + 1}-${b.to}`).join(" ") === "151-210 211-310 311-510 511-Infinity");
ok("one kWh over a threshold costs more than a kWh", Tariff.monthBill(311) - Tariff.monthBill(310) > 60);
ok("saved: dropping a tranche beats the tranche price", Tariff.saved(330, 60) / 60 > 1.5958 && near(Tariff.saved(400, 60) / 60, 1.3817));
ok("saved: never more solar than consumption", near(Tariff.saved(100, 500), Tariff.monthBill(100)));

// ── Bill ↔ kWh over a year ─────────────────────────────────────────────
ok("season factors average 1", near(CONFIG.CONSUMPTION_SEASON.reduce((a, b) => a + b, 0), 12));
let prev = 0, mono = true, close = true;
for (let b = 100; b <= 3000; b += 25) {
  const k = Tariff.kwhFromBill(b), back = Tariff.billFromKwh(k);
  if (k < prev) mono = false;
  if (back > b + 1e-6 || b - back > 30) close = false;   // three months share a factor and cross together
  prev = k;
}
ok("kwhFromBill rises with the bill", mono);
ok("billFromKwh(kwhFromBill(b)) is b, or just under at a step", close);

// ── Self-consumption ──────────────────────────────────────────────────
const sc = CONFIG.selfConsumptionRatio;
ok("tiny system: used almost entirely", sc(0.05, "mixed") > 0.93 && sc(0, "mixed") === 1);
ok("falls as the system grows", sc(0.5, "mixed") > sc(1, "mixed") && sc(1, "mixed") > sc(2, "mixed"));
ok("a big system serves at most D of the consumption", [1, 2, 4].every(r => sc(r, "mixed") * r <= CONFIG.SELF_USE_PROFILES.mixed + 1e-9));
ok("more at home in daytime, more used on site", sc(1, "away") < sc(1, "mixed") && sc(1, "mixed") < sc(1, "home"));
ok("unknown profile falls back to the default", sc(1, "nope") === sc(1, CONFIG.DEFAULT_PROFILE));

// ── ROI and sizing ────────────────────────────────────────────────────
const perKw = PV.fallbackPerKw(33.57, -7.59);   // Casablanca
const cons = Tariff.kwhFromBill(800);
const roi = (kw, extra = {}) => ROI.compute({ pv: PV.scale(perKw, kw), monthlyConsumption: cons, capexMAD: kw * 11000, exportAllowed: false, ...extra });
const r = roi(2.5);
ok("savings never exceed the year's bills", r.annualSavingsMAD <= Tariff.billFromKwh(cons) * 12 + 1e-6);
ok("self-consumed kWh never exceed production or consumption", r.annualSelfKwh <= PV.scale(perKw, 2.5).annualKwh && r.annualSelfKwh <= cons * 12);
ok("export adds at most 20 % of production at the export price", (() => {
  const x = roi(6, { exportAllowed: true }), n = roi(6);
  return x.annualExportKwh <= 6 * perKw.yieldPerKw * CONFIG.EXPORT_CAP_PCT + 1e-6 && near(x.annualSavingsMAD - n.annualSavingsMAD, x.annualExportMAD);
})());
ok("payback = capex / (savings − opex)", near(r.paybackYr, 27500 / (r.annualSavingsMAD - 275)));
const { quick, best, all } = Sizing.options({ perKw, monthlyKwh: cons });
ok("best has the highest NPV", all.every(o => o.roi.npv <= best.roi.npv + 1e-6));
ok("quick is no bigger than best and pays back sooner or as soon", quick.kw <= best.kw && quick.roi.paybackYr <= best.roi.paybackYr + 1e-9);
ok("quick is within the slack of the shortest payback", quick.roi.paybackYr <= Math.min(...all.map(o => o.roi.paybackYr)) + CONFIG.QUICK_PAYBACK_SLACK_YR + 1e-9);
ok("sizes stay within the roof", Sizing.options({ perKw, monthlyKwh: Tariff.kwhFromBill(2500), roofMaxKw: 2.2 }).best.kw <= 2);
ok("a roof under the minimum still gets the minimum size", Sizing.options({ perKw, monthlyKwh: cons, roofMaxKw: 0.4 }).all.length === 1);
ok("verdict thresholds", Sizing.verdict(6) === "go" && Sizing.verdict(10) === "maybe" && Sizing.verdict(13) === "wait" && Sizing.verdict(Infinity) === "wait");
const be = Sizing.breakEvenCostPerWc(best);
ok("at the break-even price the payback is the target", near(ROI.compute({ pv: best.pv, monthlyConsumption: cons, capexMAD: best.kw * 1000 * be, exportAllowed: false }).paybackYr, CONFIG.PAYBACK_BREAKEVEN_YR, 1e-6));
const bb = Sizing.breakEvenBill({ perKw, costPerWc: 11 });
ok("break-even bill: pays back there, not 25 MAD below", bb !== null
  && Sizing.options({ perKw, monthlyKwh: Tariff.kwhFromBill(bb) }).quick.roi.paybackYr <= CONFIG.PAYBACK_BREAKEVEN_YR
  && Sizing.options({ perKw, monthlyKwh: Tariff.kwhFromBill(bb - 25) }).quick.roi.paybackYr > CONFIG.PAYBACK_BREAKEVEN_YR, String(bb));

{
  const at = (bill, kw, x = {}) => ROI.compute({ pv: PV.scale(perKw, kw), monthlyConsumption: Tariff.kwhFromBill(bill), capexMAD: kw * 11000, exportAllowed: false, ...x }).paybackYr;
  const b3 = Sizing.breakEvenBill({ perKw, kw: 3 });
  let above = true;
  for (let b = b3; b <= 3000; b += 25) if (at(b, 3) > CONFIG.PAYBACK_BREAKEVEN_YR) above = false;
  ok("break-even bill for a chosen size: that size pays back from there up, not 25 MAD below", b3 > bb && above && at(b3 - 25, 3) > CONFIG.PAYBACK_BREAKEVEN_YR, String(b3));
  ok("break-even bill counts the surplus sold", Sizing.breakEvenBill({ perKw, costPerWc: 12, exportAllowed: true }) < Sizing.breakEvenBill({ perKw, costPerWc: 12 }));
  const x = roi(6, { exportAllowed: true }), n = roi(6);
  ok("CO2: only the kWh used at home or sold", near(n.co2Kg, n.annualSelfKwh * CONFIG.CO2_KG_PER_KWH)
    && near(x.co2Kg - n.co2Kg, x.annualExportKwh * CONFIG.CO2_KG_PER_KWH) && x.co2Kg < 6 * perKw.yieldPerKw * CONFIG.CO2_KG_PER_KWH);
}

// ── Tariff rise: the 25-year figures move, the payback does not ───────
const rise = (t) => roi(3, t === undefined ? {} : { tariffRise: t });
ok("default tariff rise is the 2 % CONFIG value", near(rise().npv, rise(0.02).npv) && CONFIG.TARIFF_RISE_OPTIONS.includes(CONFIG.TARIFF_INFLATION_YR));
ok("a steeper rise raises NPV and lifetime savings", rise(0).npv < rise(0.02).npv && rise(0.02).npv < rise(0.04).npv
  && rise(0).lifetimeSavingsMAD < rise(0.04).lifetimeSavingsMAD);
ok("payback and year-one savings ignore the rise", near(rise(0).paybackYr, rise(0.04).paybackYr) && near(rise(0).annualSavingsMAD, rise(0.04).annualSavingsMAD));
ok("0 %: every year earns year one's savings less degradation", near(rise(0).cashflow[25].net + 3 * 11000 * CONFIG.OPEX_PCT_CAPEX_YR * Math.pow(1 + CONFIG.OPEX_INFLATION_YR, 24),
  rise(0).annualSavingsMAD * Math.pow(1 - CONFIG.DEGRADATION_PCT_YR, 24)));
ok("year one pays the plain 1 % upkeep", near(rise().cashflow[1].net, rise().annualSavingsMAD - 3 * 11000 * CONFIG.OPEX_PCT_CAPEX_YR));
ok("sizing passes the rise through", near(Sizing.options({ perKw, monthlyKwh: cons, tariffRise: 0.04 }).all[4].roi.npv,
  ROI.compute({ pv: PV.scale(perKw, 3), monthlyConsumption: cons, capexMAD: 33000, exportAllowed: false, tariffRise: 0.04 }).npv));
ok("a steeper rise never proposes a smaller best size", Sizing.options({ perKw, monthlyKwh: cons, tariffRise: 0.04 }).best.kw
  >= Sizing.options({ perKw, monthlyKwh: cons, tariffRise: 0 }).best.kw);

// ── Solar water heater ────────────────────────────────────────────────
const swhE = (bill) => WaterHeater.compute({ source: "electric", monthlyKwh: Tariff.kwhFromBill(bill) });
ok("electric: never more than the heater's capped share, never more than the bill", [150, 300, 800, 2000].every(b => {
  const r = swhE(b), k = Tariff.kwhFromBill(b);
  return r.savedKwh <= k * 12 * CONFIG.ELECTRIC_HEATER_MAX_SHARE * CONFIG.SWH_SOLAR_FRACTION + 1e-6 && r.savedMAD <= Tariff.billFromKwh(k) * 12 + 1e-6;
}));
ok("electric: the heater's draw is capped for a big home", near(swhE(2000).savedKwh,
  CONFIG.HOT_WATER_KWH_DAY * 365 / CONFIG.ELECTRIC_HEATER_EFF * CONFIG.SWH_SOLAR_FRACTION, 1e-6));
ok("electric: payback = cost / savings, and the bill after is lower", near(swhE(800).paybackYr, CONFIG.SWH_COST_MAD / swhE(800).savedMAD)
  && swhE(800).billAfterMAD < 800);
const swhB = WaterHeater.compute({ source: "butane" });
ok("butane: bottles from the heat need", near(swhB.bottles, CONFIG.HOT_WATER_KWH_DAY * 365 / (CONFIG.BUTANE_KWH_PER_KG * CONFIG.BUTANE_HEATER_EFF) * CONFIG.SWH_SOLAR_FRACTION / 12, 1e-9));
ok("butane: the subsidy lengthens the payback", swhB.paybackYr > swhB.paybackUnsubsidisedYr
  && near(swhB.paybackYr / swhB.paybackUnsubsidisedYr, CONFIG.BUTANE_BOTTLE_UNSUBSIDISED_MAD / CONFIG.BUTANE_BOTTLE_MAD));
ok("other sources: nothing to compute", WaterHeater.compute({ source: "solar", monthlyKwh: 300 }) === null);
const { PUMP_CONFIG } = await import("./pumping.js").then(m => m.default ?? m);
ok("butane prices match the pumping engine", CONFIG.BUTANE_BOTTLE_MAD === PUMP_CONFIG.BUTANE_BOTTLE_MAD
  && CONFIG.BUTANE_BOTTLE_UNSUBSIDISED_MAD === PUMP_CONFIG.BUTANE_BOTTLE_UNSUBSIDISED_MAD && CONFIG.BUTANE_BOTTLE_KG === PUMP_CONFIG.BUTANE_BOTTLE_KG);

// ── Load shift (« Faites tourner à midi ») ─────────────────────────────
{
  const cons = Tariff.kwhFromBill(500), pv3 = PV.scale(perKw, 3);
  const ls = (appliances, extra = {}) => LoadShift.compute({ pv: pv3, monthlyConsumption: cons, capexMAD: 33000, exportAllowed: false, profile: "mixed", appliances, ...extra });
  const none = ls([]);
  ok("load shift: nothing moved, nothing changes", none.gainMAD === 0 && none.daytimeAfter === none.daytimeBefore
    && near(none.paybackAfter, ROI.compute({ pv: pv3, monthlyConsumption: cons, capexMAD: 33000, exportAllowed: false, profile: "mixed" }).paybackYr));
  ok("load shift: a profile's share and the same share as a number agree", near(CONFIG.selfConsumptionRatio(1, "home"), CONFIG.selfConsumptionRatio(1, CONFIG.SELF_USE_PROFILES.home)));
  const w = ls(["washer"]), h = ls(["heater"]), all = ls(["washer", "heater", "pool"]);
  ok("load shift: moving load raises self-use, savings, and shortens the payback", w.gainMAD > 0 && w.selfRatioAfter > w.selfRatioBefore && w.paybackAfter < w.paybackBefore);
  ok("load shift: more moved, never less gained", all.gainMAD >= h.gainMAD && h.gainMAD >= w.gainMAD);
  ok("load shift: the daytime share is capped", all.daytimeAfter <= CONFIG.LOAD_SHIFT_MAX_DAYTIME + 1e-12);
  // The figure shown is what moves once capped, never more than the day's use.
  const big = LoadShift.compute({ pv: pv3, monthlyConsumption: 200, capexMAD: 33000, exportAllowed: false, profile: "mixed", appliances: ["washer", "heater", "pool"] });
  ok("load shift: moved kWh = the capped rise in daytime share", near(big.movedKwhDay, (big.daytimeAfter - big.daytimeBefore) * 200 * 12 / 365)
    && big.movedKwhDay < big.shiftedKwhDay && big.movedKwhDay <= (CONFIG.LOAD_SHIFT_MAX_DAYTIME - big.daytimeBefore) * 200 * 12 / 365 + 1e-9);
  ok("load shift: nothing capped, moved = asked", near(ls(["washer"]).movedKwhDay, ls(["washer"]).shiftedKwhDay));
  ok("load shift: an appliance counts once", near(ls(["washer", "washer"]).shiftedKwhDay, CONFIG.LOAD_SHIFT_KWH_DAY.washer));
  ok("load shift: the heater follows the water heater's capped draw", near(LoadShift.kwhDay("heater", 90),
    90 * 12 / 365 * CONFIG.ELECTRIC_HEATER_MAX_SHARE * CONFIG.LOAD_SHIFT_HEATER_SHARE));
  ok("load shift: worth less on a small system, with little surplus", ls(["pool"], { profile: "home" }).gainMAD >= 0
    && LoadShift.compute({ pv: PV.scale(perKw, 0.5), monthlyConsumption: cons, capexMAD: 5500, profile: "mixed", appliances: ["pool"] }).gainMAD < ls(["pool"]).gainMAD / 4);
}

// ── Payback within the lifetime ───────────────────────────────────────
ok("paysBack: within the panels' 25 years", ROI.paysBack(7.3) && ROI.paysBack(CONFIG.LIFETIME_YR));
ok("paysBack: past the lifetime, or never, is no payback", !ROI.paysBack(25.1) && !ROI.paysBack(39.4) && !ROI.paysBack(Infinity) && !ROI.paysBack(NaN));
ok("paysBack: the water heater's own lifetime", ROI.paysBack(12.8, CONFIG.SWH_LIFETIME_YR) && !ROI.paysBack(18.2, CONFIG.SWH_LIFETIME_YR));

// ── Quote ─────────────────────────────────────────────────────────────
ok("quote levels", Quote.check({ kw: 3, priceMAD: 21000 }).level === "low" && Quote.check({ kw: 3, priceMAD: 33000 }).level === "fair"
  && Quote.check({ kw: 3, priceMAD: 42000 }).level === "high" && Quote.check({ kw: 3, priceMAD: 60000 }).level === "over");
ok("quote: price per Wc, and nothing for an empty form", near(Quote.check({ kw: 3, priceMAD: 42000 }).perWc, 14) && Quote.check({ kw: NaN, priceMAD: 1 }) === null);

console.log(failed ? `\n${failed} FAILED` : "\nall green");
process.exit(failed ? 1 : 0);
