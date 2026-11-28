import {ChangeDetectionStrategy, Component, input, signal} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';

@Component({
  selector: 'app-calc-popover',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative inline-block">
      <button
        type="button"
        (click)="open.set(!open())"
        [attr.aria-expanded]="open()"
        [attr.aria-label]="'How is ' + title() + ' calculated?'"
        class="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:text-teal-950 underline decoration-teal-700/40 underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">help_outline</mat-icon>
        <span>How is this calculated?</span>
      </button>

      @if (open()) {
        <div
          role="dialog"
          [attr.aria-label]="title() + ' calculation formula'"
          class="absolute right-0 z-30 mt-2 w-80 max-w-[85vw] rounded-lg border border-slate-200 bg-white p-4 shadow-lg text-left"
        >
          <div class="flex items-start justify-between gap-2 mb-2">
            <h4 class="text-xs font-semibold text-slate-900">{{ title() }}</h4>
            <button
              type="button"
              (click)="open.set(false)"
              aria-label="Close formula popover"
              class="text-slate-400 hover:text-slate-700 p-0.5 rounded focus-visible:outline-2 focus-visible:outline-teal-700 cursor-pointer"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">close</mat-icon>
            </button>
          </div>
          <p class="font-mono text-[11px] bg-slate-50 border border-slate-200 rounded px-2.5 py-2 text-slate-800 leading-relaxed mb-2">
            {{ formula() }}
          </p>
          <p class="text-xs text-slate-600 leading-relaxed">
            <span class="font-semibold text-slate-800">Inputs:</span> {{ inputs() }}
          </p>
        </div>
      }
    </div>
  `,
})
export class CalcPopover {
  readonly title = input.required<string>();
  readonly formula = input.required<string>();
  readonly inputs = input.required<string>();
  readonly open = signal(false);
}
