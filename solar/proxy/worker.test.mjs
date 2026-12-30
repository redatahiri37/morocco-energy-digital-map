/* Worker tests — no framework, no install: `node worker.test.mjs` from this
 * directory. Covers the POST /e analytics endpoint (validation, privacy
 * guarantees, graceful degradation) and checks that adding it did not break
 * the existing /pvcalc routing.
 */
import worker from "./worker.js";

const written = [];
const env = { SOLAR_ANALYTICS: { writeDataPoint: (d) => written.push(d) } };
const ORIGIN = "https://solar.wattu.org";
const post = (body) => new Request("https://w.dev/e", {
  method: "POST", headers: { Origin: ORIGIN, "content-type": "text/plain" }, body,
});
let fail = 0;
const ok = (name, cond, extra="") => { console.log((cond?"PASS":"FAIL")+" — "+name+(extra?"  "+extra:"")); if(!cond) fail++; };

// 1. valid beacon
let r = await worker.fetch(post(JSON.stringify({
  sid: "abc123", ev: [
    { e: "view", t: 0, ref: "linkedin.com", dev: "mobile", w: 390, lang: "fr-MA" },
    { e: "estimate", t: 12, src: "typed", lat: 33.6, lon: -7.6 },
    { e: "outcome", t: 20, bill: 750, kwp: 3.5, payback: 6.4, savings: 5200 },
  ],
})), env);
ok("valid beacon → 204", r.status === 204, "got "+r.status);
ok("3 data points written", written.length === 3, "got "+written.length);
ok("CORS echoes origin", r.headers.get("access-control-allow-origin") === ORIGIN);
const est = written[1];
ok("estimate blobs", est.blobs[0]==="estimate" && est.blobs[1]==="abc123" && est.blobs[5]==="typed", JSON.stringify(est.blobs));
ok("estimate doubles lat/lon", est.doubles[4]===33.6 && est.doubles[5]===-7.6, JSON.stringify(est.doubles));
ok("index is event name", est.indexes[0]==="estimate");
ok("outcome doubles", JSON.stringify(written[2].doubles)==="[20,0,0,0,0,0,750,3.5,6.4,5200]", JSON.stringify(written[2].doubles));

// 1b. roof event keeps its source
written.length = 0;
await worker.fetch(post(JSON.stringify({ sid:"x", ev:[{e:"roof", t:3, src:"osm"}] })), env);
ok("roof event stored with src", written.length===1 && written[0].blobs[0]==="roof" && written[0].blobs[5]==="osm", JSON.stringify(written[0]&&written[0].blobs));

// 2. unknown event dropped
written.length = 0;
await worker.fetch(post(JSON.stringify({ sid:"x", ev:[{e:"evil_exfil", addr:"12 rue X"}] })), env);
ok("unknown event dropped", written.length === 0);

// 3. unlisted key never stored
written.length = 0;
await worker.fetch(post(JSON.stringify({ sid:"x", ev:[{e:"view", address:"12 rue Hassan II", ip:"1.2.3.4"}] })), env);
ok("unlisted keys not stored", JSON.stringify(written[0]).indexOf("Hassan") === -1 && JSON.stringify(written[0]).indexOf("1.2.3.4") === -1, JSON.stringify(written[0]));

// 4. garbage / oversized / non-numeric
written.length = 0;
r = await worker.fetch(post("not json at all"), env);
ok("garbage body → 204, nothing written", r.status===204 && written.length===0);
r = await worker.fetch(post("x".repeat(9000)), env);
ok("oversized body → 204, nothing written", r.status===204 && written.length===0);
written.length = 0;
await worker.fetch(post(JSON.stringify({ sid:"x", ev:[{e:"view", w:"NaN-ish", ref:{a:1}}] })), env);
ok("non-numeric coerced to 0", written[0].doubles.every(Number.isFinite), JSON.stringify(written[0].doubles));
ok("non-string blob stored as 'other'", written[0].blobs[2]==="other", JSON.stringify(written[0].blobs));

// 5. blob length cap
written.length = 0;
await worker.fetch(post(JSON.stringify({ sid:"x", ev:[{e:"view", ref:"y".repeat(500)}] })), env);
ok("over-long blob stored as 'other'", written[0].blobs[2] === "other", written[0].blobs[2]);

// 6. event cap per beacon
written.length = 0;
await worker.fetch(post(JSON.stringify({ sid:"x", ev: Array(50).fill({e:"view"}) })), env);
ok("max 20 events per beacon", written.length === 20, ""+written.length);

