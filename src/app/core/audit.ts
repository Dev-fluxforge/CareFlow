import {isPlatformBrowser} from '@angular/common';
import {computed, inject, Injectable, PLATFORM_ID, signal} from '@angular/core';
import {AuditDecision, AuditLogEntry} from './models';

const STORAGE_KEY = 'careflow_audit_log_v2';

@Injectable({providedIn: 'root'})
export class AuditLogStore {
  private readonly platformId = inject(PLATFORM_ID);
  readonly entries = signal<AuditLogEntry[]>([]);

  readonly totalApprovedCount = computed(
    () => this.entries().filter((e) => e.decision !== 'Rejected').length,
  );

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      this.hydrateFromStorage();
    }
  }

  private hydrateFromStorage(): void {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AuditLogEntry[];
        if (Array.isArray(parsed)) {
          this.entries.set(parsed);
        }
      }
    } catch {
      // Fall back to empty in-memory log if storage is unavailable
    }
  }

  private persist(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.entries()));
    } catch {
      // Ignore storage quota errors
    }
  }

  recordDecision(input: {
    reviewer: string;
    regionId: string;
    regionName: string;
    decision: AuditDecision;
    beforeSummary: string;
    afterSummary: string;
    patientsGained: number;
    bedDaysSaved: number;
    poundsSavedGbp: number;
    co2eAvoidedTonnes: number;
    rationale: string;
  }): AuditLogEntry {
    const newEntry: AuditLogEntry = {
      id: `AUD-${Date.now().toString().slice(-6)}`,
      timestampIso: new Date().toISOString(),
      ...input,
    };
    this.entries.update((curr) => [newEntry, ...curr]);
    this.persist();
    return newEntry;
  }

  clearSessionLog(): void {
    this.entries.set([]);
    this.persist();
  }

  exportCsv(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const headers = [
      'id',
      'timestamp_utc',
      'reviewer',
      'region_id',
      'region_name',
      'decision',
      'before_values',
      'after_values',
      'patients_gained',
      'bed_days_saved',
      'pounds_saved_gbp',
      'co2e_avoided_tonnes',
      'rationale',
    ];
    const escape = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = this.entries().map((e) =>
      [
        e.id,
        e.timestampIso,
        e.reviewer,
        e.regionId,
        e.regionName,
        e.decision,
        e.beforeSummary,
        e.afterSummary,
        e.patientsGained,
        e.bedDaysSaved,
        e.poundsSavedGbp,
        e.co2eAvoidedTonnes,
        e.rationale,
      ]
        .map(escape)
        .join(','),
    );
    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `careflow-audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }
}
