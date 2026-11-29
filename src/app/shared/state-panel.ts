import {ChangeDetectionStrategy, Component, input, output} from '@angular/core';
import {AppIcon} from './icon';

@Component({
  selector: 'app-state-panel',
  imports: [AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (mode() === 'loading') {
      <div class="rounded-lg border border-slate-200 bg-white p-6 space-y-3" aria-busy="true" aria-label="Loading view data">
        <div class="h-4 w-48 rounded bg-slate-200 animate-pulse"></div>
        <div class="h-10 w-full rounded bg-slate-100 animate-pulse"></div>
        <div class="h-10 w-full rounded bg-slate-100 animate-pulse"></div>
        <div class="h-10 w-3/4 rounded bg-slate-100 animate-pulse"></div>
      </div>
    } @else if (mode() === 'error') {
      <div role="alert" class="rounded-lg border border-red-200 bg-red-50/60 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div class="flex items-start gap-3">
          <app-icon name="error_outline" iconClass="w-5 h-5 text-red-700 mt-0.5" />
          <div>
            <h3 class="text-sm font-semibold text-slate-900">Unable to load dataset</h3>
            <p class="text-xs text-slate-600 mt-0.5">{{ message() }}</p>
          </div>
        </div>
        <button
          type="button"
          (click)="action.emit()"
          class="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <app-icon name="refresh" iconClass="w-4 h-4" />
          <span>Retry</span>
        </button>
      </div>
    } @else if (mode() === 'empty') {
      <div class="rounded-lg border border-slate-200 bg-white p-8 text-center">
        <app-icon name="filter_list_off" iconClass="w-7 h-7 text-slate-400 mx-auto" />
        <h3 class="mt-2 text-sm font-semibold text-slate-900">{{ title() }}</h3>
        <p class="mt-1 text-xs text-slate-600 max-w-md mx-auto">{{ message() }}</p>
        @if (actionLabel()) {
          <button
            type="button"
            (click)="action.emit()"
            class="mt-4 inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <app-icon name="restart_alt" iconClass="w-[15px] h-[15px]" />
            <span>{{ actionLabel() }}</span>
          </button>
        }
      </div>
    }
  `,
})
export class StatePanel {
  readonly mode = input.required<'loading' | 'error' | 'empty'>();
  readonly title = input<string>('No matching regions');
  readonly message = input<string>('Adjust your region or country group filters to view records.');
  readonly actionLabel = input<string>('Reset filters');
  readonly action = output<void>();
}
