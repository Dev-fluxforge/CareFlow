# CareFlow — Regional Health Authority Waste & Capacity Copilot

> **CareFlow shows a regional health authority where its beds, staff and medicines are being wasted, predicts where pressure will come next, and suggests fixes that a manager approves, with the patients gained, money saved and carbon avoided shown for every action.**

Built for the **10Alytics Hackathon** using Angular 21 (standalone components + signals), Tailwind CSS, self-hosted Fontsource typography, Chart.js, a Python analytics pipeline, Vercel serverless functions (`/api/explain.ts`, `/api/health.ts`) / Express SSR (`/api/*`), and server-side Gemini explanations (`@google/genai`) with deterministic template fallback.

---

## Key Capabilities (7 Modules + Governance Audit Log)

1. **Regional Overview (Home)**: Dynamically computed headline metrics directly from `/data/raw/*.csv` (see `/docs/headline-numbers.md`), an "Act on First" priority list, and a searchable regional league table & grid across all 212 systems in 32 countries.
2. **Evidence & Deep-Dive Analysis (`/evidence`)**: Full 7-question analytical audit of the 2018 Q1–2024 Q4 panel covering pre- vs acute-pandemic ICU spikes, the 28-quarter ED 4-hour trough (`2022 Q3`) and sharpest single-quarter drop (`2021 Q4`), elective wait recovery gaps, UK vs EU longitudinal trajectories, the `2022` burnout peak, same-year (`r = 0.58`) & lagged (`r = 0.334`) burnout–vacancy correlation, and post-2022 UK vs high-income recovery divergence.
3. **Capacity Forecast (`/capacity-forecast`)**: Predicts next quarter (`2025 Q1`) ICU occupancy %, ED 4-hour performance %, and elective wait weeks (`elective_wait_weeks`) per region using an explainable **non-seasonal damped linear trend** with 95% prediction intervals.
4. **Bed-Day Waste Radar (`/bed-waste`)**: Ranks all 212 regions by estimated annual bed-days lost to excess length of stay and excess 30-day emergency readmissions relative to domestic best practice (annual discharges derived from `beds_per_1000 × population_thousands × 85% occupancy × 365 / ALOS`).
5. **Peer Match (`/peer-match`)**: Pairs each region with its highest-performing domestic peer and global best peer across stay length, readmissions, ED 4-hour flow, ICU occupancy, and staffing vacancies.
6. **Staff Early Warning (`/workforce-warning`)**: Tracks `0–100` clinical burnout index alongside next-year vacancy rates using data-derived `P50` / `P75` / `P90` risk thresholds (`High Risk` / `Watch` / `Stable`) and explicit association caveats.
7. **Medicines Waste & Carbon (`/medicines-waste`)**: Surfaces published England figures (£300m annual waste on ~£8bn bill = ~3.8%; 25% of NHS emissions from medicines; 3% from inhalers) labeled `External (real, public)`, alongside **Illustrative, based on published figures** tables (`Illustrative estimate`) for BNF medicine groups, population-weighted UK regional allocations, and USAID African supply chain pricing.
8. **What-If Copilot (`/what-if`) & Audit Log (`/audit-log`)**: Client-side simulation engine (`src/app/core/impact.ts`) with user-adjustable acute bed occupancy (`85%` default) and turnover capture (`50%` default). Managers review a plain-English briefing from `/api/explain` (badged `AI-generated` or `Template (AI unavailable)`) and **Approve**, **Edit & Approve**, or **Reject**—logging who, what, when, and before/after values to `localStorage` with CSV export.

---

## Computed Headline Figures (Official Dataset)

All headline numbers are computed directly from `/data/raw/*.csv` by `pipeline/build_data.py` and recorded in `/docs/headline-numbers.md`:

- **Coverage**: `212` regions across `32` countries (`12` UK regions), `28` quarters (`2018 Q1`–`2024 Q4` -> `2025 Q1` forecast).
- **UK Elective Waits (`2019 -> 2024`)**: `7.8w -> 15.49w` (`+98.7%`, Rank `#1` worst change of `32` countries).
- **UK Mean Stay & Readmissions (`2024`)**: `7.0 days` ALOS (best UK peer `GBR-R06` `United Kingdom Region 06` at `6.15 days`; highest waste UK region `GBR-R09` `United Kingdom Region 09` at `7.7 days`) and `12.85%` 30-day readmissions.
- **UK Workforce (`2024`)**: `13.59%` (`13.6%`) clinical post vacancy rate and `69.8/100` burnout index; global burnout peaked in `2022` (`72.26/100` global, `74.10/100` UK).
- **UK Illustrative Capacity Opportunity (matching `GBR-R06` at `85%` occupancy & `50%` capture)**: `5,715,111` bed-days saved, `+464,643` patients (`+6.5%`), and `125.0 kt CO2e/yr` avoided.

