import {Routes} from '@angular/router';

export const routes: Routes = [
  {path: '', pathMatch: 'full', redirectTo: 'overview'},
  {
    path: 'overview',
    title: 'CareFlow — Regional Overview',
    loadComponent: () => import('./features/overview/overview').then((m) => m.Overview),
  },
  {
    path: 'evidence',
    title: 'CareFlow — Dataset Evidence',
    loadComponent: () => import('./features/evidence/evidence').then((m) => m.Evidence),
  },
  {
    path: 'capacity-forecast',
    title: 'CareFlow — Capacity Forecast',
    loadComponent: () =>
      import('./features/capacity-forecast/capacity-forecast').then((m) => m.CapacityForecast),
  },
  {
    path: 'bed-waste',
    title: 'CareFlow — Bed-Day Waste Radar',
    loadComponent: () => import('./features/bed-waste/bed-waste').then((m) => m.BedWaste),
  },
  {
    path: 'peer-match',
    title: 'CareFlow — Peer Match',
    loadComponent: () => import('./features/peer-match/peer-match').then((m) => m.PeerMatch),
  },
  {
    path: 'workforce-warning',
    title: 'CareFlow — Staff Early Warning',
    loadComponent: () =>
      import('./features/workforce-warning/workforce-warning').then((m) => m.WorkforceWarning),
  },
  {
    path: 'medicines-waste',
    title: 'CareFlow — Medicines Waste',
    loadComponent: () =>
      import('./features/medicines-waste/medicines-waste').then((m) => m.MedicinesWaste),
  },
  {
    path: 'what-if',
    title: 'CareFlow — What-If Copilot',
    loadComponent: () => import('./features/what-if/what-if').then((m) => m.WhatIf),
  },
  {
    path: 'audit-log',
    title: 'CareFlow — Audit Log',
    loadComponent: () => import('./features/audit-log/audit-log').then((m) => m.AuditLog),
  },
  {path: '**', redirectTo: 'overview'},
];
