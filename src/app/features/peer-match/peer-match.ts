import {DecimalPipe} from '@angular/common';
import {ChangeDetectionStrategy, Component, computed, inject} from '@angular/core';
import {Router} from '@angular/router';
import {CareflowData} from '../../core/data';
import {AssociationCaveat} from '../../shared/association-caveat';
import {CalcPopover} from '../../shared/calc-popover';
import {AppIcon} from '../../shared/icon';
import {SourceBadge} from '../../shared/source-badge';
import {StatePanel} from '../../shared/state-panel';

@Component({
  selector: 'app-peer-match',
  imports: [DecimalPipe, AppIcon, SourceBadge, CalcPopover, AssociationCaveat, StatePanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 class="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
            Peer Match Comparison
          </h1>
          <p class="mt-1 text-sm text-slate-600 max-w-3xl">
            Pairs each region with its highest-performing domestic peer (and global benchmark) to highlight operational gaps in discharge speed, readmissions, and emergency flow.
          </p>
        </div>
        <div class="flex items-center gap-3 shrink-0">
          <app-source-badge kind="synthetic" />
          <app-calc-popover
            title="Peer Selection Score"
            formula="min(ALOS_days + 0.15 * Readmission_30d_pct) within same country"
            inputs="2024 simple mean avg_length_of_stay_days and readmission_30d_pct across domestic systems"
          />
        </div>
      </div>

      <!-- Quick benchmark selector -->
      <section class="rounded-lg border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-4">
        <div class="flex flex-wrap items-center gap-3">
          <label for="peer-region-select" class="text-xs font-semibold text-slate-700">
            Focus Region:
          </label>
          <select
            id="peer-region-select"
            [value]="activeRegionId()"
            (change)="onSelectRegion($event)"
            class="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus-visible:outline-2 focus-visible:outline-teal-700"
          >
            @for (reg of availableRegions(); track reg.region_id) {
              <option [value]="reg.region_id" [selected]="reg.region_id === activeRegionId()">
                {{ reg.region_id }} — {{ reg.region_name }} ({{ reg.country_code }})
              </option>
            }
          </select>
        </div>

        @if (data.overview()?.headline; as h) {
          <div class="flex items-center gap-2">
            <button
              type="button"
              (click)="data.selectedRegionId.set(h.uk_worst_region_id)"
              class="rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
            >
              Load Highest-Waste UK Pair: {{ h.uk_worst_region_id }} vs {{ h.uk_best_region_id }}
            </button>
          </div>
        }
      </section>

      <app-association-caveat
        detail="Peer gaps highlight where clinical pathways differ; population acuity and social care capacity also affect discharge speed."
      />

      @if (data.loadingWaste()) {
        <app-state-panel mode="loading" />
      } @else if (data.errorWaste()) {
        <app-state-panel
          mode="error"
          [message]="data.errorWaste()!"
          (action)="data.ensureWasteAndPeers()"
        />
      } @else if (!match()) {
        <app-state-panel
          mode="empty"
          title="No peer comparison available"
          message="Select a region from the dropdown above."
          (action)="selectDefaultUkWorst()"
        />
      } @else {
        @let m = match()!;
        <!-- Side-by-side comparison -->
        <section class="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
          <!-- Selected region -->
          <div class="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between">
            <div>
              <div class="text-xs font-medium text-slate-500">Focus Region</div>
              <h2 class="mt-1 text-lg font-semibold text-slate-900">
                {{ m.region.region_name }}
              </h2>
              <p class="font-mono text-xs text-slate-500">
                {{ m.region.region_id }} &middot; {{ m.region.country_name }} &middot; {{ m.region.hospitals }} hospitals
              </p>

              <dl class="mt-4 divide-y divide-slate-100 text-xs tabular-nums">
                <div class="py-2 flex justify-between">
                  <dt class="text-slate-600">Avg Length of Stay</dt>
                  <dd class="font-mono font-semibold text-slate-900">{{ m.region.alos_days | number: '1.2-2' }} d</dd>
                </div>
                <div class="py-2 flex justify-between">
                  <dt class="text-slate-600">30-Day Readmissions</dt>
                  <dd class="font-mono font-semibold text-slate-900">{{ m.region.readmission_30d_pct | number: '1.1-1' }}%</dd>
                </div>
                <div class="py-2 flex justify-between">
                  <dt class="text-slate-600">ICU Occupancy</dt>
                  <dd class="font-mono font-semibold text-slate-900">{{ m.region.icu_occupancy_pct | number: '1.1-1' }}%</dd>
                </div>
                <div class="py-2 flex justify-between">
                  <dt class="text-slate-600">ED 4-Hour Performance</dt>
                  <dd class="font-mono font-semibold text-slate-900">{{ m.region.ed_4hr_pct | number: '1.1-1' }}%</dd>
                </div>
                <div class="py-2 flex justify-between">
                  <dt class="text-slate-600">Elective Median Wait</dt>
                  <dd class="font-mono font-semibold text-slate-900">{{ m.region.elective_wait_weeks_latest | number: '1.1-1' }} wks</dd>
                </div>
                <div class="py-2 flex justify-between">
                  <dt class="text-slate-600">Clinical Vacancy Rate</dt>
                  <dd class="font-mono font-semibold text-slate-900">{{ m.region.vacancy_rate_pct | number: '1.1-1' }}%</dd>
                </div>
              </dl>
            </div>
            <div class="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600">
              <span class="font-semibold text-slate-900">Recommended learning focus:</span> {{ m.recommended_focus }}
            </div>
          </div>

          <!-- Gap Summary -->
          <div class="rounded-lg border border-slate-200 bg-slate-50/70 p-5 flex flex-col justify-between">
            <div>
              <div class="text-xs font-medium text-teal-800">Performance Gap vs Domestic Best</div>
              <h2 class="mt-1 text-lg font-semibold text-slate-900">
                {{ m.region.region_id }} vs {{ m.domestic_peer.region_id }}
              </h2>
              <p class="text-xs text-slate-500">Positive stay/readmission gaps show improvement opportunity.</p>

              <dl class="mt-4 divide-y divide-slate-200 text-xs tabular-nums">
                <div class="py-2.5 flex justify-between items-center">
                  <dt class="text-slate-700">Length of Stay Gap</dt>
                  <dd [class]="m.deltas_vs_domestic.alos_diff > 0 ? 'font-mono font-semibold text-red-700' : 'font-mono font-semibold text-emerald-700'">
                    {{ m.deltas_vs_domestic.alos_diff > 0 ? '+' : '' }}{{ m.deltas_vs_domestic.alos_diff | number: '1.2-2' }} d
                  </dd>
                </div>
                <div class="py-2.5 flex justify-between items-center">
                  <dt class="text-slate-700">30-Day Readmission Gap</dt>
                  <dd [class]="m.deltas_vs_domestic.readmission_diff > 0 ? 'font-mono font-semibold text-red-700' : 'font-mono font-semibold text-emerald-700'">
                    {{ m.deltas_vs_domestic.readmission_diff > 0 ? '+' : '' }}{{ m.deltas_vs_domestic.readmission_diff | number: '1.1-1' }} pp
                  </dd>
                </div>
                <div class="py-2.5 flex justify-between items-center">
                  <dt class="text-slate-700">ICU Occupancy Delta</dt>
                  <dd class="font-mono font-semibold text-slate-900">
                    {{ m.deltas_vs_domestic.icu_diff > 0 ? '+' : '' }}{{ m.deltas_vs_domestic.icu_diff | number: '1.1-1' }} pp
                  </dd>
                </div>
                <div class="py-2.5 flex justify-between items-center">
                  <dt class="text-slate-700">ED 4-Hour Delta</dt>
                  <dd class="font-mono font-semibold text-slate-900">
                    {{ m.deltas_vs_domestic.ed4hr_diff > 0 ? '+' : '' }}{{ m.deltas_vs_domestic.ed4hr_diff | number: '1.1-1' }} pp
                  </dd>
                </div>
                <div class="py-2.5 flex justify-between items-center">
                  <dt class="text-slate-700">Vacancy Rate Gap</dt>
                  <dd class="font-mono font-semibold text-slate-900">
                    {{ m.deltas_vs_domestic.vacancy_diff > 0 ? '+' : '' }}{{ m.deltas_vs_domestic.vacancy_diff | number: '1.1-1' }} pp
                  </dd>
                </div>
              </dl>
            </div>

            <button
              type="button"
              (click)="simulatePeerTarget()"
              class="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-md bg-teal-800 px-4 py-2.5 text-xs font-medium text-white hover:bg-teal-900 whitespace-nowrap cursor-pointer"
            >
              <app-icon name="tune" iconClass="w-4 h-4" />
              <span>Test Peer Target in What-If Copilot</span>
            </button>
          </div>

          <!-- Domestic best peer -->
          <div class="rounded-lg border border-teal-200 bg-white p-5 flex flex-col justify-between">
            <div>
              <div class="text-xs font-medium text-teal-800">Domestic Best Peer Match</div>
              <h2 class="mt-1 text-lg font-semibold text-slate-900">
                {{ m.domestic_peer.region_name }}
              </h2>
              <p class="font-mono text-xs text-slate-500">
                {{ m.domestic_peer.region_id }} &middot; {{ m.domestic_peer.country_name }} &middot; {{ m.domestic_peer.hospitals }} hospitals
              </p>

              <dl class="mt-4 divide-y divide-slate-100 text-xs tabular-nums">
                <div class="py-2 flex justify-between">
                  <dt class="text-slate-600">Avg Length of Stay</dt>
                  <dd class="font-mono font-semibold text-teal-900">{{ m.domestic_peer.alos_days | number: '1.2-2' }} d</dd>
                </div>
                <div class="py-2 flex justify-between">
                  <dt class="text-slate-600">30-Day Readmissions</dt>
                  <dd class="font-mono font-semibold text-teal-900">{{ m.domestic_peer.readmission_30d_pct | number: '1.1-1' }}%</dd>
                </div>
                <div class="py-2 flex justify-between">
                  <dt class="text-slate-600">ICU Occupancy</dt>
                  <dd class="font-mono font-semibold text-slate-900">{{ m.domestic_peer.icu_occupancy_pct | number: '1.1-1' }}%</dd>
                </div>
                <div class="py-2 flex justify-between">
                  <dt class="text-slate-600">ED 4-Hour Performance</dt>
                  <dd class="font-mono font-semibold text-slate-900">{{ m.domestic_peer.ed_4hr_pct | number: '1.1-1' }}%</dd>
                </div>
                <div class="py-2 flex justify-between">
                  <dt class="text-slate-600">Elective Median Wait</dt>
                  <dd class="font-mono font-semibold text-slate-900">{{ m.domestic_peer.elective_wait_weeks_latest | number: '1.1-1' }} wks</dd>
                </div>
                <div class="py-2 flex justify-between">
                  <dt class="text-slate-600">Clinical Vacancy Rate</dt>
                  <dd class="font-mono font-semibold text-slate-900">{{ m.domestic_peer.vacancy_rate_pct | number: '1.1-1' }}%</dd>
                </div>
              </dl>
            </div>
            <div class="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
              Global best across {{ data.overview()?.headline?.total_regions ?? availableRegions().length }} regions: <span class="font-mono text-slate-800">{{ m.global_peer.region_id }}</span> ({{ m.global_peer.alos_days | number: '1.2-2' }}d stay).
            </div>
          </div>
        </section>
      }
    </div>
  `,
})
export class PeerMatch {
  readonly data = inject(CareflowData);
  private readonly router = inject(Router);

  readonly availableRegions = computed(() => {
    const filtered = this.data.filteredRegions();
    return filtered.length > 0 ? filtered : (this.data.overview()?.regions ?? []);
  });

  readonly activeRegionId = computed(
    () => this.data.selectedRegionId() || this.data.overview()?.headline.uk_worst_region_id || '',
  );

  readonly match = computed(() => {
    const wp = this.data.wasteAndPeers();
    if (!wp) return null;
    const id = this.activeRegionId();
    return (id ? wp.peer_matches[id] : undefined) ?? null;
  });

  constructor() {
    void this.data.ensureWasteAndPeers();
  }

  onSelectRegion(event: Event): void {
    const select = event.target as HTMLSelectElement;
    this.data.selectedRegionId.set(select.value);
  }

  selectDefaultUkWorst(): void {
    const id = this.data.overview()?.headline.uk_worst_region_id;
    if (id) this.data.selectedRegionId.set(id);
  }

  simulatePeerTarget(): void {
    void this.router.navigate(['/what-if']);
  }
}
