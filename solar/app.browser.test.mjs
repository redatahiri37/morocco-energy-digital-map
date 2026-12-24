/* Wattu — the figures on the page, in a real browser.
 *
 * engine.test.mjs checks the maths; this checks that the page shows them for
 * the settings on screen, and that a shared link opens on the same figures.
 * PVGIS and Overpass are stubbed, everything else outside is blocked.
 *
 * Requires playwright, like analytics.browser.test.mjs:
 *   npm i playwright && npx playwright install chromium
 *   node solar/app.browser.test.mjs
 * Set CHROME_PATH to use an already-installed Chromium.
 */
import { chromium } from "playwright";
import http from "http";
import fs from "fs";
import path from "path";
import engine from "./engine.js";
const { CONFIG, PV, Tariff, Sizing, Finance } = engine;

const ROOT = new URL(".", import.meta.url).pathname;
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
const server = http.createServer((req, res) => {
  let f = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (f.endsWith("/")) f = path.join(f, "index.html");
  fs.readFile(f, (e, d) => {
    res.writeHead(e ? 404 : 200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" });
    res.end(e ? "nf" : d);
  });
});
await new Promise(r => server.listen(0, r));
const SITE = `http://localhost:${server.address().port}/`;

let failed = 0;
const ok = (name, cond, detail = "") => {
  console.log(`${cond ? "PASS" : "FAIL"} — ${name}${cond ? "" : "  " + JSON.stringify(detail)}`);
  if (!cond) failed++;
};

const LAT = 33.5731, LON = -7.5898;
const yieldAt = (angle, aspect) => 1650 - Math.abs(angle - 30) * 8 - Math.abs(aspect) * 4;
const total = PV.FALLBACK_SHAPE.reduce((a, b) => a + b, 0);
const perKwAt = (y) => ({ yieldPerKw: y, monthlyPerKw: PV.FALLBACK_SHAPE.map(f => f / total * y) });
const cors = { "access-control-allow-origin": "*" };
let held = null;   // when set, the reply for angle 0 waits for it

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
async function open(hash = "", { building = false } = {}) {
  const page = await (await browser.newContext({ locale: "fr-FR" })).newPage();
  page.setDefaultTimeout(8000);
  await page.route(u => !u.href.startsWith(SITE), async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === "/pvcalc") {
      const angle = Number(u.searchParams.get("angle"));
      if (angle === 0 && held) await held;
      const p = perKwAt(yieldAt(angle, Number(u.searchParams.get("aspect"))));
      return route.fulfill({ headers: cors, json: { outputs: {
        totals: { fixed: { E_y: p.yieldPerKw, "H(i)_y": 2100 } },
        monthly: { fixed: p.monthlyPerKw.map(E_m => ({ E_m })) },
      } } }).catch(() => {});
    }
    // A 6 m building on the city's centre: room for about 1 kWc.
    if (building && u.host.includes("overpass")) {
      const d = 0.000028;
      return route.fulfill({ headers: cors, json: { elements: [{ type: "way", id: 1, tags: { building: "yes" },
        geometry: [[-d, -d], [-d, d], [d, d], [d, -d], [-d, -d]].map(([a, b]) => ({ lat: LAT + a, lon: LON + b })) }] } });
    }
    return route.abort();
  });
  await page.goto(SITE + hash);
  return page;
}
const text = (page, id) => page.evaluate(i => document.getElementById(i).textContent.replace(/\s/g, " ").trim(), id);
const figures = async (page) => ({ size: await text(page, "chip-size"), capex: await text(page, "chip-capex"), production: await text(page, "chip-production") });
const settled = async (page) => {
  await page.waitForFunction(() => State.lastPerKw && !State.pvPendingKey && !document.getElementById("hero-content").hidden);
  await page.waitForTimeout(700);   // roof lookup, URL debounce
};
const slide = (page, id, v) => page.evaluate(([i, x]) => {
  const e = document.getElementById(i);
  e.value = x;
  e.dispatchEvent(new Event("input", { bubbles: true }));
}, [id, String(v)]);
const link = (bill, extra = "") => `#lat=${LAT}&lon=${LON}&f=${bill}&a=30&o=0&c=11${extra}`;

