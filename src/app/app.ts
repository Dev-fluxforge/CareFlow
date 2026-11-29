import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet} from '@angular/router';
import {filter} from 'rxjs';
import {AuditLogStore} from './core/audit';
import {CareflowData, CountryGroupFilter, DateRangeFilter} from './core/data';
import {AppIcon} from './shared/icon';

interface NavItem {
  path: string;
  label: string;
  icon: string;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, AppIcon],
  host: {
    '(document:keydown.escape)': 'closeMobileMenu()',
  },
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly data = inject(CareflowData);
  readonly audit = inject(AuditLogStore);
  private readonly router = inject(Router);

  readonly mobileMenuOpen = signal(false);

  readonly navItems: NavItem[] = [
    {path: '/overview', label: 'Overview', icon: 'dashboard'},
    {path: '/evidence', label: 'Evidence', icon: 'analytics'},
    {path: '/capacity-forecast', label: 'Capacity Forecast', icon: 'trending_up'},
    {path: '/bed-waste', label: 'Bed-Day Waste Radar', icon: 'hotel'},
    {path: '/peer-match', label: 'Peer Match', icon: 'compare_arrows'},
    {path: '/workforce-warning', label: 'Staff Early Warning', icon: 'groups'},
    {path: '/medicines-waste', label: 'Medicines Waste', icon: 'medication'},
    {path: '/what-if', label: 'What-If Copilot', icon: 'tune'},
    {path: '/audit-log', label: 'Audit Log', icon: 'fact_check'},
  ];

  readonly hasActiveFilters = computed(
    () =>
      this.data.countryGroup() !== 'ALL' ||
      this.data.searchQuery().trim().length > 0 ||
      this.data.dateRange() !== '2022-2024',
  );

  constructor() {
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(() => {
        this.mobileMenuOpen.set(false);
      });
  }

  closeMobileMenu(): void {
    this.mobileMenuOpen.set(false);
  }

  onGroupChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value as CountryGroupFilter;
    this.data.countryGroup.set(val);
  }

  onSearchInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.data.searchQuery.set(val);
  }

  clearSearch(): void {
    this.data.searchQuery.set('');
  }

  onDateRangeChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value as DateRangeFilter;
    this.data.dateRange.set(val);
  }
}
