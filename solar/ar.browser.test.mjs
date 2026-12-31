/* Wattu — the AR sheet (ar.js) in a real browser, under the site's own
 * security headers (solar/_headers).
 *
 * Checks what a desktop browser can: which route a device gets, that the two
 * models have the geometry of the proposed system, that the USDZ files are
 * well formed, and that nothing trips the CSP. Quick Look and ARCore
 * themselves need a phone.
 *
 * Requires playwright, like app.browser.test.mjs:
 *   node solar/ar.browser.test.mjs
 * Set CHROME_PATH to use an already-installed Chromium, OUT_DIR to keep the
 * USDZ files and pictures of the sheet.
 */
import { createRequire } from "module";
import http from "http";
import fs from "fs";
import path from "path";
const { chromium } = createRequire(import.meta.url)("playwright");

const ROOT = new URL(".", import.meta.url).pathname;
const OUT = process.env.OUT_DIR;
const headers = Object.fromEntries(fs.readFileSync(ROOT + "_headers", "utf8").split("\n/*\n")[1].split("\n\n")[0]
  .split("\n").filter(l => l.startsWith("  ")).map(l => { const i = l.indexOf(":"); return [l.slice(2, i), l.slice(i + 1).trim()]; }));
headers["Content-Security-Policy"] = headers["Content-Security-Policy"].replace("upgrade-insecure-requests; ", "");   // localhost is http
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let f = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (f.endsWith("/")) f = path.join(f, "index.html");
  fs.readFile(f, (e, d) => {
    res.writeHead(e ? 404 : 200, { ...headers, "content-type": MIME[path.extname(f)] || "application/octet-stream" });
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

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const LAT = 33.5731, LON = -7.5898, cors = { "access-control-allow-origin": "*" };
async function open({ init, ...context } = {}) {
  const page = await (await browser.newContext({ locale: "fr-FR", ...context })).newPage();
  page.setDefaultTimeout(15000);
  page.problems = [];
  page.on("pageerror", e => page.problems.push(String(e)));
  page.on("console", m => { if (/Content Security Policy|\[ar\]/.test(m.text())) page.problems.push(m.text()); });
  if (init) await page.addInitScript(init);
  await page.route(u => !u.href.startsWith(SITE) && u.protocol.startsWith("http"), (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === "/pvcalc") return route.fulfill({ headers: cors, json: { outputs: {
      totals: { fixed: { E_y: 1650, "H(i)_y": 2100 } }, monthly: { fixed: Array(12).fill({ E_m: 137.5 }) } } } });
    // An L-shaped 14 × 12 m building.
    if (u.host.includes("overpass")) {
      const at = (x, y) => ({ lat: LAT + y / 110540, lon: LON + x / (111320 * Math.cos(LAT * Math.PI / 180)) });
      const pts = [[-7, -6], [7, -6], [7, 2], [1, 2], [1, 6], [-7, 6], [-7, -6]];
      return route.fulfill({ headers: cors, json: { elements: [{ type: "way", id: 1, tags: { building: "yes", "building:levels": "2" }, geometry: pts.map(p => at(...p)) }] } });
    }
    return route.abort();
  });
  await page.goto(`${SITE}#lat=${LAT}&lon=${LON}&kw=4&label=Test`);
  await page.waitForFunction(() => !document.getElementById("ar-btn").hidden);
  await page.waitForTimeout(700);
  return page;
}
const shot = (page, name) => OUT && page.screenshot({ path: path.join(OUT, name + ".png") });

// Desktop: a QR code of the current address.
{
  const page = await open({ viewport: { width: 1280, height: 900 } });
  await page.click("#ar-btn");
  await page.waitForSelector(".ar-qr");
  ok("desktop: QR code, no three.js download", await page.evaluate(() => !window.THREE_AR));
  await shot(page, "desktop-qr");
  if (OUT) fs.writeFileSync(path.join(OUT, "desktop-qr.txt"), page.url());
  await page.keyboard.press("Escape");
  ok("desktop: Escape closes the sheet", !(await page.locator("#ar-sheet").isVisible()));
  ok("desktop: no error, no CSP refusal", !page.problems.length, page.problems);

  // Model sizes, in metres.
  const m = await page.evaluate(async () => {
    const T = await AR.load(CONFIG.THREE_AR, "THREE_AR"), g = View3D.geometry();
    const box = (kind, name) => {
      const wrap = ArModel.build(T, g, kind), mesh = wrap.children[0].children.find(c => c.name === name);
      mesh.geometry.computeBoundingBox();
      const b = mesh.geometry.boundingBox, s = wrap.children[0].scale.x;
      return { min: b.min.toArray().map(v => v * s), max: b.max.toArray().map(v => v * s) };
    };
    // Every closed mesh encloses a positive volume when its faces look out.
    const volumes = ["real", "table"].flatMap(kind => ArModel.build(T, g, kind).children[0].children.map(mesh => {
      const p = mesh.geometry.attributes.position.array, ix = mesh.geometry.index.array;
      let v = 0;
      for (let i = 0; i < ix.length; i += 3) {
        const [a, b, c] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3];
        v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
      }
      return [kind + " " + mesh.name, v / 6];
    }));
    const roof = ArModel.build(T, g, "table").children[0].children.find(c => c.name === "roof");
    return { n: g.panels.length, needed: Sizing.panels(State.params.peakpower), rise: g.rise, front: g.front, roofH: g.roofH,
      glass: box("real", "glass"), mark: box("real", "mark"), table: box("table", "roof"), volumes, scale: roof.parent.scale.x };
  });
  const near = (a, b, tol = 0.02) => Math.abs(a - b) <= tol;
  ok("model: all the proposed panels", m.n === m.needed && m.n > 0, m);
  ok("real: glass runs from the frame's height to the back edge's", near(m.glass.min[1], m.front) && near(m.glass.max[1], m.front + m.rise), m);
  ok("real: outline is the 14 × 12 m roof, on the ground", near(m.mark.max[0] - m.mark.min[0], 14.06) && near(m.mark.max[2], 6.03) && near(m.mark.min[1], 0), m.mark);
  ok("real: the arrow is past the north edge", near(m.mark.min[2], -7.1), m.mark);
  ok("table: 0.5 m wide, standing on the table", near(m.table.max[0] - m.table.min[0], 0.5, 1e-3) && near(m.table.min[1], 0, 1e-6), m.table);
  ok("faces look outward", m.volumes.every(([, v]) => v > 0), m.volumes);
  const vol = Object.fromEntries(m.volumes);
  ok("table: the building's volume is right (L-shaped roof)", near(vol["table roof"], 144 * m.roofH, 2), vol);
  await page.close();
}

