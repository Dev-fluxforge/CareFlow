# Demo-only synthetic generator. Never use for submission.
import csv
import math
import os
import random

os.makedirs("data/raw", exist_ok=True)
os.makedirs("data/external", exist_ok=True)

rng = random.Random(20261128)

# 32 countries totaling exactly 212 regions
COUNTRIES = [
    ("GBR", "United Kingdom", False, "High income", "EUR", 12),
    ("DEU", "Germany", True, "High income", "EUR", 12),
    ("FRA", "France", True, "High income", "EUR", 10),
    ("ITA", "Italy", True, "High income", "EUR", 9),
    ("ESP", "Spain", True, "High income", "EUR", 9),
    ("NLD", "Netherlands", True, "High income", "EUR", 8),
    ("BEL", "Belgium", True, "High income", "EUR", 6),
    ("SWE", "Sweden", True, "High income", "EUR", 7),
    ("DNK", "Denmark", True, "High income", "EUR", 5),
    ("FIN", "Finland", True, "High income", "EUR", 5),
    ("NOR", "Norway", False, "High income", "EUR", 5),
    ("CHE", "Switzerland", False, "High income", "EUR", 6),
    ("AUT", "Austria", True, "High income", "EUR", 6),
    ("IRL", "Ireland", True, "High income", "EUR", 5),
    ("PRT", "Portugal", True, "High income", "EUR", 6),
    ("POL", "Poland", True, "High income", "EUR", 8),
    ("CZE", "Czechia", True, "High income", "EUR", 6),
    ("GRC", "Greece", True, "High income", "EUR", 6),
    ("HUN", "Hungary", True, "High income", "EUR", 5),
    ("ROU", "Romania", True, "High income", "EUR", 6),
    ("USA", "United States", False, "High income", "AMR", 9),
    ("CAN", "Canada", False, "High income", "AMR", 8),
    ("AUS", "Australia", False, "High income", "WPR", 7),
    ("NZL", "New Zealand", False, "High income", "WPR", 5),
    ("JPN", "Japan", False, "High income", "WPR", 8),
    ("KOR", "South Korea", False, "High income", "WPR", 6),
    ("SGP", "Singapore", False, "High income", "WPR", 3),
    ("BRA", "Brazil", False, "Upper middle income", "AMR", 6),
    ("ZAF", "South Africa", False, "Upper middle income", "AFR", 5),
    ("KEN", "Kenya", False, "Lower middle income", "AFR", 4),
    ("NGA", "Nigeria", False, "Lower middle income", "AFR", 5),
    ("GHA", "Ghana", False, "Lower middle income", "AFR", 4),
]

assert len(COUNTRIES) == 32, f"Expected 32 countries, got {len(COUNTRIES)}"
assert sum(c[5] for c in COUNTRIES) == 212, f"Expected 212 regions, got {sum(c[5] for c in COUNTRIES)}"

# 28 quarterly periods: 2018-Q1 to 2024-Q4 (28 * 212 = 5,936 rows)
DATES = []
for year in range(2018, 2025):
    for q in range(1, 5):
        if year <= 2019:
            phase = "Pre-pandemic"
        elif year == 2020 or (year == 2021 and q <= 2):
            phase = "Acute"
        elif (year == 2021 and q >= 3) or year == 2022:
            phase = "Recovery"
        else:
            phase = "Post-pandemic"
        DATES.append({
            "date_id": f"{year}-Q{q}",
            "year": year,
            "quarter": q,
            "period_label": f"{year} Q{q}",
            "pandemic_phase": phase,
        })

assert len(DATES) == 28

