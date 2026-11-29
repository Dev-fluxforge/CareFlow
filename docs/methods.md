# CareFlow Methods, Formulas & Assumptions

This document specifies every calculation, modeling assumption, and data provenance rule implemented in CareFlow (`pipeline/build_data.py` and `src/app/core/impact.ts`).

---

## 1. Data Provenance & Attribution
1. **Core 10Alytics Dataset (`Synthetic data (10Alytics)`)**:
   - Consists of the five CSV files placed in `/data/raw/`: `health_performance.csv`, `workforce.csv`, `health_system.csv`, `country.csv`, and `date.csv`.
   - Run `python3 pipeline/inspect_data.py && python3 pipeline/build_data.py` after updating `/data/raw/*.csv` to regenerate `/docs/data-dictionary.md`, precomputed JSON assets in `/src/assets/data/`, and the printed headline metric table.
2. **Published Medicines Figures (`External (real, public)`) vs. Illustrative Extracts (`Illustrative estimate`)**:
   - **External (real, public)** — strictly reserved for cited published figures:
     - *York / UCL School of Pharmacy*: England wastes ~£300m of medicines per year against a ~£8bn total prescribing bill (~3.75%, rounded to 3.8%).
     - *Greener NHS*: Medicines account for ~25% of NHS England emissions (~6.25 MtCO2e/yr), with propellant inhalers accounting for ~3% of total NHS emissions.
   - **Illustrative, based on published figures** (`Illustrative estimate`):
     - `data/external/nhsbsa_prescribing_extract.csv` and `data/external/usaid_supply_chain_extract.csv` are small hand-curated illustrative extracts anchored to published NHSBSA/Greener NHS/York-UCL categories and USAID supply-chain pricing patterns.
     - **Country-level join assumption**: Because the sub-national regions in the 10Alytics dataset are synthetic, country-level England medicines spend, waste, and emissions are allocated across UK regions strictly in proportion to regional population. Non-UK comparator regions use a population-scaled illustrative baseline (0.85x UK intensity) in What-If simulations.

---

## 2. Capacity Forecast (Next Quarter)
- **Model**: Explainable damped linear trend + winter/summer seasonal adjustment over the most recent 12 quarters per region.
- **Formulas**:
  - Fit ordinary least squares line $\hat{y}_t = \alpha + \beta t$ for $t \in \{0, \dots, n-1\}$.
  - Winter seasonal delta (Q1/Q4 vs Q2/Q3): $\Delta_{\text{season}} = 0.45 \times (\bar{y}_{\text{Q1,Q4}} - \bar{y}_{\text{Q2,Q3}})$.
  - Point forecast: $\hat{y}_{n} = \alpha + \beta \cdot (n \cdot 0.85 + (n - 1) \cdot 0.15) + \Delta_{\text{season}}$ (15% trend damping for conservative operational planning).
  - 95% Prediction Interval: $\hat{y}_{n} \pm 1.96 \cdot \text{RMSE} \cdot \sqrt{1 + \frac{1}{n}}$.
- **Pressure Classification**:
  - `Critical`: Forecasted ICU occupancy $\ge 88\%$ OR ED 4-hour performance $\le 68\%$.
  - `Elevated`: Forecasted ICU occupancy $\ge 82\%$ OR ED 4-hour performance $\le 75\%$.
  - `Stable`: Otherwise.

---

## 3. Bed-Day Waste Radar & Peer Match
- **Excess ALOS Bed-Days Wasted**:
  $$\text{ALOS\_BedDaysWasted}_r = \text{AnnualAdmissions}_r \times \max(0, \text{ALOS}_r - \text{ALOS}_{\text{best\_peer}})$$
- **Excess 30-Day Readmission Bed-Days Wasted**:
  $$\text{Readm\_BedDaysWasted}_r = \text{AnnualAdmissions}_r \times \frac{\max(0, \text{Readm}_r - \text{Readm}_{\text{best\_peer}})}{100} \times 5.2\text{ days}$$
- **Total Bed-Days Wasted**: $\text{ALOS\_BedDaysWasted}_r + \text{Readm\_BedDaysWasted}_r$.
- **Peer Match**: Each region is paired with its top-performing domestic peer (lowest composite $\text{ALOS} + 0.15 \times \text{Readmission\%}$ within the same country) as well as the top global peer across all regions.

---

## 4. Staff Early Warning
- **Metrics**: Annual `burnout_index_10` (1–10 scale), `vacancy_rate_pct`, `sickness_absence_pct`, and `weekly_overtime_hours`.
- **Lagged Association**: Computes cross-sectional Pearson correlation $r$ and OLS slope between prior-year burnout ($t-1$) and current-year vacancy rate ($t$) across all consecutive region-year transitions.
- **Causal Caveat**: Every workforce chart and warning displays *"This shows association, not cause."* Burnout indicators co-move with next-year vacancies, alongside recruitment pipelines, pay, and retention policy.

---

## 5. What-If Copilot Formulas (`src/app/core/impact.ts`)
Given a selected region $r$ with baseline parameters $(\text{ALOS}_r, \text{Admissions}_r, \text{Readm}_r, \text{MedWasteGBP}_r, \text{MedCO2e}_r)$ and manager-configured levers $(\text{targetAlosDays}, \text{medicinesWasteCutPct}, \text{readmissionCutPctPoints})$:

1. **ALOS Bed-Days Saved**:
   $$\text{AlosBedDaysSaved} = \text{Admissions}_r \times \max(0, \text{ALOS}_r - \text{targetAlosDays})$$
2. **Readmission Bed-Days Saved**:
   $$\text{ReadmBedDaysSaved} = \text{Admissions}_r \times \frac{\max(0, \min(\text{Readm}_r, \text{readmissionCutPctPoints}))}{100} \times 5.2$$
3. **Total Bed-Days Saved**: $\text{AlosBedDaysSaved} + \text{ReadmBedDaysSaved}$.
4. **Additional Patients Treated (`patientsGained`)**:
   $$\text{PatientsGained} = \text{round}\left(\frac{\text{AlosBedDaysSaved}}{\max(1, \text{targetAlosDays})} \times 0.405\right)$$
   where $0.405$ (40.5%) is the effective bed-turnover throughput capture factor accounting for theatre schedules, discharge bottlenecks, and staffing constraints.
5. **Financial Savings (`poundsSavedGbp`)**:
   - Bed-day savings: $\text{TotalBedDaysSaved} \times £410/\text{bed-day}$ (NHS excess bed-day unit cost estimate).
   - Medicines savings: $\text{MedWasteGBP}_r \times \frac{\text{medicinesWasteCutPct}}{100}$.
6. **Carbon Avoided (`co2eAvoidedTonnes`)**:
   - Bed-day carbon avoided: $\frac{\text{TotalBedDaysSaved} \times 21.875\text{ kg CO}_2\text{e}}{1,000}$.
   - Medicines carbon avoided: $\text{MedCO2e}_r \times \frac{\text{medicinesWasteCutPct}}{100} \times 0.0375$ (proportional to the ~3.75% wasted fraction of total medicines footprint).
