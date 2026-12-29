#!/usr/bin/env python3
"""
Merge our 4 generation GeoJSON files (gen_solar/wind/thermal/hydro) into
docs/data/morocco/power-plants.geojson, the file the live map reads.

v1.6 schema:
  id, name, capacity_mw, fuel_type, tech, status, commissioning_year,
  operator, region, precision, source, source_url

Two rules this script must respect, both learned the hard way:

1. `fuel_type` and `status` are not free text. The map matches them against a
   closed vocabulary (see MAP_FUEL_TYPES / MAP_STATUSES, mirrored from
   docs/app.js and docs/style.css). An earlier version emitted a richer
   taxonomy — solar_pv, solar_csp, gas_ccgt, gas_iscc, hfo, pumped_storage —
   none of which the map knows: 16 of 42 plants rendered grey and the
   renewables KPI, which filters on solar|wind|hydro, fell from 40 % to 23 %.
   The detail is still useful, so it is kept in `fuel_detail` and `tech`.

2. The output file carries hand-curated fields the upstream GeoJSON simply does
   not have: `source_url` (18 of 18 downstream, 0 of 42 upstream), real
   administrative regions such as "Drâa-Tafilalet" (upstream has no region at
   all; this script can only bucket coordinates), `precision` and a richer
   `source` string. A blind overwrite destroyed all of them. This script now
   MERGES: for a feature already in the output, curated values win. And
   because the two datasets have since diverged beyond matching — disjoint id
   schemes, different naming, 42 upstream features against 18 curated ones —
   the script is a DRY RUN by default. It reports what a write would destroy
   and writes nothing until you pass --write.
"""
import argparse
import json
import math
import re
import sys
import unicodedata
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "data" / "energy"
OUT = ROOT / "docs" / "data" / "morocco" / "power-plants.geojson"

SRC_FILES = ["gen_solar.geojson", "gen_wind.geojson", "gen_thermal.geojson", "gen_hydro.geojson"]

# Closed vocabularies the map understands.
# fuel_type: the "match" expression on ["get","fuel_type"] in docs/app.js
#            (anything else falls through to grey #888), and the
#            ["solar","wind","hydro"] filter behind the renewables KPI.
MAP_FUEL_TYPES = {"solar", "wind", "hydro", "coal", "gas", "oil"}
# status: the .status-pill classes defined in docs/style.css. Anything else
#         renders as an unstyled pill.
MAP_STATUSES = {"operational", "construction", "announced", "planned", "idle"}

# Upstream status spellings -> the map's vocabulary.
STATUS_MAP = {
    "operational": "operational",
    "under_construction": "construction",
    "construction": "construction",
    "planned": "planned",
    "announced": "announced",
    "idle": "idle",
}

PRECISION_MAP = {
    "exact": "exact",
    "approximate": "~5km",
    "centroid": "centroid",
}

# Fields the output curates by hand that the upstream either cannot supply or
# supplies far more coarsely. On a merge the existing value wins when non-empty.
# `tech` is here because the curated strings carry detail the upstream flattens:
# "Onshore wind, 87 turbines (Integrated Wind Programme)" against "Onshore wind",
# and docs/app.js tests it with /pumped/i to keep pumped storage out of the
# coverage figure, which Ember excludes.
CURATED_FIELDS = ("source_url", "region", "precision", "source", "tech")

# Anything else the curated file carries that this script does not generate is
# carried over verbatim — an allowlist alone goes stale every time a field is
# added upstream of here. gppd_id (checked against the WRI database by
# scripts/check-gppd.mjs in CI), annual_generation_gwh/_year and the gppd_*_note
# fields all arrived this way and would otherwise have been silently stripped.


