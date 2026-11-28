import {isPlatformBrowser} from '@angular/common';
import {HttpClient} from '@angular/common/http';
import {computed, inject, Injectable, PLATFORM_ID, signal} from '@angular/core';
import {firstValueFrom} from 'rxjs';
import {
  MedicinesData,
  OverviewData,
  RegionForecast,
  RegionSummary,
  WasteAndPeersData,
  WorkforceData,
} from './models';

export type CountryGroupFilter = 'ALL' | 'GBR' | 'EU' | 'NON_EU' | 'AFR' | 'AMR' | 'WPR';
export type DateRangeFilter = '2024' | '2022-2024' | '2018-2024';

@Injectable({providedIn: 'root'})
export class CareflowData {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);

  readonly overview = signal<OverviewData | null>(null);
  readonly forecasts = signal<Record<string, RegionForecast> | null>(null);
  readonly wasteAndPeers = signal<WasteAndPeersData | null>(null);
  readonly workforce = signal<WorkforceData | null>(null);
  readonly medicines = signal<MedicinesData | null>(null);

  readonly loadingOverview = signal<boolean>(true);
  readonly errorOverview = signal<string | null>(null);

  readonly loadingForecasts = signal<boolean>(false);
  readonly errorForecasts = signal<string | null>(null);

  readonly loadingWaste = signal<boolean>(false);
  readonly errorWaste = signal<string | null>(null);

  readonly loadingWorkforce = signal<boolean>(false);
  readonly errorWorkforce = signal<string | null>(null);

  readonly loadingMedicines = signal<boolean>(false);
  readonly errorMedicines = signal<string | null>(null);

  // Global sticky filter state
  readonly countryGroup = signal<CountryGroupFilter>('ALL');
  readonly selectedRegionId = signal<string>('GBR-R09');
  readonly searchQuery = signal<string>('');
  readonly dateRange = signal<DateRangeFilter>('2022-2024');

  readonly filteredRegions = computed<RegionSummary[]>(() => {
    const data = this.overview();
    if (!data) return [];
    const grp = this.countryGroup();
    const q = this.searchQuery().trim().toLowerCase();

    return data.regions.filter((r) => {
      if (grp === 'GBR' && r.country_code !== 'GBR') return false;
      if (grp === 'EU' && !r.eu_member) return false;
      if (grp === 'NON_EU' && r.eu_member) return false;
      if ((grp === 'AFR' || grp === 'AMR' || grp === 'WPR') && r.who_region !== grp) return false;

      if (q) {
        const match =
          r.region_id.toLowerCase().includes(q) ||
          r.region_name.toLowerCase().includes(q) ||
          r.country_name.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  });

  readonly selectedRegion = computed<RegionSummary | null>(() => {
    const data = this.overview();
    if (!data) return null;
    const id = this.selectedRegionId();
    return data.regions.find((r) => r.region_id === id) ?? data.regions[0] ?? null;
  });

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      void this.loadOverview();
    }
  }

  async loadOverview(): Promise<void> {
    this.loadingOverview.set(true);
    this.errorOverview.set(null);
    try {
      const res = await firstValueFrom(this.http.get<OverviewData>('/assets/data/overview.json'));
      this.overview.set(res);
    } catch {
      this.errorOverview.set('Could not load core regional overview metrics.');
    } finally {
      this.loadingOverview.set(false);
    }
  }

  async ensureForecasts(): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || this.forecasts() || this.loadingForecasts()) return;
    this.loadingForecasts.set(true);
    this.errorForecasts.set(null);
    try {
      const res = await firstValueFrom(
        this.http.get<Record<string, RegionForecast>>('/assets/data/forecasts.json'),
      );
      this.forecasts.set(res);
    } catch {
      this.errorForecasts.set('Could not load capacity forecasts.');
    } finally {
      this.loadingForecasts.set(false);
    }
  }

  async ensureWasteAndPeers(): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || this.wasteAndPeers() || this.loadingWaste()) return;
    this.loadingWaste.set(true);
    this.errorWaste.set(null);
    try {
      const res = await firstValueFrom(
        this.http.get<WasteAndPeersData>('/assets/data/waste_and_peers.json'),
      );
      this.wasteAndPeers.set(res);
    } catch {
      this.errorWaste.set('Could not load bed-day waste and peer match data.');
    } finally {
      this.loadingWaste.set(false);
    }
  }

  async ensureWorkforce(): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || this.workforce() || this.loadingWorkforce()) return;
    this.loadingWorkforce.set(true);
    this.errorWorkforce.set(null);
    try {
      const res = await firstValueFrom(
        this.http.get<WorkforceData>('/assets/data/workforce.json'),
      );
      this.workforce.set(res);
    } catch {
      this.errorWorkforce.set('Could not load workforce burnout and vacancy data.');
    } finally {
      this.loadingWorkforce.set(false);
    }
  }

  async ensureMedicines(): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || this.medicines() || this.loadingMedicines()) return;
    this.loadingMedicines.set(true);
    this.errorMedicines.set(null);
    try {
      const res = await firstValueFrom(
        this.http.get<MedicinesData>('/assets/data/medicines.json'),
      );
      this.medicines.set(res);
    } catch {
      this.errorMedicines.set('Could not load external medicines waste figures.');
    } finally {
      this.loadingMedicines.set(false);
    }
  }

  resetFilters(): void {
    this.countryGroup.set('ALL');
    this.searchQuery.set('');
    this.dateRange.set('2022-2024');
  }
}
