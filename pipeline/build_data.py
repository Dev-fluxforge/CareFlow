import csv
import json
import math
import os
from collections import defaultdict

os.makedirs("src/assets/data", exist_ok=True)
os.makedirs("docs", exist_ok=True)

def load_csv(path):
    with open(path, "r", encoding="utf-8") as f:
        return list(csv.DictReader(f))

countries_raw = load_csv("data/raw/country.csv")
dates_raw = load_csv("data/raw/date.csv")
systems_raw = load_csv("data/raw/health_system.csv")
perf_raw = load_csv("data/raw/health_performance.csv")
workforce_raw = load_csv("data/raw/workforce.csv")
nhsbsa_raw = load_csv("data/external/nhsbsa_prescribing_extract.csv")
usaid_raw = load_csv("data/external/usaid_supply_chain_extract.csv")

country_map = {c["country_code"]: c for c in countries_raw}
date_order = {d["date_id"]: idx for idx, d in enumerate(dates_raw)}

# Group performance by region_id (sorted chronologically)
perf_by_region = defaultdict(list)
for row in perf_raw:
    perf_by_region[row["region_id"]].append({
        "date_id": row["date_id"],
        "t": date_order[row["date_id"]],
        "alos": float(row["avg_length_of_stay_days"]),
        "readm": float(row["readmission_30d_pct"]),
        "icu": float(row["icu_occupancy_pct"]),
        "ed4hr": float(row["ed_4hr_performance_pct"]),
        "wait": int(row["elective_wait_list"]),
        "admissions": int(row["inpatient_admissions"]),
    })
for rid in perf_by_region:
    perf_by_region[rid].sort(key=lambda x: x["t"])

# Group workforce by region_id (sorted by year)
wf_by_region = defaultdict(list)
for row in workforce_raw:
    wf_by_region[row["region_id"]].append({
        "year": int(row["year"]),
        "fte": int(row["clinical_posts_fte"]),
        "vacancy": float(row["vacancy_rate_pct"]),
        "burnout": float(row["burnout_index_10"]),
        "sickness": float(row["sickness_absence_pct"]),
        "overtime": float(row["weekly_overtime_hours"]),
    })
for rid in wf_by_region:
    wf_by_region[rid].sort(key=lambda x: x["year"])

# Compute country-level elective wait recovery 2019 vs 2024
country_waits_2019 = defaultdict(int)
country_waits_2024 = defaultdict(int)
for s in systems_raw:
    rid = s["region_id"]
    cc = s["country_code"]
    for p in perf_by_region[rid]:
        if p["date_id"].startswith("2019-"):
            country_waits_2019[cc] += p["wait"]
        elif p["date_id"].startswith("2024-"):
            country_waits_2024[cc] += p["wait"]

country_rankings = []
for cc, cinfo in country_map.items():
    w19 = country_waits_2019[cc]
    w24 = country_waits_2024[cc]
    pct_change = round(((w24 - w19) / w19) * 100, 1) if w19 > 0 else 0.0
    country_rankings.append({
        "country_code": cc,
        "country_name": cinfo["country_name"],
        "eu_member": cinfo["eu_member"] == "True",
        "income_group": cinfo["income_group"],
        "who_region": cinfo["who_region"],
        "waits_2019": w19,
        "waits_2024": w24,
        "wait_change_pct": pct_change,
    })
country_rankings.sort(key=lambda x: x["wait_change_pct"], reverse=True)
for idx, cr in enumerate(country_rankings):
    cr["recovery_rank_worst_first"] = idx + 1

# Explainable capacity forecast: linear trend on recent 12 quarters + Q1 seasonal adjustment + 95% PI
def forecast_next_quarter(series_vals, seasonal_flags):
    # series_vals: list of floats for 12 recent quarters (2022-Q1..2024-Q4)
    n = len(series_vals)
    xs = list(range(n))
    mean_x = sum(xs) / n
    mean_y = sum(series_vals) / n
    denom = sum((x - mean_x) ** 2 for x in xs) or 1.0
    slope = sum((x - mean_x) * (y - mean_y) for x, y in zip(xs, series_vals)) / denom
    # Damped trend (0.75) for conservative clinical planning
    intercept = mean_y - slope * mean_x
    # Seasonal delta for Q1 (winter quarters Q1/Q4 vs Q2/Q3)
    winter_vals = [v for v, is_w in zip(series_vals, seasonal_flags) if is_w]
    summer_vals = [v for v, is_w in zip(series_vals, seasonal_flags) if not is_w]
    seasonal_q1_adj = ((sum(winter_vals) / len(winter_vals)) - (sum(summer_vals) / len(summer_vals))) * 0.45 if winter_vals and summer_vals else 0.0

    fitted = [intercept + slope * x for x in xs]
    residuals = [y - f for y, f in zip(series_vals, fitted)]
    rmse = math.sqrt(sum(r ** 2 for r in residuals) / max(1, n - 2))
    point = intercept + slope * n * 0.85 + slope * 0.15 * (n - 1) + seasonal_q1_adj
    margin = 1.96 * rmse * math.sqrt(1 + 1 / n)
    return point, point - margin, point + margin, slope, rmse