def fuel_type(props: dict):
    """Return (fuel_type, fuel_detail): the map's vocabulary plus the detail."""
    sub = (props.get("subsector") or "").lower()
    tech = (props.get("technology") or "").lower()
    desc = (props.get("description") or "").lower()
    name = (props.get("name") or "").lower()

    if sub.startswith("solar"):
        csp = "csp" in sub or "trough" in tech or "tower" in tech
        return "solar", ("solar_csp" if csp else "solar_pv")
    if sub == "wind":
        return "wind", "wind"
    if sub == "hydro":
        pumped = "pumped" in tech or "step" in name
        return "hydro", ("pumped_storage" if pumped else "hydro")
    if sub == "thermal":
        # Order matters: a plant tagged "Coal / Gas" is counted as coal, which
        # is how the curated file classifies Kenitra.
        if "coal" in tech or "coal" in desc:
            return "coal", "coal"
        if "iscc" in tech or "iscc" in desc:
            return "gas", "gas_iscc"
        if "ccgt" in tech or "combined cycle" in tech:
            return "gas", "gas_ccgt"
        if "fuel oil" in tech or "hfo" in tech:
            return "oil", "hfo"
        # No tech hint at all. Do not guess a fuel: emit the unmapped value so
        # the vocabulary check below fails loudly and the upstream record gets
        # a proper `technology` instead of the map quietly drawing it grey.
        return "thermal", "thermal"
    return (sub or "unknown"), (sub or "unknown")


def region_for(lon: float, lat: float) -> str:
    """Coarse coordinate bucket, used ONLY for features the curated file does
    not already carry a real administrative region for."""
    if lat >= 34.5:
        return "North"
    if lat < 30:
        return "Southern Provinces"
    # Everything between: coastal strip vs interior. The previous version left
    # lat in [30, 32.5) with lon > -7 unmatched, so it fell through to a bare
    # "Central" while the band above returned "Central / Atlas" — two names for
    # one region, and a silent gap.
    if lon <= -7:
        return "Atlantic"
    return "Central / Atlas"


def transform(feat: dict) -> dict:
    p = feat["properties"]
    lon, lat = feat["geometry"]["coordinates"][0], feat["geometry"]["coordinates"][1]
    ft, detail = fuel_type(p)
    raw_status = (p.get("status") or "operational").lower()
    return {
        "type": "Feature",
        "geometry": feat["geometry"],
        "properties": {
            "id": p.get("id"),
            "name": p.get("name"),
            "capacity_mw": p.get("capacity_mw"),
            "fuel_type": ft,
            "fuel_detail": detail,
            "tech": p.get("technology") or "",
            "status": STATUS_MAP.get(raw_status, raw_status),
            "commissioning_year": p.get("year_operational"),
            "operator": p.get("operator") or "",
            "region": region_for(lon, lat),
            "precision": PRECISION_MAP.get(p.get("coord_confidence", ""), "approximate"),
            "source": p.get("source") or "",
            "source_url": "",
            "description": p.get("description") or "",
        },
    }


def norm_name(name: str) -> str:
    """Fold a plant name for matching across the two datasets: accents, case,
    parentheticals and punctuation all differ between them
    ("Abdelmoumen Pumped Storage (STEP)" vs "Abdelmoumen Pumped Storage",
    "Ain Beni Mathar ISCC" vs "Aïn Beni Mathar ISCC")."""
    n = unicodedata.normalize("NFKD", name or "")
    n = "".join(c for c in n if not unicodedata.combining(c)).lower()
    n = re.sub(r"\([^)]*\)", " ", n)          # drop parentheticals
    n = re.sub(r"[^a-z0-9]+", " ", n)
    return " ".join(n.split())


def feature_keys(props: dict):
    """Keys a feature can be matched on, most specific first. The two datasets
    use disjoint id schemes (`gen-abdel` vs `abdelmoumen-psh`), so the
    normalised name is in practice the only one that matches."""
    keys = []
    if props.get("id"):
        keys.append(("id", props["id"]))
    if props.get("name"):
        keys.append(("name", norm_name(props["name"])))
    return keys


def build_index(existing_features):
    index = {}
    for ft in existing_features:
        for key in feature_keys(ft.get("properties") or {}):
            index.setdefault(key, ft["properties"])
    return index


