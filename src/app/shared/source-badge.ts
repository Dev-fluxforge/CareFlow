import {ChangeDetectionStrategy, Component, input} from '@angular/core';

export type DataSourceKind = 'synthetic' | 'external' | 'illustrative' | 'derived';

@Component({
  selector: 'app-source-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (kind()) {
      @case ('synthetic') {
        <span
          class="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 leading-tight"
          title="Provided by the 10Alytics hackathon (synthetic dataset). Not real-world evidence."
        >
          <span class="font-mono text-slate-400 shrink-0">[S]</span>
          <span>Synthetic data (10Alytics)</span>
        </span>
      }
      @case ('external') {
        <span
          class="inline-flex items-center gap-1.5 text-[11px] font-medium text-teal-800 leading-tight"
          title="Cited directly from published York/UCL School of Pharmacy or Greener NHS figures"
        >
          <span class="font-mono text-teal-600 shrink-0">[E]</span>
          <span>External (real, public)</span>
        </span>
      }
      @case ('illustrative') {
        <span
          class="inline-flex items-center gap-1.5 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-900 leading-tight"
          title="Illustrative estimate derived from explicit capacity or published prescribing assumptions"
        >
          <span class="font-mono text-amber-700 shrink-0">[I]</span>
          <span>Illustrative estimate</span>
        </span>
      }
      @case ('derived') {
        <span
          class="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-medium text-slate-600 leading-tight"
          title="Combined from 10Alytics synthetic dataset metrics and illustrative capacity or medicines assumptions"
        >
          <span class="font-mono text-amber-700 shrink-0">[S+I]</span>
          <span>Synthetic (10Alytics) &middot; Illustrative estimate</span>
        </span>
      }
    }
  `,
})
export class SourceBadge {
  readonly kind = input.required<DataSourceKind>();
}
