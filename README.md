# CareFlow — Regional Health Authority Waste & Capacity Copilot

> **CareFlow shows a regional health authority where its beds, staff and medicines are being wasted, predicts where pressure will come next, and suggests fixes that a manager approves, with the patients gained, money saved and carbon avoided shown for every action.**

Built for the **10Alytics Hackathon** using Angular 21 (standalone components + signals), Tailwind CSS, Chart.js, a Python analytics pipeline, Vercel serverless function (`/api/explain.ts`) / Express SSR (`/api/explain`), and server-side Gemini explanations (`@google/genai`) with deterministic template fallback.

---

## Key Capabilities (6 Core Modules + Governance Audit Log)

1. **Regional Overview (Home)**: Dynamically computed headline metrics directly from `/data/raw/*.csv`, an "Act on First" priority list, and a searchable regional league table & grid.
2. **Capacity Forecast**: Predicts next quarter's ICU occupancy %, ED 4-hour performance %, and elective wait lists per region using an explainable damped linear trend + winter seasonal adjustment with 95% prediction intervals.
3. **Bed-Day Waste Radar**: Ranks all regions by annual bed-days lost to excess length of stay and excess 30-day emergency readmissions relative to domestic best practice.
4. **Peer Match**: Pairs each struggling region with its highest-performing domestic peer and global best peer across stay length, readmissions, ED 4-hour flow, ICU occupancy, and staffing vacancies.
5. **Staff Early Warning**: Tracks clinical burnout index (`1–10`) alongside next-year vacancy rates against the computed UK vacancy baseline, flagging `High Risk` and `Watch` regions with explicit causal caveats.
6. **Medicines Waste & Carbon**: Surfaces published England figures (£300m annual waste on ~£8bn bill = ~3.8%; 25% of NHS emissions from medicines; 3% from inhalers) labeled `External (real, public)`, alongside **Illustrative, based on published figures** tables (`Illustrative estimate`) for BNF medicine groups, population-weighted UK regional allocations, and USAID African supply chain pricing.
7. **What-If Copilot & Audit Log**: Client-side simulation engine (`src/app/core/impact.ts`). Managers review a plain-English briefing from `/api/explain` (badged `AI-generated` or `Template (AI unavailable)`) and **Approve**, **Edit & Approve**, or **Reject**—logging who, what, when, and before/after values to `localStorage` with CSV export.

---

## Non-Negotiable Governance & Transparency Rules

- **Human-in-the-loop**: AI suggests; a manager approves, edits, or rejects before anything changes.
- **Calculation Popovers**: Every KPI and output carries a `"How is this calculated?"` popover showing its exact formula and inputs.
- **Visible Source Badges**: Every metric carries `Synthetic data (10Alytics)`, `External (real, public)` (strictly for cited published figures), `Illustrative estimate` (for illustrative extracts/allocations based on published figures), or `Synthetic (10Alytics) · Illustrative estimate`.
- **Association Caveat**: Observational metrics display `"This shows association, not cause."`

---

## Data Sources, Licences & Assumptions

- **Core 10Alytics Dataset (`/data/raw/*.csv`)**: Place the official 10Alytics CSVs (`health_performance.csv`, `workforce.csv`, `health_system.csv`, `country.csv`, `date.csv`) in `/data/raw/`. Both `pipeline/inspect_data.py` and `pipeline/build_data.py` validate schemas, adapt to column name variations, report any missing columns explicitly, and compute every JSON asset and UI headline metric directly from `/data/raw/*.csv`.
- **Published Medicines Figures (`External (real, public)`)**:
  - York / UCL School of Pharmacy (~£300m annual medicines waste against ~£8bn NHS England bill).
  - Greener NHS (~25% of NHS England emissions from medicines; ~3% from inhalers).
- **Illustrative Medicines Extracts (`/data/external/*.csv`, labeled `Illustrative, based on published figures`)**:
  - `nhsbsa_prescribing_extract.csv` and `usaid_supply_chain_extract.csv` are illustrative extracts structured around published NHSBSA/Greener NHS/USAID categories and clearly badged `Illustrative estimate` in the UI.
- **Assumptions & Limitations**:
  - *Country-level join*: Because the sub-national regions in the core dataset are synthetic, UK medicines spend, waste, and emissions are shared across UK regions strictly by regional population (`Illustrative, based on published figures`).
  - *Throughput capture*: Freed bed-days convert into additional inpatient admissions at a conservative `40.5%` effective turnover capture rate (`src/app/core/impact.ts`).
  - See `/docs/data-dictionary.md` and `/docs/methods.md` for full schemas and formulas.

---

## Running the Data Pipeline, Tests & App

```bash
# 1. Inspect /data/raw/*.csv and regenerate /docs/data-dictionary.md
python3 pipeline/inspect_data.py

# 2. Compute all metrics & build precomputed JSON assets into /src/assets/data/
python3 pipeline/build_data.py

# 3. Run pure TypeScript unit tests (What-If math + AI briefing fallback)
npx --yes tsx --test src/app/core/impact.test.ts src/explain-core.test.ts

# 4. Install dependencies & run dev server (port 3000)
npm install
npm run dev

# 5. Production build
npm run build
```

---

## Deploying to Vercel & Setting the Gemini API Key

When deployed on Vercel, `/api/explain.ts` runs as a Node.js serverless function at `/api/explain` (keeping the API key strictly server-side with an 8-second timeout and automatic template fallback):

1. Open your project in the **Vercel Dashboard** and go to **Settings → Environment Variables**.
2. Add `GEMINI_API_KEY` with your Google Gemini API key (select **Production**, **Preview**, and **Development** as needed).
3. *(Optional)* Add `AI_MODEL` to override the Gemini model name (defaults to `gemini-2.5-flash`).
4. Redeploy so the serverless function picks up the new environment variables. When `GEMINI_API_KEY` is unset, times out after 8s, or fails upstream, `/api/explain` logs the error server-side and returns `mode: "template-fallback"` (`Template (AI unavailable)` badge in the UI).