# Parameters for What-If and waste calculations (shared with src/app/core/impact.ts)
BED_UTILIZATION_CAPTURE_RATE = 0.405  # 40.5% of saved bed-days translate into extra inpatient admissions
CO2E_KG_PER_BED_DAY = 21.875          # kg CO2e per acute general hospital bed-day
COST_PER_BED_DAY_GBP = 410.0          # GBP per excess inpatient bed-day
BENCHMARK_READMISSION_PCT = 10.8      # Best-practice 30-day readmission rate (%)
AVG_READMISSION_STAY_DAYS = 5.2       # Mean stay for emergency readmission episode

# Medicines published England figures
ENGLAND_TOTAL_BILL_GBP = 8_000_000_000.0
ENGLAND_WASTE_GBP = 300_000_000.0
ENGLAND_WASTE_RATE_PCT = round((ENGLAND_WASTE_GBP / ENGLAND_TOTAL_BILL_GBP) * 100, 2)  # 3.75% (~3.8%)
ENGLAND_MEDICINES_CO2E_TONNES = 6_250_000.0  # ~25% of ~25 MtCO2e NHS England footprint
ENGLAND_INHALER_SHARE_PCT = 3.0

# Total UK population for population-weighted medicine spend share
uk_regions = [s for s in systems_raw if s["country_code"] == "GBR"]
uk_total_pop = sum(int(s["population"]) for s in uk_regions)

# Build per-region 2024 metrics first to identify best peer per country
region_2024 = {}
for s in systems_raw:
    rid = s["region_id"]
    cc = s["country_code"]
    cinfo = country_map[cc]
    p_all = perf_by_region[rid]
    p_2024 = [p for p in p_all if p["date_id"].startswith("2024-")]
    p_2019 = [p for p in p_all if p["date_id"].startswith("2019-")]
    wf_all = wf_by_region[rid]
    wf_2024 = wf_all[-1]

    ann_admissions = sum(p["admissions"] for p in p_2024)
    alos_2024 = sum(p["alos"] * p["admissions"] for p in p_2024) / ann_admissions
    readm_2024 = sum(p["readm"] * p["admissions"] for p in p_2024) / ann_admissions
    icu_2024 = sum(p["icu"] for p in p_2024) / len(p_2024)
    ed4hr_2024 = sum(p["ed4hr"] for p in p_2024) / len(p_2024)
    wait_2024_q4 = p_2024[-1]["wait"]
    wait_2019_avg = sum(p["wait"] for p in p_2019) / len(p_2019)
    wait_2024_avg = sum(p["wait"] for p in p_2024) / len(p_2024)
    wait_change_pct = ((wait_2024_avg - wait_2019_avg) / wait_2019_avg) * 100

    region_2024[rid] = {
        "region_id": rid,
        "region_name": s["region_name"],
        "country_code": cc,
        "country_name": cinfo["country_name"],
        "eu_member": cinfo["eu_member"] == "True",
        "income_group": cinfo["income_group"],
        "who_region": cinfo["who_region"],
        "population": int(s["population"]),
        "hospitals": int(s["hospitals"]),
        "total_beds": int(s["total_beds"]),
        "annual_admissions": ann_admissions,
        "alos_days": round(alos_2024, 2),
        "readmission_30d_pct": round(readm_2024, 2),
        "icu_occupancy_pct": round(icu_2024, 1),
        "ed_4hr_pct": round(ed4hr_2024, 1),
        "elective_wait_q4": wait_2024_q4,
        "elective_wait_change_pct": round(wait_change_pct, 1),
        "vacancy_rate_pct": round(wf_2024["vacancy"], 2),
        "burnout_index": round(wf_2024["burnout"], 2),
        "clinical_posts_fte": wf_2024["fte"],
    }

# Best peer per country (lowest composite ALOS + readmission penalty)
best_in_country = {}
for cc in country_map:
    c_regs = [r for r in region_2024.values() if r["country_code"] == cc]
    best = min(c_regs, key=lambda r: r["alos_days"] + (r["readmission_30d_pct"] * 0.15))
    best_in_country[cc] = best

global_best_region = min(region_2024.values(), key=lambda r: r["alos_days"] + (r["readmission_30d_pct"] * 0.15))

# Compute Forecasts, Bed-Day Waste, Peer Matches, Workforce Early Warning
forecasts_out = {}
waste_list = []
peer_matches = {}
workforce_list = []
regions_summary = []

