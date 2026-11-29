import csv
import os
import sys

os.makedirs("docs", exist_ok=True)


def pick_perf_path() -> str:
    if os.path.exists("data/raw/fact_health_performance.csv"):
        return "data/raw/fact_health_performance.csv"
    return "data/raw/health_performance.csv"


CORE_CSV_FILES = [
    (
        pick_perf_path(),
        "Quarterly regional hospital & capacity performance metrics (official 10Alytics synthetic dataset)",
        {
            "perf_id": ["perf_id"],
            "system_id": ["system_id"],
            "country_id": ["country_id"],
            "date_id": ["date_id", "period_id", "quarter_id"],
            "beds_per_1000": ["beds_per_1000"],
            "icu_occupancy_pct": ["icu_occupancy_pct", "icu_bed_occupancy_pct"],
            "ed_4hr_pct": ["ed_4hr_pct", "ed_4hr_performance_pct", "ed_4h_performance_pct"],
            "elective_wait_weeks": ["elective_wait_weeks"],
            "excess_mortality_per_100k": ["excess_mortality_per_100k"],
            "mortality_per_1000": ["mortality_per_1000"],
            "readmission_30d_pct": ["readmission_30d_pct", "readmission_rate_30d_pct"],
            "avg_length_of_stay_days": ["avg_length_of_stay_days", "average_length_of_stay_days", "alos_days"],
            "health_spend_per_capita_usd": ["health_spend_per_capita_usd"],
        },
    ),
    (
        "data/raw/workforce.csv",
        "Annual regional clinical workforce vacancy and burnout indicators (official 10Alytics synthetic dataset)",
        {
            "workforce_id": ["workforce_id"],
            "system_id": ["system_id"],
            "country_id": ["country_id"],
            "date_id": ["date_id"],
            "survey_year": ["survey_year", "year"],
            "doctors_per_1000": ["doctors_per_1000"],
            "nurses_per_1000": ["nurses_per_1000"],
            "vacancy_rate_pct": ["vacancy_rate_pct", "clinical_vacancy_rate_pct"],
            "burnout_index": ["burnout_index"],
            "international_recruit_pct": ["international_recruit_pct"],
        },
    ),
    (
        "data/raw/health_system.csv",
        "Regional health system topology, population, and hospital counts (official 10Alytics synthetic dataset)",
        {
            "system_id": ["system_id"],
            "country_id": ["country_id"],
            "system_code": ["system_code"],
            "system_name": ["system_name"],
            "area_type": ["area_type"],
            "population_thousands": ["population_thousands"],
            "hospitals_count": ["hospitals_count", "hospitals"],
        },
    ),
    (
        "data/raw/country.csv",
        "Country metadata and policy groupings (EU, OECD, income group, WHO region)",
        {
            "country_id": ["country_id"],
            "iso3": ["iso3", "country_code"],
            "country_name": ["country_name"],
            "who_region": ["who_region"],
            "income_group": ["income_group"],
            "is_oecd_member": ["is_oecd_member"],
            "is_eu_member": ["is_eu_member", "eu_member"],
            "healthcare_model": ["healthcare_model"],
            "population_millions": ["population_millions"],
        },
    ),
    (
        "data/raw/date.csv",
        "Quarterly calendar, UK fiscal year, and pandemic phase classification",
        {
            "date_id": ["date_id"],
            "quarter_start_date": ["quarter_start_date"],
            "quarter_end_date": ["quarter_end_date"],
            "year": ["year"],
            "quarter": ["quarter"],
            "year_quarter": ["year_quarter"],
            "uk_fiscal_year": ["uk_fiscal_year"],
            "pandemic_phase": ["pandemic_phase"],
            "is_acute_pandemic": ["is_acute_pandemic"],
        },
    ),
]

EXTERNAL_CSV_FILES = [
    (
        "data/external/nhsbsa_prescribing_extract.csv",
        "Illustrative extract, based on published NHSBSA / York-UCL / Greener NHS England prescribing figures",
    ),
    (
        "data/external/usaid_supply_chain_extract.csv",
        "Illustrative extract, based on published USAID Supply Chain Shipment Pricing patterns (African supply chains)",
    ),
]


def normalize_col(name: str) -> str:
    return name.strip().lower().replace(" ", "_").replace("-", "_")


def resolve_schema(cols, expected_spec):
    norm_to_actual = {normalize_col(c): c for c in cols}
    resolved = {}
    missing = []
    for canonical, aliases in expected_spec.items():
        matched = None
        for alias in aliases:
            if normalize_col(alias) in norm_to_actual:
                matched = norm_to_actual[normalize_col(alias)]
                break
        if matched:
            resolved[canonical] = matched
        else:
            missing.append((canonical, aliases))
    return resolved, missing


