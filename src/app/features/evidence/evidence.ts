import {DecimalPipe, isPlatformBrowser} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  OnDestroy,
  PLATFORM_ID,
  signal,
  viewChild,
} from '@angular/core';
import {Chart} from 'chart.js/auto';
import {CareflowData} from '../../core/data';
import {AssociationCaveat} from '../../shared/association-caveat';
import {CalcPopover} from '../../shared/calc-popover';
import {KpiCard} from '../../shared/kpi-card';
import {SourceBadge} from '../../shared/source-badge';
import {StatePanel} from '../../shared/state-panel';

type UkEuMetric = 'wait' | 'spend' | 'vacancy';

@Component({
  selector: 'app-evidence',
  imports: [DecimalPipe, KpiCard, SourceBadge, CalcPopover, AssociationCaveat, StatePanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 class="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
            Dataset Evidence &amp; Pandemic Analysis
          </h1>
          <p class="mt-1 text-sm text-slate-600 max-w-3xl">
            Empirical breakdown of all seven cross-country and longitudinal patterns computed directly from the official 10Alytics synthetic CSVs (2018 Q1 – 2024 Q4, 32 countries, 212 regions).
          </p>
        </div>
        <div class="flex items-center gap-3 shrink-0">
          <app-source-badge kind="synthetic" />
          <app-calc-popover
            title="Aggregation & Correlation Methods"
            formula="Mean_grp = sum(x_i) / N_grp; Pearson r = cov(X,Y) / (sd_X * sd_Y)"
            inputs="fact_health_performance.csv (5,936 rows), workforce.csv (1,484 rows), country.csv, date.csv"
          />
        </div>
      </div>

      @if (data.loadingEvidence()) {
        <app-state-panel mode="loading" />
      } @else if (data.errorEvidence()) {
        <app-state-panel
          mode="error"
          [message]="data.errorEvidence()!"
          (action)="data.ensureEvidence()"
        />
      } @else if (ev(); as e) {
        <!-- Top headline findings strip across the 7 brief areas -->
        <section class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <app-kpi-card
            label="Acute Pandemic ICU Shift"
            [value]="(e.icu_pandemic.global_change_pp >= 0 ? '+' : '') + (e.icu_pandemic.global_change_pp | number: '1.1-1') + ' pp'"
            [context]="'Global ICU moved ' + (e.icu_pandemic.global_pre_pandemic_pct | number: '1.1-1') + '% -> ' + (e.icu_pandemic.global_acute_pandemic_pct | number: '1.1-1') + '%; UK: ' + (e.icu_pandemic.uk_row.pre_pandemic_icu_pct | number: '1.1-1') + '% -> ' + (e.icu_pandemic.uk_row.acute_pandemic_icu_pct | number: '1.1-1') + '%.'"
            period="Pre-Pandemic vs Acute"
            source="synthetic"
            formula="mean(icu_occupancy_pct | is_acute_pandemic=TRUE) - mean(icu_occupancy_pct | Pre-Pandemic)"
            inputs="date.csv pandemic_phase & is_acute_pandemic across 32 countries"
          />
          <app-kpi-card
            label="ED 4-Hour Steepest Fall"
            [value]="e.ed_quarters.steepest_drop_quarter.year_quarter"
            [context]="'Fell ' + (e.ed_quarters.steepest_drop_quarter.qoq_change_pp | number: '1.2-2') + ' pp QoQ (' + e.ed_quarters.steepest_drop_quarter.pandemic_phase + '); trough hit ' + (e.ed_quarters.lowest_quarter.global_ed_4hr_pct | number: '1.1-1') + '% in ' + e.ed_quarters.lowest_quarter.year_quarter + '.'"
            period="28-Quarter Series"
            source="synthetic"
            formula="argmin_t (ED4hr_t - ED4hr_{t-1}); trough = argmin_t ED4hr_t"
            inputs="fact_health_performance.csv ed_4hr_pct across 28 quarters"
          />
          <app-kpi-card
            label="Burnout Peak Year (0–100)"
            [value]="e.burnout_yearly.peak_year + ' (' + (e.burnout_yearly.peak_global_burnout | number: '1.1-1') + ')'"
            [context]="'Global mean peaked at ' + (e.burnout_yearly.peak_global_burnout | number: '1.1-1') + '/100 (UK ' + (e.burnout_yearly.peak_uk_burnout | number: '1.1-1') + '/100). Lagged vacancy r = ' + (e.burnout_vacancy_relationship.lagged_1yr_r | number: '1.3-3') + '.'"
            period="2018–2024 Annual"
            source="synthetic"
            formula="argmax_year mean(burnout_index)"
            inputs="workforce.csv annual burnout_index (0–100) across 212 systems"
          />
          <app-kpi-card
            label="Post-2022 High-Income Burnout"
            [value]="'UK ' + (e.post_2022_burnout.uk_change | number: '1.2-2') + ' vs ' + (e.post_2022_burnout.other_high_income_change | number: '1.2-2')"
            [context]="'UK recovered half as fast as other High-income countries (' + (e.post_2022_burnout.uk_2022 | number: '1.1-1') + ' -> ' + (e.post_2022_burnout.uk_2024 | number: '1.1-1') + ' vs ' + (e.post_2022_burnout.other_high_income_2022 | number: '1.1-1') + ' -> ' + (e.post_2022_burnout.other_high_income_2024 | number: '1.1-1') + ').'"
            period="2022 vs 2024"
            source="synthetic"
            formula="mean(burnout_2024) - mean(burnout_2022) within income_group = 'High income'"
            inputs="workforce.csv 2022 & 2024 joined to country.csv income_group"
          />
        </section>

        <!-- 1 & 2: ED 4-hour 28-quarter chart + ICU Pre vs Acute Pandemic -->
        <section class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div class="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 flex flex-col">
            <div class="flex items-start justify-between gap-2 mb-3">
              <div>
                <h2 class="text-base font-semibold text-slate-900">
                  1. Emergency 4-Hour Performance Across 28 Quarters
                </h2>
                <p class="text-xs text-slate-500">
                  {{ e.ed_quarters.summary_note }}
                </p>
              </div>
              <app-source-badge kind="synthetic" />
            </div>
            <div class="relative h-72 w-full flex-1">
              <canvas #edChart aria-label="Line chart of ED 4-hour performance across 28 quarters"></canvas>
            </div>
            <div class="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <app-source-badge kind="synthetic" />
              <span>Steepest QoQ drop: {{ e.ed_quarters.steepest_drop_quarter.year_quarter }} ({{ e.ed_quarters.steepest_drop_quarter.qoq_change_pp }} pp)</span>
            </div>
          </div>

          <div class="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 flex flex-col">
            <div class="flex items-start justify-between gap-2 mb-3">
              <div>
                <h2 class="text-base font-semibold text-slate-900">
                  2. ICU Occupancy: Pre-Pandemic vs Acute Pandemic
                </h2>
                <p class="text-xs text-slate-500">
                  {{ e.icu_pandemic.summary_note }}
                </p>
              </div>
              <app-source-badge kind="synthetic" />
            </div>
            <div class="overflow-y-auto max-h-72 border border-slate-100 rounded">
              <table class="w-full text-left border-collapse text-xs">
                <thead class="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                  <tr>
                    <th class="py-2 px-3">Country</th>
                    <th class="py-2 px-2 text-right">Pre</th>
                    <th class="py-2 px-2 text-right">Acute</th>
                    <th class="py-2 px-3 text-right">Shift</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 tabular-nums">
                  @for (c of e.icu_pandemic.countries; track c.country_code) {
                    <tr [class]="c.country_code === 'GBR' ? 'bg-teal-50/60 font-medium' : 'hover:bg-slate-50'">
                      <td class="py-1.5 px-3 text-slate-900">{{ c.country_name }} ({{ c.country_code }})</td>
                      <td class="py-1.5 px-2 text-right font-mono">{{ c.pre_pandemic_icu_pct | number: '1.1-1' }}%</td>
                      <td class="py-1.5 px-2 text-right font-mono">{{ c.acute_pandemic_icu_pct | number: '1.1-1' }}%</td>
                      <td class="py-1.5 px-3 text-right font-mono font-semibold text-teal-900">
                        {{ c.change_pp >= 0 ? '+' : '' }}{{ c.change_pp | number: '1.1-1' }} pp
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <div class="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <app-source-badge kind="synthetic" />
              <span>Pre-Pandemic (2018 Q1–2020 Q1) vs Acute (2020 Q2–2021 Q3)</span>
            </div>
          </div>
        </section>

        <!-- 3 & 4: UK vs EU Year-by-Year + Elective Waits 2019 vs 2021 -->
        <section class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div class="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 flex flex-col">
            <div class="flex flex-wrap items-start justify-between gap-2 mb-3">
              <div>
                <h2 class="text-base font-semibold text-slate-900">
                  3. UK vs EU Members Year by Year (2018–2024)
                </h2>
                <p class="text-xs text-slate-500">
                  Compare median elective waits, health spend per capita (USD), and clinical vacancy rate across UK vs EU member states.
                </p>
              </div>
              <div class="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5" role="group" aria-label="UK vs EU comparison metric">
                <button
                  type="button"
                  (click)="ukEuMetric.set('wait')"
                  [class]="ukEuMetric() === 'wait' ? 'bg-white text-slate-900 shadow-xs px-2.5 py-1 text-xs font-medium rounded cursor-pointer' : 'text-slate-600 hover:text-slate-900 px-2.5 py-1 text-xs font-medium rounded cursor-pointer'"
                >
                  Waits (wks)
                </button>
                <button
                  type="button"
                  (click)="ukEuMetric.set('spend')"
                  [class]="ukEuMetric() === 'spend' ? 'bg-white text-slate-900 shadow-xs px-2.5 py-1 text-xs font-medium rounded cursor-pointer' : 'text-slate-600 hover:text-slate-900 px-2.5 py-1 text-xs font-medium rounded cursor-pointer'"
                >
                  Spend ($)
                </button>
                <button
                  type="button"
                  (click)="ukEuMetric.set('vacancy')"
                  [class]="ukEuMetric() === 'vacancy' ? 'bg-white text-slate-900 shadow-xs px-2.5 py-1 text-xs font-medium rounded cursor-pointer' : 'text-slate-600 hover:text-slate-900 px-2.5 py-1 text-xs font-medium rounded cursor-pointer'"
                >
                  Vacancy (%)
                </button>
              </div>
            </div>

            <div class="relative h-64 w-full">
              <canvas #ukEuChart aria-label="Line chart comparing UK vs EU member states year by year"></canvas>
            </div>

            <div class="mt-4 overflow-x-auto border border-slate-100 rounded">
              <table class="w-full text-left border-collapse text-[11px] tabular-nums">
                <thead class="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                  <tr>
                    <th class="py-1.5 px-2.5">Year</th>
                    <th class="py-1.5 px-2 text-right">UK Wait</th>
                    <th class="py-1.5 px-2 text-right">EU Wait</th>
                    <th class="py-1.5 px-2 text-right">UK Spend</th>
                    <th class="py-1.5 px-2 text-right">EU Spend</th>
                    <th class="py-1.5 px-2 text-right">UK Vac</th>
                    <th class="py-1.5 px-2.5 text-right">EU Vac</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  @for (row of e.uk_vs_eu_yearly; track row.year) {
                    <tr>
                      <td class="py-1.5 px-2.5 font-mono font-semibold text-slate-900">{{ row.year }}</td>
                      <td class="py-1.5 px-2 text-right font-mono">{{ row.uk_wait_weeks | number: '1.2-2' }}w</td>
                      <td class="py-1.5 px-2 text-right font-mono text-slate-600">{{ row.eu_wait_weeks | number: '1.2-2' }}w</td>
                      <td class="py-1.5 px-2 text-right font-mono">\${{ row.uk_spend_usd | number }}</td>
                      <td class="py-1.5 px-2 text-right font-mono text-slate-600">\${{ row.eu_spend_usd | number }}</td>
                      <td class="py-1.5 px-2 text-right font-mono">{{ row.uk_vacancy_pct | number: '1.1-1' }}%</td>
                      <td class="py-1.5 px-2.5 text-right font-mono text-slate-600">{{ row.eu_vacancy_pct | number: '1.1-1' }}%</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <div class="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <app-source-badge kind="synthetic" />
              <span>Filter: iso3 == 'GBR' vs is_eu_member == TRUE</span>
            </div>
          </div>

          <div class="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 flex flex-col">
            <div class="flex items-start justify-between gap-2 mb-3">
              <div>
                <h2 class="text-base font-semibold text-slate-900">
                  4. Elective Waits: 2019 vs 2021 Shock by Country
                </h2>
                <p class="text-xs text-slate-500">
                  UK median waits climbed +{{ e.elective_2019_vs_2021.uk_row.pct_change | number: '1.1-1' }}% ({{ e.elective_2019_vs_2021.uk_row.waits_2019_weeks }}w &rarr; {{ e.elective_2019_vs_2021.uk_row.waits_2021_weeks }}w) by 2021.
                </p>
              </div>
              <app-source-badge kind="synthetic" />
            </div>
            <div class="overflow-y-auto max-h-96 border border-slate-100 rounded flex-1">
              <table class="w-full text-left border-collapse text-xs">
                <thead class="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                  <tr>
                    <th class="py-2 px-3">Country</th>
                    <th class="py-2 px-2 text-right">2019</th>
                    <th class="py-2 px-2 text-right">2021</th>
                    <th class="py-2 px-3 text-right">Change</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 tabular-nums">
                  @for (c of e.elective_2019_vs_2021.countries; track c.country_code) {
                    <tr [class]="c.country_code === 'GBR' ? 'bg-teal-50/60 font-medium' : 'hover:bg-slate-50'">
                      <td class="py-1.5 px-3 text-slate-900">{{ c.country_name }} ({{ c.country_code }})</td>
                      <td class="py-1.5 px-2 text-right font-mono">{{ c.waits_2019_weeks | number: '1.1-1' }}w</td>
                      <td class="py-1.5 px-2 text-right font-mono">{{ c.waits_2021_weeks | number: '1.1-1' }}w</td>
                      <td class="py-1.5 px-3 text-right font-mono font-semibold text-red-700">
                        +{{ c.pct_change | number: '1.1-1' }}%
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <div class="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <app-source-badge kind="synthetic" />
              <span>Sorted steepest % increase 2019 &rarr; 2021</span>
            </div>
          </div>
        </section>

        <!-- 5, 6 & 7: Burnout Peak, Vacancy vs Burnout Scatter, Post-2022 High-Income Recovery -->
        <section class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div class="lg:col-span-6 rounded-lg border border-slate-200 bg-white p-5 flex flex-col">
            <div class="flex items-start justify-between gap-2 mb-3">
              <div>
                <h2 class="text-base font-semibold text-slate-900">
                  5 &amp; 6. Burnout Trajectory &amp; Vacancy Relationship
                </h2>
                <p class="text-xs text-slate-500">
                  {{ e.burnout_vacancy_relationship.summary_note }}
                </p>
              </div>
              <app-source-badge kind="synthetic" />
            </div>
            <div class="relative h-64 w-full flex-1">
              <canvas #burnoutScatterChart aria-label="Scatter chart of 2024 burnout index vs clinical vacancy rate across 212 regions"></canvas>
            </div>
            <div class="mt-4">
              <app-association-caveat detail="This shows association, not cause. Across 212 systems (2018–2024), burnout correlates positively with same-year and next-year vacancy rates." />
            </div>
            <div class="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <app-source-badge kind="synthetic" />
              <span>2024 cross-section (n = {{ e.burnout_vacancy_relationship.scatter_latest.length }}): r = {{ e.burnout_vacancy_relationship.cross_sectional_2024_r | number: '1.3-3' }}</span>
            </div>
          </div>

          <div class="lg:col-span-6 rounded-lg border border-slate-200 bg-white p-5 flex flex-col">
            <div class="flex items-start justify-between gap-2 mb-3">
              <div>
                <h2 class="text-base font-semibold text-slate-900">
                  7. Burnout After 2022: UK vs Other High-Income Countries
                </h2>
                <p class="text-xs text-slate-500">
                  Cutoff rule: {{ e.post_2022_burnout.cutoff_rule }}. UK fell {{ e.post_2022_burnout.uk_change | number: '1.2-2' }} pts vs {{ e.post_2022_burnout.other_high_income_change | number: '1.2-2' }} pts across other High-income systems.
                </p>
              </div>
              <app-source-badge kind="synthetic" />
            </div>

            <div class="overflow-y-auto max-h-72 border border-slate-100 rounded flex-1">
              <table class="w-full text-left border-collapse text-xs">
                <thead class="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                  <tr>
                    <th class="py-2 px-3">High-Income Country</th>
                    <th class="py-2 px-2 text-right">2022 Peak</th>
                    <th class="py-2 px-2 text-right">2024</th>
                    <th class="py-2 px-3 text-right">Change (pts)</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 tabular-nums">
                  @for (c of e.post_2022_burnout.high_income_countries; track c.country_code) {
                    <tr [class]="c.country_code === 'GBR' ? 'bg-teal-50/70 font-semibold' : 'hover:bg-slate-50'">
                      <td class="py-1.5 px-3 text-slate-900">{{ c.country_name }} ({{ c.country_code }})</td>
                      <td class="py-1.5 px-2 text-right font-mono">{{ c.burnout_2022 | number: '1.1-1' }}</td>
                      <td class="py-1.5 px-2 text-right font-mono">{{ c.burnout_2024 | number: '1.1-1' }}</td>
                      <td class="py-1.5 px-3 text-right font-mono text-slate-900">
                        {{ c.change >= 0 ? '+' : '' }}{{ c.change | number: '1.2-2' }}
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <div class="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <app-source-badge kind="synthetic" />
              <span>Scale: burnout_index 0–100; Peak global year = {{ e.burnout_yearly.peak_year }}</span>
            </div>
          </div>
        </section>
      }
    </div>
  `,
})
export class Evidence implements OnDestroy {
  readonly data = inject(CareflowData);
  private readonly platformId = inject(PLATFORM_ID);

  readonly ev = computed(() => this.data.evidence());
  readonly ukEuMetric = signal<UkEuMetric>('wait');

  readonly edChartRef = viewChild<ElementRef<HTMLCanvasElement>>('edChart');
  readonly ukEuChartRef = viewChild<ElementRef<HTMLCanvasElement>>('ukEuChart');
  readonly burnoutScatterRef = viewChild<ElementRef<HTMLCanvasElement>>('burnoutScatterChart');

  private edChart: Chart | null = null;
  private ukEuChart: Chart | null = null;
  private scatterChart: Chart | null = null;

  constructor() {
    void this.data.ensureEvidence();

    effect(() => {
      const e = this.ev();
      const canvas = this.edChartRef()?.nativeElement;
      if (!isPlatformBrowser(this.platformId) || !e || !canvas) return;

      this.edChart?.destroy();
      this.edChart = new Chart(canvas, {
        type: 'line',
        data: {
          labels: e.ed_quarters.quarters.map((q) => q.year_quarter),
          datasets: [
            {
              label: 'All 32 Countries Mean (%)',
              data: e.ed_quarters.quarters.map((q) => q.global_ed_4hr_pct),
              borderColor: '#0F766E',
              backgroundColor: 'rgba(15, 118, 110, 0.08)',
              borderWidth: 2.5,
              tension: 0.2,
            },
            {
              label: 'United Kingdom Mean (%)',
              data: e.ed_quarters.quarters.map((q) => q.uk_ed_4hr_pct),
              borderColor: '#D97706',
              borderWidth: 2,
              borderDash: [5, 3],
              tension: 0.2,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {legend: {position: 'top', align: 'end'}},
          scales: {
            x: {grid: {display: false}, ticks: {maxRotation: 45, font: {family: 'JetBrains Mono', size: 10}}},
            y: {grid: {color: '#F1F5F9'}, ticks: {callback: (v) => `${v}%`, font: {family: 'JetBrains Mono', size: 11}}},
          },
        },
      });
    });

    effect(() => {
      const e = this.ev();
      const m = this.ukEuMetric();
      const canvas = this.ukEuChartRef()?.nativeElement;
      if (!isPlatformBrowser(this.platformId) || !e || !canvas) return;

      const ukData = e.uk_vs_eu_yearly.map((r) =>
        m === 'wait' ? r.uk_wait_weeks : m === 'spend' ? r.uk_spend_usd : r.uk_vacancy_pct,
      );
      const euData = e.uk_vs_eu_yearly.map((r) =>
        m === 'wait' ? r.eu_wait_weeks : m === 'spend' ? r.eu_spend_usd : r.eu_vacancy_pct,
      );

      this.ukEuChart?.destroy();
      this.ukEuChart = new Chart(canvas, {
        type: 'line',
        data: {
          labels: e.uk_vs_eu_yearly.map((r) => String(r.year)),
          datasets: [
            {
              label: 'United Kingdom',
              data: ukData,
              borderColor: '#0F766E',
              borderWidth: 2.5,
              tension: 0.2,
            },
            {
              label: 'EU Member States',
              data: euData,
              borderColor: '#64748B',
              borderDash: [4, 4],
              borderWidth: 2,
              tension: 0.2,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {legend: {position: 'top', align: 'end'}},
          scales: {
            x: {grid: {display: false}, ticks: {font: {family: 'JetBrains Mono', size: 11}}},
            y: {grid: {color: '#F1F5F9'}, ticks: {font: {family: 'JetBrains Mono', size: 11}}},
          },
        },
      });
    });

    effect(() => {
      const e = this.ev();
      const canvas = this.burnoutScatterRef()?.nativeElement;
      if (!isPlatformBrowser(this.platformId) || !e || !canvas) return;

      const ukPts = e.burnout_vacancy_relationship.scatter_latest
        .filter((p) => p.country_code === 'GBR')
        .map((p) => ({x: p.burnout_index, y: p.vacancy_rate_pct}));
      const otherPts = e.burnout_vacancy_relationship.scatter_latest
        .filter((p) => p.country_code !== 'GBR')
        .map((p) => ({x: p.burnout_index, y: p.vacancy_rate_pct}));

      this.scatterChart?.destroy();
      this.scatterChart = new Chart(canvas, {
        type: 'scatter',
        data: {
          datasets: [
            {
              label: 'Other Regions (200)',
              data: otherPts,
              backgroundColor: 'rgba(100, 116, 139, 0.55)',
              pointRadius: 3.5,
            },
            {
              label: 'UK Regions (12)',
              data: ukPts,
              backgroundColor: '#0F766E',
              pointRadius: 5,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {legend: {position: 'top', align: 'end'}},
          scales: {
            x: {
              title: {display: true, text: 'Burnout Index (0–100)'},
              grid: {color: '#F1F5F9'},
              ticks: {font: {family: 'JetBrains Mono', size: 11}},
            },
            y: {
              title: {display: true, text: 'Vacancy Rate (%)'},
              grid: {color: '#F1F5F9'},
              ticks: {callback: (v) => `${v}%`, font: {family: 'JetBrains Mono', size: 11}},
            },
          },
        },
      });
    });
  }

  ngOnDestroy(): void {
    this.edChart?.destroy();
    this.ukEuChart?.destroy();
    this.scatterChart?.destroy();
  }
}