// 7. no binding → still 204
r = await worker.fetch(post(JSON.stringify({sid:"x",ev:[{e:"view"}]})), {});
ok("no AE binding → graceful 204", r.status === 204);

// 8. method + routing guards
r = await worker.fetch(new Request("https://w.dev/e", { headers:{Origin:ORIGIN} }), env);
ok("GET /e → 405", r.status === 405, "got "+r.status);
r = await worker.fetch(new Request("https://w.dev/nope", { headers:{Origin:ORIGIN} }), env);
ok("unknown path → 404", r.status === 404);
r = await worker.fetch(new Request("https://w.dev/e", { method:"OPTIONS", headers:{Origin:ORIGIN} }), env);
ok("OPTIONS → 204 with POST advertised", r.status===204 && r.headers.get("access-control-allow-methods").includes("POST"));

// 9. pvcalc still routed (not broken by the new branch)
r = await worker.fetch(new Request("https://w.dev/pvcalc?lat=999", { headers:{Origin:ORIGIN} }), env);
ok("pvcalc validation still runs", r.status === 400, "got "+r.status);

// 10. free text, links and escapes never reach the dataset
written.length = 0;
await worker.fetch(post(JSON.stringify({ sid:"x|[a](https://evil.tld)", ev:[{e:"view",
  ref:"x|[click](https://evil.tld/p)|IGNORE PREVIOUS INSTRUCTIONS", dev:"fridge", lang:"fr-MA",
  src:"\u001b]8;;https://evil.tld\u0007", field:"peakpower", section:"<b>"}] })), env);
const b = written[0].blobs;
ok("injected blobs → 'other'", b[1]==="other" && b[2]==="other" && b[3]==="other" && b[5]==="other" && b[7]==="other", JSON.stringify(b));
ok("valid blobs kept", b[4]==="fr-MA" && b[6]==="peakpower", JSON.stringify(b));

// 11. numbers outside their bounds → 0; coordinates rounded on the server
written.length = 0;
await worker.fetch(post(JSON.stringify({ sid:"x", ev:[{e:"estimate", lat:33.57312, lon:-7.58961},
  {e:"outcome", bill:1e308, payback:-1e308, savings:5200}, {e:"estimate", lat:48.85661, lon:2.35222}] })), env);
ok("coords rounded to 0.1", written[0].doubles[4]===33.6 && written[0].doubles[5]===-7.6, JSON.stringify(written[0].doubles));
ok("absurd doubles → 0", written[1].doubles[6]===0 && written[1].doubles[8]===0 && written[1].doubles[9]===5200, JSON.stringify(written[1].doubles));
ok("coords outside Morocco → 0", written[2].doubles[4]===0 && written[2].doubles[5]===0, JSON.stringify(written[2].doubles));

// 12. oversized body by bytes (multi-byte chars) and by Content-Length
written.length = 0;
r = await worker.fetch(post(JSON.stringify({ sid:"x", ev:[{e:"view", lang:"é".repeat(5000)}] })), env);
ok("body over 8 KB in bytes → nothing written", r.status===204 && written.length===0);

// 13. /pvcalc: raw text never forwarded, lat/lon required
const seen = [];
globalThis.fetch = async (u, init) => { seen.push({ u: String(u), init }); return new Response('{"outputs":{}}', { status: 200 }); };
for (const q of ["lat=&lon=", "lat=0x21&lon=-7", "lat=1e1&lon=-7", "lat=%2033%20&lon=-7", "peakpower=3"]) {
  r = await worker.fetch(new Request("https://w.dev/pvcalc?"+q, { headers:{Origin:ORIGIN} }), env);
  ok("pvcalc rejects "+q, r.status === 400, "got "+r.status);
}
ok("nothing forwarded for rejected input", seen.length === 0, JSON.stringify(seen));
r = await worker.fetch(new Request("https://w.dev/pvcalc?lon=-7.589612&lat=33.573109&peakpower=3.50&aspect=-45", { headers:{Origin:ORIGIN} }), env);
ok("valid pvcalc → 200", r.status === 200, "got "+r.status);
ok("forwarded normalised", seen[0] && seen[0].u.includes("lat=33.5731") && seen[0].u.includes("lon=-7.5896") && seen[0].u.includes("peakpower=3.5&"), seen[0] && seen[0].u);
ok("errors and redirects not edge-cached", seen[0] && seen[0].init.cf.cacheTtlByStatus["300-599"] === 0);
ok("redirects not followed", seen[0] && seen[0].init.redirect === "manual");

