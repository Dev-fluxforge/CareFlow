import {ChangeDetectionStrategy, Component, input} from '@angular/core';

@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-flex items-center justify-center shrink-0',
    'aria-hidden': 'true',
  },
  template: `
    <svg
      [class]="iconClass()"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.9"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      @switch (name()) {
        @case ('dashboard') {
          <rect x="3" y="3" width="8" height="9" rx="1.5" />
          <rect x="13" y="3" width="8" height="5" rx="1.5" />
          <rect x="13" y="10" width="8" height="11" rx="1.5" />
          <rect x="3" y="14" width="8" height="7" rx="1.5" />
        }
        @case ('trending_up') {
          <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
          <polyline points="16 7 22 7 22 13" />
        }
        @case ('hotel') {
          <path d="M2 18V7" />
          <path d="M2 14h20v4" />
          <path d="M6 14V9h7a4 4 0 0 1 4 4v1" />
          <circle cx="7" cy="10.5" r="1.5" />
        }
        @case ('compare_arrows') {
          <path d="M7 16H3m0 0 3 3m-3-3 3-3" />
          <path d="M17 8h4m0 0-3-3m3 3-3 3" />
          <path d="M7 8h10" />
          <path d="M7 16h10" />
        }
        @case ('groups') {
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="3.5" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a3.5 3.5 0 0 1 0 6.75" />
        }
        @case ('medication') {
          <path d="M9 3h6" />
          <path d="M10 3v3l-4 3.5V19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V9.5L14 6V3" />
          <path d="M12 12v5" />
          <path d="M9.5 14.5h5" />
        }
        @case ('tune') {
          <line x1="4" y1="7" x2="20" y2="7" />
          <line x1="4" y1="17" x2="20" y2="17" />
          <circle cx="9" cy="7" r="2.2" fill="white" />
          <circle cx="15" cy="17" r="2.2" fill="white" />
        }
        @case ('fact_check') {
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M7 9h5" />
          <path d="M7 13h4" />
          <path d="m14 14 2 2 3-4" />
        }
        @case ('menu') {
          <line x1="4" y1="6" x2="20" y2="6" />
          <line x1="4" y1="12" x2="20" y2="12" />
          <line x1="4" y1="18" x2="20" y2="18" />
        }
        @case ('close') {
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        }
        @case ('search') {
          <circle cx="11" cy="11" r="7" />
          <line x1="20" y1="20" x2="16.2" y2="16.2" />
        }
        @case ('arrow_forward') {
          <line x1="5" y1="12" x2="19" y2="12" />
          <polyline points="13 6 19 12 13 18" />
        }
        @case ('info') {
          <circle cx="12" cy="12" r="9" />
          <line x1="12" y1="16" x2="12" y2="11.5" />
          <circle cx="12" cy="8" r="0.6" fill="currentColor" />
        }
        @case ('help_outline') {
          <circle cx="12" cy="12" r="9" />
          <path d="M9.5 9.5a2.5 2.5 0 0 1 4.9.8c0 1.6-2.4 2-2.4 3.4" />
          <circle cx="12" cy="17" r="0.6" fill="currentColor" />
        }
        @case ('error_outline') {
          <circle cx="12" cy="12" r="9" />
          <line x1="12" y1="8" x2="12" y2="13" />
          <circle cx="12" cy="16.5" r="0.6" fill="currentColor" />
        }
        @case ('refresh') {
          <path d="M21 12a9 9 0 1 1-2.64-6.36" />
          <polyline points="21 3 21 9 15 9" />
        }
        @case ('restart_alt') {
          <path d="M21 12a9 9 0 1 1-2.64-6.36" />
          <polyline points="21 3 21 9 15 9" />
        }
        @case ('filter_list_off') {
          <path d="M3 5h18l-7 8v5l-4 2v-7L3 5z" />
          <line x1="3" y1="3" x2="21" y2="21" />
        }
        @case ('public') {
          <circle cx="12" cy="12" r="9" />
          <ellipse cx="12" cy="12" rx="4" ry="9" />
          <line x1="3" y1="12" x2="21" y2="12" />
        }
        @case ('summarize') {
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
          <polyline points="14 3 14 8 19 8" />
          <line x1="9" y1="13" x2="15" y2="13" />
          <line x1="9" y1="17" x2="13" y2="17" />
        }
        @case ('auto_awesome') {
          <path d="m12 3 1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7Z" />
          <path d="m18.5 15 .9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9Z" />
        }
        @case ('check_circle') {
          <circle cx="12" cy="12" r="9" />
          <path d="m8.5 12.5 2.4 2.4 4.6-5.2" />
        }
        @case ('edit') {
          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
          <path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4Z" />
        }
        @case ('cancel') {
          <circle cx="12" cy="12" r="9" />
          <line x1="9.5" y1="9.5" x2="14.5" y2="14.5" />
          <line x1="14.5" y1="9.5" x2="9.5" y2="14.5" />
        }
        @case ('download') {
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        }
        @case ('analytics') {
          <path d="M3 3v18h18" />
          <rect x="7" y="10" width="3" height="7" rx="0.5" />
          <rect x="12" y="6" width="3" height="11" rx="0.5" />
          <rect x="17" y="12" width="3" height="5" rx="0.5" />
        }
      }
    </svg>
  `,
})
export class AppIcon {
  readonly name = input.required<string>();
  readonly iconClass = input<string>('w-4 h-4');
}
