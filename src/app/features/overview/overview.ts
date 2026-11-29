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
import {Router} from '@angular/router';
import {Chart} from 'chart.js/auto';
import {CareflowData} from '../../core/data';
import {AppIcon} from '../../shared/icon';
import {KpiCard} from '../../shared/kpi-card';
import {SourceBadge} from '../../shared/source-badge';
import {StatePanel} from '../../shared/state-panel';

@Component({
  selector: 'app-overview',
  imports: [DecimalPipe, AppIcon, KpiCard, SourceBadge, StatePanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 class="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
            Regional Operations Overview
          </h1>
          <p class="mt-1 text-sm text-slate-600 max-w-3xl">
            Where beds, staff, and medicines are wasted across {{ headline()?.total_regions ?? '...' }} regions, where pressure arrives next, and which human-approved interventions deliver the largest patient, financial, and carbon payoff.
          </p>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <app-source-badge kind="synthetic" />
        </div>
      </div>

      @if (data.loadingOverview()) {
        <app-state-panel mode="loading" />
      } @else if (data.errorOverview()) {
        <app-state-panel
          mode="error"
          [message]="data.errorOverview()!"
          (action)="data.loadOverview()"
        />
      } @else if (headline(); as h) {
        <!-- Headline KPI strip -->
        <section aria-label="Headline system benchmarks" class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <app-kpi-card
            [label]="'UK Elective Waits vs ' + h.wait_baseline_year"
            [value]="(h.uk_elective_wait_change_pct >= 0 ? '+' : '') + (h.uk_elective_wait_change_pct | number: '1.1-1') + '%'"
            [context]="(h.uk_elective_waits_2019_weeks | number: '1.2-2') + 'w -> ' + (h.uk_elective_waits_2024_weeks | number: '1.2-2') + 'w median wait (Rank #' + h.uk_recovery_rank + ' of ' + h.total_countries + ' countries).'"
            [period]="h.wait_baseline_year + ' vs ' + h.latest_year"
            source="synthetic"
            formula="(MeanWaitWeeks_Latest - MeanWaitWeeks_Base) / MeanWaitWeeks_Base * 100"
            [inputs]="'Simple mean of quarterly elective_wait_weeks across ' + h.uk_region_count + ' UK systems'"
          />
          <app-kpi-card
            label="UK Stay vs Best Practice"
            [value]="(h.uk_avg_alos_days | number: '1.2-2') + 'd vs ' + (h.uk_best_alos_days | number: '1.2-2') + 'd'"
            [context]="'Illustrative estimate: matching ' + h.uk_best_region_id + ' treats ~' + (h.uk_patients_gained_pct_if_best | number: '1.1-1') + '% more patients and avoids ~' + (h.uk_co2e_avoided_kt_if_best | number: '1.1-1') + ' kt CO2e/yr.'"
            [period]="h.latest_year + ' UK Simple Mean'"
            source="derived"
            formula="EstDischarges = (beds_per_1000 * pop_k * 0.85 * 365) / ALOS; Patients = (BedDaysSaved / BestALOS) * 0.50"
            [inputs]="'UK ' + h.latest_year + ' beds_per_1000, population_thousands, avg_length_of_stay_days, 85% occupancy & 50% turnover assumptions'"
          />
          <app-kpi-card
            label="30-Day Emergency Readmissions"
            [value]="(h.uk_readmission_30d_pct | number: '1.2-2') + '%'"
            context="Simple regional mean share of UK hospital discharges returning as emergencies within 30 days."
            [period]="h.latest_year + ' UK Simple Mean'"
            source="synthetic"
            formula="mean(readmission_30d_pct) across UK region-quarters"
            [inputs]="h.latest_year + ' quarterly readmission_30d_pct across ' + h.uk_region_count + ' UK systems'"
          />
          <app-kpi-card
            label="Clinical Post Vacancy Rate"
            [value]="(h.uk_vacancy_rate_pct | number: '1.1-1') + '%'"
            [context]="h.uk_clinical_vacancy_text"
            [period]="h.latest_year + ' Annual Workforce'"
            source="synthetic"
            formula="mean(vacancy_rate_pct) across UK systems"
            [inputs]="h.latest_year + ' workforce.csv vacancy_rate_pct and burnout_index (0–100)'"
          />
        </section>

        <!-- Act on first + Country recovery comparison -->
        <section class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <!-- Act on First priority list -->
          <div class="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 flex flex-col">
            <div class="flex items-start justify-between gap-2 mb-3">
              <div>
                <h2 class="text-base font-semibold text-slate-900">Act on First</h2>
                <p class="text-xs text-slate-500">
                  Highest composite bed-day waste, next-quarter ICU strain, and staff vacancy risk.
                </p>
              </div>
              <app-source-badge kind="synthetic" />
            </div>

            <div class="divide-y divide-slate-100 flex-1">
              @for (item of actOnFirstFiltered(); track item.region_id) {
                <div class="py-3 flex items-center justify-between gap-3">
                  <div class="min-w-0">
                    <div class="flex items-center gap-2 text-xs">
                      <span class="font-mono font-semibold text-slate-900">{{ item.region_id }}</span>
                      <span class="text-slate-400" aria-hidden="true">&middot;</span>
                      <span class="font-medium text-slate-800 truncate">{{ item.region_name }}</span>
                    </div>
                    <div class="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                      {{ (item.bed_days_wasted / 1000) | number: '1.0-0' }}k wasted bed-days
                      <span aria-hidden="true"> &middot; </span>
                      ICU {{ item.forecast_icu_next_q | number: '1.1-1' }}% ({{ item.pressure_level }})
                    </div>
                  </div>
                  <button
                    type="button"
                    (click)="openInWhatIf(item.region_id)"
                    class="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-teal-900 hover:bg-teal-50 hover:border-teal-300 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Simulate</span>
                    <app-icon name="arrow_forward" iconClass="w-3.5 h-3.5" />
                  </button>
                </div>
              }
            </div>
          </div>

          <!-- Country recovery chart -->
          <div class="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 flex flex-col">
            <div class="flex items-start justify-between gap-2 mb-3">
              <div>
                <h2 class="text-base font-semibold text-slate-900">
                  Elective Wait Growth by Country ({{ h.wait_baseline_year }} to {{ h.latest_year }})
                </h2>
                <p class="text-xs text-slate-500">
                  Top 14 steepest percentage increases in median elective wait weeks across {{ h.total_countries }} countries.
                </p>
              </div>
              <app-source-badge kind="synthetic" />
            </div>
            <div class="relative h-72 w-full flex-1">
              <canvas #recoveryChart aria-label="Bar chart of elective wait weeks growth from 2019 to 2024 across countries"></canvas>
            </div>
            <div class="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <app-source-badge kind="synthetic" />
              <span>Simple mean of quarterly elective_wait_weeks per country</span>
            </div>
          </div>
        </section>

        <!-- 212-Region League Table / Grid -->
        <section class="rounded-lg border border-slate-200 bg-white">
          <div class="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 class="text-base font-semibold text-slate-900">
                Regional League Table ({{ filteredRegions().length }} of {{ h.total_regions }} regions)
              </h2>
              <p class="text-xs text-slate-500 mt-0.5">
                Select any region to inspect forecasts, peer benchmarks, or simulate interventions.
              </p>
            </div>

            <div class="flex items-center gap-2 shrink-0">
              <div class="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5" role="group" aria-label="View layout">
                <button
                  type="button"
                  (click)="viewMode.set('table')"
                  [class]="viewMode() === 'table' ? 'bg-white text-slate-900 shadow-xs px-2.5 py-1 text-xs font-medium rounded cursor-pointer' : 'text-slate-600 hover:text-slate-900 px-2.5 py-1 text-xs font-medium rounded cursor-pointer'"
                >
                  Table
                </button>
                <button
                  type="button"
                  (click)="viewMode.set('grid')"
                  [class]="viewMode() === 'grid' ? 'bg-white text-slate-900 shadow-xs px-2.5 py-1 text-xs font-medium rounded cursor-pointer' : 'text-slate-600 hover:text-slate-900 px-2.5 py-1 text-xs font-medium rounded cursor-pointer'"
                >
                  Region Grid
                </button>
              </div>
            </div>
          </div>

          @if (filteredRegions().length === 0) {
            <div class="p-6">
              <app-state-panel
                mode="empty"
                title="No regions match your current filter"
                message="Clear the region search or switch country group back to All Countries."
                actionLabel="Reset filters"
                (action)="data.resetFilters()"
              />
            </div>
          } @else if (viewMode() === 'grid') {
            <div class="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              @for (reg of pagedRegions(); track reg.region_id) {
                <button
                  type="button"
                  (click)="selectRegion(reg.region_id)"
                  [class]="data.selectedRegionId() === reg.region_id ? 'text-left rounded-lg border-2 border-teal-700 bg-teal-50/40 p-3.5 transition-colors cursor-pointer' : 'text-left rounded-lg border border-slate-200 bg-white hover:border-slate-300 p-3.5 transition-colors cursor-pointer'"
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-mono text-xs font-semibold text-slate-900">{{ reg.region_id }}</span>
                    <span [class]="pressureTextClass(reg.pressure_level)">{{ reg.pressure_level }}</span>
                  </div>
                  <div class="mt-1 text-sm font-medium text-slate-900 truncate">{{ reg.region_name }}</div>
                  <div class="text-[11px] text-slate-500">{{ reg.country_name }} &middot; {{ reg.area_type }}</div>
                  <div class="mt-2.5 pt-2 border-t border-slate-100 grid grid-cols-3 gap-1 text-[11px] tabular-nums">
                    <div>
                      <div class="text-slate-400">ALOS</div>
                      <div class="font-semibold text-slate-800">{{ reg.alos_days | number: '1.1-1' }}d</div>
                    </div>
                    <div>
                      <div class="text-slate-400">Wait</div>
                      <div class="font-semibold text-slate-800">{{ reg.elective_wait_weeks_latest | number: '1.1-1' }}w</div>
                    </div>
                    <div>
                      <div class="text-slate-400">Vacancy</div>
                      <div class="font-semibold text-slate-800">{{ reg.vacancy_rate_pct | number: '1.1-1' }}%</div>
                    </div>
                  </div>
                </button>
              }
            </div>
          } @else {
            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse text-xs">
                <thead>
                  <tr class="border-b border-slate-200 bg-slate-50/80 text-slate-600 font-medium">
                    <th class="py-2.5 px-4">Region</th>
                    <th class="py-2.5 px-3">Country</th>
                    <th class="py-2.5 px-3 text-right">ALOS (d)</th>
                    <th class="py-2.5 px-3 text-right">30d Readm</th>
                    <th class="py-2.5 px-3 text-right">Wait (w)</th>
                    <th class="py-2.5 px-3 text-right">Est. Wasted Bed-Days</th>
                    <th class="py-2.5 px-3 text-right">Next-Q ICU Fcst</th>
                    <th class="py-2.5 px-3 text-right">Vacancy</th>
                    <th class="py-2.5 px-3">Pressure</th>
                    <th class="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 tabular-nums">
                  @for (reg of pagedRegions(); track reg.region_id) {
                    <tr
                      [class]="data.selectedRegionId() === reg.region_id ? 'bg-teal-50/50' : 'hover:bg-slate-50/70'"
                    >
                      <td class="py-2.5 px-4">
                        <div class="font-medium text-slate-900">{{ reg.region_name }}</div>
                        <div class="font-mono text-[11px] text-slate-500">{{ reg.region_id }} &middot; Peer {{ reg.peer_best_id }}</div>
                      </td>
                      <td class="py-2.5 px-3 text-slate-700">{{ reg.country_name }}</td>
                      <td class="py-2.5 px-3 text-right font-mono text-slate-900">{{ reg.alos_days | number: '1.2-2' }}</td>
                      <td class="py-2.5 px-3 text-right font-mono text-slate-900">{{ reg.readmission_30d_pct | number: '1.1-1' }}%</td>
                      <td class="py-2.5 px-3 text-right font-mono text-slate-900">{{ reg.elective_wait_weeks_latest | number: '1.1-1' }}</td>
                      <td class="py-2.5 px-3 text-right font-mono font-medium text-slate-900">
                        {{ reg.bed_days_wasted | number }}
                      </td>
                      <td class="py-2.5 px-3 text-right font-mono text-slate-900">
                        {{ reg.forecast_icu_next_q | number: '1.1-1' }}%
                      </td>
                      <td class="py-2.5 px-3 text-right font-mono text-slate-900">
                        {{ reg.vacancy_rate_pct | number: '1.1-1' }}%
                      </td>
                      <td class="py-2.5 px-3">
                        <span [class]="pressureTextClass(reg.pressure_level)">{{ reg.pressure_level }}</span>
                      </td>
                      <td class="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          (click)="openInWhatIf(reg.region_id)"
                          class="text-xs font-medium text-teal-800 hover:text-teal-950 underline underline-offset-2 whitespace-nowrap cursor-pointer"
                        >
                          Simulate
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }

          @if (filteredRegions().length > pageSize) {
            <div class="px-5 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
              <span>Showing {{ pagedRegions().length }} of {{ filteredRegions().length }} matching regions</span>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  [disabled]="page() === 0"
                  (click)="page.set(page() - 1)"
                  class="rounded border border-slate-300 px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <span class="font-mono">Page {{ page() + 1 }} / {{ totalPages() }}</span>
                <button
                  type="button"
                  [disabled]="page() + 1 >= totalPages()"
                  (click)="page.set(page() + 1)"
                  class="rounded border border-slate-300 px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          }
        </section>
      }
    </div>
  `,
})
export class Overview implements OnDestroy {
  readonly data = inject(CareflowData);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);

  readonly viewMode = signal<'table' | 'grid'>('table');
  readonly page = signal(0);
  readonly pageSize = 24;

  readonly headline = computed(() => this.data.overview()?.headline ?? null);
  readonly filteredRegions = computed(() => {
    const regs = [...this.data.filteredRegions()];
    regs.sort((a, b) => b.bed_days_wasted - a.bed_days_wasted);
    return regs;
  });

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filteredRegions().length / this.pageSize)));
  readonly pagedRegions = computed(() => {
    const p = Math.min(this.page(), this.totalPages() - 1);
    return this.filteredRegions().slice(p * this.pageSize, (p + 1) * this.pageSize);
  });

  readonly actOnFirstFiltered = computed(() => {
    const ov = this.data.overview();
    if (!ov) return [];
    const grp = this.data.countryGroup();
    if (grp === 'ALL') return ov.act_on_first;
    return this.filteredRegions().slice(0, 6);
  });

  readonly recoveryChartRef = viewChild<ElementRef<HTMLCanvasElement>>('recoveryChart');
  private chart: Chart | null = null;

  constructor() {
    effect(() => {
      const ov = this.data.overview();
      const canvasEl = this.recoveryChartRef()?.nativeElement;
      if (!isPlatformBrowser(this.platformId) || !ov || !canvasEl) return;

      const topCountries = ov.country_rankings.slice(0, 14);
      this.chart?.destroy();
      this.chart = new Chart(canvasEl, {
        type: 'bar',
        data: {
          labels: topCountries.map((c) => c.country_name),
          datasets: [
            {
              label: `Median Wait Change ${ov.headline.wait_baseline_year} -> ${ov.headline.latest_year} (%)`,
              data: topCountries.map((c) => c.wait_change_pct),
              backgroundColor: topCountries.map((c) =>
                c.country_code === 'GBR' ? '#0F766E' : '#94A3B8',
              ),
              borderRadius: 4,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          indexAxis: 'y',
          plugins: {
            legend: {display: false},
            tooltip: {
              callbacks: {
                label: (ctx) => `+${ctx.parsed.x}% median wait weeks vs ${ov.headline.wait_baseline_year}`,
              },
            },
          },
          scales: {
            x: {
              grid: {color: '#F1F5F9'},
              ticks: {callback: (v) => `+${v}%`, font: {family: 'JetBrains Mono', size: 11}},
            },
            y: {
              grid: {display: false},
              ticks: {font: {family: 'Public Sans', size: 11}},
            },
          },
        },
      });
    });

    effect(() => {
      this.data.countryGroup();
      this.data.searchQuery();
      this.page.set(0);
    });
  }

  ngOnDestroy(): void {
    this.chart?.destroy();
  }

  pressureTextClass(level: 'Critical' | 'Elevated' | 'Stable'): string {
    if (level === 'Critical') return 'text-xs font-semibold text-red-700';
    if (level === 'Elevated') return 'text-xs font-semibold text-amber-700';
    return 'text-xs font-medium text-emerald-700';
  }

  selectRegion(regionId: string): void {
    this.data.selectedRegionId.set(regionId);
  }

  openInWhatIf(regionId: string): void {
    this.data.selectedRegionId.set(regionId);
    void this.router.navigate(['/what-if']);
  }
}
