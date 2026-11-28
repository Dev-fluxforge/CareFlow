# CareFlow — Regional Health Authority Waste & Capacity Copilot

> **CareFlow shows a regional health authority where its beds, staff and medicines are being wasted, predicts where pressure will come next, and suggests fixes that a manager approves, with the patients gained, money saved and carbon avoided shown for every action.**

Built for the **10Alytics Hackathon** using Angular 21 (standalone components + signals), Tailwind CSS, Chart.js, Node/Express SSR, a Python analytics pipeline, and server-side Gemini explanations (`@google/genai`) with deterministic template fallback.

---

## Key Capabilities (6 Core Modules + Governance Audit Log)

1. **Regional Overview (Home)**: Verified headline benchmarks (UK elective waits +98.0% vs 2019 across 32 countries; UK stay 7.0d vs 5.5d best practice; ~11% patients gained & ~210 kt CO2e avoided; 13.0% 30-day readmissions; 13.5% vacancies), an "Act on First" priority list, and a searchable 212-region league table & grid.
2. **Capacity Forecast**: Predicts next quarter (`2025-Q1`) ICU occupancy %, ED 4-hour performance %, and elective wait lists per region using an explainable damped linear trend + winter seasonal adjustment with 95% prediction intervals.
3. **Bed-Day Waste Radar**: Ranks all 212 regions by annual bed-days lost to excess length of stay and excess 30-day emergency readmissions relative to domestic best practice.
4. **Peer Match**: Pairs each struggling region with its highest-performing domestic peer (e.g., `GBR-R11` paired with `GBR-R06`) and global best peer across stay length, readmissions, ED 4-hour flow, ICU occupancy, and staffing vacancies.
5. **Staff Early Warning**: Tracks clinical burnout index (`1–10`) alongside next-year vacancy rates against the 13.5% baseline, flagging `High Risk` and `Watch` regions with explicit causal caveats.
6. **Medicines Waste & Carbon**: Surfaces published England figures (£300m annual waste on ~£8bn bill = ~3.8%; 25% of NHS emissions from medicines; 3% from inhalers), NHSBSA BNF high-waste categories, population-weighted UK regional allocations, and a USAID African supply chain pricing extract.
7. **What-If Copilot & Audit Log**: Client-side simulation engine (`src/app/core/impact.ts`) seeded out of the box with `GBR-R09` cutting stays to `6.3` days and medicines waste by `10%`. Managers review a plain-English briefing (`/api/explain`) and **Approve**, **Edit & Approve**, or **Reject**—logging who, what, when, and before/after values to `localStorage` with CSV export.

---

## Non-Negotiable Governance & Transparency Rules

- **Human-in-the-loop**: AI suggests; a manager approves, edits, or rejects before anything changes.
- **Calculation Popovers**: Every KPI and output carries a `"How is this calculated?"` popover showing its exact formula and inputs.
- **Visible Source Badges**: Every metric carries either `Synthetic data (10Alytics)` or `External (real, public)`.
- **Association Caveat**: Observational metrics display `"This shows association, not cause."`

---

## Data Sources, Licences & Assumptions

- **Core Synthetic Dataset (`/data/raw/*.csv`)**: 212 regions across 32 countries (`health_system.csv`), 28 quarters (`date.csv`, `health_performance.csv` = 5,936 rows), and 7 annual workforce periods (`workforce.csv` = 1,484 rows). *Container note*: Because raw CSVs were not pre-bundled in the container, `pipeline/seed_raw_data.py` generates deterministic synthetic CSVs matching the hackathon schema and benchmarks; swap `/data/raw/*.csv` and re-run `pipeline/build_data.py` to process external files.
- **External Public Medicines Data (`/data/external/*.csv`)**:
  - NHSBSA English Prescribing Dataset & Secondary Care Medicines extracts (Open Government Licence v3.0).
  - Published England waste & carbon figures: York / UCL School of Pharmacy (£300m waste / ~£8bn bill) & Greener NHS (25% medicines emissions, 3% inhalers).
  - USAID Supply Chain Shipment Pricing Data (public domain / open data).
- **Assumptions & Limitations**:
  - *Country-level join*: Because the 212 regions are synthetic, UK medicines spend, waste, and emissions are shared across the 12 UK regions strictly by regional population.
  - *Throughput capture*: Freed bed-days convert into additional inpatient admissions at a conservative `40.5%` effective turnover capture rate (`src/app/core/impact.ts`).
  - See `/docs/data-dictionary.md` and `/docs/methods.md` for full schemas and formulas.

---

## Running the Pipeline, Tests & App

```bash
# 1. Inspect CSVs and regenerate /docs/data-dictionary.md
python3 pipeline/inspect_data.py

# 2. Build precomputed JSON assets into /src/assets/data/
python3 pipeline/build_data.py

# 3. Run pure TypeScript unit tests for What-If math
npx --yes tsx --test src/app/core/impact.test.ts

# 4. Install dependencies & run dev server (port 3000)
npm install
npm run dev

# 5. Production build & SSR serve
npm run build
npm run serve:ssr:app
```

### Environment Variables
Copy `.env.example` to `.env` if deploying externally and optionally set `GEMINI_API_KEY` for live Gemini explanations on `/api/explain`. When `GEMINI_API_KEY` is omitted or unavailable, `/api/explain` automatically serves a deterministic template-based plain-English explanation.
