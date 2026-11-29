import {ChangeDetectionStrategy, Component, input} from '@angular/core';
import {AppIcon} from './icon';

@Component({
  selector: 'app-association-caveat',
  imports: [AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      role="note"
      class="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/60 px-3.5 py-2.5 text-xs text-slate-700"
    >
      <app-icon name="info" iconClass="w-4 h-4 text-amber-700 mt-0.5" />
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
