import csv
import json
import math
import os
import sys
from collections import defaultdict

os.makedirs("src/assets/data", exist_ok=True)
os.makedirs("docs", exist_ok=True)


def normalize_col(name: str) -> str:
    return name.strip().lower().replace(" ", "_").replace("-", "_")


def load_csv_with_schema(path: str, schema_spec: dict[str, list[str]] | None = None):
    if not os.path.exists(path):
        print(f"[ERROR] Missing required dataset file: {path}", file=sys.stderr)
        sys.exit(1)

    with open(path, "r", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        headers = reader.fieldnames or []
        rows = list(reader)

    if not schema_spec:
        return rows, {}

    norm_to_actual = {normalize_col(h): h for h in headers}
    col_map: dict[str, str] = {}
    missing: list[tuple[str, list[str]]] = []

    for canonical, aliases in schema_spec.items():
        matched = None
        for alias in aliases:
            key = normalize_col(alias)
            if key in norm_to_actual:
                matched = norm_to_actual[key]
                break
        if matched is None:
            missing.append((canonical, aliases))
        else:
            col_map[canonical] = matched

    if missing:
        print(f"\n[ERROR] Column mismatch in {path}:", file=sys.stderr)
        for canonical, aliases in missing:
            print(
                f"  - Missing required field '{canonical}' (accepted column names: {', '.join(aliases)})",
                file=sys.stderr,
            )
        print(f"  Actual columns present in {path}: {headers}", file=sys.stderr)
        sys.exit(1)

    return rows, col_map


def parse_bool(val: object) -> bool:
    s = str(val or "").strip().lower()
    return s in ("true", "1", "yes", "y")


def parse_float(val: object, default: float | None = None) -> float | None:
    s = str(val or "").strip()
    if s == "":
        return default
    return float(s)


def parse_int(val: object, default: int | None = None) -> int | None:
    s = str(val or "").strip()
    if s == "":
        return default
    return int(round(float(s)))


def compute_next_quarter(latest_date_id: str, latest_year: int, latest_quarter: int | None) -> str:
    if latest_quarter is not None and 1 <= latest_quarter <= 4:
        nq = 1 if latest_quarter == 4 else latest_quarter + 1
        ny = latest_year + 1 if latest_quarter == 4 else latest_year
        return f"{ny}-Q{nq}"
    if "-Q" in latest_date_id:
        try:
            yr_str, q_str = latest_date_id.split("-Q", 1)
            yr = int(yr_str)
            q = int(q_str)
            nq = 1 if q == 4 else q + 1
            ny = yr + 1 if q == 4 else yr
            return f"{ny}-Q{nq}"
        except ValueError:
            pass
    return f"{latest_year + 1}-Q1"


COUNTRY_SCHEMA = {
    "country_code": ["country_code", "country_iso", "iso3"],
    "country_name": ["country_name", "country", "name"],
    "eu_member": ["eu_member", "is_eu_member", "eu"],
    "income_group": ["income_group", "world_bank_income_group"],
    "who_region": ["who_region"],
}

DATE_SCHEMA = {
    "date_id": ["date_id", "period_id", "quarter_id"],
    "year": ["year", "calendar_year"],
    "quarter": ["quarter", "qtr"],
    "period_label": ["period_label", "label"],
    "pandemic_phase": ["pandemic_phase", "phase"],
}

SYSTEM_SCHEMA = {
    "region_id": ["region_id", "region_code"],
    "country_code": ["country_code", "country_iso", "iso3"],
    "region_name": ["region_name", "name"],
    "population": ["population", "pop"],
    "hospitals": ["hospitals", "hospital_count"],
    "total_beds": ["total_beds", "beds_total", "acute_beds"],
}

PERF_SCHEMA = {
    "region_id": ["region_id", "region_code"],
    "date_id": ["date_id", "period_id", "quarter_id"],
    "avg_length_of_stay_days": ["avg_length_of_stay_days", "average_length_of_stay_days", "alos_days", "avg_los_days"],
    "readmission_30d_pct": ["readmission_30d_pct", "readmission_rate_30d_pct", "readmissions_30d_pct"],
    "icu_occupancy_pct": ["icu_occupancy_pct", "icu_bed_occupancy_pct"],
    "ed_4hr_performance_pct": ["ed_4hr_performance_pct", "ed_4h_performance_pct", "emergency_4hr_pct"],
    "elective_wait_list": ["elective_wait_list", "elective_waiting_list", "elective_waits"],
    "inpatient_admissions": ["inpatient_admissions", "admissions"],
}

WORKFORCE_SCHEMA = {
    "region_id": ["region_id", "region_code"],
    "year": ["year", "calendar_year"],
    "clinical_posts_fte": ["clinical_posts_fte", "clinical_fte", "funded_posts_fte"],
    "vacancy_rate_pct": ["vacancy_rate_pct", "clinical_vacancy_rate_pct"],
    "burnout_index_10": ["burnout_index_10", "burnout_index", "burnout_score"],
    "sickness_absence_pct": ["sickness_absence_pct", "sickness_rate_pct"],
    "weekly_overtime_hours": ["weekly_overtime_hours", "overtime_hours_weekly"],
}

NHSBSA_SCHEMA = {
    "bnf_chapter_code": ["bnf_chapter_code", "bnf_code"],
    "medicine_group": ["medicine_group", "group_name"],
    "clinical_area": ["clinical_area", "chapter_name"],
    "annual_england_spend_gbp": ["annual_england_spend_gbp", "annual_spend_gbp"],
    "estimated_annual_waste_gbp": ["estimated_annual_waste_gbp", "annual_waste_gbp"],
    "annual_co2e_tonnes": ["annual_co2e_tonnes", "co2e_tonnes"],
    "over_ordering_risk": ["over_ordering_risk", "risk_level"],
    "recommended_intervention": ["recommended_intervention", "intervention"],
}

USAID_SCHEMA = {
    "country_code": ["country_code", "country_iso"],
    "country_name": ["country_name", "country"],
    "commodity_group": ["commodity_group", "product_group"],
    "shipment_mode": ["shipment_mode", "mode"],
    "annual_shipment_value_usd": ["annual_shipment_value_usd", "shipment_value_usd"],
    "freight_markup_pct": ["freight_markup_pct"],
    "expiry_spoilage_risk_pct": ["expiry_spoilage_risk_pct"],
    "recommended_intervention": ["recommended_intervention", "intervention"],
}

countries_raw, c_col = load_csv_with_schema("data/raw/country.csv", COUNTRY_SCHEMA)
dates_raw, d_col = load_csv_with_schema("data/raw/date.csv", DATE_SCHEMA)
systems_raw, s_col = load_csv_with_schema("data/raw/health_system.csv", SYSTEM_SCHEMA)
perf_raw, p_col = load_csv_with_schema("data/raw/health_performance.csv", PERF_SCHEMA)
workforce_raw, w_col = load_csv_with_schema("data/raw/workforce.csv", WORKFORCE_SCHEMA)
nhsbsa_raw, n_col = load_csv_with_schema("data/external/nhsbsa_prescribing_extract.csv", NHSBSA_SCHEMA)
usaid_raw, u_col = load_csv_with_schema("data/external/usaid_supply_chain_extract.csv", USAID_SCHEMA)

# Normalize date periods chronologically
dates_norm = []
for row in dates_raw:
    yr = parse_int(row[d_col["year"]])
    qtr = parse_int(row[d_col["quarter"]])
    did = str(row[d_col["date_id"]]).strip()
    dates_norm.append({
        "date_id": did,
        "year": str(yr) if yr is not None else "",
        "year_num": yr or 0,
        "quarter": str(qtr) if qtr is not None else "",
        "quarter_num": qtr or 0,
        "period_label": str(row[d_col["period_label"]]).strip(),
        "pandemic_phase": str(row[d_col["pandemic_phase"]]).strip(),
    })

dates_norm.sort(key=lambda d: (d["year_num"], d["quarter_num"], d["date_id"]))
if not dates_norm:
    print("[ERROR] data/raw/date.csv contains no rows.", file=sys.stderr)
    sys.exit(1)

date_order = {d["date_id"]: idx for idx, d in enumerate(dates_norm)}
date_year_map = {d["date_id"]: d["year_num"] for d in dates_norm}
all_years = sorted({d["year_num"] for d in dates_norm if d["year_num"] > 0})
earliest_year = all_years[0]
latest_date_rec = dates_norm[-1]
latest_period = latest_date_rec["date_id"]
latest_year = latest_date_rec["year_num"]
wait_baseline_year = 2019 if 2019 in all_years else earliest_year
forecast_period = compute_next_quarter(
    latest_period, latest_year, latest_date_rec["quarter_num"]
)

country_map = {}
for c in countries_raw:
    cc = str(c[c_col["country_code"]]).strip()
    country_map[cc] = {
        "country_code": cc,
        "country_name": str(c[c_col["country_name"]]).strip(),
        "eu_member": parse_bool(c[c_col["eu_member"]]),
        "income_group": str(c[c_col["income_group"]]).strip(),
        "who_region": str(c[c_col["who_region"]]).strip(),
    }

# Group performance by region_id (sorted chronologically)
perf_by_region = defaultdict(list)
skipped_perf_rows = 0
for row in perf_raw:
    rid = str(row[p_col["region_id"]]).strip()
    did = str(row[p_col["date_id"]]).strip()
    if did not in date_order:
        skipped_perf_rows += 1
        continue
    alos = parse_float(row[p_col["avg_length_of_stay_days"]])
    readm = parse_float(row[p_col["readmission_30d_pct"]])
    icu = parse_float(row[p_col["icu_occupancy_pct"]])
    ed4hr = parse_float(row[p_col["ed_4hr_performance_pct"]])
    wait = parse_int(row[p_col["elective_wait_list"]])
    adm = parse_int(row[p_col["inpatient_admissions"]])
    if None in (alos, readm, icu, ed4hr, wait, adm):
        skipped_perf_rows += 1
        continue
    perf_by_region[rid].append({
        "date_id": did,
        "year": date_year_map[did],
        "t": date_order[did],
        "alos": alos,
        "readm": readm,
        "icu": icu,
        "ed4hr": ed4hr,
        "wait": wait,
        "admissions": adm,
    })

if skipped_perf_rows > 0:
    print(f"[WARN] Skipped {skipped_perf_rows} incomplete or unmapped rows in health_performance.csv")

for rid in perf_by_region:
    perf_by_region[rid].sort(key=lambda x: x["t"])

# Group workforce by region_id (sorted by year)
wf_by_region = defaultdict(list)
skipped_wf_rows = 0
for row in workforce_raw:
    rid = str(row[w_col["region_id"]]).strip()
    yr = parse_int(row[w_col["year"]])
    fte = parse_int(row[w_col["clinical_posts_fte"]])
    vac = parse_float(row[w_col["vacancy_rate_pct"]])
    burn = parse_float(row[w_col["burnout_index_10"]])
    sick = parse_float(row[w_col["sickness_absence_pct"]])
    ot = parse_float(row[w_col["weekly_overtime_hours"]])
    if None in (yr, fte, vac, burn, sick, ot):
        skipped_wf_rows += 1
        continue
    wf_by_region[rid].append({
        "year": yr,
        "fte": fte,
        "vacancy": vac,
        "burnout": burn,
        "sickness": sick,
        "overtime": ot,
    })

if skipped_wf_rows > 0:
    print(f"[WARN] Skipped {skipped_wf_rows} incomplete rows in workforce.csv")

for rid in wf_by_region:
    wf_by_region[rid].sort(key=lambda x: x["year"])

# Compute country-level elective wait recovery (baseline year vs latest year)
country_waits_base = defaultdict(int)
country_waits_latest = defaultdict(int)
for s in systems_raw:
    rid = str(s[s_col["region_id"]]).strip()
    cc = str(s[s_col["country_code"]]).strip()
    for p in perf_by_region[rid]:
        if p["year"] == wait_baseline_year:
            country_waits_base[cc] += p["wait"]
        elif p["year"] == latest_year:
            country_waits_latest[cc] += p["wait"]

country_rankings = []
for cc, cinfo in country_map.items():
    w_base = country_waits_base[cc]
    w_lat = country_waits_latest[cc]
    pct_change = round(((w_lat - w_base) / w_base) * 100, 1) if w_base > 0 else 0.0
    country_rankings.append({
        "country_code": cc,
        "country_name": cinfo["country_name"],
        "eu_member": cinfo["eu_member"],
        "income_group": cinfo["income_group"],
        "who_region": cinfo["who_region"],
        "waits_2019": w_base,
        "waits_2024": w_lat,
        "wait_change_pct": pct_change,
    })
country_rankings.sort(key=lambda x: x["wait_change_pct"], reverse=True)
for idx, cr in enumerate(country_rankings):
    cr["recovery_rank_worst_first"] = idx + 1


def forecast_next_quarter(series_vals, seasonal_flags):
    n = len(series_vals)
    if n == 0:
        return 0.0, 0.0, 0.0, 0.0, 0.0
    if n == 1:
        v = series_vals[0]
        return v, v, v, 0.0, 0.0
    xs = list(range(n))
    mean_x = sum(xs) / n
    mean_y = sum(series_vals) / n
    denom = sum((x - mean_x) ** 2 for x in xs) or 1.0
    slope = sum((x - mean_x) * (y - mean_y) for x, y in zip(xs, series_vals)) / denom
    intercept = mean_y - slope * mean_x
    winter_vals = [v for v, is_w in zip(series_vals, seasonal_flags) if is_w]
    summer_vals = [v for v, is_w in zip(series_vals, seasonal_flags) if not is_w]
    seasonal_q1_adj = (
        ((sum(winter_vals) / len(winter_vals)) - (sum(summer_vals) / len(summer_vals))) * 0.45
        if winter_vals and summer_vals
        else 0.0
    )

    fitted = [intercept + slope * x for x in xs]
    residuals = [y - f for y, f in zip(series_vals, fitted)]
    rmse = math.sqrt(sum(r ** 2 for r in residuals) / max(1, n - 2))
    point = intercept + slope * n * 0.85 + slope * 0.15 * (n - 1) + seasonal_q1_adj
    margin = 1.96 * rmse * math.sqrt(1 + 1 / n)
    return point, point - margin, point + margin, slope, rmse


# Parameters for What-If and waste calculations (shared with src/app/core/impact.ts)
BED_UTILIZATION_CAPTURE_RATE = 0.405
CO2E_KG_PER_BED_DAY = 21.875
COST_PER_BED_DAY_GBP = 410.0
AVG_READMISSION_STAY_DAYS = 5.2

# Cited published England figures (York/UCL School of Pharmacy & Greener NHS)
ENGLAND_TOTAL_BILL_GBP = 8_000_000_000.0
ENGLAND_WASTE_GBP = 300_000_000.0
ENGLAND_WASTE_RATE_PCT = round((ENGLAND_WASTE_GBP / ENGLAND_TOTAL_BILL_GBP) * 100, 2)
ENGLAND_MEDICINES_CO2E_TONNES = 6_250_000.0
ENGLAND_INHALER_SHARE_PCT = 3.0

uk_systems = [s for s in systems_raw if str(s[s_col["country_code"]]).strip() == "GBR"]
uk_total_pop = sum(parse_int(s[s_col["population"]], 0) or 0 for s in uk_systems) or 1

region_latest = {}
for s in systems_raw:
    rid = str(s[s_col["region_id"]]).strip()
    cc = str(s[s_col["country_code"]]).strip()
    if cc not in country_map:
        print(f"[ERROR] Unknown country_code '{cc}' for region '{rid}' in health_system.csv", file=sys.stderr)
        sys.exit(1)
    cinfo = country_map[cc]
    p_all = perf_by_region.get(rid, [])
    wf_all = wf_by_region.get(rid, [])
    if not p_all or not wf_all:
        print(f"[ERROR] Missing performance or workforce series for region '{rid}'", file=sys.stderr)
        sys.exit(1)

    p_latest = [p for p in p_all if p["year"] == latest_year] or [p_all[-1]]
    p_base = [p for p in p_all if p["year"] == wait_baseline_year] or [p_all[0]]
    wf_latest = wf_all[-1]

    ann_admissions = sum(p["admissions"] for p in p_latest) or 1
    alos_latest = sum(p["alos"] * p["admissions"] for p in p_latest) / ann_admissions
    readm_latest = sum(p["readm"] * p["admissions"] for p in p_latest) / ann_admissions
    icu_latest = sum(p["icu"] for p in p_latest) / len(p_latest)
    ed4hr_latest = sum(p["ed4hr"] for p in p_latest) / len(p_latest)
    wait_latest_q = p_latest[-1]["wait"]
    wait_base_avg = sum(p["wait"] for p in p_base) / len(p_base)
    wait_latest_avg = sum(p["wait"] for p in p_latest) / len(p_latest)
    wait_change_pct = ((wait_latest_avg - wait_base_avg) / wait_base_avg) * 100 if wait_base_avg > 0 else 0.0

    region_latest[rid] = {
        "region_id": rid,
        "region_name": str(s[s_col["region_name"]]).strip(),
        "country_code": cc,
        "country_name": cinfo["country_name"],
        "eu_member": cinfo["eu_member"],
        "income_group": cinfo["income_group"],
        "who_region": cinfo["who_region"],
        "population": parse_int(s[s_col["population"]], 0) or 0,
        "hospitals": parse_int(s[s_col["hospitals"]], 0) or 0,
        "total_beds": parse_int(s[s_col["total_beds"]], 0) or 0,
        "annual_admissions": ann_admissions,
        "alos_days": round(alos_latest, 2),
        "readmission_30d_pct": round(readm_latest, 2),
        "icu_occupancy_pct": round(icu_latest, 1),
        "ed_4hr_pct": round(ed4hr_latest, 1),
        "elective_wait_q4": wait_latest_q,
        "elective_wait_change_pct": round(wait_change_pct, 1),
        "vacancy_rate_pct": round(wf_latest["vacancy"], 2),
        "burnout_index": round(wf_latest["burnout"], 2),
        "clinical_posts_fte": wf_latest["fte"],
    }

best_in_country = {}
for cc in country_map:
    c_regs = [r for r in region_latest.values() if r["country_code"] == cc]
    if c_regs:
        best_in_country[cc] = min(c_regs, key=lambda r: r["alos_days"] + (r["readmission_30d_pct"] * 0.15))

global_best_region = min(region_latest.values(), key=lambda r: r["alos_days"] + (r["readmission_30d_pct"] * 0.15))

# Cross-sectional lagged correlation (burnout[t-1] -> vacancy[t])
burnout_lag_x = []
vacancy_next_y = []
wf_years = sorted({w["year"] for wf_list in wf_by_region.values() for w in wf_list})
for wf_all in wf_by_region.values():
    for i in range(len(wf_all) - 1):
        burnout_lag_x.append(wf_all[i]["burnout"])
        vacancy_next_y.append(wf_all[i + 1]["vacancy"])

bx_mean = sum(burnout_lag_x) / max(1, len(burnout_lag_x))
vy_mean = sum(vacancy_next_y) / max(1, len(vacancy_next_y))
cov = sum((x - bx_mean) * (y - vy_mean) for x, y in zip(burnout_lag_x, vacancy_next_y))
var_x = sum((x - bx_mean) ** 2 for x in burnout_lag_x)
sd_x = math.sqrt(var_x)
sd_y = math.sqrt(sum((y - vy_mean) ** 2 for y in vacancy_next_y))
burnout_vacancy_r = round(cov / (sd_x * sd_y), 3) if (sd_x > 0 and sd_y > 0) else 0.0
burnout_vacancy_slope = round(cov / var_x, 3) if var_x > 0 else 0.0

forecasts_out = {}
waste_list = []
peer_matches = {}
workforce_list = []
regions_summary = []

history_window_start = None
history_window_end = None

for rid, rinfo in region_latest.items():
    cc = rinfo["country_code"]
    best_peer = best_in_country[cc]

    p_recent = perf_by_region[rid][-12:]
    if history_window_start is None and p_recent:
        history_window_start = p_recent[0]["date_id"]
        history_window_end = p_recent[-1]["date_id"]

    seasonal_flags = [p["date_id"].endswith("-Q1") or p["date_id"].endswith("-Q4") for p in p_recent]
    icu_pt, icu_lo, icu_hi, icu_slope, _ = forecast_next_quarter([p["icu"] for p in p_recent], seasonal_flags)
    ed_pt, ed_lo, ed_hi, ed_slope, _ = forecast_next_quarter([p["ed4hr"] for p in p_recent], seasonal_flags)
    wt_pt, wt_lo, wt_hi, wt_slope, _ = forecast_next_quarter([float(p["wait"]) for p in p_recent], seasonal_flags)

    icu_pt = round(min(99.5, max(50.0, icu_pt)), 1)
    icu_lo = round(min(icu_pt, max(45.0, icu_lo)), 1)
    icu_hi = round(min(100.0, max(icu_pt, icu_hi)), 1)
    ed_pt = round(min(99.0, max(40.0, ed_pt)), 1)
    ed_lo = round(min(ed_pt, max(35.0, ed_lo)), 1)
    ed_hi = round(min(100.0, max(ed_pt, ed_hi)), 1)
    wt_pt = max(100, int(round(wt_pt)))
    wt_lo = max(100, int(round(wt_lo)))
    wt_hi = max(wt_pt, int(round(wt_hi)))

    pressure_level = (
        "Critical"
        if (icu_pt >= 88.0 or ed_pt <= 68.0)
        else ("Elevated" if (icu_pt >= 82.0 or ed_pt <= 75.0) else "Stable")
    )

    forecasts_out[rid] = {
        "region_id": rid,
        "history": [
            {"date_id": p["date_id"], "icu": p["icu"], "ed4hr": p["ed4hr"], "wait": p["wait"]}
            for p in p_recent
        ],
        "next_quarter": {
            "date_id": forecast_period,
            "icu": {"point": icu_pt, "lower": icu_lo, "upper": icu_hi, "trend_per_q": round(icu_slope, 2)},
            "ed4hr": {"point": ed_pt, "lower": ed_lo, "upper": ed_hi, "trend_per_q": round(ed_slope, 2)},
            "wait": {"point": wt_pt, "lower": wt_lo, "upper": wt_hi, "trend_per_q": round(wt_slope, 0)},
            "pressure_level": pressure_level,
        },
    }

    target_alos = best_peer["alos_days"]
    excess_alos = max(0.0, rinfo["alos_days"] - target_alos)
    alos_bed_days_wasted = int(round(rinfo["annual_admissions"] * excess_alos))

    excess_readm_pct = max(0.0, rinfo["readmission_30d_pct"] - best_peer["readmission_30d_pct"])
    excess_readm_episodes = int(round(rinfo["annual_admissions"] * (excess_readm_pct / 100.0)))
    readm_bed_days_wasted = int(round(excess_readm_episodes * AVG_READMISSION_STAY_DAYS))

    total_bed_days_wasted = alos_bed_days_wasted + readm_bed_days_wasted
    potential_patients_gained = int(round((alos_bed_days_wasted / max(1.0, target_alos)) * BED_UTILIZATION_CAPTURE_RATE))
    potential_co2e_tonnes = round((alos_bed_days_wasted * CO2E_KG_PER_BED_DAY) / 1000.0, 1)
    potential_gbp_saved = int(round(alos_bed_days_wasted * COST_PER_BED_DAY_GBP))

    waste_list.append({
        "region_id": rid,
        "region_name": rinfo["region_name"],
        "country_code": cc,
        "country_name": rinfo["country_name"],
        "alos_days": rinfo["alos_days"],
        "peer_best_alos_days": target_alos,
        "peer_best_id": best_peer["region_id"],
        "readmission_30d_pct": rinfo["readmission_30d_pct"],
        "peer_best_readmission_pct": best_peer["readmission_30d_pct"],
        "annual_admissions": rinfo["annual_admissions"],
        "alos_bed_days_wasted": alos_bed_days_wasted,
        "readm_bed_days_wasted": readm_bed_days_wasted,
        "total_bed_days_wasted": total_bed_days_wasted,
        "potential_patients_gained": potential_patients_gained,
        "potential_co2e_tonnes": potential_co2e_tonnes,
        "potential_gbp_saved": potential_gbp_saved,
    })

    peer_matches[rid] = {
        "region": rinfo,
        "domestic_peer": best_peer,
        "global_peer": global_best_region,
        "deltas_vs_domestic": {
            "alos_diff": round(rinfo["alos_days"] - best_peer["alos_days"], 2),
            "readmission_diff": round(rinfo["readmission_30d_pct"] - best_peer["readmission_30d_pct"], 2),
            "icu_diff": round(rinfo["icu_occupancy_pct"] - best_peer["icu_occupancy_pct"], 1),
            "ed4hr_diff": round(rinfo["ed_4hr_pct"] - best_peer["ed_4hr_pct"], 1),
            "vacancy_diff": round(rinfo["vacancy_rate_pct"] - best_peer["vacancy_rate_pct"], 2),
        },
        "recommended_focus": (
            "Discharge flow & community step-down beds"
            if excess_alos >= 0.8
            else ("Post-discharge 72h follow-up & medicines reconciliation" if excess_readm_pct >= 1.5 else "Maintain current pathway benchmark")
        ),
    }

    wf_all = wf_by_region[rid]
    burn_curr = wf_all[-1]["burnout"]
    burn_prev = wf_all[-2]["burnout"] if len(wf_all) >= 2 else burn_curr
    burn_2yr = wf_all[-3]["burnout"] if len(wf_all) >= 3 else burn_prev
    burn_delta_2yr = round(burn_curr - burn_2yr, 2)
    burn_delta_1yr = round(burn_curr - burn_prev, 2)
    vac_curr = wf_all[-1]["vacancy"]
    predicted_next_vac = round(
        min(25.0, max(4.0, vac_curr + max(-0.4, burn_delta_1yr * burnout_vacancy_slope + (burn_curr - 5.8) * 0.28))),
        2,
    )
    vac_delta_pred = round(predicted_next_vac - vac_curr, 2)
    wf_risk = (
        "High Risk"
        if (burn_curr >= 6.8 or vac_curr >= 14.2 or vac_delta_pred >= 0.5)
        else ("Watch" if (burn_curr >= 6.0 or vac_curr >= 12.5) else "Stable")
    )

    workforce_list.append({
        "region_id": rid,
        "region_name": rinfo["region_name"],
        "country_code": cc,
        "country_name": rinfo["country_name"],
        "clinical_posts_fte": rinfo["clinical_posts_fte"],
        "vacancy_rate_pct": vac_curr,
        "burnout_index": burn_curr,
        "burnout_delta_2yr": burn_delta_2yr,
        "sickness_absence_pct": wf_all[-1]["sickness"],
        "weekly_overtime_hours": wf_all[-1]["overtime"],
        "predicted_next_year_vacancy_pct": predicted_next_vac,
        "predicted_vacancy_change_pct": vac_delta_pred,
        "risk_tier": wf_risk,
        "history": wf_all,
    })

    pop_share = rinfo["population"] / uk_total_pop
    if cc == "GBR":
        med_spend_gbp = round(ENGLAND_TOTAL_BILL_GBP * pop_share)
        med_waste_gbp = round(ENGLAND_WASTE_GBP * pop_share)
        med_co2e_tonnes = round(ENGLAND_MEDICINES_CO2E_TONNES * pop_share, 1)
    else:
        med_spend_gbp = round(ENGLAND_TOTAL_BILL_GBP * pop_share * 0.85)
        med_waste_gbp = round(med_spend_gbp * (ENGLAND_WASTE_RATE_PCT / 100.0))
        med_co2e_tonnes = round(ENGLAND_MEDICINES_CO2E_TONNES * pop_share * 0.85, 1)

    regions_summary.append({
        **rinfo,
        "peer_best_id": best_peer["region_id"],
        "peer_best_alos_days": target_alos,
        "bed_days_wasted": total_bed_days_wasted,
        "alos_bed_days_wasted": alos_bed_days_wasted,
        "forecast_icu_next_q": icu_pt,
        "forecast_ed4hr_next_q": ed_pt,
        "pressure_level": pressure_level,
        "workforce_risk": wf_risk,
        "medicines_annual_spend_gbp": med_spend_gbp,
        "medicines_annual_waste_gbp": med_waste_gbp,
        "medicines_annual_co2e_tonnes": med_co2e_tonnes,
    })

waste_list.sort(key=lambda x: x["total_bed_days_wasted"], reverse=True)
for idx, w in enumerate(waste_list):
    w["waste_rank"] = idx + 1

workforce_list.sort(key=lambda x: (x["burnout_index"], x["vacancy_rate_pct"]), reverse=True)

# Compute UK headline metrics (or fallback to global summary if GBR not present)
uk_summary = [r for r in regions_summary if r["country_code"] == "GBR"]
headline_scope = uk_summary if uk_summary else regions_summary
scope_adm = sum(r["annual_admissions"] for r in headline_scope) or 1
scope_fte = sum(r["clinical_posts_fte"] for r in headline_scope) or 1

uk_avg_alos = round(sum(r["alos_days"] * r["annual_admissions"] for r in headline_scope) / scope_adm, 2)
uk_avg_readm = round(sum(r["readmission_30d_pct"] * r["annual_admissions"] for r in headline_scope) / scope_adm, 1)
uk_avg_vac = round(sum(r["vacancy_rate_pct"] * r["clinical_posts_fte"] for r in headline_scope) / scope_fte, 1)

best_uk_reg = best_in_country.get("GBR", global_best_region)
worst_uk_reg = max(headline_scope, key=lambda r: r["bed_days_wasted"])
uk_best_alos = best_uk_reg["alos_days"]
uk_bed_days_saved_if_best = sum(r["alos_bed_days_wasted"] for r in headline_scope)
uk_patients_gained_if_best = sum(
    int(round((r["alos_bed_days_wasted"] / max(1.0, uk_best_alos)) * BED_UTILIZATION_CAPTURE_RATE))
    for r in headline_scope
)
uk_patients_gained_pct = round((uk_patients_gained_if_best / scope_adm) * 100, 1)
uk_co2e_avoided_kt = round(
    sum((r["alos_bed_days_wasted"] * CO2E_KG_PER_BED_DAY) / 1_000_000.0 for r in headline_scope),
    1,
)

gbr_ranking = next((c for c in country_rankings if c["country_code"] == "GBR"), country_rankings[0])

act_on_first = sorted(
    regions_summary,
    key=lambda r: (
        (r["bed_days_wasted"] / 100000.0)
        + max(0, r["forecast_icu_next_q"] - 80) * 1.5
        + max(0, r["vacancy_rate_pct"] - 12) * 1.2
    ),
    reverse=True,
)[:8]

wf_years_range = f"{wf_years[0]}–{wf_years[-1]}" if wf_years else f"{earliest_year}–{latest_year}"
uk_region_count = len(uk_summary) if uk_summary else len(regions_summary)

overview_payload = {
    "headline": {
        "total_regions": len(regions_summary),
        "total_countries": len(country_rankings),
        "uk_region_count": uk_region_count,
        "earliest_year": earliest_year,
        "latest_year": latest_year,
        "wait_baseline_year": wait_baseline_year,
        "latest_period": latest_period,
        "forecast_period": forecast_period,
        "history_start_period": history_window_start or dates_norm[0]["date_id"],
        "history_end_period": history_window_end or latest_period,
        "uk_elective_wait_change_pct": gbr_ranking["wait_change_pct"],
        "uk_recovery_rank": gbr_ranking["recovery_rank_worst_first"],
        "uk_avg_alos_days": uk_avg_alos,
        "uk_best_alos_days": uk_best_alos,
        "uk_best_region_id": best_uk_reg["region_id"],
        "uk_worst_region_id": worst_uk_reg["region_id"],
        "uk_readmission_30d_pct": uk_avg_readm,
        "uk_vacancy_rate_pct": uk_avg_vac,
        "uk_clinical_vacancy_text": f"{uk_avg_vac:.1f}% of UK clinical posts are vacant; rising burnout signals future vacancy pressure.",
        "uk_patients_gained_pct_if_best": uk_patients_gained_pct,
        "uk_patients_gained_count_if_best": uk_patients_gained_if_best,
        "uk_co2e_avoided_kt_if_best": uk_co2e_avoided_kt,
        "uk_bed_days_saved_if_best": uk_bed_days_saved_if_best,
        "workforce_pair_count": len(burnout_lag_x),
        "workforce_years_range": wf_years_range,
    },
    "model_constants": {
        "bed_utilization_capture_rate": BED_UTILIZATION_CAPTURE_RATE,
        "co2e_kg_per_bed_day": CO2E_KG_PER_BED_DAY,
        "cost_per_bed_day_gbp": COST_PER_BED_DAY_GBP,
    },
    "dates": [
        {
            "date_id": d["date_id"],
            "year": d["year"],
            "quarter": d["quarter"],
            "period_label": d["period_label"],
            "pandemic_phase": d["pandemic_phase"],
        }
        for d in dates_norm
    ],
    "country_rankings": country_rankings,
    "act_on_first": act_on_first,
    "regions": regions_summary,
}

medicines_payload = {
    "published_figures": {
        "england_total_bill_gbp": ENGLAND_TOTAL_BILL_GBP,
        "england_annual_waste_gbp": ENGLAND_WASTE_GBP,
        "england_waste_pct": ENGLAND_WASTE_RATE_PCT,
        "england_medicines_emissions_share_pct": 25.0,
        "england_medicines_co2e_tonnes": ENGLAND_MEDICINES_CO2E_TONNES,
        "england_inhalers_emissions_share_pct": ENGLAND_INHALER_SHARE_PCT,
        "source_citation": "York / UCL School of Pharmacy (£300m waste / ~£8bn bill) & Greener NHS (25% medicines / 3% inhalers)",
        "allocation_assumption": (
            f"Illustrative, based on published figures: the {len(regions_summary)} regions in the 10Alytics core dataset "
            f"are synthetic, so real country-level England medicines figures cannot be joined region-by-region directly. "
            f"UK regional spend, waste, and emissions are allocated across the {uk_region_count} UK regions strictly in proportion to regional population."
        ),
    },
    "uk_regional_allocation": [
        {
            "region_id": r["region_id"],
            "region_name": r["region_name"],
            "population": r["population"],
            "population_share_pct": round((r["population"] / uk_total_pop) * 100, 2),
            "allocated_spend_gbp": r["medicines_annual_spend_gbp"],
            "allocated_waste_gbp": r["medicines_annual_waste_gbp"],
            "allocated_co2e_tonnes": r["medicines_annual_co2e_tonnes"],
            "potential_10pct_cut_gbp": round(r["medicines_annual_waste_gbp"] * 0.10),
            "potential_10pct_cut_co2e_tonnes": round(r["medicines_annual_co2e_tonnes"] * 0.10, 1),
        }
        for r in uk_summary
    ],
    "nhsbsa_categories": [
        {
            "bnf_chapter_code": str(row[n_col["bnf_chapter_code"]]).strip(),
            "medicine_group": str(row[n_col["medicine_group"]]).strip(),
            "clinical_area": str(row[n_col["clinical_area"]]).strip(),
            "annual_england_spend_gbp": parse_int(row[n_col["annual_england_spend_gbp"]], 0) or 0,
            "estimated_annual_waste_gbp": parse_int(row[n_col["estimated_annual_waste_gbp"]], 0) or 0,
            "waste_share_pct": round(
                (
                    (parse_int(row[n_col["estimated_annual_waste_gbp"]], 0) or 0)
                    / max(1, parse_int(row[n_col["annual_england_spend_gbp"]], 1) or 1)
                )
                * 100,
                2,
            ),
            "annual_co2e_tonnes": parse_int(row[n_col["annual_co2e_tonnes"]], 0) or 0,
            "over_ordering_risk": str(row[n_col["over_ordering_risk"]]).strip(),
            "recommended_intervention": str(row[n_col["recommended_intervention"]]).strip(),
        }
        for row in nhsbsa_raw
    ],
    "usaid_supply_chain": [
        {
            "country_code": str(row[u_col["country_code"]]).strip(),
            "country_name": str(row[u_col["country_name"]]).strip(),
            "commodity_group": str(row[u_col["commodity_group"]]).strip(),
            "shipment_mode": str(row[u_col["shipment_mode"]]).strip(),
            "annual_shipment_value_usd": parse_int(row[u_col["annual_shipment_value_usd"]], 0) or 0,
            "freight_markup_pct": parse_float(row[u_col["freight_markup_pct"]], 0.0) or 0.0,
            "expiry_spoilage_risk_pct": parse_float(row[u_col["expiry_spoilage_risk_pct"]], 0.0) or 0.0,
            "recommended_intervention": str(row[u_col["recommended_intervention"]]).strip(),
        }
        for row in usaid_raw
    ],
}

with open("src/assets/data/overview.json", "w", encoding="utf-8") as f:
    json.dump(overview_payload, f, separators=(",", ":"))

with open("src/assets/data/forecasts.json", "w", encoding="utf-8") as f:
    json.dump(forecasts_out, f, separators=(",", ":"))

with open("src/assets/data/waste_and_peers.json", "w", encoding="utf-8") as f:
    json.dump({"waste_ranking": waste_list, "peer_matches": peer_matches}, f, separators=(",", ":"))

with open("src/assets/data/workforce.json", "w", encoding="utf-8") as f:
    json.dump(
        {
            "correlation": {
                "pearson_r_lagged_burnout_to_vacancy": burnout_vacancy_r,
                "slope_vacancy_pct_per_burnout_pt": burnout_vacancy_slope,
                "pair_count": len(burnout_lag_x),
                "region_count": len(regions_summary),
                "years_range": wf_years_range,
                "caveat": (
                    f"This shows association, not cause. Rising burnout correlates with higher next-year vacancies "
                    f"across {len(burnout_lag_x):,} region-year pairs ({wf_years_range}), but staffing policy and local labour supply also drive outcomes."
                ),
            },
            "regions": workforce_list,
        },
        f,
        separators=(",", ":"),
    )

with open("src/assets/data/medicines.json", "w", encoding="utf-8") as f:
    json.dump(medicines_payload, f, separators=(",", ":"))

h = overview_payload["headline"]
headline_table = [
    ("Total regions", f"{h['total_regions']}"),
    ("Total countries", f"{h['total_countries']}"),
    ("UK regions", f"{h['uk_region_count']}"),
    ("Dataset period / forecast period", f"{h['latest_period']} -> {h['forecast_period']}"),
    (f"UK elective waits ({h['wait_baseline_year']} -> {h['latest_year']})", f"+{h['uk_elective_wait_change_pct']}% (Rank #{h['uk_recovery_rank']} of {h['total_countries']})"),
    ("UK weighted mean stay (ALOS)", f"{h['uk_avg_alos_days']} days"),
    (f"UK best peer stay ({h['uk_best_region_id']})", f"{h['uk_best_alos_days']} days"),
    ("UK 30-day emergency readmissions", f"{h['uk_readmission_30d_pct']}%"),
    ("UK clinical post vacancy rate", f"{h['uk_vacancy_rate_pct']}%"),
    ("UK patients gained if all match best peer ALOS", f"+{h['uk_patients_gained_pct_if_best']}% ({h['uk_patients_gained_count_if_best']:,} patients)"),
    ("UK bed-days saved if all match best peer ALOS", f"{h['uk_bed_days_saved_if_best']:,} bed-days"),
    ("UK CO2e avoided if all match best peer ALOS", f"{h['uk_co2e_avoided_kt_if_best']} kt CO2e/yr"),
    ("UK worst bed-day waste peer example", f"{h['uk_worst_region_id']} vs {h['uk_best_region_id']}"),
    (f"Lagged burnout->vacancy correlation ({wf_years_range})", f"r = {burnout_vacancy_r}, slope = {burnout_vacancy_slope} ({len(burnout_lag_x):,} pairs)"),
]

print("\n=== CareFlow Computed Headline Metrics ===")
print(f"{'Metric':<48} | {'Computed Value'}")
print("-" * 82)
for k, v in headline_table:
    print(f"{k:<48} | {v}")
print("-" * 82)