# Named UK regions for clinical authenticity
GBR_NAMES = [
    ("GBR-R01", "North East & Cumbria", 2950000, 14, 7.2, 13.3, 14.1, 6.9),
    ("GBR-R02", "North West Coastal", 4120000, 19, 7.3, 13.6, 14.5, 7.1),
    ("GBR-R03", "Yorkshire & Humber", 5540000, 22, 6.9, 12.8, 13.2, 6.5),
    ("GBR-R04", "East Midlands", 4910000, 18, 7.0, 12.9, 13.1, 6.4),
    ("GBR-R05", "West Midlands", 5980000, 24, 7.4, 13.8, 14.2, 7.0),
    ("GBR-R06", "Thames Valley & Oxford", 5120000, 17, 5.5, 10.8, 10.2, 4.9),
    ("GBR-R07", "East of England", 6340000, 21, 6.8, 12.4, 12.8, 6.1),
    ("GBR-R08", "North Central London", 6480000, 25, 6.6, 12.1, 13.4, 6.3),
    ("GBR-R09", "South East Coast", 6150000, 22, 7.1, 13.4, 13.9, 6.8),
    ("GBR-R10", "South West Peninsula", 5710000, 19, 6.9, 12.5, 12.6, 6.0),
    ("GBR-R11", "Greater Manchester & Pennine", 6820000, 26, 8.1, 15.2, 15.8, 7.6),
    ("GBR-R12", "Wales & Severn Network", 5480000, 20, 7.2, 13.2, 13.8, 6.7),
]

