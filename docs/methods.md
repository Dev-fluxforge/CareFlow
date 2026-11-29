# CareFlow Methods, Formulas & Assumptions

This document specifies every calculation, modeling assumption, and data provenance rule implemented in CareFlow (`pipeline/build_data.py` and `src/app/core/impact.ts`).

---

## 1. Data Provenance & Attribution

1. **Core 10Alytics Dataset (`Synthetic data (10Alytics)`)**:
   - Official CSV tables in `/data/raw/`: `fact_health_performance.csv` (5,936 rows; `health_performance.csv` accepted as fallback), `workforce.csv` (1,484 rows), `health_system.csv` (212 rows), `country.csv` (32 rows), and `date.csv` (28 quarters, `2018 Q1`–`2024 Q4`).
   - All CSVs are read with `utf-8-sig` encoding and joined strictly on foreign keys (`system_id`, `country_id`, `date_id`).
   - Run `python3 pipeline/inspect_data.py && python3 pipeline/build_data.py` after updating `/data/raw/*.csv` to regenerate `/docs/data-dictionary.md`, `/docs/headline-numbers.md`, and all precomputed JSON assets in `/src/assets/data/`.
   - **Aggregation Rule**: All regional and country rates and averages use **simple unweighted arithmetic means** across systems/quarters (`sum / count`); total beds and estimated annual discharges sum per-region capacity totals.
   - **Important**: The 10Alytics dataset is synthetic and must never be cited as real-world empirical evidence.
2. **Published Medicines Figures (`External (real, public)`) vs. Illustrative Extracts (`Illustrative estimate`)**:
   - **External (real, public)** — strictly reserved for cited published figures:
     - *York / UCL School of Pharmacy*: England wastes ~£300m of medicines per year against a ~£8bn total prescribing bill (~3.75%, rounded to 3.8%).
     - *Greener NHS*: Medicines account for ~25% of NHS England emissions (~6.25 MtCO2e/yr), with propellant inhalers accounting for ~3% of total NHS emissions.
   - **Illustrative, based on published figures** (`Illustrative estimate`):
     - `data/external/nhsbsa_prescribing_extract.csv` and `data/external/usaid_supply_chain_extract.csv` are small hand-curated illustrative extracts anchored to published NHSBSA / Greener NHS / York-UCL categories and USAID supply-chain pricing patterns.
     - **Country-level join assumption**: Because the sub-national regions in the 10Alytics dataset are synthetic, country-level England medicines spend, waste, and emissions are allocated across UK regions strictly in proportion to regional population. Non-UK comparator regions use a population-scaled illustrative baseline in What-If simulations.

---

## 2. Capacity Forecast (Next Quarter)

- **Model**: Explainable **non-seasonal damped linear trend** over the most recent 12 quarters per region (`seasonal_adjustment: false`).
  - *Why non-seasonal*: Verification across all 28 quarters shows no deterministic seasonal wave in the underlying 10Alytics quarterly series; therefore no artificial winter/summer delta is added.
- **Formulas**:
  - Fit ordinary least squares (OLS) line $\hat{y}_t = \alpha + \beta t$ for $t \in \{0, \dots, n-1\}$ on `icu_occupancy_pct`, `ed_4hr_pct`, and `elective_wait_weeks`.
  - Point forecast: $\hat{y}_{n} = \alpha + \beta \cdot (n \cdot 0.85 + (n - 1) \cdot 0.15)$ (15% trend damping for conservative operational planning).
  - 95% Prediction Interval: $\hat{y}_{n} \pm 1.96 \cdot \text{RMSE} \cdot \sqrt{1 + \frac{1}{n}}$.
- **Pressure Classification**:
  - `Critical`: Forecasted ICU occupancy $\ge 88\%$ OR ED 4-hour performance $\le 68\%$.
  - `Elevated`: Forecasted ICU occupancy $\ge 82\%$ OR ED 4-hour performance $\le 75\%$.
  - `Stable`: Otherwise.

---

## 3. Bed-Day Waste Radar & Peer Match

- **Derived Annual Inpatient Discharges** (since inpatient admission/discharge volume is not a raw column in `fact_health_performance.csv`):
  $$\text{TotalBeds}_r = \text{beds\_per\_1000}_r \times \text{population\_thousands}_r$$
  $$\text{EstimatedAnnualDischarges}_r = \text{round}\left(\frac{\text{TotalBeds}_r \times \text{AssumedBedOccupancy} \times 365}{\text{ALOS}_r}\right)$$
  with default assumed acute bed occupancy of **85%** (`0.85`), explicitly marked as an illustrative estimate and user-adjustable in the What-If Copilot (`60%–98%`).
