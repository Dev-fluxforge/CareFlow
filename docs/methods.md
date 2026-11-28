# CareFlow Methods, Formulas & Assumptions

This document specifies every calculation, modeling assumption, and data provenance rule implemented in CareFlow (`pipeline/build_data.py` and `src/app/core/impact.ts`).

---

## 1. Data Provenance & Attribution
1. **Core 10Alytics Dataset (`Synthetic data (10Alytics)`)**:
   - Covers 212 fictional sub-national regions across 32 countries over 28 quarterly periods (`2018-Q1` to `2024-Q4`, 5,936 rows in `health_performance.csv`) and 7 annual workforce periods (`2018` to `2024`, 1,484 rows in `workforce.csv`).
   - *Container note*: Because raw CSVs were not pre-loaded in the runtime container, `pipeline/seed_raw_data.py` generated deterministic synthetic CSVs in `/data/raw/` calibrated to the hackathon schema and published benchmark figures. Replacing `/data/raw/*.csv` and re-running `pipeline/build_data.py` updates all downstream JSON files cleanly.
2. **External Public Medicines Data (`External (real, public)`)**:
   - **NHS England / York / UCL School of Pharmacy**: ~£300m annual medicines waste on a ~£8bn bill (~3.75%, rounded to 3.8%).
   - **Greener NHS**: Medicines represent ~25% of NHS England emissions (~6.25 MtCO2e/yr), with inhalers accounting for ~3% of total NHS emissions.
   - **NHSBSA & Secondary Care Medicines Extract** (`data/external/nhsbsa_prescribing_extract.csv`) and **USAID Supply Chain Shipment Pricing Extract** (`data/external/usaid_supply_chain_extract.csv`).
   - **Country-level join assumption**: Because the 212 regions are synthetic, country-level England medicines spend, waste, and emissions are allocated across the 12 UK regions strictly in proportion to regional population. For non-UK comparator regions, a population-scaled illustrative baseline (0.85x UK intensity) is shown only in What-If simulations and labeled accordingly.

---

## 2. Capacity Forecast (Next Quarter: `2025-Q1`)
- **Model**: Explainable damped linear trend + winter/summer seasonal adjustment over the most recent 12 quarters (`2022-Q1` to `2024-Q4`) per region.
- **Formulas**:
  - Fit ordinary least squares line $\hat{y}_t = \alpha + \beta t$ for $t \in \{0, \dots, 11\}$.
  - Winter seasonal delta (for Q1/Q4 vs Q2/Q3): $\Delta_{\text{season}} = 0.45 \times (\bar{y}_{\text{Q1,Q4}} - \bar{y}_{\text{Q2,Q3}})$.
  - Point forecast: $\hat{y}_{12} = \alpha + \beta \cdot (12 \cdot 0.85 + 11 \cdot 0.15) + \Delta_{\text{season}}$ (15% trend damping for conservative operational planning).
  - 95% Prediction Interval: $\hat{y}_{12} \pm 1.96 \cdot \text{RMSE} \cdot \sqrt{1 + \frac{1}{12}}$.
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
- **Peer Match**: Each region is paired with its top-performing domestic peer (lowest composite $\text{ALOS} + 0.15 \times \text{Readmission\%}$ within the same country—e.g. `GBR-R11` paired with `GBR-R06`) as well as the top global peer across all 212 regions.

---

## 4. Staff Early Warning
- **Metrics**: Annual `burnout_index_10` (1–10 scale), `vacancy_rate_pct`, `sickness_absence_pct`, and `weekly_overtime_hours`.
- **Lagged Association**: Computes cross-sectional Pearson correlation $r$ and OLS slope between prior-year burnout ($t-1$) and current-year vacancy rate ($t$) across all 1,272 region-year transitions.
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
   - Medicines carbon avoided: $\text{MedCO2e}_r \times \frac{\text{medicinesWasteCutPct}}{100} \times 0.0375$ (proportional to the ~3.75% wasted fraction of total medicines footprint; note that cutting *waste* avoids the embodied carbon of the wasted 3.75% slice, whereas clinical switching such as inhalers can avoid further emissions).
   *(Wait: check consistency! If `medicinesWasteCutPct = 10%` of the £300m waste, let's check both embodied waste CO2e and total medicines CO2e so the popover explains the exact factor clearly!)*