def merge_curated(generated, index):
    """Carry hand-curated fields over from the file being replaced. Returns
    (preserved counts, the set of existing keys that were matched)."""
    preserved = Counter()
    matched = set()
    for ft in generated:
        prev = None
        for key in feature_keys(ft["properties"]):
            if key in index:
                prev, _ = index[key], matched.add(key)
                break
        if not prev:
            continue
        for field in CURATED_FIELDS:
            old = prev.get(field)
            if old not in (None, "") and ft["properties"].get(field) != old:
                ft["properties"][field] = old
                preserved[field] += 1
        # Fields this script knows nothing about: keep them rather than drop
        # them. A generated feature never has the key at all, so this cannot
        # overwrite anything the generator computed.
        for field, old in prev.items():
            if field not in ft["properties"] and old not in (None, ""):
                ft["properties"][field] = old
                preserved[field] += 1
    return preserved, matched


def unmatched_existing(existing_features, matched):
    """Existing features no generated feature corresponds to — the ones a
    write would silently drop."""
    out = []
    for ft in existing_features:
        keys = feature_keys(ft.get("properties") or {})
        if keys and not any(k in matched for k in keys):
            out.append((ft["properties"].get("name") or "(unnamed)",
                        ft["properties"].get("source_url") or ""))
        elif not keys:
            out.append(("(no id or name)", ft["properties"].get("source_url") or ""))
    return out


def unmatched_generated(generated, index):
    """Generated features with no counterpart in the curated file — the ones a
    write would ADD. After an audit of the curated list these are suspect: the
    upstream may still carry a plant the audit removed for not existing."""
    out = []
    for ft in generated:
        props = ft.get("properties") or {}
        if not any(k in index for k in feature_keys(props)):
            out.append((props.get("name") or "(unnamed)", props.get("fuel_type") or "",
                        props.get("capacity_mw")))
    return out


def km_between(a, b):
    """Great-circle distance between two [lon, lat] points."""
    lon1, lat1, lon2, lat2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = (math.sin((lat2 - lat1) / 2) ** 2
         + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2)
    return 12742 * math.asin(math.sqrt(h))


