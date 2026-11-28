import {ChangeDetectionStrategy, Component, input} from '@angular/core';

export type DataSourceKind = 'synthetic' | 'external' | 'derived';

@Component({
  selector: 'app-source-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (kind()) {
      @case ('synthetic') {
        <span
          class="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 leading-tight"
          title="Derived from the 10Alytics synthetic 212-region health dataset"
        >
          <span class="font-mono text-slate-400 shrink-0">[S]</span>
          <span>Synthetic data (10Alytics)</span>
        </span>
      }
      @case ('external') {
        <span
          class="inline-flex items-center gap-1.5 text-[11px] font-medium text-teal-800 leading-tight"
          title="Published public NHSBSA, Greener NHS, York/UCL Pharmacy, or USAID figures"
        >
          <span class="font-mono text-teal-600 shrink-0">[E]</span>
          <span>External (real, public)</span>
        </span>
      }
      @case ('derived') {
        <span
          class="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-medium text-slate-600 leading-tight"
          title="Combined from 10Alytics synthetic regions and external public benchmarks"
        >
          <span class="font-mono text-slate-400 shrink-0">[S+E]</span>
          <span>Synthetic (10Alytics) &middot; External (real, public)</span>
        </span>
      }
    }
  `,
})
export class SourceBadge {
  readonly kind = input.required<DataSourceKind>();
}
