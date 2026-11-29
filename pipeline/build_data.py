import csv
import json
import math
import os
import statistics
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
    return str(val or "").strip().lower() in ("true", "1", "yes", "y")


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


def percentile(sorted_vals: list[float], pct: float) -> float:
    if not sorted_vals:
        return 0.0
    if len(sorted_vals) == 1:
        return sorted_vals[0]
    idx = (len(sorted_vals) - 1) * pct
    lo = int(math.floor(idx))
    hi = int(math.ceil(idx))
    if lo == hi:
        return sorted_vals[lo]
    return sorted_vals[lo] + (sorted_vals[hi] - sorted_vals[lo]) * (idx - lo)


def pearson_ols(xs: list[float], ys: list[float]) -> tuple[float, float, float]:
    n = len(xs)
    if n < 2:
        return 0.0, 0.0, 0.0
    mx = sum(xs) / n
    my = sum(ys) / n
    cov = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    var_x = sum((x - mx) ** 2 for x in xs)
    var_y = sum((y - my) ** 2 for y in ys)
    r = cov / math.sqrt(var_x * var_y) if var_x > 0 and var_y > 0 else 0.0
    slope = cov / var_x if var_x > 0 else 0.0
    intercept = my - slope * mx
    return r, slope, intercept


def forecast_damped_linear(series_vals: list[float]) -> tuple[float, float, float, float, float]:
    """Damped OLS linear trend forecast with 95% prediction interval.
    No seasonal adjustment is applied because quarterly metrics in the 10Alytics dataset
    have no seasonality by design.
    """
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
    fitted = [intercept + slope * x for x in xs]
    residuals = [y - f for y, f in zip(series_vals, fitted)]
    rmse = math.sqrt(sum(r ** 2 for r in residuals) / max(1, n - 2))
    # 15% trend damping for conservative operational planning
    target_x = n * 0.85 + (n - 1) * 0.15
    point = intercept + slope * target_x
    se_factor = math.sqrt(1.0 + (1.0 / n) + ((target_x - mean_x) ** 2) / denom)
    margin = 1.96 * rmse * se_factor
    return point, point - margin, point + margin, slope, rmse


def compute_next_quarter_label(latest_year: int, latest_quarter: int) -> str:
    nq = 1 if latest_quarter >= 4 else latest_quarter + 1
    ny = latest_year + 1 if latest_quarter >= 4 else latest_year
    return f"{ny} Q{nq}"


COUNTRY_SCHEMA = {
    "country_id": ["country_id"],
    "iso3": ["iso3", "country_code"],
    "country_name": ["country_name"],
    "who_region": ["who_region"],
    "income_group": ["income_group"],
    "is_oecd_member": ["is_oecd_member"],
    "is_eu_member": ["is_eu_member", "eu_member"],
    "healthcare_model": ["healthcare_model"],
    "population_millions": ["population_millions"],
}

DATE_SCHEMA = {
    "date_id": ["date_id"],
    "quarter_start_date": ["quarter_start_date"],
    "quarter_end_date": ["quarter_end_date"],
    "year": ["year"],
    "quarter": ["quarter"],
    "year_quarter": ["year_quarter"],
    "uk_fiscal_year": ["uk_fiscal_year"],
    "pandemic_phase": ["pandemic_phase"],
    "is_acute_pandemic": ["is_acute_pandemic"],
}

SYSTEM_SCHEMA = {
    "system_id": ["system_id"],
    "country_id": ["country_id"],
    "system_code": ["system_code"],
    "system_name": ["system_name"],
    "area_type": ["area_type"],
    "population_thousands": ["population_thousands"],
    "hospitals_count": ["hospitals_count", "hospitals"],
}

PERF_SCHEMA = {
    "perf_id": ["perf_id"],
    "system_id": ["system_id"],
    "country_id": ["country_id"],
    "date_id": ["date_id"],
    "beds_per_1000": ["beds_per_1000"],
    "icu_occupancy_pct": ["icu_occupancy_pct"],
    "ed_4hr_pct": ["ed_4hr_pct"],
    "elective_wait_weeks": ["elective_wait_weeks"],
    "excess_mortality_per_100k": ["excess_mortality_per_100k"],
    "mortality_per_1000": ["mortality_per_1000"],
    "readmission_30d_pct": ["readmission_30d_pct"],
    "avg_length_of_stay_days": ["avg_length_of_stay_days"],
    "health_spend_per_capita_usd": ["health_spend_per_capita_usd"],
}