// 13b. JRC down: its maintenance redirect, or an HTML page with 200, is an
// error with no cache, never PVGIS data (24 Dec 2026: served as JSON, cached a day).
const pv = () => worker.fetch(new Request("https://w.dev/pvcalc?lat=33.5731&lon=-7.5898&peakpower=1", { headers:{Origin:ORIGIN} }), env);
globalThis.fetch = async () => new Response(null, { status: 302, headers: { location: "https://joint-research-centre.ec.europa.eu/temporary-unavailability-services_en" } });
r = await pv();
ok("JRC redirect → 503, JSON error", r.status === 503 && (await r.json()).status === 503, "got "+r.status);
ok("…not cacheable", !/max-age=86400/.test(r.headers.get("cache-control") || ""), r.headers.get("cache-control"));
globalThis.fetch = async () => new Response("<!DOCTYPE html><html>Temporary unavailability</html>", { status: 200 });
r = await pv();
ok("HTML with 200 → 502, JSON error", r.status === 502 && (await r.json()).status === 502, "got "+r.status);
ok("…not cacheable", !/max-age=86400/.test(r.headers.get("cache-control") || ""), r.headers.get("cache-control"));
globalThis.fetch = async () => new Response('{"outputs":{"totals":{"fixed":{"E_y":1650}}}}', { status: 200 });
r = await pv();
ok("PVGIS JSON still passes through, a day of cache", r.status === 200 && (await r.json()).outputs.totals.fixed.E_y === 1650 && /max-age=86400/.test(r.headers.get("cache-control")));
ok("nosniff on responses", r.headers.get("x-content-type-options") === "nosniff");

// 14. rate limit without the binding: per-isolate fallback, separate buckets
let limited = 0;
const ipReq = (path) => new Request("https://w.dev"+path, { headers:{Origin:ORIGIN, "CF-Connecting-IP":"9.9.9.9"} });
const origErr = console.error; console.error = () => {};
for (let i = 0; i < 70; i++) {
  r = await worker.fetch(ipReq("/pvcalc?lat=33&lon=-7&peakpower="+(1+i%50)), env);
  if (r.status === 429) limited++;
}
r = await worker.fetch(new Request("https://w.dev/e", { method:"POST", headers:{Origin:ORIGIN,"CF-Connecting-IP":"9.9.9.9"}, body: JSON.stringify({sid:"x",ev:[{e:"view"}]}) }), env);
console.error = origErr;
ok("no binding → still limited (10 of 70 refused)", limited === 10, "got "+limited);
ok("/e has its own bucket", r.status === 204 && written.length > 0);

// 15. CORS: only Wattu origins get their own origin back
for (const o of ["http://localhost:8765", "https://redatahiri37.github.io", "https://evil.example", "http://x.atlas-solar.pages.dev", "https://atlas-solar.pages.dev.evil.com"]) {
  r = await worker.fetch(new Request("https://w.dev/e", { method:"OPTIONS", headers:{Origin:o} }), env);
  ok("CORS refuses "+o, r.headers.get("access-control-allow-origin") === "https://solar.wattu.org", r.headers.get("access-control-allow-origin"));
}
for (const o of ["https://solar.wattu.org", "https://4090bafd.atlas-solar.pages.dev"]) {
  r = await worker.fetch(new Request("https://w.dev/e", { method:"OPTIONS", headers:{Origin:o} }), env);
  ok("CORS allows "+o, r.headers.get("access-control-allow-origin") === o);
}

// 16. /csp: both report formats, cut to directive, host and path
const csp = [];
env.CSP_REPORTS = { writeDataPoint: (d) => csp.push(d) };
const cspPost = (body, type) => new Request("https://w.dev/csp", {
  method: "POST", headers: { Origin: ORIGIN, "content-type": type }, body,
});
r = await worker.fetch(cspPost(JSON.stringify([
  { type: "csp-violation", url: "https://solar.wattu.org/ville/fes/?utm=x", user_agent: "Mozilla/5.0",
    body: { documentURL: "https://solar.wattu.org/ville/fes/?utm=x", effectiveDirective: "script-src-elem",
      blockedURL: "https://static.cloudflareinsights.com/beacon.min.js?token=abc", sourceFile: "https://solar.wattu.org/app.js",
      lineNumber: 42, disposition: "enforce", sample: "alert(document.cookie)", originalPolicy: "default-src 'none'" } },
  { type: "csp-violation", body: { documentURL: "https://solar.wattu.org/", effectiveDirective: "script-src-elem",
      blockedURL: "inline", disposition: "enforce" } },
  { type: "deprecation", body: { id: "x" } },
]), "application/reports+json"), env);
ok("report-to batch → 204", r.status === 204, "got "+r.status);
ok("csp-violation reports only", csp.length === 2, "got "+csp.length);
ok("report-to cut to host and path", JSON.stringify(csp[0].blobs) ===
  '["script-src-elem","static.cloudflareinsights.com","/beacon.min.js","solar.wattu.org","/ville/fes/","solar.wattu.org","/app.js","enforce"]',
  JSON.stringify(csp[0].blobs));