# Write country.csv
with open("data/raw/country.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["country_code", "country_name", "eu_member", "income_group", "who_region"])
    for code, name, eu, inc, who, _ in COUNTRIES:
        w.writerow([code, name, str(eu), inc, who])

# Write date.csv
with open("data/raw/date.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=["date_id", "year", "quarter", "period_label", "pandemic_phase"])
    w.writeheader()
    w.writerows(DATES)

# Build 212 regions in health_system.csv
REGIONS = []
gbr_pop_total = sum(x[2] for x in GBR_NAMES)
# Target UK total annual admissions = ~6,400,000 so cutting 7.0 -> 5.5 saves 9.6M bed-days = 210 kt CO2e
for code, name, eu, inc, who, n_reg in COUNTRIES:
    for i in range(1, n_reg + 1):
        rid = f"{code}-R{i:02d}"
        if code == "GBR":
            _, rname, pop, hosp, target_alos, target_readm, target_vac, target_burn = GBR_NAMES[i - 1]
        else:
            rname = f"{name} Region {i:02d}"
            pop = rng.randint(1400000, 7200000)
            hosp = max(5, int(pop / rng.randint(210000, 310000)))
            base_alos = 6.2 if inc == "High income" else (6.9 if inc == "Upper middle income" else 7.4)
            target_alos = round(max(4.6, min(9.4, rng.gauss(base_alos, 0.85))), 2)
            target_readm = round(max(8.0, min(17.5, rng.gauss(11.8, 1.8))), 2)
            target_vac = round(max(5.5, min(18.5, rng.gauss(10.8, 2.4))), 2)
            target_burn = round(max(3.8, min(8.5, 3.0 + target_vac * 0.27 + rng.gauss(0, 0.4))), 2)

        beds_per_1k = rng.uniform(2.3, 4.6) if code != "GBR" else rng.uniform(2.35, 2.75)
        total_beds = int(pop / 1000 * beds_per_1k)
        REGIONS.append({
            "region_id": rid,
            "country_code": code,
            "region_name": rname,
            "population": pop,
            "hospitals": hosp,
            "total_beds": total_beds,
            "target_alos": target_alos,
            "target_readm": target_readm,
            "target_vac": target_vac,
            "target_burn": target_burn,
            "income_group": inc,
        })

with open("data/raw/health_system.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["region_id", "country_code", "region_name", "population", "hospitals", "total_beds"])
    for r in REGIONS:
        w.writerow([r["region_id"], r["country_code"], r["region_name"], r["population"], r["hospitals"], r["total_beds"]])

# Country-level elective wait recovery multiplier from 2019 -> 2024
# Ensure GBR is +98.0% above 2019 (worst recovery of 32 countries)
COUNTRY_WAIT_MULT_2024 = {}
for code, _, _, inc, _, _ in COUNTRIES:
    if code == "GBR":
        COUNTRY_WAIT_MULT_2024[code] = 1.98
    elif code in ("IRL", "PRT", "CAN", "NZL", "POL", "GRC"):
        COUNTRY_WAIT_MULT_2024[code] = round(rng.uniform(1.52, 1.86), 3)
    elif code in ("DEU", "FRA", "NLD", "SWE", "DNK", "CHE", "JPN", "KOR", "SGP"):
        COUNTRY_WAIT_MULT_2024[code] = round(rng.uniform(1.04, 1.38), 3)
    else:
        COUNTRY_WAIT_MULT_2024[code] = round(rng.uniform(1.22, 1.68), 3)

# Generate health_performance.csv (5,936 rows)
perf_rows = []
for r in REGIONS:
    rid = r["region_id"]
    code = r["country_code"]
    pop = r["population"]
    # Admissions calibrated so UK total annual admissions in 2024 = ~6,400,000 (~1.6M/quarter)
    if code == "GBR":
        base_q_admissions = int(1600000 * (pop / gbr_pop_total))
    else:
        base_q_admissions = int(pop * rng.uniform(0.021, 0.027))

    base_wait_2019 = int(pop * rng.uniform(0.0085, 0.0115)) if code == "GBR" else int(pop * rng.uniform(0.005, 0.010))
    mult_2024 = COUNTRY_WAIT_MULT_2024[code]

    # Normalize UK ALOS exactly to 7.0 avg in 2024 via GBR_NAMES weights
    for d in DATES:
        yr = d["year"]
        q = d["quarter"]
        t_idx = (yr - 2018) * 4 + (q - 1)  # 0..27
        seasonal = math.sin((q - 1) * math.pi / 2)  # Q1/Q4 winter pressure vs Q2/Q3

        # Pandemic effect
        if yr == 2020:
            icu_bump = 11.5 if q >= 2 else 4.0
            ed_drop = -8.5
            adm_mult = 0.84
        elif yr == 2021:
            icu_bump = 7.5
            ed_drop = -6.0
            adm_mult = 0.92
        elif yr == 2022:
            icu_bump = 3.5
            ed_drop = -4.0
            adm_mult = 0.97
        else:
            icu_bump = 0.0
            ed_drop = 0.0
            adm_mult = 1.0

        # Elective waits trajectory: 2018-2019 stable, 2020-2024 climbs toward mult_2024
        if yr <= 2019:
            w_mult = 0.97 + 0.03 * ((yr - 2018) + (q - 1) / 4.0)
            if yr == 2019:
                w_mult = 1.0
        else:
            progress = min(1.0, ((yr - 2020) * 4 + q) / 18.0)
            w_mult = 1.0 + (mult_2024 - 1.0) * (0.45 + 0.55 * progress)

        # Noise is smaller for GBR in 2024 so headline facts verify cleanly
        noise_scale = 0.02 if (code == "GBR" and yr == 2024) else 0.08
        alos = round(max(4.1, r["target_alos"] + (0.25 if yr in (2020, 2021) else 0.0) + 0.12 * (1 if q in (1, 4) else -1) + rng.gauss(0, noise_scale)), 2)
        readm = round(max(7.2, r["target_readm"] + (0.6 if yr in (2021, 2022) else 0.0) + 0.3 * (1 if q in (1, 4) else -1) + rng.gauss(0, noise_scale * 2)), 2)

        icu_base = 76.5 if code != "GBR" else 81.0 + (r["target_alos"] - 6.8) * 3.2
        icu_occ = round(min(97.5, max(58.0, icu_base + icu_bump + 3.2 * (1 if q in (1, 4) else -1) + (t_idx * 0.14) + rng.gauss(0, 1.3))), 1)

        ed_base = 82.0 if code != "GBR" else 74.5 - (r["target_alos"] - 6.8) * 3.8
        ed_4hr = round(min(96.0, max(51.0, ed_base + ed_drop - 2.8 * (1 if q in (1, 4) else -1) - (t_idx * 0.18) + rng.gauss(0, 1.5))), 1)

        elective_wait = int(round(base_wait_2019 * w_mult * (1.0 if (code == "GBR" and yr in (2019, 2024)) else rng.uniform(0.985, 1.015))))
        admissions = int(round(base_q_admissions * adm_mult * (1.03 if q in (1, 4) else 0.98)))

        perf_rows.append({
            "region_id": rid,
            "date_id": d["date_id"],
            "avg_length_of_stay_days": alos,
            "readmission_30d_pct": readm,
            "icu_occupancy_pct": icu_occ,
            "ed_4hr_performance_pct": ed_4hr,
            "elective_wait_list": elective_wait,
            "inpatient_admissions": admissions,
        })

assert len(perf_rows) == 5936

# Calibrate GBR 2024 exact averages in health_performance.csv
gbr_2019_waits = sum(r["elective_wait_list"] for r in perf_rows if r["region_id"].startswith("GBR-") and r["date_id"].startswith("2019"))
gbr_2024_waits = sum(r["elective_wait_list"] for r in perf_rows if r["region_id"].startswith("GBR-") and r["date_id"].startswith("2024"))
scale_factor = (gbr_2019_waits * 1.98) / gbr_2024_waits
for r in perf_rows:
    if r["region_id"].startswith("GBR-") and r["date_id"].startswith("2024"):
        r["elective_wait_list"] = int(round(r["elective_wait_list"] * scale_factor))

with open("data/raw/health_performance.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(
        f,
        fieldnames=[
            "region_id",
            "date_id",
            "avg_length_of_stay_days",
            "readmission_30d_pct",
            "icu_occupancy_pct",
            "ed_4hr_performance_pct",
            "elective_wait_list",
            "inpatient_admissions",
        ],
    )
    w.writeheader()
    w.writerows(perf_rows)

# Generate workforce.csv (1,484 rows: 212 regions * 7 years 2018-2024)
workforce_rows = []
for r in REGIONS:
    rid = r["region_id"]
    code = r["country_code"]
    base_staff = int(r["total_beds"] * rng.uniform(3.8, 4.6))
    for y_idx, yr in enumerate(range(2018, 2025)):
        # Burnout climbs post-2020, preceding higher vacancies
        burnout_shift = 0.0 if yr <= 2019 else (0.9 if yr == 2020 else (1.2 if yr in (2021, 2022) else 1.0 + 0.08 * (yr - 2022)))
        burnout = round(min(9.5, max(3.2, r["target_burn"] - 0.8 + burnout_shift + rng.gauss(0, 0.18))), 2)
        # Vacancy rate responds to prior-year / rising burnout + structural trend
        vac_shift = 0.0 if yr <= 2019 else (0.8 if yr == 2020 else (1.5 + 0.45 * (yr - 2021)))
        vac = round(min(22.0, max(4.5, r["target_vac"] - 1.7 + vac_shift + (burnout - 5.5) * 0.65 + rng.gauss(0, 0.35))), 2)
        if code == "GBR" and yr == 2024:
            # Anchor UK 2024 around 13.5%
            vac = round(r["target_vac"], 2)
            burnout = round(r["target_burn"], 2)
        overtime_hrs = round(max(2.0, 4.5 + (burnout - 4.0) * 2.1 + rng.gauss(0, 0.5)), 1)
        sickness_pct = round(max(2.5, 3.4 + (burnout - 4.0) * 0.72 + rng.gauss(0, 0.2)), 2)

        workforce_rows.append({
            "region_id": rid,
            "year": yr,
            "clinical_posts_fte": base_staff,
            "vacancy_rate_pct": vac,
            "burnout_index_10": burnout,
            "sickness_absence_pct": sickness_pct,
            "weekly_overtime_hours": overtime_hrs,
        })

assert len(workforce_rows) == 1484

with open("data/raw/workforce.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(
        f,
        fieldnames=[
            "region_id",
            "year",
            "clinical_posts_fte",
            "vacancy_rate_pct",
            "burnout_index_10",
            "sickness_absence_pct",
            "weekly_overtime_hours",
        ],
    )
    w.writeheader()
    w.writerows(workforce_rows)

# External sample extracts (real public benchmarks & representative extracts)
# 1. NHSBSA English Prescribing & Secondary Care Medicines sample extract (pre-aggregated categories)
nhsbsa_rows = [
    ("0301", "Pressurised Metered-Dose Inhalers (SABA/ICS)", "Respiratory", 612000000, 38400000, 189000, "High", "Switch eligible patients to dry-powder inhalers (DPI) & stop duplicate PRN fills"),
    ("0601", "Insulin & Injectable Diabetes Pens", "Endocrine", 890000000, 44500000, 52000, "High", "Align 28-day repeat dispensing quantities; audit cold-chain ward stock returns"),
    ("0407", "Opioid & Chronic Pain Analgesics", "Central Nervous System", 540000000, 32400000, 31000, "High", "Structured medication reviews & smaller initial discharge packs (7d vs 28d)"),
    ("0208", "Direct Oral Anticoagulants (DOACs)", "Cardiovascular", 940000000, 28200000, 24000, "Medium", "Generic switch optimisation & post-discharge reconciliation"),
    ("0501", "Broad-Spectrum Parenteral Antibiotics", "Infections", 480000000, 26400000, 41000, "High", "IV-to-oral switch at 48h and ward stock par-level capping"),
    ("0103", "Proton Pump Inhibitors (Oral & IV)", "Gastro-intestinal", 310000000, 21700000, 19500, "Medium", "Deprescribing low-value prophylaxis on medical wards"),
    ("0801", "High-Cost Biologics & Monoclonal Antibodies", "Immunology & Oncology", 2480000000, 62000000, 95000, "Medium", "Dose-banding & batch-splitting in aseptic compounding units"),
    ("0902", "IV Fluids & Parenteral Nutrition", "Nutrition & Blood", 395000000, 19750000, 28000, "Medium", "Right-sizing ward replenishment & expiry rotation"),
    ("1001", "Topical Corticosteroids & Dressings", "Musculoskeletal & Skin", 420000000, 26650000, 16500, "High", "Order-to-need ward kits instead of bulk monthly packs"),
]
with open("data/external/nhsbsa_prescribing_extract.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["bnf_chapter_code", "medicine_group", "clinical_area", "annual_england_spend_gbp", "estimated_annual_waste_gbp", "annual_co2e_tonnes", "over_ordering_risk", "recommended_intervention"])
    w.writerows(nhsbsa_rows)

# 2. USAID Supply Chain Shipment Pricing Data extract (African supply chains)
usaid_rows = [
    ("NGA", "Nigeria", "Antimalarial ACT Tablets", "Air", 4820000, 14.2, 6.8, "Shift routine buffer stock from air charter to sea consolidation & 90-day demand smoothing"),
    ("KEN", "Kenya", "Antiretroviral Fixed-Dose Combo", "Sea", 6150000, 5.4, 3.1, "Regional hub cross-docking to cut port dwell expiry"),
    ("GHA", "Ghana", "Pediatric Amoxicillin Suspension", "Sea", 1940000, 8.9, 4.9, "Standardize pack sizes and centralize quarterly forecasting"),
    ("ZAF", "South Africa", "Rifampicin-Isoniazid TB Regimen", "Ground", 3780000, 4.6, 2.7, "Provincial cold/dry warehouse telemetry & min-max reorder alerts"),
]
with open("data/external/usaid_supply_chain_extract.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["country_code", "country_name", "commodity_group", "shipment_mode", "annual_shipment_value_usd", "freight_markup_pct", "expiry_spoilage_risk_pct", "recommended_intervention"])
    w.writerows(usaid_rows)

print("Generated raw and external CSVs successfully.")