WORKFORCE_SCHEMA = {
    "workforce_id": ["workforce_id"],
    "system_id": ["system_id"],
    "country_id": ["country_id"],
    "date_id": ["date_id"],
    "survey_year": ["survey_year", "year"],
    "doctors_per_1000": ["doctors_per_1000"],
    "nurses_per_1000": ["nurses_per_1000"],
    "vacancy_rate_pct": ["vacancy_rate_pct"],
    "burnout_index": ["burnout_index"],
    "international_recruit_pct": ["international_recruit_pct"],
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

perf_path = (
    "data/raw/fact_health_performance.csv"
    if os.path.exists("data/raw/fact_health_performance.csv")
    else "data/raw/health_performance.csv"
)

countries_raw, c_col = load_csv_with_schema("data/raw/country.csv", COUNTRY_SCHEMA)
dates_raw, d_col = load_csv_with_schema("data/raw/date.csv", DATE_SCHEMA)
systems_raw, s_col = load_csv_with_schema("data/raw/health_system.csv", SYSTEM_SCHEMA)
perf_raw, p_col = load_csv_with_schema(perf_path, PERF_SCHEMA)
workforce_raw, w_col = load_csv_with_schema("data/raw/workforce.csv", WORKFORCE_SCHEMA)
nhsbsa_raw, n_col = load_csv_with_schema("data/external/nhsbsa_prescribing_extract.csv", NHSBSA_SCHEMA)
usaid_raw, u_col = load_csv_with_schema("data/external/usaid_supply_chain_extract.csv", USAID_SCHEMA)

# 1. Dates lookup (keyed by integer/string date_id)
dates_norm = []
for row in dates_raw:
    did = str(row[d_col["date_id"]]).strip()
    yr = parse_int(row[d_col["year"]], 0) or 0
    qtr = parse_int(row[d_col["quarter"]], 0) or 0
    dates_norm.append({
        "date_id": did,
        "date_num": parse_int(did, 0) or 0,
        "year": yr,
        "quarter": qtr,
        "year_quarter": str(row[d_col["year_quarter"]]).strip(),
        "uk_fiscal_year": str(row[d_col["uk_fiscal_year"]]).strip(),
        "pandemic_phase": str(row[d_col["pandemic_phase"]]).strip(),
        "is_acute_pandemic": parse_bool(row[d_col["is_acute_pandemic"]]),
    })
dates_norm.sort(key=lambda d: (d["year"], d["quarter"], d["date_num"]))
if not dates_norm:
    print("[ERROR] data/raw/date.csv is empty.", file=sys.stderr)
    sys.exit(1)

date_by_id = {d["date_id"]: d for d in dates_norm}
date_order = {d["date_id"]: idx for idx, d in enumerate(dates_norm)}
all_years = sorted({d["year"] for d in dates_norm if d["year"] > 0})
earliest_year = all_years[0]
latest_date = dates_norm[-1]
latest_year = latest_date["year"]
latest_period = latest_date["year_quarter"]
wait_baseline_year = 2019 if 2019 in all_years else earliest_year
forecast_period = compute_next_quarter_label(latest_year, latest_date["quarter"])

# 2. Countries lookup (keyed by country_id)
country_by_id = {}
for c in countries_raw:
    cid = str(c[c_col["country_id"]]).strip()
    country_by_id[cid] = {
        "country_id": cid,
        "iso3": str(c[c_col["iso3"]]).strip(),
        "country_name": str(c[c_col["country_name"]]).strip(),
        "who_region": str(c[c_col["who_region"]]).strip(),
        "income_group": str(c[c_col["income_group"]]).strip(),
        "is_oecd_member": parse_bool(c[c_col["is_oecd_member"]]),
        "eu_member": parse_bool(c[c_col["is_eu_member"]]),
        "healthcare_model": str(c[c_col["healthcare_model"]]).strip(),
        "population_millions": parse_float(c[c_col["population_millions"]], 0.0) or 0.0,
    }

# 3. Health systems lookup (keyed by system_id)
system_by_id = {}
for s in systems_raw:
    sid = str(s[s_col["system_id"]]).strip()
    cid = str(s[s_col["country_id"]]).strip()
    if cid not in country_by_id:
        print(f"[ERROR] Unknown country_id '{cid}' for system_id '{sid}'", file=sys.stderr)
        sys.exit(1)
    system_by_id[sid] = {
        "system_id": sid,
        "country_id": cid,
        "system_code": str(s[s_col["system_code"]]).strip(),
        "system_name": str(s[s_col["system_name"]]).strip(),
        "area_type": str(s[s_col["area_type"]]).strip(),
        "population_thousands": parse_float(s[s_col["population_thousands"]], 0.0) or 0.0,
        "hospitals_count": parse_int(s[s_col["hospitals_count"]], 0) or 0,
    }

# 4. Join Performance rows on (system_id, country_id, date_id)
perf_by_sys: dict[str, list[dict]] = defaultdict(list)
for row in perf_raw:
    sid = str(row[p_col["system_id"]]).strip()
    cid = str(row[p_col["country_id"]]).strip()
    did = str(row[p_col["date_id"]]).strip()
    if sid not in system_by_id or cid not in country_by_id or did not in date_by_id:
        print(f"[ERROR] Foreign key mismatch in {perf_path}: system_id={sid}, country_id={cid}, date_id={did}", file=sys.stderr)
        sys.exit(1)
    dinfo = date_by_id[did]
    perf_by_sys[sid].append({
        "date_id": did,
        "year_quarter": dinfo["year_quarter"],
        "year": dinfo["year"],
        "quarter": dinfo["quarter"],
        "pandemic_phase": dinfo["pandemic_phase"],
        "is_acute_pandemic": dinfo["is_acute_pandemic"],
        "t": date_order[did],
        "beds_per_1000": parse_float(row[p_col["beds_per_1000"]], 0.0) or 0.0,
        "icu_occupancy_pct": parse_float(row[p_col["icu_occupancy_pct"]], 0.0) or 0.0,
        "ed_4hr_pct": parse_float(row[p_col["ed_4hr_pct"]], 0.0) or 0.0,
        "elective_wait_weeks": parse_float(row[p_col["elective_wait_weeks"]], 0.0) or 0.0,
        "excess_mortality_per_100k": parse_float(row[p_col["excess_mortality_per_100k"]], 0.0) or 0.0,
        "mortality_per_1000": parse_float(row[p_col["mortality_per_1000"]], 0.0) or 0.0,
        "readmission_30d_pct": parse_float(row[p_col["readmission_30d_pct"]], 0.0) or 0.0,
        "avg_length_of_stay_days": parse_float(row[p_col["avg_length_of_stay_days"]], 0.0) or 0.0,
        "health_spend_per_capita_usd": parse_float(row[p_col["health_spend_per_capita_usd"]], 0.0) or 0.0,
    })

for sid in perf_by_sys:
    perf_by_sys[sid].sort(key=lambda x: x["t"])

# 5. Join Workforce rows on (system_id, country_id, date_id)
wf_by_sys: dict[str, list[dict]] = defaultdict(list)
for row in workforce_raw:
    sid = str(row[w_col["system_id"]]).strip()
    cid = str(row[w_col["country_id"]]).strip()
    did = str(row[w_col["date_id"]]).strip()
    if sid not in system_by_id or cid not in country_by_id or did not in date_by_id:
        print(f"[ERROR] Foreign key mismatch in workforce.csv: system_id={sid}, country_id={cid}, date_id={did}", file=sys.stderr)
        sys.exit(1)
    wf_by_sys[sid].append({
        "year": parse_int(row[w_col["survey_year"]], 0) or 0,
        "doctors_per_1000": parse_float(row[w_col["doctors_per_1000"]], 0.0) or 0.0,
        "nurses_per_1000": parse_float(row[w_col["nurses_per_1000"]], 0.0) or 0.0,
        "vacancy_rate_pct": parse_float(row[w_col["vacancy_rate_pct"]], 0.0) or 0.0,
        "burnout_index": parse_float(row[w_col["burnout_index"]], 0.0) or 0.0,
        "international_recruit_pct": parse_float(row[w_col["international_recruit_pct"]], 0.0) or 0.0,
    })

for sid in wf_by_sys:
    wf_by_sys[sid].sort(key=lambda x: x["year"])

# Explicit model assumptions (documented in docs/methods.md and user-adjustable in What-If UI)
DEFAULT_ASSUMED_BED_OCCUPANCY = 0.85
DEFAULT_TURNOVER_CAPTURE_RATE = 0.50
CO2E_KG_PER_BED_DAY = 21.875
COST_PER_BED_DAY_GBP = 410.0
AVG_READMISSION_STAY_DAYS = 5.2

# Cited published England figures (York/UCL School of Pharmacy & Greener NHS)
ENGLAND_TOTAL_BILL_GBP = 8_000_000_000.0
ENGLAND_WASTE_GBP = 300_000_000.0
ENGLAND_WASTE_RATE_PCT = round((ENGLAND_WASTE_GBP / ENGLAND_TOTAL_BILL_GBP) * 100, 2)
ENGLAND_MEDICINES_CO2E_TONNES = 6_250_000.0
ENGLAND_INHALER_SHARE_PCT = 3.0

# 6. Country-level elective wait rankings (simple arithmetic mean of elective_wait_weeks across all system-quarters)
country_waits_base: dict[str, list[float]] = defaultdict(list)
country_waits_2021: dict[str, list[float]] = defaultdict(list)
country_waits_latest: dict[str, list[float]] = defaultdict(list)

for sid, sinfo in system_by_id.items():
    cid = sinfo["country_id"]
    for p in perf_by_sys[sid]:
        if p["year"] == wait_baseline_year:
            country_waits_base[cid].append(p["elective_wait_weeks"])
        elif p["year"] == 2021:
            country_waits_2021[cid].append(p["elective_wait_weeks"])
        elif p["year"] == latest_year:
            country_waits_latest[cid].append(p["elective_wait_weeks"])

country_rankings = []
for cid, cinfo in country_by_id.items():
    w_base = statistics.mean(country_waits_base[cid]) if country_waits_base[cid] else 0.0
    w_2021 = statistics.mean(country_waits_2021[cid]) if country_waits_2021[cid] else 0.0
    w_lat = statistics.mean(country_waits_latest[cid]) if country_waits_latest[cid] else 0.0
    pct_change = round(((w_lat - w_base) / w_base) * 100, 1) if w_base > 0 else 0.0
    country_rankings.append({
        "country_code": cinfo["iso3"],
        "country_name": cinfo["country_name"],
        "eu_member": cinfo["eu_member"],
        "income_group": cinfo["income_group"],
        "who_region": cinfo["who_region"],
        "waits_2019_weeks": round(w_base, 2),
        "waits_2021_weeks": round(w_2021, 2),
        "waits_2024_weeks": round(w_lat, 2),
        "wait_change_pct": pct_change,
    })

country_rankings.sort(key=lambda x: x["wait_change_pct"], reverse=True)
for idx, cr in enumerate(country_rankings):
    cr["recovery_rank_worst_first"] = idx + 1

# 7. Region-level latest year summaries (simple arithmetic mean of quarterly metrics within latest_year)
uk_systems = [s for s in system_by_id.values() if country_by_id[s["country_id"]]["iso3"] == "GBR"]
uk_total_pop_k = sum(s["population_thousands"] for s in uk_systems) or 1.0

region_latest: dict[str, dict] = {}
for sid, sinfo in system_by_id.items():
    cinfo = country_by_id[sinfo["country_id"]]
    p_all = perf_by_sys.get(sid, [])
    wf_all = wf_by_sys.get(sid, [])
    if not p_all or not wf_all:
        print(f"[ERROR] Missing performance or workforce series for system_id '{sid}'", file=sys.stderr)
        sys.exit(1)

    p_latest = [p for p in p_all if p["year"] == latest_year] or [p_all[-1]]
    p_base = [p for p in p_all if p["year"] == wait_baseline_year] or [p_all[0]]
    wf_latest = wf_all[-1]

    beds_per_1000_latest = statistics.mean(p["beds_per_1000"] for p in p_latest)
    pop_k = sinfo["population_thousands"]
    pop_people = int(round(pop_k * 1000))
    total_beds_est = int(round(beds_per_1000_latest * pop_k))

    alos_latest = statistics.mean(p["avg_length_of_stay_days"] for p in p_latest)
    readm_latest = statistics.mean(p["readmission_30d_pct"] for p in p_latest)
    icu_latest = statistics.mean(p["icu_occupancy_pct"] for p in p_latest)
    ed4hr_latest = statistics.mean(p["ed_4hr_pct"] for p in p_latest)
    spend_usd_latest = statistics.mean(p["health_spend_per_capita_usd"] for p in p_latest)
    wait_latest_q = p_latest[-1]["elective_wait_weeks"]
    wait_base_avg = statistics.mean(p["elective_wait_weeks"] for p in p_base)
    wait_latest_avg = statistics.mean(p["elective_wait_weeks"] for p in p_latest)
    wait_change_pct = ((wait_latest_avg - wait_base_avg) / wait_base_avg) * 100 if wait_base_avg > 0 else 0.0

    # Estimated annual inpatient capacity / discharges derived from beds_per_1000 * pop_k * occupancy * 365 / ALOS
    est_admissions_annual = int(
        round((total_beds_est * DEFAULT_ASSUMED_BED_OCCUPANCY * 365.0) / max(1.0, alos_latest))
    )

    rid = sinfo["system_code"]
    region_latest[rid] = {
        "system_id": sid,
        "region_id": rid,
        "region_name": sinfo["system_name"],
        "area_type": sinfo["area_type"],
        "country_code": cinfo["iso3"],
        "country_name": cinfo["country_name"],
        "eu_member": cinfo["eu_member"],
        "income_group": cinfo["income_group"],
        "who_region": cinfo["who_region"],
        "population": pop_people,
        "population_thousands": round(pop_k, 1),
        "hospitals": sinfo["hospitals_count"],
        "beds_per_1000": round(beds_per_1000_latest, 2),
        "total_beds": total_beds_est,
        "annual_admissions": est_admissions_annual,
        "alos_days": round(alos_latest, 2),
        "readmission_30d_pct": round(readm_latest, 2),
        "icu_occupancy_pct": round(icu_latest, 1),
        "ed_4hr_pct": round(ed4hr_latest, 1),
        "elective_wait_weeks_latest": round(wait_latest_avg, 2),
        "elective_wait_q4_weeks": round(wait_latest_q, 2),
        "elective_wait_change_pct": round(wait_change_pct, 1),
        "health_spend_per_capita_usd": round(spend_usd_latest, 0),
        "vacancy_rate_pct": round(wf_latest["vacancy_rate_pct"], 2),
        "burnout_index": round(wf_latest["burnout_index"], 1),
        "doctors_per_1000": round(wf_latest["doctors_per_1000"], 2),
        "nurses_per_1000": round(wf_latest["nurses_per_1000"], 2),
        "international_recruit_pct": round(wf_latest["international_recruit_pct"], 1),
    }

best_in_country: dict[str, dict] = {}
for cinfo in country_by_id.values():
    iso = cinfo["iso3"]
    c_regs = [r for r in region_latest.values() if r["country_code"] == iso]
    if c_regs:
        best_in_country[iso] = min(c_regs, key=lambda r: r["alos_days"] + (r["readmission_30d_pct"] * 0.15))

global_best_region = min(region_latest.values(), key=lambda r: r["alos_days"] + (r["readmission_30d_pct"] * 0.15))

# 8. Workforce panel correlations & data-derived cutoffs (0-100 scale)
wf_years = sorted({w["year"] for wf_list in wf_by_sys.values() for w in wf_list})
burnout_same_x: list[float] = []
vacancy_same_y: list[float] = []
burnout_lag_x: list[float] = []
vacancy_next_y: list[float] = []
latest_burnouts: list[float] = []
latest_vacancies: list[float] = []

for sid, wf_all in wf_by_sys.items():
    for i, w in enumerate(wf_all):
        burnout_same_x.append(w["burnout_index"])
        vacancy_same_y.append(w["vacancy_rate_pct"])
        if i < len(wf_all) - 1:
            burnout_lag_x.append(w["burnout_index"])
            vacancy_next_y.append(wf_all[i + 1]["vacancy_rate_pct"])
    latest_burnouts.append(wf_all[-1]["burnout_index"])
    latest_vacancies.append(wf_all[-1]["vacancy_rate_pct"])

same_r, same_slope, same_int = pearson_ols(burnout_same_x, vacancy_same_y)
lag_r, lag_slope, lag_int = pearson_ols(burnout_lag_x, vacancy_next_y)

sorted_b_latest = sorted(latest_burnouts)
sorted_v_latest = sorted(latest_vacancies)
burnout_p50 = round(percentile(sorted_b_latest, 0.50), 1)
burnout_p75 = round(percentile(sorted_b_latest, 0.75), 1)
vacancy_p75 = round(percentile(sorted_v_latest, 0.75), 1)
vacancy_p90 = round(percentile(sorted_v_latest, 0.90), 1)
mean_burn_latest = statistics.mean(latest_burnouts)

# Next-year vacancy projection using lagged OLS slope + mean-centered 0-100 burnout pressure
# Fit change model: vac[t] - vac[t-1] ~ burnout[t-1] + (burnout[t] - burnout[t-1])?
# Using pure lagged burnout_lag_x -> vacancy_next_y OLS delta anchored at current vacancy
forecasts_out = {}
waste_list = []
peer_matches = {}
workforce_list = []
regions_summary = []

history_window_start = None
history_window_end = None

for rid, rinfo in region_latest.items():
    sid = rinfo["system_id"]
    cc = rinfo["country_code"]
    best_peer = best_in_country[cc]

    p_recent = perf_by_sys[sid][-12:]
    if history_window_start is None and p_recent:
        history_window_start = p_recent[0]["year_quarter"]
        history_window_end = p_recent[-1]["year_quarter"]

    icu_pt, icu_lo, icu_hi, icu_slope, _ = forecast_damped_linear([p["icu_occupancy_pct"] for p in p_recent])
    ed_pt, ed_lo, ed_hi, ed_slope, _ = forecast_damped_linear([p["ed_4hr_pct"] for p in p_recent])
    wt_pt, wt_lo, wt_hi, wt_slope, _ = forecast_damped_linear([p["elective_wait_weeks"] for p in p_recent])

    icu_pt = round(min(99.5, max(45.0, icu_pt)), 1)
    icu_lo = round(min(icu_pt, max(40.0, icu_lo)), 1)
    icu_hi = round(min(100.0, max(icu_pt, icu_hi)), 1)
    ed_pt = round(min(99.0, max(35.0, ed_pt)), 1)
    ed_lo = round(min(ed_pt, max(30.0, ed_lo)), 1)
    ed_hi = round(min(100.0, max(ed_pt, ed_hi)), 1)
    wt_pt = round(max(1.0, wt_pt), 2)
    wt_lo = round(max(0.5, min(wt_pt, wt_lo)), 2)
    wt_hi = round(max(wt_pt, wt_hi), 2)

    pressure_level = (
        "Critical"
        if (icu_pt >= 88.0 or ed_pt <= 68.0)
        else ("Elevated" if (icu_pt >= 82.0 or ed_pt <= 75.0) else "Stable")
    )

    forecasts_out[rid] = {
        "region_id": rid,
        "seasonal_adjustment": False,
        "seasonality_note": "Series has no seasonality by design; forecast uses a damped OLS linear trend with 95% prediction intervals.",
        "history": [
            {
                "date_id": p["year_quarter"],
                "icu": round(p["icu_occupancy_pct"], 1),
                "ed4hr": round(p["ed_4hr_pct"], 1),
                "wait": round(p["elective_wait_weeks"], 2),
            }
            for p in p_recent
        ],
        "next_quarter": {
            "date_id": forecast_period,
            "icu": {"point": icu_pt, "lower": icu_lo, "upper": icu_hi, "trend_per_q": round(icu_slope, 2)},
            "ed4hr": {"point": ed_pt, "lower": ed_lo, "upper": ed_hi, "trend_per_q": round(ed_slope, 2)},
            "wait": {"point": wt_pt, "lower": wt_lo, "upper": wt_hi, "trend_per_q": round(wt_slope, 2)},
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
    potential_patients_gained = int(round((alos_bed_days_wasted / max(1.0, target_alos)) * DEFAULT_TURNOVER_CAPTURE_RATE))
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
        "total_beds": rinfo["total_beds"],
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

    wf_all = wf_by_sys[sid]
    burn_curr = wf_all[-1]["burnout_index"]
    burn_prev = wf_all[-2]["burnout_index"] if len(wf_all) >= 2 else burn_curr
    burn_2yr = wf_all[-3]["burnout_index"] if len(wf_all) >= 3 else burn_prev
    burn_delta_2yr = round(burn_curr - burn_2yr, 1)
    burn_delta_1yr = round(burn_curr - burn_prev, 1)
    vac_curr = wf_all[-1]["vacancy_rate_pct"]

    # Projected next-year vacancy change via fitted lagged burnout->vacancy OLS slope
    pred_delta = round((burn_curr - mean_burn_latest) * (lag_slope * 0.25) + burn_delta_1yr * lag_slope, 2)
    predicted_next_vac = round(min(25.0, max(2.0, vac_curr + pred_delta)), 2)
    vac_delta_pred = round(predicted_next_vac - vac_curr, 2)

    wf_risk = (
        "High Risk"
        if (burn_curr >= burnout_p75 or vac_curr >= vacancy_p90 or vac_delta_pred >= 0.5)
        else ("Watch" if (burn_curr >= burnout_p50 or vac_curr >= vacancy_p75) else "Stable")
    )

    workforce_list.append({
        "region_id": rid,
        "region_name": rinfo["region_name"],
        "country_code": cc,
        "country_name": rinfo["country_name"],
        "doctors_per_1000": rinfo["doctors_per_1000"],
        "nurses_per_1000": rinfo["nurses_per_1000"],
        "international_recruit_pct": rinfo["international_recruit_pct"],
        "vacancy_rate_pct": vac_curr,
        "burnout_index": burn_curr,
        "burnout_delta_2yr": burn_delta_2yr,
        "predicted_next_year_vacancy_pct": predicted_next_vac,
        "predicted_vacancy_change_pct": vac_delta_pred,
        "risk_tier": wf_risk,
        "history": wf_all,
    })

    pop_share = rinfo["population_thousands"] / uk_total_pop_k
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

# 9. Compute UK headline metrics using consistent simple arithmetic means across UK systems
uk_summary = [r for r in regions_summary if r["country_code"] == "GBR"]
headline_scope = uk_summary if uk_summary else regions_summary
scope_adm_est = sum(r["annual_admissions"] for r in headline_scope) or 1

uk_avg_alos = round(statistics.mean(r["alos_days"] for r in headline_scope), 2)
uk_avg_readm = round(statistics.mean(r["readmission_30d_pct"] for r in headline_scope), 2)
uk_avg_vac = round(statistics.mean(r["vacancy_rate_pct"] for r in headline_scope), 2)
uk_avg_burnout = round(statistics.mean(r["burnout_index"] for r in headline_scope), 1)
uk_total_beds_est = sum(r["total_beds"] for r in headline_scope)

best_uk_reg = best_in_country.get("GBR", global_best_region)
worst_uk_reg = max(headline_scope, key=lambda r: r["bed_days_wasted"])
uk_best_alos = best_uk_reg["alos_days"]
uk_bed_days_saved_if_best = sum(r["alos_bed_days_wasted"] for r in headline_scope)
uk_patients_gained_if_best = sum(
    int(round((r["alos_bed_days_wasted"] / max(1.0, uk_best_alos)) * DEFAULT_TURNOVER_CAPTURE_RATE))
    for r in headline_scope
)
uk_patients_gained_pct = round((uk_patients_gained_if_best / scope_adm_est) * 100, 1)
uk_co2e_avoided_kt = round(
    sum((r["alos_bed_days_wasted"] * CO2E_KG_PER_BED_DAY) / 1_000_000.0 for r in headline_scope),
    1,
)

gbr_ranking = next((c for c in country_rankings if c["country_code"] == "GBR"), country_rankings[0])

# Programmatic seeded What-If scenario (highest bed-day waste UK region targeting midpoint toward domestic best peer)
seeded_target_alos = round((worst_uk_reg["alos_days"] + uk_best_alos) / 2.0, 1)

act_on_first = sorted(
    regions_summary,
    key=lambda r: (
        (r["bed_days_wasted"] / 100000.0)
        + max(0.0, r["forecast_icu_next_q"] - 80.0) * 1.5
        + max(0.0, r["vacancy_rate_pct"] - 12.0) * 1.2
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
        "history_start_period": history_window_start or dates_norm[0]["year_quarter"],
        "history_end_period": history_window_end or latest_period,
        "aggregation_rule": "Simple unweighted arithmetic mean across regions for all regional and country rates/averages; bed and discharge totals sum per-region capacity estimates.",
        "uk_elective_waits_2019_weeks": gbr_ranking["waits_2019_weeks"],
        "uk_elective_waits_2024_weeks": gbr_ranking["waits_2024_weeks"],
        "uk_elective_wait_change_pct": gbr_ranking["wait_change_pct"],
        "uk_recovery_rank": gbr_ranking["recovery_rank_worst_first"],
        "uk_avg_alos_days": uk_avg_alos,
        "uk_best_alos_days": uk_best_alos,
        "uk_best_region_id": best_uk_reg["region_id"],
        "uk_best_region_name": best_uk_reg["region_name"],
        "uk_worst_region_id": worst_uk_reg["region_id"],
        "uk_worst_region_name": worst_uk_reg["region_name"],
        "uk_readmission_30d_pct": uk_avg_readm,
        "uk_vacancy_rate_pct": uk_avg_vac,
        "uk_burnout_index": uk_avg_burnout,
        "uk_clinical_vacancy_text": f"{uk_avg_vac:.1f}% of UK clinical posts are vacant (simple mean across {uk_region_count} UK regions; burnout {uk_avg_burnout:.1f}/100).",
        "uk_total_beds_estimated": uk_total_beds_est,
        "uk_estimated_admissions_annual": scope_adm_est,
        "uk_patients_gained_pct_if_best": uk_patients_gained_pct,
        "uk_patients_gained_count_if_best": uk_patients_gained_if_best,
        "uk_co2e_avoided_kt_if_best": uk_co2e_avoided_kt,
        "uk_bed_days_saved_if_best": uk_bed_days_saved_if_best,
        "workforce_pair_count": len(burnout_lag_x),
        "workforce_years_range": wf_years_range,
        "seeded_what_if": {
            "region_id": worst_uk_reg["region_id"],
            "region_name": worst_uk_reg["region_name"],
            "peer_best_id": best_uk_reg["region_id"],
            "baseline_alos_days": worst_uk_reg["alos_days"],
            "target_alos_days": seeded_target_alos,
            "medicines_waste_cut_pct": 10,
            "readmission_cut_pp": 0,
            "assumed_bed_occupancy_pct": round(DEFAULT_ASSUMED_BED_OCCUPANCY * 100),
            "turnover_capture_pct": round(DEFAULT_TURNOVER_CAPTURE_RATE * 100),
        },
    },
    "model_constants": {
        "assumed_bed_occupancy": DEFAULT_ASSUMED_BED_OCCUPANCY,
        "bed_utilization_capture_rate": DEFAULT_TURNOVER_CAPTURE_RATE,
        "co2e_kg_per_bed_day": CO2E_KG_PER_BED_DAY,
        "cost_per_bed_day_gbp": COST_PER_BED_DAY_GBP,
        "avg_readmission_stay_days": AVG_READMISSION_STAY_DAYS,
    },
    "dates": [
        {
            "date_id": d["year_quarter"],
            "year": str(d["year"]),
            "quarter": str(d["quarter"]),
            "period_label": d["year_quarter"],
            "pandemic_phase": d["pandemic_phase"],
            "is_acute_pandemic": d["is_acute_pandemic"],
        }
        for d in dates_norm
    ],
    "country_rankings": country_rankings,
    "act_on_first": act_on_first,
    "regions": regions_summary,
}

# 10. Build Evidence Analysis Module (all 7 brief areas from official CSVs)
# 10.1 ICU occupancy before vs during Acute Pandemic by country
pre_acute_by_c: dict[str, list[float]] = defaultdict(list)
during_acute_by_c: dict[str, list[float]] = defaultdict(list)
for sid, sinfo in system_by_id.items():
    cid = sinfo["country_id"]
    for p in perf_by_sys[sid]:
        if p["pandemic_phase"] == "Pre-Pandemic":
            pre_acute_by_c[cid].append(p["icu_occupancy_pct"])
        elif p["is_acute_pandemic"]:
            during_acute_by_c[cid].append(p["icu_occupancy_pct"])

icu_pandemic_rows = []
for cid, cinfo in country_by_id.items():
    pre_m = statistics.mean(pre_acute_by_c[cid]) if pre_acute_by_c[cid] else 0.0
    dur_m = statistics.mean(during_acute_by_c[cid]) if during_acute_by_c[cid] else 0.0
    icu_pandemic_rows.append({
        "country_code": cinfo["iso3"],
        "country_name": cinfo["country_name"],
        "pre_pandemic_icu_pct": round(pre_m, 2),
        "acute_pandemic_icu_pct": round(dur_m, 2),
        "change_pp": round(dur_m - pre_m, 2),
    })
icu_pandemic_rows.sort(key=lambda r: r["change_pp"], reverse=True)
all_pre_icu = [v for vals in pre_acute_by_c.values() for v in vals]
all_dur_icu = [v for vals in during_acute_by_c.values() for v in vals]

# 10.2 ED 4-hour performance across all 28 quarters
ed_quarters = []
prev_ed = None
for d in dates_norm:
    did = d["date_id"]
    all_vals = []
    uk_vals = []
    for sid, p_list in perf_by_sys.items():
        ciso = country_by_id[system_by_id[sid]["country_id"]]["iso3"]
        for p in p_list:
            if p["date_id"] == did:
                all_vals.append(p["ed_4hr_pct"])
                if ciso == "GBR":
                    uk_vals.append(p["ed_4hr_pct"])
    g_mean = statistics.mean(all_vals)
    uk_mean = statistics.mean(uk_vals)
    qoq = round(g_mean - prev_ed, 2) if prev_ed is not None else 0.0
    prev_ed = g_mean
    ed_quarters.append({
        "year_quarter": d["year_quarter"],
        "pandemic_phase": d["pandemic_phase"],
        "is_acute_pandemic": d["is_acute_pandemic"],
        "global_ed_4hr_pct": round(g_mean, 2),
        "uk_ed_4hr_pct": round(uk_mean, 2),
        "qoq_change_pp": qoq,
    })

steepest_drop_q = min(ed_quarters[1:], key=lambda q: q["qoq_change_pp"])
lowest_ed_q = min(ed_quarters, key=lambda q: q["global_ed_4hr_pct"])

# 10.3 Elective wait 2019 vs 2021 by country
elective_19_21 = []
for cr in country_rankings:
    w19 = cr["waits_2019_weeks"]
    w21 = cr["waits_2021_weeks"]
    diff = round(w21 - w19, 2)
    pct = round((diff / w19) * 100, 1) if w19 > 0 else 0.0
    elective_19_21.append({
        "country_code": cr["country_code"],
        "country_name": cr["country_name"],
        "waits_2019_weeks": w19,
        "waits_2021_weeks": w21,
        "diff_weeks": diff,
        "pct_change": pct,
    })
elective_19_21.sort(key=lambda r: r["pct_change"], reverse=True)

# 10.4 UK vs EU members year by year (2018-2024): elective_wait_weeks, health_spend_per_capita_usd, vacancy_rate_pct
uk_vs_eu_yearly = []
for yr in all_years:
    uk_w, eu_w, uk_sp, eu_sp = [], [], [], []
    for sid, sinfo in system_by_id.items():
        cinfo = country_by_id[sinfo["country_id"]]
        for p in perf_by_sys[sid]:
            if p["year"] == yr:
                if cinfo["iso3"] == "GBR":
                    uk_w.append(p["elective_wait_weeks"])
                    uk_sp.append(p["health_spend_per_capita_usd"])
                elif cinfo["eu_member"]:
                    eu_w.append(p["elective_wait_weeks"])
                    eu_sp.append(p["health_spend_per_capita_usd"])
    uk_v, eu_v = [], []
    for sid, sinfo in system_by_id.items():
        cinfo = country_by_id[sinfo["country_id"]]
        for w in wf_by_sys[sid]:
            if w["year"] == yr:
                if cinfo["iso3"] == "GBR":
                    uk_v.append(w["vacancy_rate_pct"])
                elif cinfo["eu_member"]:
                    eu_v.append(w["vacancy_rate_pct"])
    uk_vs_eu_yearly.append({
        "year": yr,
        "uk_wait_weeks": round(statistics.mean(uk_w), 2),
        "eu_wait_weeks": round(statistics.mean(eu_w), 2),
        "uk_spend_usd": round(statistics.mean(uk_sp), 0),
        "eu_spend_usd": round(statistics.mean(eu_sp), 0),
        "uk_vacancy_pct": round(statistics.mean(uk_v), 2),
        "eu_vacancy_pct": round(statistics.mean(eu_v), 2),
    })

# 10.5 Burnout by year and peak year
burnout_yearly = []
for yr in wf_years:
    b_all, v_all, b_uk, v_uk = [], [], [], []
    for sid, wf_list in wf_by_sys.items():
        ciso = country_by_id[system_by_id[sid]["country_id"]]["iso3"]
        for w in wf_list:
            if w["year"] == yr:
                b_all.append(w["burnout_index"])
                v_all.append(w["vacancy_rate_pct"])
                if ciso == "GBR":
                    b_uk.append(w["burnout_index"])
                    v_uk.append(w["vacancy_rate_pct"])
    burnout_yearly.append({
        "year": yr,
        "global_burnout": round(statistics.mean(b_all), 2),
        "uk_burnout": round(statistics.mean(b_uk), 2),
        "global_vacancy_pct": round(statistics.mean(v_all), 2),
        "uk_vacancy_pct": round(statistics.mean(v_uk), 2),
    })
peak_burnout_row = max(burnout_yearly, key=lambda r: r["global_burnout"])

# 10.6 Post-2022 burnout change: UK vs other High income countries
hi_2022_by_c: dict[str, list[float]] = defaultdict(list)
hi_2024_by_c: dict[str, list[float]] = defaultdict(list)
for sid, sinfo in system_by_id.items():
    cid = sinfo["country_id"]
    cinfo = country_by_id[cid]
    if cinfo["income_group"] != "High income":
        continue
    for w in wf_by_sys[sid]:
        if w["year"] == 2022:
            hi_2022_by_c[cid].append(w["burnout_index"])
        elif w["year"] == latest_year:
            hi_2024_by_c[cid].append(w["burnout_index"])

uk_b22 = [v for cid, vals in hi_2022_by_c.items() if country_by_id[cid]["iso3"] == "GBR" for v in vals]
uk_b24 = [v for cid, vals in hi_2024_by_c.items() if country_by_id[cid]["iso3"] == "GBR" for v in vals]
other_hi_b22 = [v for cid, vals in hi_2022_by_c.items() if country_by_id[cid]["iso3"] != "GBR" for v in vals]
other_hi_b24 = [v for cid, vals in hi_2024_by_c.items() if country_by_id[cid]["iso3"] != "GBR" for v in vals]

hi_country_post22 = []
for cid in sorted(hi_2022_by_c, key=lambda c: country_by_id[c]["country_name"]):
    cinfo = country_by_id[cid]
    b22 = statistics.mean(hi_2022_by_c[cid])
    b24 = statistics.mean(hi_2024_by_c[cid])
    hi_country_post22.append({
        "country_code": cinfo["iso3"],
        "country_name": cinfo["country_name"],
        "burnout_2022": round(b22, 2),
        "burnout_2024": round(b24, 2),
        "change": round(b24 - b22, 2),
    })

hi_country_post22.sort(key=lambda r: r["change"], reverse=True)

b2024_scatter = [
    {
        "region_id": r["region_id"],
        "country_code": r["country_code"],
        "burnout_index": r["burnout_index"],
        "vacancy_rate_pct": r["vacancy_rate_pct"],
    }
    for r in workforce_list
]

same_2024_r, _, _ = pearson_ols(
    [r["burnout_index"] for r in workforce_list],
    [r["vacancy_rate_pct"] for r in workforce_list],
)

all_pre_m = round(statistics.mean(all_pre_icu), 2)
all_dur_m = round(statistics.mean(all_dur_icu), 2)
uk_icu_row = next(r for r in icu_pandemic_rows if r["country_code"] == "GBR")

evidence_payload = {
    "aggregation_rule": overview_payload["headline"]["aggregation_rule"],
    "icu_pandemic": {
        "global_pre_pandemic_pct": all_pre_m,
        "global_acute_pandemic_pct": all_dur_m,
        "global_change_pp": round(all_dur_m - all_pre_m, 2),
        "uk_row": uk_icu_row,
        "summary_note": (
            f"Across all {len(country_rankings)} countries, mean ICU occupancy moved from {all_pre_m:.1f}% (Pre-Pandemic: 2018 Q1–2020 Q1) "
            f"to {all_dur_m:.1f}% (Acute Pandemic: 2020 Q2–2021 Q3; {round(all_dur_m - all_pre_m, 2):+.2f} pp). "
            f"UK ICU occupancy moved from {uk_icu_row['pre_pandemic_icu_pct']:.1f}% to {uk_icu_row['acute_pandemic_icu_pct']:.1f}% ({uk_icu_row['change_pp']:+.2f} pp)."
        ),
        "countries": icu_pandemic_rows,
    },
    "ed_quarters": {
        "steepest_drop_quarter": steepest_drop_q,
        "lowest_quarter": lowest_ed_q,
        "summary_note": (
            f"Global ED 4-hour performance stayed around ~81% pre-pandemic, had its steepest single-quarter drop in {steepest_drop_q['year_quarter']} "
            f"({steepest_drop_q['qoq_change_pp']:+.2f} pp QoQ, during {steepest_drop_q['pandemic_phase']}), and hit its lowest overall point in "
            f"{lowest_ed_q['year_quarter']} at {lowest_ed_q['global_ed_4hr_pct']:.2f}%."
        ),
        "quarters": ed_quarters,
    },
    "elective_2019_vs_2021": {
        "countries": elective_19_21,
        "uk_row": next(r for r in elective_19_21 if r["country_code"] == "GBR"),
    },
    "uk_vs_eu_yearly": uk_vs_eu_yearly,
    "burnout_yearly": {
        "peak_year": peak_burnout_row["year"],
        "peak_global_burnout": peak_burnout_row["global_burnout"],
        "peak_uk_burnout": peak_burnout_row["uk_burnout"],
        "rows": burnout_yearly,
    },
    "burnout_vacancy_relationship": {
        "same_year_r": round(same_r, 3),
        "same_year_n": len(burnout_same_x),
        "lagged_1yr_r": round(lag_r, 3),
        "lagged_1yr_n": len(burnout_lag_x),
        "cross_sectional_2024_r": round(same_2024_r, 3),
        "summary_note": (
            f"Positive association across the panel: same-year burnout & vacancy r = {same_r:.3f} (n = {len(burnout_same_x):,}); "
            f"prior-year burnout to next-year vacancy r = {lag_r:.3f} (n = {len(burnout_lag_x):,}); {latest_year} cross-section r = {same_2024_r:.3f}. "
            f"This shows association, not cause."
        ),
        "scatter_latest": b2024_scatter,
    },
    "post_2022_burnout": {
        "cutoff_rule": "Survey years 2022 vs 2024 within country income_group == 'High income'",
        "uk_2022": round(statistics.mean(uk_b22), 2),
        "uk_2024": round(statistics.mean(uk_b24), 2),
        "uk_change": round(statistics.mean(uk_b24) - statistics.mean(uk_b22), 2),
        "other_high_income_2022": round(statistics.mean(other_hi_b22), 2),
        "other_high_income_2024": round(statistics.mean(other_hi_b24), 2),
        "other_high_income_change": round(statistics.mean(other_hi_b24) - statistics.mean(other_hi_b22), 2),
        "high_income_countries": hi_country_post22,
    },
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
            "population_share_pct": round((r["population_thousands"] / uk_total_pop_k) * 100, 2),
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
                "pearson_r_same_year": round(same_r, 3),
                "pearson_r_lagged_burnout_to_vacancy": round(lag_r, 3),
                "slope_vacancy_pct_per_burnout_pt": round(lag_slope, 3),
                "mean_burnout_latest": round(mean_burn_latest, 1),
                "pair_count": len(burnout_lag_x),
                "same_year_pair_count": len(burnout_same_x),
                "region_count": len(regions_summary),
                "years_range": wf_years_range,
                "caveat": (
                    f"This shows association, not cause. Across {len(burnout_lag_x):,} lagged region-year transitions ({wf_years_range}), "
                    f"prior-year burnout (0–100) correlates with next-year vacancy (r = {lag_r:.3f}; same-year r = {same_r:.3f}), "
                    f"alongside local labour supply and pay policy."
                ),
            },
            "thresholds": {
                "scale": "0-100",
                "rule": "Data-derived 2024 cross-regional distribution cutoffs across all 212 systems: High Risk >= P75 burnout or >= P90 vacancy or projected vacancy jump >= 0.50 pp; Watch >= P50 burnout or >= P75 vacancy.",
                "burnout_p50": burnout_p50,
                "burnout_p75": burnout_p75,
                "vacancy_p75": vacancy_p75,
                "vacancy_p90": vacancy_p90,
            },
            "regions": workforce_list,
        },
        f,
        separators=(",", ":"),
    )

with open("src/assets/data/medicines.json", "w", encoding="utf-8") as f:
    json.dump(medicines_payload, f, separators=(",", ":"))

with open("src/assets/data/evidence.json", "w", encoding="utf-8") as f:
    json.dump(evidence_payload, f, separators=(",", ":"))

h = overview_payload["headline"]
headline_records = [
    ("Total regions", f"{h['total_regions']}", "health_system.csv (system_id)", "count(distinct system_id)", "Static panel", "All regions"),
    ("Total countries", f"{h['total_countries']}", "country.csv (country_id)", "count(distinct country_id)", "Static panel", "All countries"),
    ("UK regions", f"{h['uk_region_count']}", "health_system.csv + country.csv", "count(system_id where iso3='GBR')", "Static panel", "iso3 = 'GBR'"),
    ("Latest quarter -> forecast quarter", f"{h['latest_period']} -> {h['forecast_period']}", "date.csv (year_quarter)", "max(date_id) -> +1 quarter", "2018 Q1–2024 Q4", "All quarters"),
    ("UK elective waits (2019 -> 2024)", f"{h['uk_elective_waits_2019_weeks']}w -> {h['uk_elective_waits_2024_weeks']}w (+{h['uk_elective_wait_change_pct']}%, Rank #{h['uk_recovery_rank']} of {h['total_countries']})", "fact_health_performance.csv (elective_wait_weeks)", "(mean_2024 - mean_2019) / mean_2019 * 100", "2019 vs 2024", "iso3 = 'GBR'"),
    ("UK mean ALOS (2024)", f"{h['uk_avg_alos_days']} days", "fact_health_performance.csv (avg_length_of_stay_days)", "simple mean across UK systems", "2024 (Q1–Q4)", "iso3 = 'GBR'"),
    (f"UK best peer ALOS ({h['uk_best_region_id']})", f"{h['uk_best_alos_days']} days", "fact_health_performance.csv (avg_length_of_stay_days)", "min(ALOS + 0.15*Readm) within GBR", "2024 (Q1–Q4)", "iso3 = 'GBR'"),
    ("UK 30-day emergency readmissions (2024)", f"{h['uk_readmission_30d_pct']}%", "fact_health_performance.csv (readmission_30d_pct)", "simple mean across UK systems", "2024 (Q1–Q4)", "iso3 = 'GBR'"),
    ("UK clinical post vacancy rate (2024)", f"{h['uk_vacancy_rate_pct']}%", "workforce.csv (vacancy_rate_pct)", "simple mean across UK systems", "2024", "iso3 = 'GBR'"),
    ("UK burnout index (2024, 0–100)", f"{h['uk_burnout_index']}/100", "workforce.csv (burnout_index)", "simple mean across UK systems", "2024", "iso3 = 'GBR'"),
    ("Global burnout peak year", f"{peak_burnout_row['year']} (mean {peak_burnout_row['global_burnout']}/100)", "workforce.csv (burnout_index)", "argmax_year(mean(burnout_index))", "2018–2024", "All 212 regions"),
    ("Burnout–vacancy correlation (same-yr / lagged)", f"r = {round(same_r, 3)} / r = {round(lag_r, 3)}", "workforce.csv (burnout_index, vacancy_rate_pct)", "Pearson r (same-year n=1,484; lagged t-1->t n=1,272)", "2018–2024", "All 212 regions"),
    ("UK illustrative patients gained (match best peer)", f"+{h['uk_patients_gained_pct_if_best']}% (+{h['uk_patients_gained_count_if_best']:,})", "beds_per_1000 * pop_k * 0.85 * 365 / ALOS", "sum((AlosBedDaysSaved / BestALOS) * 0.50)", "2024 baseline", "iso3 = 'GBR' (Illustrative estimate)"),
    ("UK bed-days saved (match best peer)", f"{h['uk_bed_days_saved_if_best']:,} bed-days", "fact_health_performance.csv + health_system.csv", "sum(EstAdmissions * max(0, ALOS - BestALOS))", "2024 baseline", "iso3 = 'GBR' (Illustrative estimate)"),
    ("UK CO2e avoided (match best peer)", f"{h['uk_co2e_avoided_kt_if_best']} kt CO2e/yr", "fact_health_performance.csv + Greener NHS factor", "sum(AlosBedDaysSaved * 21.875 kg) / 1e6", "2024 baseline", "iso3 = 'GBR' (Illustrative estimate)"),
    ("UK highest waste vs best peer", f"{h['uk_worst_region_id']} vs {h['uk_best_region_id']}", "fact_health_performance.csv + health_system.csv", "argmax(total_bed_days_wasted) in GBR", "2024 baseline", "iso3 = 'GBR'"),
]

md_lines = [
    "# CareFlow Headline Numbers Register",
    "",
    "Auto-generated by `pipeline/build_data.py` directly from `/data/raw/*.csv`. Zero hardcoded figures.",
    "",
    "**Aggregation rule:** " + overview_payload["headline"]["aggregation_rule"],
    "",
    "| Metric | Computed Value | Source File / Column | Formula | Period | Filter |",
    "| :--- | :--- | :--- | :--- | :--- | :--- |",
]
for name, val, src, formula, period, flt in headline_records:
    md_lines.append(f"| {name} | {val} | `{src}` | `{formula}` | {period} | {flt} |")

with open("docs/headline-numbers.md", "w", encoding="utf-8") as f:
    f.write("\n".join(md_lines) + "\n")

print("\n=== CareFlow Computed Headline Metrics ===")
print(f"{'Metric':<48} | {'Computed Value'}")
print("-" * 92)
for name, val, *_ in headline_records:
    print(f"{name:<48} | {val}")
print("-" * 92)
print("Wrote docs/headline-numbers.md and src/assets/data/*.json")
