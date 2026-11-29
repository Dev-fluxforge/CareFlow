import {DatePipe, DecimalPipe} from '@angular/common';
import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {Router, RouterLink} from '@angular/router';
import {AuditLogStore} from '../../core/audit';
import {AuditDecision} from '../../core/models';
import {AppIcon} from '../../shared/icon';
import {StatePanel} from '../../shared/state-panel';

@Component({
  selector: 'app-audit-log',
  imports: [DatePipe, DecimalPipe, AppIcon, RouterLink, StatePanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 class="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
            Decision Governance &amp; Audit Log
          </h1>
          <p class="mt-1 text-sm text-slate-600 max-w-3xl">
            Immutable session record of every manager approval, edit, and rejection—capturing who decided, when, before/after parameters, and projected impact.
          </p>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <a
            routerLink="/what-if"
            class="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            <app-icon name="tune" iconClass="w-[15px] h-[15px]" />
            <span>New What-If Review</span>
          </a>
          <button
            type="button"
            [disabled]="audit.entries().length === 0"
            (click)="audit.exportCsv()"
            class="inline-flex items-center gap-1.5 rounded-md bg-teal-800 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-900 disabled:opacity-40 whitespace-nowrap cursor-pointer"
          >
            <app-icon name="download" iconClass="w-[15px] h-[15px]" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <!-- Decision filter -->
      <div class="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5" role="group" aria-label="Filter audit entries by decision">
        @for (opt of filterOptions; track opt) {
          <button
            type="button"
            (click)="decisionFilter.set(opt)"
            [class]="decisionFilter() === opt ? 'bg-white text-slate-900 shadow-xs px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer' : 'text-slate-600 hover:text-slate-900 px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer'"
          >
            {{ opt }}
          </button>
        }
      </div>

      @if (audit.entries().length === 0) {
        <app-state-panel
          mode="empty"
          title="No manager decisions recorded yet"
          message="Proposals never take effect automatically. Review a region in What-If Copilot and click Approve, Edit & Approve, or Reject to record an auditable entry."
          actionLabel="Open What-If Copilot"
          (action)="goWhatIf()"
        />
      } @else if (filteredEntries().length === 0) {
        <app-state-panel
          mode="empty"
          title="No audit records match this filter"
          message="Switch filter back to All or submit a new decision in the What-If Copilot."
          actionLabel="Show all entries"
          (action)="decisionFilter.set('All')"
        />
      } @else {
        <section class="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse text-xs">
              <thead>
                <tr class="border-b border-slate-200 bg-slate-50 text-slate-600 font-medium">
                  <th class="py-2.5 px-4 min-w-[130px]">Audit ID &amp; Timestamp</th>
                  <th class="py-2.5 px-3 min-w-[150px]">Reviewer &amp; Decision</th>
                  <th class="py-2.5 px-3 min-w-[160px]">Region</th>
                  <th class="py-2.5 px-3 min-w-[260px]">Before &rarr; After</th>
                  <th class="py-2.5 px-3 text-right whitespace-nowrap">Patients (Illust.)</th>
                  <th class="py-2.5 px-3 text-right whitespace-nowrap">£ Saved</th>
                  <th class="py-2.5 px-4 text-right whitespace-nowrap">CO2e (t)</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 tabular-nums">
                @for (e of filteredEntries(); track e.id) {
                  <tr class="hover:bg-slate-50/70 align-top">
                    <td class="py-3 px-4 whitespace-nowrap">
                      <div class="font-mono font-semibold text-slate-900">{{ e.id }}</div>
                      <div class="text-[11px] text-slate-500 font-mono">
                        {{ e.timestampIso | date: 'yyyy-MM-dd HH:mm' }}
                      </div>
                    </td>
                    <td class="py-3 px-3">
                      <div class="font-medium text-slate-900">{{ e.reviewer }}</div>
                      <div
                        [class]="e.decision === 'Rejected' ? 'text-[11px] font-semibold text-red-700' : (e.decision === 'Edited & Approved' ? 'text-[11px] font-semibold text-amber-700' : 'text-[11px] font-semibold text-emerald-700')"
                      >
                        {{ e.decision }}
                      </div>
                    </td>
                    <td class="py-3 px-3">
                      <div class="font-medium text-slate-900">{{ e.regionName }}</div>
                      <div class="font-mono text-[11px] text-slate-500">{{ e.regionId }}</div>
                    </td>
                    <td class="py-3 px-3 max-w-xs">
                      <div class="text-[11px] text-slate-500">Before: {{ e.beforeSummary }}</div>
                      <div class="text-[11px] font-medium text-slate-900 mt-0.5">After: {{ e.afterSummary }}</div>
                      <div class="text-[11px] text-slate-600 mt-1 italic">{{ e.rationale }}</div>
                    </td>
                    <td class="py-3 px-3 text-right font-mono font-medium text-teal-800">
                      +{{ e.patientsGained | number }}
                    </td>
                    <td class="py-3 px-3 text-right font-mono text-slate-900">
                      £{{ e.poundsSavedGbp | number }}
                    </td>
                    <td class="py-3 px-4 text-right font-mono text-slate-900">
                      {{ e.co2eAvoidedTonnes | number: '1.1-1' }}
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
export class AuditLog {
  private readonly router = inject(Router);
  readonly audit = inject(AuditLogStore);
  readonly filterOptions: ('All' | AuditDecision)[] = [
    'All',
    'Approved',
    'Edited & Approved',
    'Rejected',
  ];
  readonly decisionFilter = signal<'All' | AuditDecision>('All');

  readonly filteredEntries = computed(() => {
    const f = this.decisionFilter();
    const list = this.audit.entries();
    if (f === 'All') return list;
    return list.filter((e) => e.decision === f);
  });

  goWhatIf(): void {
    void this.router.navigate(['/what-if']);
  }
}
