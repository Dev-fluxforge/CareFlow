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
import {CalcPopover} from '../../shared/calc-popover';
import {SourceBadge} from '../../shared/source-badge';
import {StatePanel} from '../../shared/state-panel';

type ForecastMetric = 'icu' | 'ed4hr' | 'wait';

@Component({
  selector: 'app-capacity-forecast',
  imports: [DecimalPipe, SourceBadge, CalcPopover, StatePanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 class="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
            Next-Quarter Capacity Forecast ({{ forecastPeriod() }})
          </h1>
          <p class="mt-1 text-sm text-slate-600 max-w-3xl">
            Explainable damped OLS linear trend predicting next quarter's ICU occupancy, emergency 4-hour performance, and median elective wait (weeks) with 95% prediction intervals. Series has no seasonality by design.
          </p>
        </div>
        <div class="flex items-center gap-3 shrink-0">
          <app-source-badge kind="synthetic" />
          <app-calc-popover
            title="Damped Linear Trend Forecast (Non-Seasonal)"
            formula="y_hat = a + b*(12*0.85 + 11*0.15); 95% PI = y_hat +/- 1.96 * RMSE * sqrt(1 + 1/12 + dx^2/Sxx)"
            [inputs]="'12 trailing quarters (' + historyRange() + ') per region; no seasonal adjustment (series is non-seasonal by design)'"
          />
        </div>
      </div>

      @if (data.loadingForecasts()) {
        <app-state-panel mode="loading" />
      } @else if (data.errorForecasts()) {
        <app-state-panel
          mode="error"
          [message]="data.errorForecasts()!"
          (action)="data.ensureForecasts()"
        />
      } @else if (!activeForecast()) {
        <app-state-panel
          mode="empty"
          title="No forecast selected"
          message="Choose a region to display next-quarter trajectories."
          (action)="data.resetFilters()"
        />
      } @else {
        @let fc = activeForecast()!;
        <!-- Controls + Forecast KPIs -->
        <section class="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div class="flex flex-wrap items-center gap-3">
              <label for="forecast-region" class="text-xs font-semibold text-slate-700">Region:</label>
              <select
                id="forecast-region"
                [value]="activeRegionId()"
                (change)="onSelectRegion($event)"
                class="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900"
              >
                @for (r of regionList(); track r.region_id) {
                  <option [value]="r.region_id" [selected]="r.region_id === activeRegionId()">{{ r.region_id }} — {{ r.region_name }} ({{ r.country_code }})</option>
                }
              </select>
            </div>

            <div class="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5" role="group" aria-label="Forecast metric">
              <button
                type="button"
                (click)="metric.set('icu')"
                [class]="metric() === 'icu' ? 'bg-white text-slate-900 shadow-xs px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer' : 'text-slate-600 hover:text-slate-900 px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer'"
              >
                ICU Occupancy %
              </button>
              <button
                type="button"
                (click)="metric.set('ed4hr')"
                [class]="metric() === 'ed4hr' ? 'bg-white text-slate-900 shadow-xs px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer' : 'text-slate-600 hover:text-slate-900 px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer'"
              >
                ED 4-Hour %
              </button>
              <button
                type="button"
                (click)="metric.set('wait')"
                [class]="metric() === 'wait' ? 'bg-white text-slate-900 shadow-xs px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer' : 'text-slate-600 hover:text-slate-900 px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer'"
              >
                Elective Wait (wks)
              </button>
            </div>
          </div>

          <!-- 3 Forecast summary cards -->
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4 tabular-nums">
            <div class="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
              <div class="text-xs text-slate-600">{{ fc.next_quarter.date_id }} ICU Occupancy Forecast</div>
              <div class="mt-1 text-2xl font-semibold text-slate-900 font-display">
                {{ fc.next_quarter.icu.point | number: '1.1-1' }}%
              </div>
              <div class="mt-1 text-xs text-slate-500 font-mono">
                95% PI: {{ fc.next_quarter.icu.lower | number: '1.1-1' }}% – {{ fc.next_quarter.icu.upper | number: '1.1-1' }}%
              </div>
            </div>
            <div class="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
              <div class="text-xs text-slate-600">{{ fc.next_quarter.date_id }} Emergency 4-Hour Forecast</div>
              <div class="mt-1 text-2xl font-semibold text-slate-900 font-display">
                {{ fc.next_quarter.ed4hr.point | number: '1.1-1' }}%
              </div>
              <div class="mt-1 text-xs text-slate-500 font-mono">
                95% PI: {{ fc.next_quarter.ed4hr.lower | number: '1.1-1' }}% – {{ fc.next_quarter.ed4hr.upper | number: '1.1-1' }}%
              </div>
            </div>
            <div class="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
              <div class="text-xs text-slate-600">{{ fc.next_quarter.date_id }} Elective Median Wait Forecast</div>
              <div class="mt-1 text-2xl font-semibold text-slate-900 font-display">
                {{ fc.next_quarter.wait.point | number: '1.1-1' }} wks
              </div>
              <div class="mt-1 text-xs text-slate-500 font-mono">
                95% PI: {{ fc.next_quarter.wait.lower | number: '1.1-1' }} – {{ fc.next_quarter.wait.upper | number: '1.1-1' }} wks
              </div>
            </div>
          </div>

          <!-- Chart with 95% PI band -->
          <div class="relative h-72 w-full">
            <canvas #forecastChart aria-label="Time series forecast chart with 95% prediction interval"></canvas>
          </div>
          <div class="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <app-source-badge kind="synthetic" />
            <span>{{ fc.seasonality_note }}</span>
          </div>
        </section>

        <!-- Pressure Watchlist table -->
        <section class="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div class="p-5 border-b border-slate-200">
            <h2 class="text-base font-semibold text-slate-900">
              Next-Quarter Pressure Watchlist ({{ filteredRegions().length }} regions)
            </h2>
            <p class="text-xs text-slate-500">
              Regions sorted by projected {{ forecastPeriod() }} ICU occupancy. Click any row to inspect its trajectory.
            </p>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse text-xs">
              <thead>
                <tr class="border-b border-slate-200 bg-slate-50 text-slate-600 font-medium">
                  <th class="py-2.5 px-4">Region</th>
                  <th class="py-2.5 px-3 text-right">Next-Q ICU Fcst</th>
                  <th class="py-2.5 px-3 text-right">Next-Q ED 4h Fcst</th>
                  <th class="py-2.5 px-3 text-right">Q4 Elective Wait (wks)</th>
                  <th class="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 tabular-nums">
                @for (r of sortedPressureRegions().slice(0, 25); track r.region_id) {
                  <tr
                    (click)="data.selectedRegionId.set(r.region_id)"
                    [class]="activeRegionId() === r.region_id ? 'bg-teal-50/50 cursor-pointer' : 'hover:bg-slate-50 cursor-pointer'"
                  >
                    <td class="py-2.5 px-4">
                      <span class="font-mono font-semibold text-slate-900">{{ r.region_id }}</span>
                      <span class="text-slate-400"> &middot; </span>
                      <span class="text-slate-800">{{ r.region_name }} ({{ r.country_code }})</span>
                    </td>
                    <td class="py-2.5 px-3 text-right font-mono font-semibold text-slate-900">
                      {{ r.forecast_icu_next_q | number: '1.1-1' }}%
                    </td>
                    <td class="py-2.5 px-3 text-right font-mono text-slate-900">
                      {{ r.forecast_ed4hr_next_q | number: '1.1-1' }}%
                    </td>
                    <td class="py-2.5 px-3 text-right font-mono text-slate-800">
                      {{ r.elective_wait_q4_weeks | number: '1.1-1' }}w
                    </td>
                    <td class="py-2.5 px-4">
                      <span
                        [class]="r.pressure_level === 'Critical' ? 'font-semibold text-red-700' : (r.pressure_level === 'Elevated' ? 'font-semibold text-amber-700' : 'font-medium text-emerald-700')"
                      >
                        {{ r.pressure_level }}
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
export class CapacityForecast implements OnDestroy {
  readonly data = inject(CareflowData);
  private readonly platformId = inject(PLATFORM_ID);

  readonly metric = signal<ForecastMetric>('icu');
  readonly forecastChartRef = viewChild<ElementRef<HTMLCanvasElement>>('forecastChart');
  private chart: Chart | null = null;

  readonly filteredRegions = computed(() => this.data.filteredRegions());
  readonly regionList = computed(() => {
    const f = this.filteredRegions();
    return f.length > 0 ? f : (this.data.overview()?.regions ?? []);
  });

  readonly activeRegionId = computed(
    () => this.data.selectedRegionId() || this.data.overview()?.headline.seeded_what_if.region_id || '',
  );

  readonly sortedPressureRegions = computed(() => {
    return [...this.filteredRegions()].sort((a, b) => b.forecast_icu_next_q - a.forecast_icu_next_q);
  });

  readonly forecastPeriod = computed(
    () => this.activeForecast()?.next_quarter.date_id ?? this.data.overview()?.headline.forecast_period ?? 'Next Quarter',
  );
  readonly historyRange = computed(() => {
    const fc = this.activeForecast();
    if (fc && fc.history.length > 0) {
      return `${fc.history[0].date_id} to ${fc.history[fc.history.length - 1].date_id}`;
    }
    const h = this.data.overview()?.headline;
    return h ? `${h.history_start_period} to ${h.history_end_period}` : 'trailing 12 quarters';
  });

  readonly activeForecast = computed(() => {
    const all = this.data.forecasts();
    if (!all) return null;
    const id = this.activeRegionId();
    return (id ? all[id] : undefined) ?? Object.values(all)[0] ?? null;
  });

  constructor() {
    void this.data.ensureForecasts();

    effect(() => {
      const fc = this.activeForecast();
      const m = this.metric();
      const canvas = this.forecastChartRef()?.nativeElement;
      if (!isPlatformBrowser(this.platformId) || !fc || !canvas) return;

      const labels = [...fc.history.map((h) => h.date_id), fc.next_quarter.date_id];
      const histVals = fc.history.map((h) => h[m]);
      const band = fc.next_quarter[m];
      const lastHist = histVals[histVals.length - 1];

      const pointSeries = [...histVals, band.point];
      const upperSeries = [...histVals.map(() => null), lastHist, band.upper].slice(1);
      const lowerSeries = [...histVals.map(() => null), lastHist, band.lower].slice(1);

      this.chart?.destroy();
      this.chart = new Chart(canvas, {
        type: 'line',
        data: {
          labels,
          datasets: [
            {
              label: '95% Upper Bound',
              data: upperSeries,
              borderColor: 'rgba(15, 118, 110, 0.25)',
              borderDash: [4, 4],
              pointRadius: 0,
              fill: '+1',
              backgroundColor: 'rgba(15, 118, 110, 0.12)',
              tension: 0.2,
            },
            {
              label: '95% Lower Bound',
              data: lowerSeries,
              borderColor: 'rgba(15, 118, 110, 0.25)',
              borderDash: [4, 4],
              pointRadius: 0,
              fill: false,
              tension: 0.2,
            },
            {
              label: m === 'icu' ? 'ICU Occupancy (%)' : m === 'ed4hr' ? 'ED 4-Hour (%)' : 'Median Elective Wait (weeks)',
              data: pointSeries,
              borderColor: '#0F766E',
              borderWidth: 2.5,
              pointBackgroundColor: labels.map((_, i) => (i === labels.length - 1 ? '#D97706' : '#0F766E')),
              pointRadius: labels.map((_, i) => (i === labels.length - 1 ? 6 : 3)),
              tension: 0.2,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {position: 'top', align: 'end'},
          },
          scales: {
            x: {grid: {display: false}, ticks: {font: {family: 'JetBrains Mono', size: 11}}},
            y: {grid: {color: '#F1F5F9'}, ticks: {font: {family: 'JetBrains Mono', size: 11}}},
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