def infer_type(values):
    non_empty = [v for v in values if v != "" and v is not None]
    if not non_empty:
        return "string"
    if all(v.strip().lower() in ("true", "false", "1", "0") for v in non_empty) and any(
        v.strip().lower() in ("true", "false") for v in non_empty
    ):
        return "boolean"
    try:
        for v in non_empty:
            int(v)
        return "integer"
    except ValueError:
        pass
    try:
        for v in non_empty:
            float(v)
        return "float"
    except ValueError:
        return "string"


lines = [
    "# CareFlow Data Dictionary",
    "",
    "Auto-generated by `pipeline/inspect_data.py` directly from `/data/raw/*.csv` and `/data/external/*.csv`.",
    "",
    "The core 10Alytics dataset in `/data/raw/` is synthetic and must not be cited as real-world evidence.",
    "",
]

schema_errors = []

for path, desc, expected_spec in CORE_CSV_FILES:
    if not os.path.exists(path):
        schema_errors.append(f"Missing required core file: {path}")
        continue

    with open(path, "r", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        rows = list(reader)
        cols = reader.fieldnames or []

    resolved, missing = resolve_schema(cols, expected_spec)
    if missing:
        missing_str = ", ".join(f"{canon} (tried: {'/'.join(aliases)})" for canon, aliases in missing)
        schema_errors.append(
            f"{path}: missing expected column(s) [{missing_str}]. Actual columns present: {cols}"
        )

    n_rows = len(rows)
    lines.append(f"## `{path}`")
    lines.append(f"- **Description**: {desc}")
    lines.append(f"- **Row count**: {n_rows:,}")
    lines.append(f"- **Columns ({len(cols)})**:")
    lines.append("")
    lines.append("| Column | Inferred Type | Null / Empty | Unique Values | Sample / Range |")
    lines.append("| :--- | :--- | ---: | ---: | :--- |")

    for col in cols:
        vals = [r.get(col) for r in rows]
        nulls = sum(1 for v in vals if v is None or str(v).strip() == "")
        dtype = infer_type([str(v).strip() for v in vals if v is not None])
        non_empty = [str(v).strip() for v in vals if v is not None and str(v).strip() != ""]
        uniq = len(set(non_empty))
        if dtype in ("integer", "float") and non_empty:
            nums = [float(v) for v in non_empty]
            sample = f"{min(nums):g} .. {max(nums):g}"
        else:
            sample = ", ".join(sorted(set(non_empty))[:3])
            if uniq > 3:
                sample += " ..."
        lines.append(f"| `{col}` | `{dtype}` | {nulls} | {uniq:,} | {sample} |")

    lines.append("")
    print(f"[INSPECT] {path}: {n_rows} rows, {len(cols)} cols -> {cols}")

for path, desc in EXTERNAL_CSV_FILES:
    if not os.path.exists(path):
        print(f"[WARN] Optional external file not found: {path}")
        continue
    with open(path, "r", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        rows = list(reader)
        cols = reader.fieldnames or []

    n_rows = len(rows)
    lines.append(f"## `{path}`")
    lines.append(f"- **Description**: {desc}")
    lines.append(f"- **Row count**: {n_rows:,}")
    lines.append(f"- **Columns ({len(cols)})**:")
    lines.append("")
    lines.append("| Column | Inferred Type | Null / Empty | Unique Values | Sample / Range |")
    lines.append("| :--- | :--- | ---: | ---: | :--- |")

    for col in cols:
        vals = [r.get(col) for r in rows]
        nulls = sum(1 for v in vals if v is None or str(v).strip() == "")
        dtype = infer_type([str(v).strip() for v in vals if v is not None])
        non_empty = [str(v).strip() for v in vals if v is not None and str(v).strip() != ""]
        uniq = len(set(non_empty))
        if dtype in ("integer", "float") and non_empty:
            nums = [float(v) for v in non_empty]
            sample = f"{min(nums):g} .. {max(nums):g}"
        else:
            sample = ", ".join(sorted(set(non_empty))[:3])
            if uniq > 3:
                sample += " ..."
        lines.append(f"| `{col}` | `{dtype}` | {nulls} | {uniq:,} | {sample} |")

    lines.append("")
    print(f"[INSPECT] {path}: {n_rows} rows, {len(cols)} cols -> {cols}")

with open("docs/data-dictionary.md", "w", encoding="utf-8") as f:
    f.write("\n".join(lines))

print("Wrote docs/data-dictionary.md")

if schema_errors:
    print("\n[ERROR] Dataset schema validation failed:", file=sys.stderr)
    for err in schema_errors:
        print(f"  - {err}", file=sys.stderr)
    sys.exit(1)
