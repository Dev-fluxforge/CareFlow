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
import {Router} from '@angular/router';
import {Chart} from 'chart.js/auto';
import {CareflowData} from '../../core/data';
import {AssociationCaveat} from '../../shared/association-caveat';
import {CalcPopover} from '../../shared/calc-popover';
import {SourceBadge} from '../../shared/source-badge';
import {StatePanel} from '../../shared/state-panel';

@Component({
  selector: 'app-bed-waste',
  imports: [DecimalPipe, SourceBadge, CalcPopover, AssociationCaveat, StatePanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 class="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
            Bed-Day Waste Radar
          </h1>
          <p class="mt-1 text-sm text-slate-600 max-w-3xl">
            Regions ranked by illustrative annual bed-days lost to excess length of stay and preventable 30-day emergency readmissions compared against domestic best practice.
          </p>
        </div>
        <div class="flex items-center gap-3 shrink-0">
          <app-source-badge kind="derived" />
          <app-calc-popover
            title="Estimated Bed-Days Wasted"
            formula="EstDischarges = (beds_per_1000 * pop_k * 0.85 * 365) / ALOS; Wasted = EstDischarges * max(0, ALOS - PeerBest) + ReadmExcess * 5.2d"
            inputs="2024 beds_per_1000, population_thousands, avg_length_of_stay_days, readmission_30d_pct, 85% acute bed occupancy assumption"
          />
        </div>
      </div>

      <app-association-caveat
        detail="Comparing length of stay and readmissions across regions reflects case-mix and local care pathways as well as hospital flow. Discharge capacity and patient-gain numbers are illustrative estimates."
      />

      @if (data.loadingWaste()) {
        <app-state-panel mode="loading" />
      } @else if (data.errorWaste()) {
        <app-state-panel
          mode="error"
          [message]="data.errorWaste()!"
          (action)="data.ensureWasteAndPeers()"
        />
      } @else if (filteredWaste().length === 0) {
        <app-state-panel
          mode="empty"
          title="No regions match this filter"
          message="Adjust the country group or region search in the top filter bar."
          (action)="data.resetFilters()"
        />
      } @else {
        <!-- Top waste chart -->
        <section class="rounded-lg border border-slate-200 bg-white p-5">
          <div class="flex items-start justify-between gap-2 mb-3">
            <div>
              <h2 class="text-base font-semibold text-slate-900">
                Top 12 Highest Bed-Day Waste Regions (Current Filter)
              </h2>
              <p class="text-xs text-slate-500">
                Stacked estimated annual bed-days lost to excess length of stay vs excess 30-day emergency readmissions.
              </p>
            </div>
            <app-source-badge kind="synthetic" />
          </div>
          <div class="relative h-72 w-full">
            <canvas #wasteChart aria-label="Stacked bar chart of wasted bed-days by region"></canvas>
          </div>
          <div class="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <app-source-badge kind="synthetic" />
            <span>Derived from beds_per_1000 * population_thousands at 85% assumed acute occupancy</span>
          </div>
        </section>

        <!-- Ranked table -->
        <section class="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div class="p-5 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h2 class="text-base font-semibold text-slate-900">
                Ranked Bed-Day Waste Register ({{ filteredWaste().length }} regions)
              </h2>
              @if (data.overview()?.headline; as h) {
                <p class="text-xs text-slate-500">
                  UK reference benchmark: {{ h.uk_avg_alos_days | number: '1.2-2' }}d simple mean stay vs {{ h.uk_best_alos_days | number: '1.2-2' }}d best practice ({{ h.uk_best_region_id }}); {{ h.uk_readmission_30d_pct | number: '1.2-2' }}% 30-day readmissions.
                </p>
              }
            </div>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse text-xs">
              <thead>
                <tr class="border-b border-slate-200 bg-slate-50 text-slate-600 font-medium">
                  <th class="py-2.5 px-4">Rank</th>
                  <th class="py-2.5 px-3">Region</th>
                  <th class="py-2.5 px-3 text-right">ALOS vs Peer</th>
                  <th class="py-2.5 px-3 text-right">30d Readm</th>
                  <th class="py-2.5 px-3 text-right">Est. Bed-Days Wasted</th>
                  <th class="py-2.5 px-3 text-right">Patients Gained (Illustrative)*</th>
                  <th class="py-2.5 px-3 text-right">CO2e Avoided (t)</th>
                  <th class="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 tabular-nums">
                @for (row of filteredWaste().slice(0, 40); track row.region_id) {
                  <tr class="hover:bg-slate-50/70">
                    <td class="py-2.5 px-4 font-mono text-slate-500">#{{ row.waste_rank }}</td>
                    <td class="py-2.5 px-3">
                      <div class="font-medium text-slate-900">{{ row.region_name }}</div>
                      <div class="font-mono text-[11px] text-slate-500">{{ row.region_id }} &middot; {{ row.country_name }}</div>
                    </td>
                    <td class="py-2.5 px-3 text-right font-mono">
                      <span class="font-semibold text-slate-900">{{ row.alos_days | number: '1.2-2' }}d</span>
                      <span class="text-slate-400"> / {{ row.peer_best_alos_days | number: '1.2-2' }}d</span>
                    </td>
                    <td class="py-2.5 px-3 text-right font-mono text-slate-900">
                      {{ row.readmission_30d_pct | number: '1.1-1' }}%
                    </td>
                    <td class="py-2.5 px-3 text-right font-mono font-semibold text-red-700">
                      {{ row.total_bed_days_wasted | number }}
                    </td>
                    <td class="py-2.5 px-3 text-right font-mono text-teal-800 font-medium">
                      +{{ row.potential_patients_gained | number }}
                    </td>
                    <td class="py-2.5 px-3 text-right font-mono text-slate-800">
                      {{ row.potential_co2e_tonnes | number: '1.0-0' }} t
                    </td>
                    <td class="py-2.5 px-4 text-right whitespace-nowrap space-x-3">
                      <button
                        type="button"
                        (click)="goPeerMatch(row.region_id)"
                        class="text-xs font-medium text-slate-700 hover:text-slate-950 underline underline-offset-2 cursor-pointer"
                      >
                        Peer Match
                      </button>
                      <button
                        type="button"
                        (click)="goWhatIf(row.region_id)"
                        class="text-xs font-medium text-teal-800 hover:text-teal-950 underline underline-offset-2 cursor-pointer"
                      >
                        What-If
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <div class="px-5 py-3 border-t border-slate-100 text-[11px] text-slate-500">
            *Illustrative estimate: assumes 85% acute bed occupancy to derive annual discharges from beds_per_1000 and 50% bed-turnover capture when closing the excess ALOS gap to domestic best peer. Adjust both assumptions in What-If Copilot.
          </div>
        </section>
      }
    </div>
  `,
})
export class BedWaste implements OnDestroy {
  readonly data = inject(CareflowData);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);

  readonly wasteChartRef = viewChild<ElementRef<HTMLCanvasElement>>('wasteChart');
  private chart: Chart | null = null;

  readonly filteredWaste = computed(() => {
    const wp = this.data.wasteAndPeers();
    if (!wp) return [];
    const allowedIds = new Set(this.data.filteredRegions().map((r) => r.region_id));
    return wp.waste_ranking.filter((w) => allowedIds.has(w.region_id));
  });

  constructor() {
    void this.data.ensureWasteAndPeers();

    effect(() => {
      const rows = this.filteredWaste().slice(0, 12);
      const canvas = this.wasteChartRef()?.nativeElement;
      if (!isPlatformBrowser(this.platformId) || !canvas || rows.length === 0) return;

      this.chart?.destroy();
      this.chart = new Chart(canvas, {
        type: 'bar',
        data: {
          labels: rows.map((r) => `${r.region_id} (${r.country_code})`),
          datasets: [
            {
              label: 'Excess Length of Stay Bed-Days',
              data: rows.map((r) => r.alos_bed_days_wasted),
              backgroundColor: '#0F766E',
              borderRadius: 3,
            },
            {
              label: 'Excess 30d Readmission Bed-Days',
              data: rows.map((r) => r.readm_bed_days_wasted),
              backgroundColor: '#D97706',
              borderRadius: 3,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: {
              stacked: true,
              grid: {display: false},
              ticks: {font: {family: 'JetBrains Mono', size: 11}},
            },
            y: {
              stacked: true,
              grid: {color: '#F1F5F9'},
              ticks: {
                callback: (v) => `${Math.round(Number(v) / 1000)}k`,
                font: {family: 'JetBrains Mono', size: 11},
              },
            },
          },
          plugins: {
            legend: {position: 'top', align: 'end'},
          },
        },
      });
    });
  }

  ngOnDestroy(): void {
    this.chart?.destroy();
  }

  goPeerMatch(regionId: string): void {
    this.data.selectedRegionId.set(regionId);
    void this.router.navigate(['/peer-match']);
  }

  goWhatIf(regionId: string): void {
    this.data.selectedRegionId.set(regionId);
    void this.router.navigate(['/what-if']);
  }
}