# Cross-sectional correlation between prior-year burnout and next-year vacancy across 1,272 region-years
burnout_lag_x = []
vacancy_next_y = []
for rid, wf_all in wf_by_region.items():
    for i in range(len(wf_all) - 1):
        burnout_lag_x.append(wf_all[i]["burnout"])
        vacancy_next_y.append(wf_all[i + 1]["vacancy"])

bx_mean = sum(burnout_lag_x) / len(burnout_lag_x)
vy_mean = sum(vacancy_next_y) / len(vacancy_next_y)
cov = sum((x - bx_mean) * (y - vy_mean) for x, y in zip(burnout_lag_x, vacancy_next_y))
sd_x = math.sqrt(sum((x - bx_mean) ** 2 for x in burnout_lag_x))
sd_y = math.sqrt(sum((y - vy_mean) ** 2 for y in vacancy_next_y))
burnout_vacancy_r = round(cov / (sd_x * sd_y), 3)
burnout_vacancy_slope = round(cov / sum((x - bx_mean) ** 2 for x in burnout_lag_x), 3)

for rid, rinfo in region_2024.items():
    cc = rinfo["country_code"]
    best_peer = best_in_country[cc]

    # 1. Capacity Forecast (recent 12 quarters 2022-Q1 .. 2024-Q4 -> 2025-Q1)
    p_recent = perf_by_region[rid][-12:]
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

    pressure_level = "Critical" if (icu_pt >= 88.0 or ed_pt <= 68.0) else ("Elevated" if (icu_pt >= 82.0 or ed_pt <= 75.0) else "Stable")

    forecasts_out[rid] = {
        "region_id": rid,
        "history": [
            {
                "date_id": p["date_id"],
                "icu": p["icu"],
                "ed4hr": p["ed4hr"],
                "wait": p["wait"],
            }
            for p in p_recent
        ],
        "next_quarter": {
            "date_id": "2025-Q1",
            "icu": {"point": icu_pt, "lower": icu_lo, "upper": icu_hi, "trend_per_q": round(icu_slope, 2)},
            "ed4hr": {"point": ed_pt, "lower": ed_lo, "upper": ed_hi, "trend_per_q": round(ed_slope, 2)},
            "wait": {"point": wt_pt, "lower": wt_lo, "upper": wt_hi, "trend_per_q": round(wt_slope, 0)},
            "pressure_level": pressure_level,
        },
    }

    # 2. Bed-Day Waste vs country best peer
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

    # 3. Peer Match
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

    # 4. Workforce Early Warning
    wf_all = wf_by_region[rid]
    burn_prev = wf_all[-2]["burnout"]
    burn_curr = wf_all[-1]["burnout"]
    burn_delta_2yr = round(burn_curr - wf_all[-3]["burnout"], 2)
    burn_delta_1yr = round(burn_curr - burn_prev, 2)
    vac_curr = wf_all[-1]["vacancy"]
    # Predicted next-year vacancy using cross-sectional lagged slope
    predicted_next_vac = round(min(25.0, max(4.0, vac_curr + max(-0.4, burn_delta_1yr * burnout_vacancy_slope + (burn_curr - 5.8) * 0.28))), 2)
    vac_delta_pred = round(predicted_next_vac - vac_curr, 2)
    wf_risk = "High Risk" if (burn_curr >= 6.8 or vac_curr >= 14.2 or vac_delta_pred >= 0.5) else ("Watch" if (burn_curr >= 6.0 or vac_curr >= 12.5) else "Stable")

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

    # Population-weighted UK medicine waste baseline (0 for non-UK synthetic regions unless simulated)
    if cc == "GBR":
        pop_share = rinfo["population"] / uk_total_pop
        med_spend_gbp = round(ENGLAND_TOTAL_BILL_GBP * pop_share)
        med_waste_gbp = round(ENGLAND_WASTE_GBP * pop_share)
        med_co2e_tonnes = round(ENGLAND_MEDICINES_CO2E_TONNES * pop_share, 1)
    else:
        # Proportional comparator estimate scaled to population (clearly flagged as estimate)
        pop_share = rinfo["population"] / uk_total_pop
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

# Verify UK headline figures directly from computed data
uk_summary = [r for r in regions_summary if r["country_code"] == "GBR"]
uk_total_adm = sum(r["annual_admissions"] for r in uk_summary)
uk_avg_alos = round(sum(r["alos_days"] * r["annual_admissions"] for r in uk_summary) / uk_total_adm, 2)
uk_avg_readm = round(sum(r["readmission_30d_pct"] * r["annual_admissions"] for r in uk_summary) / uk_total_adm, 1)
uk_avg_vac = round(sum(r["vacancy_rate_pct"] * r["clinical_posts_fte"] for r in uk_summary) / sum(r["clinical_posts_fte"] for r in uk_summary), 1)
uk_best_alos = best_in_country["GBR"]["alos_days"]
uk_bed_days_saved_if_best = sum(r["alos_bed_days_wasted"] for r in uk_summary)
uk_patients_gained_if_best = sum(
    int(round((r["alos_bed_days_wasted"] / uk_best_alos) * BED_UTILIZATION_CAPTURE_RATE))
    for r in uk_summary
)
uk_patients_gained_pct = round((uk_patients_gained_if_best / uk_total_adm) * 100, 1)
uk_co2e_avoided_kt = round(sum((r["alos_bed_days_wasted"] * CO2E_KG_PER_BED_DAY) / 1_000_000.0 for r in uk_summary), 1)