---

## Non-Negotiable Governance & Transparency Rules

- **Human-in-the-loop**: AI suggests; a manager approves, edits, or rejects before anything changes. Initial audit log starts empty (`[]`) until a manager records a decision.
- **Calculation Popovers**: Every KPI and output carries a `"How is this calculated?"` popover showing its exact formula and inputs.
- **Visible Source Badges**: Every metric carries `Synthetic data (10Alytics)` (with tooltip: *"Provided by the 10Alytics hackathon (synthetic dataset). Not real-world evidence."*), `External (real, public)` (strictly for cited published figures), `Illustrative estimate` (for illustrative extracts/allocations and bed-derived estimates), or `Synthetic (10Alytics) · Illustrative estimate`.
- **Association Caveat**: Observational metrics display `"This shows association, not cause."`

---

## Data Sources, Licences & Assumptions

- **Core 10Alytics Dataset (`/data/raw/*.csv`)**: Official 10Alytics synthetic CSVs (`fact_health_performance.csv`, `workforce.csv`, `health_system.csv`, `country.csv`, `date.csv`). Never modify `/data/raw/*.csv` or use `pipeline/demo_only/seed_raw_data.py` for submission.
- **Published Medicines Figures (`External (real, public)`)**:
  - York / UCL School of Pharmacy (~£300m annual medicines waste against ~£8bn NHS England bill).
  - Greener NHS (~25% of NHS England emissions from medicines; ~3% from inhalers).
- **Illustrative Medicines Extracts (`/data/external/*.csv`, labeled `Illustrative estimate`)**:
  - `nhsbsa_prescribing_extract.csv` and `usaid_supply_chain_extract.csv` are illustrative extracts structured around published NHSBSA/Greener NHS/USAID categories.
- **Key Assumptions**:
  - *Discharges derived from beds*: Because admission count is absent from `fact_health_performance.csv`, discharges are derived from `beds_per_1000 × population_thousands × assumed_occupancy × 365 / ALOS` (default `85%`, adjustable in UI).
  - *Throughput capture*: Freed bed-days convert into illustrative additional inpatient treatments at a default `50%` turnover capture rate (adjustable `10%–100%` in UI).
  - See `/docs/data-dictionary.md`, `/docs/headline-numbers.md`, and `/docs/methods.md` for full schemas and formulas.

---

## Running the Data Pipeline, Tests & App

```bash
# 1. Inspect /data/raw/*.csv and regenerate /docs/data-dictionary.md
python3 pipeline/inspect_data.py

# 2. Compute all metrics, JSON assets (/src/assets/data/), and /docs/headline-numbers.md
python3 pipeline/build_data.py

# 3. Run Python pipeline & data-integrity tests
python3 -m unittest pipeline/test_pipeline.py

# 4. Run pure TypeScript unit tests (What-If math + AI briefing & health endpoints)
npx --yes tsx --test src/app/core/impact.test.ts src/explain-core.test.ts

# 5. Install dependencies & run dev server (port 3000)
npm install
npm run dev

# 6. Offline production build (uses self-hosted @fontsource/* fonts; zero Google Fonts requests)
npm run build
```

---

## Deploying to Vercel & Setting the Gemini API Key

When deployed on Vercel, `vercel.json` routes `/api/health` and `/api/explain` to `/api/health.ts` and `/api/explain.ts` while serving the Angular production build (`dist/app/browser`):

1. Open your project in the **Vercel Dashboard** and go to **Settings → Environment Variables**.
2. Add `GEMINI_API_KEY` with your Google Gemini API key (select **Production**, **Preview**, and **Development** as needed). Never expose `GEMINI_API_KEY` client-side.
3. *(Optional)* Add `AI_MODEL` to override the Gemini model name (defaults to `gemini-2.5-flash`).
4. **Redeploy** so the serverless functions pick up the new environment variables.
5. Verify configuration without exposing secrets via `GET /api/health`, which returns `{"aiConfigured": true|false, "model": "..."}`. When `GEMINI_API_KEY` is unset, times out after 8s, or fails upstream, `POST /api/explain` logs the error server-side and returns `mode: "template-fallback"` (`Template (AI unavailable)` badge in the UI).