def regressions(generated, existing_features):
    """Matched features whose curated position or capacity a write would
    replace with a different upstream one (same tolerances as
    scripts/check-gppd.mjs: 5 km, 10 %). A large distance can also mean the
    name matched the wrong plant: upstream's "Hassan II Dam (STEP)" does not
    exist, and folds to the same name as the real "Hassan II (Al Wahda) Dam"."""
    index = {}
    for ft in existing_features:
        for key in feature_keys(ft.get("properties") or {}):
            index.setdefault(key, ft)
    out = []
    for ft in generated:
        prev = next((index[k] for k in feature_keys(ft["properties"]) if k in index), None)
        if not prev:
            continue
        diffs = []
        km = km_between(ft["geometry"]["coordinates"], prev["geometry"]["coordinates"])
        if km > 5:
            diffs.append(f"moves {km:.0f} km")
        new, old = ft["properties"].get("capacity_mw"), prev["properties"].get("capacity_mw")
        if old and (new is None or abs(new - old) > 0.1 * old):
            diffs.append(f"{old} -> {new} MW")
        if diffs:
            out.append((prev["properties"].get("name"), ft["properties"].get("name"), diffs))
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--write", action="store_true",
                    help="actually write the output file (without this the script only "
                         "validates and reports, because a write can destroy curated data)")
    ap.add_argument("--overwrite-curated", action="store_true",
                    help="take generated values for source_url/region/precision/source "
                         "instead of keeping the curated ones already in the output file")
    ap.add_argument("--allow-data-loss", action="store_true",
                    help="permit a write that drops curated features having no upstream "
                         "counterpart, or replaces curated positions and capacities")
    args = ap.parse_args(argv)

    generated = []
    for fname in SRC_FILES:
        path = SRC_DIR / fname
        if not path.exists():
            sys.exit(f"missing input: {path}")
        for ft in json.loads(path.read_text())["features"]:
            generated.append(transform(ft))

    # Vocabulary check — the guard that would have caught the grey-plant bug.
    bad_fuel = Counter(f["properties"]["fuel_type"] for f in generated
                       if f["properties"]["fuel_type"] not in MAP_FUEL_TYPES)
    bad_status = Counter(f["properties"]["status"] for f in generated
                         if f["properties"]["status"] not in MAP_STATUSES)
    for label, counts, vocab in (("fuel_type", bad_fuel, MAP_FUEL_TYPES),
                                 ("status", bad_status, MAP_STATUSES)):
        if counts:
            print(f"ERROR: {sum(counts.values())} feature(s) carry a {label} the map "
                  f"cannot render: {dict(counts)}", file=sys.stderr)
            print(f"       the map only understands {sorted(vocab)}", file=sys.stderr)

    existing = []
    if OUT.exists():
        try:
            existing = json.loads(OUT.read_text()).get("features", [])
        except json.JSONDecodeError as e:
            sys.exit(f"{OUT} is not valid JSON ({e}); refusing to overwrite it")

    matched = set()
    if args.overwrite_curated:
        print("--overwrite-curated: generated values will replace curated ones")
        _, matched = merge_curated([dict(f) for f in generated], build_index(existing))
    else:
        preserved, matched = merge_curated(generated, build_index(existing))
        print(f"Preserved curated fields from {OUT.name}: {dict(preserved) or 'none'}")

    dropped = unmatched_existing(existing, matched)
    added = unmatched_generated(generated, build_index(existing))
    changed = regressions(generated, existing)
    no_url = sum(1 for f in generated if not f["properties"].get("source_url"))

    print(f"\nInputs : {len(generated)} features from {len(SRC_FILES)} gen_*.geojson files")
    print(f"Output : {OUT.relative_to(ROOT)} currently holds {len(existing)} features")
    if dropped:
        print(f"\n{len(dropped)} curated feature(s) in the output have NO upstream "
              f"counterpart and would be lost by a write:")
        for name, url in dropped:
            print(f"  - {name}" + (f"   [source_url: {url}]" if url else ""))
        print("\nThe two datasets have diverged: they use disjoint id schemes "
              "(upstream `gen-*` vs curated `*-psh`/`*-coal`) and differ in naming, "
              "so most curated records cannot be matched to an upstream one.")
    if added:
        print(f"\n{len(added)} upstream feature(s) have NO counterpart in the curated "
              f"file and would be ADDED by a write:")
        for name, fuel, mw in added:
            print(f"  - {name}" + (f"   [{fuel}" + (f", {mw} MW]" if mw else "]") if fuel else ""))
        print("\nThe curated file has been audited; the upstream has not. A plant "
              "missing here may have been removed deliberately for not existing, so "
              "check each against a source before letting a write re-add it.")
    if changed:
        print(f"\n{len(changed)} matched feature(s) would have their curated position or "
              f"capacity replaced by the upstream one:")
        for old_name, new_name, diffs in changed:
            print(f"  - {old_name}  <-  {new_name}   [{', '.join(diffs)}]")
    if no_url:
        print(f"\n{no_url} of {len(generated)} generated features have no source_url "
              f"(the upstream gen_*.geojson files carry none).")

    if bad_fuel or bad_status:
        sys.exit("\nrefusing to write: fix the vocabulary above, or the map will "
                 "draw these features grey / unstyled")

    if not args.write:
        print(f"\nDry run — {OUT.name} NOT written. Re-run with --write once you have "
              f"checked the report above.")
        return 0

    if (dropped or changed) and not args.allow_data_loss:
        sys.exit(f"\nrefusing to write: it would drop {len(dropped)} curated feature(s) and "
                 f"overwrite the position or capacity of {len(changed)}, listed above. "
                 f"Re-run with --allow-data-loss if that is intended.")

    OUT.write_text(json.dumps({"type": "FeatureCollection", "features": generated},
                              separators=(",", ":")))
    print(f"\nWrote {OUT} — {len(generated)} features (was {len(existing)})")
    fuels = Counter(f["properties"]["fuel_type"] for f in generated)
    total_mw = sum(f["properties"]["capacity_mw"] or 0 for f in generated)
    renew_mw = sum(f["properties"]["capacity_mw"] or 0 for f in generated
                   if f["properties"]["fuel_type"] in ("solar", "wind", "hydro"))
    print(f"Total capacity: {total_mw:,} MW")
    print(f"Renewables share (as the map computes it): "
          f"{round(100 * renew_mw / total_mw) if total_mw else 0} %")
    print(f"By fuel: {dict(fuels)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