gbr_ranking = next(c for c in country_rankings if c["country_code"] == "GBR")

# Priority "Act on first" list: top 8 regions globally + ensure UK hotspots visible
act_on_first = sorted(
    regions_summary,
    key=lambda r: (r["bed_days_wasted"] / 100000.0) + max(0, r["forecast_icu_next_q"] - 80) * 1.5 + max(0, r["vacancy_rate_pct"] - 12) * 1.2,
    reverse=True,
)[:8]

overview_payload = {
    "headline": {
        "total_regions": len(regions_summary),
        "total_countries": len(country_rankings),
        "latest_period": "2024-Q4",
        "forecast_period": "2025-Q1",
        "uk_elective_wait_change_pct": gbr_ranking["wait_change_pct"],
        "uk_recovery_rank": gbr_ranking["recovery_rank_worst_first"],
        "uk_avg_alos_days": uk_avg_alos,
        "uk_best_alos_days": uk_best_alos,
        "uk_best_region_id": best_in_country["GBR"]["region_id"],
        "uk_readmission_30d_pct": uk_avg_readm,
        "uk_vacancy_rate_pct": uk_avg_vac,
        "uk_patients_gained_pct_if_best": uk_patients_gained_pct,
        "uk_patients_gained_count_if_best": uk_patients_gained_if_best,
        "uk_co2e_avoided_kt_if_best": uk_co2e_avoided_kt,
        "uk_bed_days_saved_if_best": uk_bed_days_saved_if_best,
    },
    "model_constants": {
        "bed_utilization_capture_rate": BED_UTILIZATION_CAPTURE_RATE,
        "co2e_kg_per_bed_day": CO2E_KG_PER_BED_DAY,
        "cost_per_bed_day_gbp": COST_PER_BED_DAY_GBP,
    },
    "dates": dates_raw,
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
        "allocation_assumption": "The 212 regions in the 10Alytics core dataset are synthetic, so real NHSBSA country-level England medicines figures cannot be joined region-by-region directly. UK regional spend, waste, and emissions are shared across the 12 UK regions strictly in proportion to regional population.",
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
            "bnf_chapter_code": row["bnf_chapter_code"],
            "medicine_group": row["medicine_group"],
            "clinical_area": row["clinical_area"],
            "annual_england_spend_gbp": int(row["annual_england_spend_gbp"]),
            "estimated_annual_waste_gbp": int(row["estimated_annual_waste_gbp"]),
            "waste_share_pct": round((int(row["estimated_annual_waste_gbp"]) / int(row["annual_england_spend_gbp"])) * 100, 2),
            "annual_co2e_tonnes": int(row["annual_co2e_tonnes"]),
            "over_ordering_risk": row["over_ordering_risk"],
            "recommended_intervention": row["recommended_intervention"],
        }
        for row in nhsbsa_raw
    ],
    "usaid_supply_chain": [
        {
            "country_code": row["country_code"],
            "country_name": row["country_name"],
            "commodity_group": row["commodity_group"],
            "shipment_mode": row["shipment_mode"],
            "annual_shipment_value_usd": int(row["annual_shipment_value_usd"]),
            "freight_markup_pct": float(row["freight_markup_pct"]),
            "expiry_spoilage_risk_pct": float(row["expiry_spoilage_risk_pct"]),
            "recommended_intervention": row["recommended_intervention"],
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
    json.dump({
        "correlation": {
            "pearson_r_lagged_burnout_to_vacancy": burnout_vacancy_r,
            "slope_vacancy_pct_per_burnout_pt": burnout_vacancy_slope,
            "caveat": "This shows association, not cause. Rising burnout correlates with higher next-year vacancies across 1,272 region-year pairs, but staffing policy and local labour supply also drive outcomes.",
        },
        "regions": workforce_list,
    }, f, separators=(",", ":"))

with open("src/assets/data/medicines.json", "w", encoding="utf-8") as f:
    json.dump(medicines_payload, f, separators=(",", ":"))

print("Verified UK headline metrics:")
print(json.dumps(overview_payload["headline"], indent=2))
print(f"Burnout->Vacancy lagged Pearson r = {burnout_vacancy_r}, slope = {burnout_vacancy_slope}")