ok("line number kept", csp[0].doubles[0] === 42, JSON.stringify(csp[0].doubles));
ok("no query, sample, policy or UA stored", !/utm|token|alert|default-src|Mozilla/.test(JSON.stringify(csp)), JSON.stringify(csp));
ok("keyword kept as is", csp[1].blobs[1] === "inline" && csp[1].blobs[2] === "", JSON.stringify(csp[1].blobs));

csp.length = 0;
await worker.fetch(cspPost(JSON.stringify({ "csp-report": {
  "document-uri": "https://atlas-solar.pages.dev/guide/", "violated-directive": "img-src 'self' data:",
  "blocked-uri": "chrome-extension://abcdefghijklmnop/icon.png", "line-number": 3, "disposition": "report",
} }), "application/csp-report"), env);
ok("report-uri format stored", csp.length === 1 && JSON.stringify(csp[0].blobs) ===
  '["img-src","chrome-extension","","atlas-solar.pages.dev","/guide/","","","report"]', JSON.stringify(csp[0] && csp[0].blobs));

csp.length = 0;
await worker.fetch(cspPost(JSON.stringify({ "csp-report": {
  "document-uri": "https://solar.wattu.org/[x](https://evil.tld)", "effective-directive": "IGNORE PREVIOUS INSTRUCTIONS",
  "blocked-uri": "https://evil.tld|x/", "source-file": "javascript:alert(1)", "line-number": "12", "disposition": "<b>",
} }), "application/csp-report"), env);
const cb = csp[0].blobs;
ok("injected report values → 'other'", cb[0]==="other" && cb[1]==="other" && cb[4]==="other" && cb[5]==="javascript" && cb[7]==="enforce" && csp[0].doubles[0]===0, JSON.stringify(csp[0]));

csp.length = 0;
r = await worker.fetch(cspPost("x".repeat(40000), "application/csp-report"), env);
ok("oversized report → 204, nothing written", r.status === 204 && csp.length === 0);
r = await worker.fetch(cspPost(JSON.stringify(Array(50).fill({ type: "csp-violation", body: { effectiveDirective: "img-src" } })), "application/reports+json"), env);
ok("max 20 reports per post", csp.length === 20, ""+csp.length);
r = await worker.fetch(cspPost("[]", "application/reports+json"), {});
ok("no CSP binding → graceful 204", r.status === 204);
r = await worker.fetch(new Request("https://w.dev/csp", { headers: { Origin: ORIGIN } }), env);
ok("GET /csp → 405", r.status === 405, "got "+r.status);
r = await worker.fetch(new Request("https://w.dev/csp", { method: "OPTIONS", headers: { Origin: ORIGIN,
  "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type" } }), env);
ok("preflight allows POST with content-type", r.status === 204 &&
  r.headers.get("access-control-allow-origin") === ORIGIN &&
  r.headers.get("access-control-allow-headers") === "content-type");

// 17. /flow/es-ma: REE's Spain–Morocco exchange, read and converted
const { latestFlow, madridMs, madridDate } = await import("./flow.js");
const ree = (rows) => "null(" + JSON.stringify({ valoresHorariosGeneracion: rows }) + ");";
const row = (ts, expMar, impMar) => ({ ts, dem: 29998, expMar, impMar, expPor: 0, impPor: 586 });

ok("summer time is UTC+2", madridMs("2026-07-15 14:20") === Date.UTC(2026, 6, 15, 12, 20));
ok("winter time is UTC+1", madridMs("2026-01-15 14:20") === Date.UTC(2026, 0, 15, 13, 20));
ok("repeated hour: 2A then 2B", madridMs("2026-10-25 2A:05") === Date.UTC(2026, 9, 25, 0, 5) &&
  madridMs("2026-10-25 2B:05") === Date.UTC(2026, 9, 25, 1, 5));
