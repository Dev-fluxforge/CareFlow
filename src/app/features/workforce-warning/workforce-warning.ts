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
  viewChild,
} from '@angular/core';
import {Chart} from 'chart.js/auto';
import {CareflowData} from '../../core/data';
import {AssociationCaveat} from '../../shared/association-caveat';
import {CalcPopover} from '../../shared/calc-popover';
import {KpiCard} from '../../shared/kpi-card';
import {SourceBadge} from '../../shared/source-badge';
import {StatePanel} from '../../shared/state-panel';

@Component({
  selector: 'app-workforce-warning',
  imports: [DecimalPipe, KpiCard, SourceBadge, CalcPopover, AssociationCaveat, StatePanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 class="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
            Staff Burnout &amp; Vacancy Early Warning
          </h1>
          <p class="mt-1 text-sm text-slate-600 max-w-3xl">
            Flags regions where rising clinical burnout and overtime precede higher next-year vacancy rates against the {{ ukVacancyBaseline() | number: '1.1-1' }}% UK baseline.
          </p>
        </div>
        <div class="flex items-center gap-3 shrink-0">
          <app-source-badge kind="synthetic" />
          <app-calc-popover
            title="Next-Year Vacancy Warning"
            formula="Vacancy_next = Vacancy_curr + (BurnoutDelta_1yr * slope + (Burnout_curr - 5.8) * 0.28)"
            inputs="Annual workforce.csv burnout_index_10 (t-1 -> t), vacancy_rate_pct, overtime"
          />
        </div>
      </div>

      <app-association-caveat
        [detail]="caveatText()"
      />

      @if (data.loadingWorkforce()) {
        <app-state-panel mode="loading" />
      } @else if (data.errorWorkforce()) {
        <app-state-panel
          mode="error"
          [message]="data.errorWorkforce()!"
          (action)="data.ensureWorkforce()"
        />
      } @else if (filteredWorkforce().length === 0) {
        <app-state-panel
          mode="empty"
          title="No workforce records match your filter"
          message="Adjust the country group or region search in the sticky filter bar."
          (action)="data.resetFilters()"
        />
      } @else {
        <!-- Summary KPIs -->
        <section class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <app-kpi-card
            label="UK Clinical Vacancy Baseline"
            [value]="(ukVacancyBaseline() | number: '1.1-1') + '%'"
            [context]="ukVacancyText()"
            [period]="latestYearLabel() + ' Workforce'"
            source="synthetic"
            formula="sum(vacancy_rate_pct * clinical_posts_fte) / sum(clinical_posts_fte)"
            [inputs]="'workforce.csv ' + latestYearLabel() + ' UK rows'"
          />
          <app-kpi-card
            label="Lagged Burnout-Vacancy Correlation"
            [value]="'r = ' + (pearsonR() | number: '1.2-2')"
            context="Prior-year burnout index strongly co-moves with next-year clinical vacancies."
            [period]="yearsRange() + ' Panel'"
            source="synthetic"
            formula="Pearson_r(burnout_index[t-1], vacancy_rate_pct[t])"
            [inputs]="(pairCount() | number) + ' lagged region-year transitions across ' + regionCount() + ' regions'"
          />
          <app-kpi-card
            label="High-Risk Regions (Filtered)"
            [value]="highRiskCount() + ' of ' + filteredWorkforce().length"
            context="Regions with Burnout >= 6.8/10, Vacancy >= 14.2%, or projected jump >= 0.5pp."
            period="Next-Year Early Warning"
            source="synthetic"
            formula="High Risk if burnout >= 6.8 or vacancy >= 14.2 or pred_delta >= 0.5"
            [inputs]="latestYearLabel() + ' burnout_index_10 and vacancy_rate_pct'"
          />
        </section>

        <!-- Selected region trend chart -->
        @if (selectedRegionWf(); as wf) {
          <section class="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 class="text-base font-semibold text-slate-900">
                  {{ wf.region_id }} — {{ wf.region_name }}: Burnout vs Vacancy Trajectory ({{ yearsRange() }})
                </h2>
                <p class="text-xs text-slate-500">
                  Current burnout {{ wf.burnout_index | number: '1.1-1' }}/10 &middot; Current vacancy {{ wf.vacancy_rate_pct | number: '1.1-1' }}% &middot; Projected next-year vacancy {{ wf.predicted_next_year_vacancy_pct | number: '1.1-1' }}%
                </p>
              </div>
              <select
                aria-label="Select region for burnout trajectory"
                [value]="wf.region_id"
                (change)="onSelectRegion($event)"
                class="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900"
              >
                @for (r of filteredWorkforce(); track r.region_id) {
                  <option [value]="r.region_id" [selected]="r.region_id === wf.region_id">{{ r.region_id }} — {{ r.region_name }}</option>
                }
              </select>
            </div>
            <div class="relative h-64 w-full">
              <canvas #wfChart aria-label="Dual line chart comparing burnout index and vacancy rate from 2018 to 2024"></canvas>
            </div>
          </section>
        }

        <!-- Risk watchlist table -->
        <section class="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div class="p-5 border-b border-slate-200">
            <h2 class="text-base font-semibold text-slate-900">
              Workforce Early-Warning Register ({{ filteredWorkforce().length }} regions)
            </h2>
            <p class="text-xs text-slate-500">
              Click any region row to inspect its 7-year burnout-to-vacancy trajectory.
            </p>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse text-xs">
              <thead>
                <tr class="border-b border-slate-200 bg-slate-50 text-slate-600 font-medium">
                  <th class="py-2.5 px-4">Region</th>
                  <th class="py-2.5 px-3 text-right">Posts (FTE)</th>
                  <th class="py-2.5 px-3 text-right">Burnout (/10)</th>
                  <th class="py-2.5 px-3 text-right">Overtime (h/wk)</th>
                  <th class="py-2.5 px-3 text-right">Current Vacancy</th>
                  <th class="py-2.5 px-3 text-right">Next-Yr Projection</th>
                  <th class="py-2.5 px-4">Warning Tier</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 tabular-nums">
                @for (row of filteredWorkforce().slice(0, 35); track row.region_id) {
                  <tr
                    (click)="data.selectedRegionId.set(row.region_id)"
                    [class]="data.selectedRegionId() === row.region_id ? 'bg-teal-50/50 cursor-pointer' : 'hover:bg-slate-50 cursor-pointer'"
                  >
                    <td class="py-2.5 px-4">
                      <div class="font-medium text-slate-900">{{ row.region_name }}</div>
                      <div class="font-mono text-[11px] text-slate-500">{{ row.region_id }} &middot; {{ row.country_name }}</div>
                    </td>
                    <td class="py-2.5 px-3 text-right font-mono text-slate-800">{{ row.clinical_posts_fte | number }}</td>
                    <td class="py-2.5 px-3 text-right font-mono font-semibold text-slate-900">{{ row.burnout_index | number: '1.2-2' }}</td>
                    <td class="py-2.5 px-3 text-right font-mono text-slate-800">{{ row.weekly_overtime_hours | number: '1.1-1' }}</td>
                    <td class="py-2.5 px-3 text-right font-mono text-slate-900">{{ row.vacancy_rate_pct | number: '1.1-1' }}%</td>
                    <td class="py-2.5 px-3 text-right font-mono font-semibold text-slate-900">
                      {{ row.predicted_next_year_vacancy_pct | number: '1.1-1' }}%
                      <span class="text-[11px] text-slate-500">({{ row.predicted_vacancy_change_pct >= 0 ? '+' : '' }}{{ row.predicted_vacancy_change_pct | number: '1.1-1' }})</span>
                    </td>
                    <td class="py-2.5 px-4">
                      <span
                        [class]="row.risk_tier === 'High Risk' ? 'font-semibold text-red-700' : (row.risk_tier === 'Watch' ? 'font-semibold text-amber-700' : 'font-medium text-emerald-700')"
                      >
                        {{ row.risk_tier }}
                      </span>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }
    </div>
  `,
})
export class WorkforceWarning implements OnDestroy {
  readonly data = inject(CareflowData);
  private readonly platformId = inject(PLATFORM_ID);

  readonly wfChartRef = viewChild<ElementRef<HTMLCanvasElement>>('wfChart');
  private chart: Chart | null = null;

  readonly pearsonR = computed(() => this.data.workforce()?.correlation.pearson_r_lagged_burnout_to_vacancy ?? 0);
  readonly pairCount = computed(() => this.data.workforce()?.correlation.pair_count ?? 0);
  readonly regionCount = computed(() => this.data.workforce()?.correlation.region_count ?? this.data.overview()?.headline.total_regions ?? 0);
  readonly yearsRange = computed(() => this.data.workforce()?.correlation.years_range ?? this.data.overview()?.headline.workforce_years_range ?? '');
  readonly latestYearLabel = computed(() => String(this.data.overview()?.headline.latest_year ?? 'Latest'));
  readonly ukVacancyBaseline = computed(() => this.data.overview()?.headline.uk_vacancy_rate_pct ?? 0);
  readonly ukVacancyText = computed(() => {
    const h = this.data.overview()?.headline;
    if (!h) return '';
    return `${h.uk_vacancy_rate_pct.toFixed(1)}% of clinical posts across the ${h.uk_region_count} UK regions are currently vacant.`;
  });
  readonly caveatText = computed(
    () =>
      this.data.workforce()?.correlation.caveat ??
      'Rising burnout correlates with higher next-year vacancies, though local labour supply and pay policy also drive outcomes.',
  );

  readonly filteredWorkforce = computed(() => {
    const wf = this.data.workforce();
    if (!wf) return [];
    const allowedIds = new Set(this.data.filteredRegions().map((r) => r.region_id));
    return wf.regions.filter((r) => allowedIds.has(r.region_id));
  });

  readonly highRiskCount = computed(
    () => this.filteredWorkforce().filter((r) => r.risk_tier === 'High Risk').length,
  );

  readonly selectedRegionWf = computed(() => {
    const list = this.filteredWorkforce();
    const id = this.data.selectedRegionId();
    return list.find((r) => r.region_id === id) ?? list[0] ?? null;
  });

  constructor() {
    void this.data.ensureWorkforce();

    effect(() => {
      const wf = this.selectedRegionWf();
      const canvas = this.wfChartRef()?.nativeElement;
      if (!isPlatformBrowser(this.platformId) || !wf || !canvas) return;

      this.chart?.destroy();
      this.chart = new Chart(canvas, {
        type: 'line',
        data: {
          labels: wf.history.map((h) => String(h.year)),
          datasets: [
            {
              label: 'Vacancy Rate (%)',
              data: wf.history.map((h) => h.vacancy),
              borderColor: '#DC2626',
              backgroundColor: 'rgba(220, 38, 38, 0.1)',
              yAxisID: 'y',
              tension: 0.2,
              borderWidth: 2.5,
            },
            {
              label: 'Burnout Index (1–10)',
              data: wf.history.map((h) => h.burnout),
              borderColor: '#0F766E',
              backgroundColor: 'rgba(15, 118, 110, 0.1)',
              yAxisID: 'y1',
              tension: 0.2,
              borderWidth: 2.5,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {legend: {position: 'top', align: 'end'}},
          scales: {
            x: {grid: {display: false}, ticks: {font: {family: 'JetBrains Mono', size: 11}}},
            y: {
              type: 'linear',
              position: 'left',
              title: {display: true, text: 'Vacancy %'},
              grid: {color: '#F1F5F9'},
              ticks: {font: {family: 'JetBrains Mono', size: 11}},
            },
            y1: {
              type: 'linear',
              position: 'right',
              min: 3,
              max: 10,
              title: {display: true, text: 'Burnout /10'},
              grid: {drawOnChartArea: false},
              ticks: {font: {family: 'JetBrains Mono', size: 11}},
            },
          },
        },
      });
    });
  }

  ngOnDestroy(): void {
    this.chart?.destroy();
  }

  onSelectRegion(event: Event): void {
    const el = event.target as HTMLSelectElement;
    this.data.selectedRegionId.set(el.value);
  }
}