// iPhone: Chromium told that it supports rel="ar", as Safari does.
{
  const page = await open({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true, init: () => {
    const real = DOMTokenList.prototype.supports;
    DOMTokenList.prototype.supports = function (t) { return t === "ar" || real.call(this, t); };
  } });
  await page.locator("#map-card").scrollIntoViewIfNeeded();
  await shot(page, "phone-map");
  await page.click("#ar-btn");
  await page.waitForSelector("a.ar-choice");
  await page.waitForTimeout(200);
  await shot(page, "phone-sheet");
  const files = await page.evaluate(() => [...document.querySelectorAll("a.ar-choice")].map(a => (
    { kind: a.dataset.kind, rel: a.rel, img: a.firstElementChild.tagName, href: a.href })));
  ok("iPhone: two rel=ar links whose first child is an image", files.length === 2 && files.every(f => f.rel === "ar" && f.img === "IMG" && f.href.startsWith("blob:")), files);
  ok("iPhone: scale locked at real size only", files[0].href.endsWith("#allowsContentScaling=0") && !files[1].href.includes("#"));
  const usdz = await page.evaluate(async () => {
    const T = window.THREE_AR, g = View3D.geometry(), out = {};
    for (const kind of ["real", "table"]) out[kind] = [...new Uint8Array(await new T.USDZExporter().parseAsync(ArModel.build(T, g, kind), { quickLookCompatible: true }))];
    return out;
  });
  for (const [kind, bytes] of Object.entries(usdz)) {
    const b = Buffer.from(bytes);
    // USDZ: a zip, stored, each file's data on a 64-byte boundary.
    let at = 0, n = 0, good = true;
    while (b.readUInt32LE(at) === 0x04034b50) {
      const data = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28);
      good &&= b.readUInt16LE(at + 8) === 0 && data % 64 === 0;
      at = data + b.readUInt32LE(at + 18); n++;
    }
    ok(`iPhone: ${kind} USDZ is stored and 64-byte aligned (${n} files, ${Math.round(b.length / 1024)} KB)`, good && n >= 2);
    const scales = [...b.toString("latin1").matchAll(/matrix4d xformOp:transform = \( \(([-\d.e]+),/g)].map(x => Number(x[1]));
    const width = 14 * scales.reduce((p, s) => p * s, 1);
    ok(`iPhone: ${kind} USDZ carries its scale (roof ${width.toFixed(2)} m wide)`, scales.length > 0 && Math.abs(width - (kind === "real" ? 14 : 0.5)) < 0.01, scales);
    if (OUT) fs.writeFileSync(path.join(OUT, kind + ".usdz"), b);
  }
  ok("iPhone: no error, no CSP refusal", !page.problems.length, page.problems);
  await page.close();
}

// Android without ARCore: told what is missing. A lost library: said so.
{
  const page = await open({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });
  await page.click("#ar-btn");
  await page.waitForFunction(() => document.querySelector(".ar-body").textContent.includes("ARCore"));
  ok("Android without ARCore: a word on what is needed", true);
  await page.route("**/three-ar.js", r => r.abort());
  await page.evaluate(() => { AR.route = async () => "webxr"; return AR.open(); });
  ok("library not loaded: error shown", (await page.textContent(".ar-body")).includes("n'a pas pu démarrer"));
  await page.close();
}

await browser.close();
server.close();
console.log(failed ? `\n${failed} FAILED` : "\nAll passed");
process.exit(failed ? 1 : 0);