// ── Tilt moved and moved back before PVGIS answered ───────────────────
{
  const page = await open(link(500));
  await settled(page);
  const before = await figures(page);
  let release;
  held = new Promise(r => { release = r; });
  const sent = page.waitForRequest(/pvcalc.*angle=0&/);
  await slide(page, "angle", 0);
  await sent;
  await slide(page, "angle", 30);
  await page.waitForTimeout(500);
  ok("back to the loaded tilt: no longer loading", await page.evaluate(() => document.getElementById("hero-loading").hidden));
  release(); held = null;
  await page.waitForTimeout(500);
  const after = await figures(page);
  ok("a late reply for another tilt is dropped", JSON.stringify(after) === JSON.stringify(before), { before, after });
  await slide(page, "angle", 0);
  await page.waitForTimeout(400);
  await settled(page);
  ok("the dropped tilt can still be asked again", (await figures(page)).production !== before.production);
}

// ── A shared link opens on the sender's figures ───────────────────────
{
  const page = await open(link(1500));
  await settled(page);
  await page.click('.size-opt[data-size="quick"]');
  await page.evaluate(() => Copro.set(true));
  await page.waitForTimeout(700);
  const other = await open(await page.evaluate(() => location.hash));
  await settled(other);
  ok("link: building mode keeps the quick size", JSON.stringify(await figures(other)) === JSON.stringify(await figures(page))
    && await other.evaluate(() => Copro.on && State.sizeMode === "quick"), [await figures(page), await figures(other)]);
  const old = await open(link(1500, "&m=q"));
  await settled(old);
  ok("link: an old m=q still opens on the quick size", await old.evaluate(() => State.sizeMode === "quick" && !Copro.on));
}
{
  const page = await open("", { building: true });
  await page.evaluate(([lat, lon]) => {
    document.getElementById("quick-bill").value = 1500;
    UI.setLocationAndGo({ lat, lon, label: "Casablanca", src: "city" });
  }, [LAT, LON]);
  await settled(page);
  const other = await open(await page.evaluate(() => location.hash), { building: true });
  await settled(other);
  ok("link: a city is not sized on the building at its centre", JSON.stringify(await figures(other)) === JSON.stringify(await figures(page)), [await figures(page), await figures(other)]);
  ok("link: the city keeps its name", await text(other, "location-label") === "Casablanca");
  const address = await open(link(1500), { building: true });
  await settled(address);
  ok("link: an address is still sized on its building", await address.evaluate(() => !!State.roof && State.params.peakpower === 1));
}

// ── Loan card, break-even bill and CO₂ against the engine ─────────────
{
  const perKw = perKwAt(1650);
  const page = await open(link(450));
  await settled(page);
  const { best } = Sizing.options({ perKw, monthlyKwh: Tariff.kwhFromBill(450) });
  const loan = Finance.monthlyPayment(best.capex, CONFIG.LOAN_APR, CONFIG.LOAN_YEARS);
  const net = best.roi.annualSavingsMAD / 12 - best.capex * CONFIG.OPEX_PCT_CAPEX_YR / 12 - loan;
  const note = await text(page, "fin-loan-note");
  ok("loan: upkeep counts, as in the cash option", net < 0 && note.startsWith(`Effort net ${Math.round(-net)} MAD`), note);
  const co2 = await text(page, "co2-line");
  ok("CO₂: the lost surplus is not counted", co2.includes((best.roi.co2Kg / 1000).toFixed(1).replace(".", ",") + " t"), co2);

  const big = await open(link(275, "&p=4"));
  await settled(big);
  const verdict = await text(big, "hero-verdict");
  const from = Sizing.breakEvenBill({ perKw, kw: 4 });
  ok("verdict: the bill stated is the chosen size's", from > 350 && verdict.replace(/\s/g, "").includes(`aumoins${from}MAD`), { verdict, from });
}

await browser.close();
server.close();
console.log(failed ? `\n${failed} FAILED` : "\nall green");
process.exit(failed ? 1 : 0);