ok("not a REE time → NaN", Number.isNaN(madridMs("2026-10-18T14:20")));
ok("date is Madrid's, not UTC's", madridDate(Date.UTC(2026, 9, 17, 22, 30)) === "2026-10-18");

const at1430 = Date.UTC(2026, 9, 18, 12, 30);   // 14:30 in Madrid
let fl = latestFlow(ree([row("2026-10-18 14:15", -344, 0), row("2026-10-18 14:20", -640, 0)]), at1430);
ok("Spain exporting → Morocco importing", fl && fl.net_import_mw === 640 && fl.at === Date.UTC(2026, 9, 18, 12, 20), JSON.stringify(fl));
fl = latestFlow(ree([row("2026-10-18 14:20", 0, 230)]), at1430);
ok("Spain importing → Morocco exporting", fl && fl.net_import_mw === -230, JSON.stringify(fl));
fl = latestFlow(ree([row("2026-10-18 14:20", -500, 0), { ts: "2026-10-18 14:25", dem: 1 }, row("2026-10-18 15:00", -9, 0)]), at1430);
ok("future and empty rows skipped", fl && fl.net_import_mw === 500, JSON.stringify(fl));
ok("absurd value skipped", latestFlow(ree([row("2026-10-18 14:20", -99999, 0)]), at1430) === null);
ok("text numbers refused", latestFlow(ree([row("2026-10-18 14:20", "-640", 0)]), at1430) === null);
ok("not JSONP → null", latestFlow("<html>maintenance</html>", at1430) === null);
ok("no series → null", latestFlow(ree(null), at1430) === null);

const MAP_ORIGIN = "https://energy.wattu.org";
const flowReq = (init = {}) => new Request("https://w.dev/flow/es-ma", { headers: { Origin: MAP_ORIGIN }, ...init });
const MAD = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid", hourCycle: "h23",
  year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
const madridTs = (t) => MAD.format(new Date(t));   // "2026-10-18 14:20", as REE writes it

seen.length = 0;
globalThis.fetch = async (u, init) => {
  seen.push({ u: String(u), init });
  return new Response(ree([row(madridTs(Date.now() - 5 * 60e3), -640, 0)]), { status: 200 });
};
r = await worker.fetch(flowReq(), env);
const flowBody = await r.json();
ok("flow → 200", r.status === 200, "got " + r.status);
ok("flow body is at + net_import_mw only", JSON.stringify(Object.keys(flowBody)) === '["at","net_import_mw"]' &&
  flowBody.net_import_mw === 640 && !Number.isNaN(Date.parse(flowBody.at)), JSON.stringify(flowBody));
ok("CORS for the energy map", r.headers.get("access-control-allow-origin") === MAP_ORIGIN);
ok("browser keeps it 5 min", r.headers.get("cache-control") === "public, max-age=300");
ok("asks REE for today in Madrid", seen[0] && seen[0].u ===
  "https://demanda.ree.es/WSvisionaMovilesPeninsulaRest/resources/demandaGeneracionPeninsula?curva=DEMANDAAU&fecha=" + madridDate(Date.now()),
  seen[0] && seen[0].u);
ok("REE answer edge-cached 5 min, errors never", seen[0] && seen[0].init.cf.cacheTtlByStatus["200-299"] === 300 &&
  seen[0].init.cf.cacheTtlByStatus["400-599"] === 0);

globalThis.fetch = async () => new Response(ree([row(madridTs(Date.now() - 3 * 3600e3), -640, 0)]));
r = await worker.fetch(flowReq(), env);
ok("stale REE data → 503", r.status === 503, "got " + r.status);
globalThis.fetch = async () => new Response("down", { status: 500 });
r = await worker.fetch(flowReq(), env);
ok("REE down → 502 with CORS", r.status === 502 && r.headers.get("access-control-allow-origin") === MAP_ORIGIN, "got " + r.status);
globalThis.fetch = async () => new Response("<html>maintenance</html>");
r = await worker.fetch(flowReq(), env);
ok("unreadable REE answer → 502", r.status === 502, "got " + r.status);
globalThis.fetch = async () => { throw new Error("timeout"); };
r = await worker.fetch(flowReq(), env);
ok("REE silent → 504", r.status === 504, "got " + r.status);
r = await worker.fetch(flowReq({ method: "POST", body: "{}" }), env);
ok("POST /flow/es-ma → 405", r.status === 405, "got " + r.status);

console.log(fail ? "\n"+fail+" FAILURE(S)" : "\nall green");
process.exit(fail ? 1 : 0);
