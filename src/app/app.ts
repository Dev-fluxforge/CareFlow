import {ChangeDetectionStrategy, Component, inject, signal} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {RouterLink, RouterLinkActive, RouterOutlet} from '@angular/router';
import {AuditLogStore} from './core/audit';
import {CareflowData, CountryGroupFilter, DateRangeFilter} from './core/data';

interface NavItem {
  path: string;
  label: string;
  icon: string;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatIconModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly data = inject(CareflowData);
  readonly audit = inject(AuditLogStore);
  readonly mobileMenuOpen = signal(false);

  readonly navItems: NavItem[] = [
    {path: '/overview', label: 'Overview', icon: 'dashboard'},
    {path: '/capacity-forecast', label: 'Capacity Forecast', icon: 'trending_up'},
    {path: '/bed-waste', label: 'Bed-Day Waste Radar', icon: 'hotel'},
    {path: '/peer-match', label: 'Peer Match', icon: 'compare_arrows'},
    {path: '/workforce-warning', label: 'Staff Early Warning', icon: 'groups'},
    {path: '/medicines-waste', label: 'Medicines Waste', icon: 'medication'},
    {path: '/what-if', label: 'What-If Copilot', icon: 'tune'},
    {path: '/audit-log', label: 'Audit Log', icon: 'fact_check'},
  ];

  onGroupChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value as CountryGroupFilter;
    this.data.countryGroup.set(val);
  }

  onSearchInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.data.searchQuery.set(val);
  }

  onDateRangeChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value as DateRangeFilter;
    this.data.dateRange.set(val);
  }

  onQuickRegionChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value;
    this.data.selectedRegionId.set(val);
  }
}
