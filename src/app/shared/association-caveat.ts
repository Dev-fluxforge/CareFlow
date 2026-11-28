import {ChangeDetectionStrategy, Component, input} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';

@Component({
  selector: 'app-association-caveat',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      role="note"
      class="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/60 px-3.5 py-2.5 text-xs text-slate-700"
    >
      <mat-icon class="!text-[16px] !w-[16px] !h-[16px] text-amber-700 shrink-0 mt-0.5">info</mat-icon>
      <p class="leading-relaxed">
        <span class="font-semibold text-slate-900">This shows association, not cause.</span>
        @if (detail()) {
          <span> {{ detail() }}</span>
        }
      </p>
    </div>
  `,
})
export class AssociationCaveat {
  readonly detail = input<string>('');
}