- **Excess ALOS Bed-Days Wasted**:
  $$\text{ALOS\_BedDaysWasted}_r = \text{EstimatedAnnualDischarges}_r \times \max(0, \text{ALOS}_r - \text{ALOS}_{\text{best\_peer}})$$
- **Excess 30-Day Readmission Bed-Days Wasted**:
  $$\text{Readm\_BedDaysWasted}_r = \text{EstimatedAnnualDischarges}_r \times \frac{\max(0, \text{Readm}_r - \text{Readm}_{\text{best\_peer}})}{100} \times 5.2\text{ days}$$
- **Total Bed-Days Wasted**: $\text{ALOS\_BedDaysWasted}_r + \text{Readm\_BedDaysWasted}_r$.
- **Peer Match**: Each region is paired with its top-performing domestic peer (lowest composite $\text{ALOS} + 0.15 \times \text{Readmission\%}$ within the same country) as well as the top global peer across all 212 regions.

---

## 4. Staff Early Warning

- **Metrics**: Annual Q4 `workforce.csv` columns `burnout_index` (**0–100 scale**), `vacancy_rate_pct`, `doctors_per_1000`, `nurses_per_1000`, and `international_recruit_pct`.
- **Data-Derived Risk Cutoffs** (computed empirically from the 2024 cross-regional distribution across all 212 systems rather than arbitrary constants):
  - `High Risk`: `burnout_index >= P75` OR `vacancy_rate_pct >= P90` OR projected vacancy increase $\ge +0.50\text{ pp}$.
  - `Watch`: `burnout_index >= P50` OR `vacancy_rate_pct >= P75`.
  - `Stable`: Otherwise.
- **Same-Year & Lagged Association**: Computes Pearson correlation $r$ across same-year observations (`n = 1,484`) and 1-year lagged transitions ($\text{burnout}_{t-1} \to \text{vacancy}_{t}$, `n = 1,272`) across 2018–2024.
- **Causal Caveat**: Every workforce chart and warning displays *"This shows association, not cause."* Burnout indicators co-move with next-year vacancies, alongside recruitment pipelines, pay, and retention policy.

---

## 5. What-If Copilot Formulas (`src/app/core/impact.ts`)

Given a selected region $r$ with baseline parameters $(\text{TotalBeds}_r, \text{ALOS}_r, \text{Readm}_r, \text{MedWasteGBP}_r, \text{MedCO2e}_r)$ and manager-configured levers $(\text{targetAlosDays}, \text{medicinesWasteCutPct}, \text{readmissionCutPctPoints}, \text{assumedBedOccupancyPct}, \text{turnoverCapturePct})$:

1. **Estimated Annual Discharges**:
   $$\text{EstDischarges}_r = \text{round}\left(\frac{\text{TotalBeds}_r \times (\text{assumedBedOccupancyPct}/100) \times 365}{\max(1, \text{ALOS}_r)}\right)$$
   (Defaults: `assumedBedOccupancyPct = 85%`, `turnoverCapturePct = 50%`.)
2. **ALOS Bed-Days Saved**:
   $$\text{AlosBedDaysSaved} = \text{EstDischarges}_r \times \max(0, \text{ALOS}_r - \text{targetAlosDays})$$
3. **Readmission Bed-Days Saved**:
   $$\text{ReadmBedDaysSaved} = \text{EstDischarges}_r \times \frac{\max(0, \min(\text{Readm}_r, \text{readmissionCutPctPoints}))}{100} \times 5.2$$
4. **Total Bed-Days Saved**: $\text{AlosBedDaysSaved} + \text{ReadmBedDaysSaved}$.
5. **Illustrative Additional Patients Treated (`patientsGained`)**:
   $$\text{PatientsGained} = \text{round}\left(\frac{\text{AlosBedDaysSaved}}{\max(1, \text{targetAlosDays})} \times \frac{\text{turnoverCapturePct}}{100}\right)$$
   where `turnoverCapturePct` defaults to **50%** (user-adjustable `10%–100%`) to reflect theatre schedules, discharge bottlenecks, and staffing constraints.
6. **Financial Savings (`poundsSavedGbp`)**:
   - Bed-day savings: $\text{TotalBedDaysSaved} \times £410/\text{bed-day}$ (NHS excess bed-day unit cost estimate).
   - Medicines savings: $\text{MedWasteGBP}_r \times \frac{\text{medicinesWasteCutPct}}{100}$.
7. **Carbon Avoided (`co2eAvoidedTonnes`)**:
   - Bed-day carbon avoided: $\frac{\text{TotalBedDaysSaved} \times 21.875\text{ kg CO}_2\text{e}}{1,000}$.
   - Medicines carbon avoided: $\text{MedCO2e}_r \times \frac{\text{medicinesWasteCutPct}}{100} \times 0.0375$ (proportional to the ~3.75% wasted fraction of total medicines footprint).
