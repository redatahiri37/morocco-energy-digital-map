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

# Fields the output file curates by hand and the upstream data cannot supply.
# On a merge these keep their existing value when the existing one is non-empty.
CURATED_FIELDS = ("source_url", "region", "precision", "source")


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
                         "counterpart")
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

    if dropped and not args.allow_data_loss:
        sys.exit(f"\nrefusing to write: it would drop {len(dropped)} curated feature(s) "
                 f"listed above. Re-run with --allow-data-loss if that is intended.")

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
