import {ChangeDetectionStrategy, Component, input} from '@angular/core';
import {CalcPopover} from './calc-popover';
import {DataSourceKind, SourceBadge} from './source-badge';

@Component({
  selector: 'app-kpi-card',
  imports: [SourceBadge, CalcPopover],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block h-full',
  },
  template: `
    <article class="h-full rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between gap-3">
      <div class="space-y-1.5">
        <div>
          <app-source-badge [kind]="source()" />
        </div>
        <h3 class="text-xs font-semibold text-slate-700 leading-snug">{{ label() }}</h3>
      </div>

      <div>
        <div class="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 font-display tabular-nums">
          {{ value() }}
        </div>
        <p class="mt-1.5 text-xs text-slate-600 leading-relaxed">{{ context() }}</p>
      </div>

      <div class="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
        <span class="text-[11px] text-slate-500">{{ period() }}</span>
        <app-calc-popover [title]="label()" [formula]="formula()" [inputs]="inputs()" />
      </div>
    </article>
  `,
})
export class KpiCard {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly context = input.required<string>();
  readonly period = input<string>('2024 Baseline');
  readonly source = input<DataSourceKind>('synthetic');
  readonly formula = input.required<string>();
  readonly inputs = input.required<string>();
}
