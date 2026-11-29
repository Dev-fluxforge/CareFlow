import {DecimalPipe, isPlatformBrowser} from '@angular/common';
import {HttpClient} from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  isDevMode,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import {FormControl, FormGroup, ReactiveFormsModule} from '@angular/forms';
import {RouterLink} from '@angular/router';
import {firstValueFrom} from 'rxjs';
import {AuditLogStore} from '../../core/audit';
import {CareflowData} from '../../core/data';
import {calculateWhatIfImpact} from '../../core/impact';
import {AuditDecision} from '../../core/models';
import {AssociationCaveat} from '../../shared/association-caveat';
import {AppIcon} from '../../shared/icon';
import {KpiCard} from '../../shared/kpi-card';
import {SourceBadge} from '../../shared/source-badge';
import {StatePanel} from '../../shared/state-panel';

interface ExplainResponse {
  explanation: string;
  mode: 'gemini' | 'template-fallback';
  model: string;
}

@Component({
  selector: 'app-what-if',
  imports: [
    DecimalPipe,
    ReactiveFormsModule,
    AppIcon,
    RouterLink,
    KpiCard,
    SourceBadge,
    AssociationCaveat,
    StatePanel,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 class="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
            What-If Copilot &amp; Decision Approval
          </h1>
          <p class="mt-1 text-sm text-slate-600 max-w-3xl">
            Configure operational levers and capacity assumptions per region, review the plain-English AI briefing, and approve, edit, or reject the proposed intervention into the audit log.
          </p>
        </div>
        <div class="flex items-center gap-3 shrink-0">
          <app-source-badge kind="derived" />
          <a
            routerLink="/audit-log"
            class="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            <app-icon name="fact_check" iconClass="w-[15px] h-[15px]" />
            <span>View Audit Log ({{ audit.entries().length }})</span>
          </a>
        </div>
      </div>

      @if (data.loadingOverview()) {
        <app-state-panel mode="loading" />
      } @else if (data.errorOverview()) {
        <app-state-panel
          mode="error"
          [message]="data.errorOverview()!"
          (action)="data.loadOverview()"
        />
      } @else if (!activeRegion()) {
        <app-state-panel
          mode="empty"
          title="No region selected"
          message="Select a region to run What-If simulation."
          (action)="resetToSeededBaseline()"
        />
      } @else {
        @let reg = activeRegion()!;
        @let res = impactResult()!;

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <!-- Left: Simulation Levers & Explicit Assumptions Form -->
          <section class="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-5">
            <div class="flex items-center justify-between gap-2">
              <h2 class="text-base font-semibold text-slate-900">Scenario Levers &amp; Assumptions</h2>
              <button
                type="button"
                (click)="resetToSeededBaseline()"
                class="text-xs font-medium text-teal-800 hover:text-teal-950 underline underline-offset-2 whitespace-nowrap cursor-pointer"
              >
                Reset UK Seeded Baseline
              </button>
            </div>

            <form [formGroup]="leverForm" class="space-y-4">
              <div>
                <label for="whatif-region" class="block text-xs font-semibold text-slate-700 mb-1">
                  Target Region
                </label>
                <select
                  id="whatif-region"
                  [value]="reg.region_id"
                  (change)="onRegionChange($event)"
                  class="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900"
                >
                  @for (r of regionOptions(); track r.region_id) {
                    <option [value]="r.region_id" [selected]="r.region_id === reg.region_id">
                      {{ r.region_id }} — {{ r.region_name }} ({{ r.alos_days | number: '1.2-2' }}d ALOS)
                    </option>
                  }
                </select>
                <p class="mt-1 text-[11px] text-slate-500">
                  Baseline ALOS: {{ reg.alos_days | number: '1.2-2' }}d &middot; Domestic best peer ({{ reg.peer_best_id }}): {{ reg.peer_best_alos_days | number: '1.2-2' }}d &middot; Est. {{ res.estimatedAnnualAdmissions | number }} discharges/yr
                </p>
              </div>

              <div>
                <div class="flex items-center justify-between text-xs mb-1">
                  <label for="target-alos" class="font-semibold text-slate-700">Target Avg Length of Stay (days)</label>
                  <span class="font-mono font-semibold text-teal-900">{{ leverValues().targetAlosDays | number: '1.1-1' }} d</span>
                </div>
                <input
                  id="target-alos"
                  type="range"
                  formControlName="targetAlosDays"
                  [min]="minAlos()"
                  [max]="reg.alos_days"
                  step="0.1"
                  class="w-full accent-teal-800 cursor-pointer"
                />
                <div class="flex justify-between text-[11px] text-slate-400 font-mono">
                  <span>Peer {{ reg.peer_best_alos_days | number: '1.2-2' }}d</span>
                  <span>Current {{ reg.alos_days | number: '1.2-2' }}d</span>
                </div>
              </div>

              <div>
                <div class="flex items-center justify-between text-xs mb-1">
                  <label for="med-waste-cut" class="font-semibold text-slate-700">Medicines Waste Reduction (%)</label>
                  <span class="font-mono font-semibold text-teal-900">{{ leverValues().medicinesWasteCutPct }}%</span>
                </div>
                <input
                  id="med-waste-cut"
                  type="range"
                  formControlName="medicinesWasteCutPct"
                  min="0"
                  max="50"
                  step="1"
                  class="w-full accent-teal-800 cursor-pointer"
                />
                <div class="flex justify-between text-[11px] text-slate-400 font-mono">
                  <span>0%</span>
                  <span>25%</span>
                  <span>50%</span>
                </div>
              </div>

              <div>
                <div class="flex items-center justify-between text-xs mb-1">
                  <label for="readm-cut" class="font-semibold text-slate-700">30-Day Readmission Cut (pp)</label>
                  <span class="font-mono font-semibold text-teal-900">{{ leverValues().readmissionCutPctPoints > 0 ? '-' + (leverValues().readmissionCutPctPoints | number: '1.1-1') : '0.0' }} pp</span>
                </div>
                <input
                  id="readm-cut"
                  type="range"
                  formControlName="readmissionCutPctPoints"
                  min="0"
                  max="3.5"
                  step="0.1"
                  class="w-full accent-teal-800 cursor-pointer"
                />
              </div>

              <!-- Visible, user-adjustable capacity assumptions (no hidden constants) -->
              <div class="rounded-md border border-slate-200 bg-slate-50/70 p-3 space-y-3">
                <div class="text-[11px] font-semibold text-slate-700">
                  Explicit Capacity Assumptions (Adjustable)
                </div>

                <div>
                  <div class="flex items-center justify-between text-xs mb-1">
                    <label for="assumed-occupancy" class="font-medium text-slate-700">Assumed Acute Bed Occupancy</label>
                    <span class="font-mono font-semibold text-slate-900">{{ leverValues().assumedBedOccupancyPct }}%</span>
                  </div>
                  <input
                    id="assumed-occupancy"
                    type="range"
                    formControlName="assumedBedOccupancyPct"
                    min="65"
                    max="95"
                    step="1"
                    class="w-full accent-teal-800 cursor-pointer"
                  />
                </div>

                <div>
                  <div class="flex items-center justify-between text-xs mb-1">
                    <label for="turnover-capture" class="font-medium text-slate-700">Bed-Turnover Capture Rate</label>
                    <span class="font-mono font-semibold text-slate-900">{{ leverValues().turnoverCapturePct }}%</span>
                  </div>
                  <input
                    id="turnover-capture"
                    type="range"
                    formControlName="turnoverCapturePct"
                    min="20"
                    max="100"
                    step="5"
                    class="w-full accent-teal-800 cursor-pointer"
                  />
                </div>
              </div>

              <div class="pt-3 border-t border-slate-100 space-y-3">
                <div>
                  <label for="reviewer-role" class="block text-xs font-semibold text-slate-700 mb-1">
                    Approving Role
                  </label>
                  <select
                    id="reviewer-role"
                    formControlName="reviewer"
                    class="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    <option value="Operations Director (Board)">Operations Director (Board)</option>
                    <option value="Regional Hospital Manager">Regional Hospital Manager</option>
                    <option value="Chief Pharmacist">Chief Pharmacist</option>
                    <option value="Workforce Lead">Workforce Lead</option>
                  </select>
                </div>

                <div>
                  <label for="decision-rationale" class="block text-xs font-semibold text-slate-700 mb-1">
                    Manager Rationale / Operational Note
                  </label>
                  <textarea
                    id="decision-rationale"
                    formControlName="rationale"
                    rows="2"
                    placeholder="Record why this target is feasible or what edits were applied..."
                    class="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  ></textarea>
                </div>
              </div>
            </form>
          </section>

          <!-- Right: Payoff KPIs + AI Explanation + Human Approval Controls -->
          <section class="lg:col-span-7 space-y-5">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <app-kpi-card
                label="Additional Patients Treated (Illustrative)"
                [value]="'+' + (res.patientsGained | number)"
                [context]="'Illustrative estimate: +' + (res.patientsGainedPct | number: '1.1-1') + '% capacity gain at ' + res.assumedBedOccupancyPct + '% occupancy and ' + res.turnoverCapturePct + '% capture.'"
                [period]="res.regionId + ' Illustrative Impact'"
                source="illustrative"
                [formula]="'EstDischarges = (' + reg.total_beds + ' beds * ' + res.assumedBedOccupancyPct + '% * 365) / ' + res.baselineAlosDays + '; Patients = (BedDaysSaved / TargetALOS) * ' + res.turnoverCapturePct + '%'"
                inputs="beds_per_1000, population_thousands, user-adjustable occupancy & capture rates"
              />
              <app-kpi-card
                label="Estimated Bed-Days Saved"
                [value]="(res.totalBedDaysSaved | number) ?? '0'"
                [context]="(res.alosBedDaysSaved | number) + ' from shorter stays + ' + (res.readmissionBedDaysSaved | number) + ' from avoided readmissions.'"
                [period]="res.regionId + ' Annual Impact'"
                source="derived"
                formula="(EstDischarges * ALOS_delta) + (EstDischarges * ReadmCut% * 5.2d)"
                inputs="Derived annual discharges at selected bed occupancy and stay/readmission levers"
              />
              <app-kpi-card
                label="Total Pounds Saved"
                [value]="'£' + (res.totalPoundsSavedGbp | number)"
                [context]="'£' + (res.bedPoundsSavedGbp | number) + ' bed-day value + £' + (res.medicinesPoundsSavedGbp | number) + ' medicines waste cut.'"
                [period]="res.regionId + ' Annual Impact'"
                source="derived"
                formula="(BedDaysSaved * £410) + (RegionalMedWasteGBP * MedCut%)"
                inputs="NHS excess bed-day unit cost (£410) & population-shared NHSBSA waste"
              />
              <app-kpi-card
                label="Carbon Avoided (CO2e)"
                [value]="(res.totalCo2eAvoidedTonnes | number: '1.1-1') + ' t'"
                [context]="(res.bedCo2eAvoidedTonnes | number: '1.1-1') + ' t from bed-days + ' + (res.medicinesCo2eAvoidedTonnes | number: '1.1-1') + ' t from wasted stock.'"
                [period]="res.regionId + ' Annual Impact'"
                source="derived"
                formula="(BedDaysSaved * 21.875 kg / 1000) + (MedWasteCO2e * MedCut%)"
                inputs="Acute bed-day carbon factor & Greener NHS 25% medicines share"
              />
            </div>

            <!-- AI Plain-English Briefing Panel -->
            <div class="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-2">
                  <app-icon name="summarize" iconClass="w-[18px] h-[18px] text-teal-800" />
                  <h2 class="text-sm font-semibold text-slate-900">Plain-English Decision Brief</h2>
                  <span
                    [class]="explanationMode() === 'gemini'
                      ? 'inline-flex items-center rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800'
                      : 'inline-flex items-center rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900'"
                  >
                    {{ explanationMode() === 'gemini' ? 'AI-generated' : 'Template (AI unavailable)' }}
                  </span>
                </div>
                <button
                  type="button"
                  (click)="requestAiBrief()"
                  [disabled]="explaining()"
                  class="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <app-icon name="auto_awesome" iconClass="w-[15px] h-[15px]" />
                  <span>{{ explaining() ? 'Generating...' : 'Refresh AI Explanation' }}</span>
                </button>
              </div>

              <p class="text-sm text-slate-700 leading-relaxed">
                {{ explanationText() }}
              </p>

              <div class="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                <span>
                  Source: {{ explanationMode() === 'gemini' ? 'AI-generated' : 'Template (AI unavailable)' }}
                </span>
                <span>Human approval required before any operational change.</span>
              </div>
            </div>

            <app-association-caveat
              detail="What-If estimates model capacity from beds_per_1000 and user-adjustable occupancy/capture assumptions; real clinical rollout requires local ward and pharmacy sign-off."
            />

            <!-- Human-in-the-loop Governance Action Bar -->
            <div class="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 class="text-sm font-semibold text-slate-900">Governance Decision</h3>
                  <p class="text-xs text-slate-500">
                    Nothing changes until a manager approves, edits, or rejects. Every decision writes to the audit log.
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    (click)="submitDecision('Approved')"
                    class="inline-flex items-center gap-1.5 rounded-md bg-teal-800 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-900 whitespace-nowrap cursor-pointer"
                  >
                    <app-icon name="check_circle" iconClass="w-4 h-4" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    (click)="submitDecision('Edited & Approved')"
                    class="inline-flex items-center gap-1.5 rounded-md border border-teal-700 bg-white px-3.5 py-2 text-xs font-medium text-teal-900 hover:bg-teal-50 whitespace-nowrap cursor-pointer"
                  >
                    <app-icon name="edit" iconClass="w-4 h-4" />
                    <span>Edit &amp; Approve</span>
                  </button>
                  <button
                    type="button"
                    (click)="submitDecision('Rejected')"
                    class="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-white px-3.5 py-2 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap cursor-pointer"
                  >
                    <app-icon name="cancel" iconClass="w-4 h-4" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>

              @if (lastRecordedId(); as recId) {
                <div
                  role="status"
                  class="rounded-md border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-800"
                >
                  <span>
                    Logged decision <span class="font-mono font-semibold">{{ recId }}</span> ({{ lastRecordedDecision() }}) for <span class="font-mono">{{ reg.region_id }}</span>.
                  </span>
                  <a routerLink="/audit-log" class="font-semibold text-teal-900 underline underline-offset-2">
                    Open Audit Log &rarr;
                  </a>
                </div>
              }
            </div>
          </section>
        </div>
      }
    </div>
  `,
})
export class WhatIf {
  readonly data = inject(CareflowData);
  readonly audit = inject(AuditLogStore);
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);

  readonly leverForm = new FormGroup({
    targetAlosDays: new FormControl<number>(6.8, {nonNullable: true}),
    medicinesWasteCutPct: new FormControl<number>(10, {nonNullable: true}),
    readmissionCutPctPoints: new FormControl<number>(0, {nonNullable: true}),
    assumedBedOccupancyPct: new FormControl<number>(85, {nonNullable: true}),
    turnoverCapturePct: new FormControl<number>(50, {nonNullable: true}),
    reviewer: new FormControl<string>('Operations Director (Board)', {nonNullable: true}),
    rationale: new FormControl<string>('', {nonNullable: true}),
  });

  readonly leverValues = signal({
    targetAlosDays: 6.8,
    medicinesWasteCutPct: 10,
    readmissionCutPctPoints: 0,
    assumedBedOccupancyPct: 85,
    turnoverCapturePct: 50,
  });

  readonly explaining = signal(false);
  readonly explanationText = signal(
    'Adjust scenario levers or click "Refresh AI Explanation" to generate an operational briefing for the selected region.',
  );
  readonly explanationMode = signal<'gemini' | 'template-fallback'>('template-fallback');

  readonly lastRecordedId = signal<string | null>(null);
  readonly lastRecordedDecision = signal<AuditDecision | null>(null);

  readonly regionOptions = computed(() => {
    const f = this.data.filteredRegions();
    return f.length > 0 ? f : (this.data.overview()?.regions ?? []);
  });

  readonly activeRegion = computed(() => this.data.selectedRegion());
  readonly minAlos = computed(() => {
    const r = this.activeRegion();
    return r ? Math.max(4.0, Number((r.peer_best_alos_days - 0.3).toFixed(1))) : 4.5;
  });

  readonly impactResult = computed(() => {
    const r = this.activeRegion();
    if (!r) return null;
    return calculateWhatIfImpact(r, this.leverValues());
  });

  private initializedForRegion: string | null = null;

  constructor() {
    this.leverForm.valueChanges.subscribe((val) => {
      this.leverValues.set({
        targetAlosDays: Number(val.targetAlosDays ?? 6.8),
        medicinesWasteCutPct: Number(val.medicinesWasteCutPct ?? 10),
        readmissionCutPctPoints: Number(val.readmissionCutPctPoints ?? 0),
        assumedBedOccupancyPct: Number(val.assumedBedOccupancyPct ?? 85),
        turnoverCapturePct: Number(val.turnoverCapturePct ?? 50),
      });
    });

    effect(() => {
      const reg = this.activeRegion();
      const seed = this.data.overview()?.headline.seeded_what_if;
      if (!reg || !seed) return;
      if (this.initializedForRegion !== reg.region_id) {
        this.initializedForRegion = reg.region_id;
        const isSeededRegion = reg.region_id === seed.region_id;
        const targetAlos = isSeededRegion
          ? seed.target_alos_days
          : Number(Math.max(reg.peer_best_alos_days, (reg.alos_days + reg.peer_best_alos_days) / 2).toFixed(1));
        this.leverForm.patchValue(
          {
            targetAlosDays: targetAlos,
            medicinesWasteCutPct: seed.medicines_waste_cut_pct,
            readmissionCutPctPoints: seed.readmission_cut_pp,
            assumedBedOccupancyPct: seed.assumed_bed_occupancy_pct,
            turnoverCapturePct: seed.turnover_capture_pct,
            rationale: `${reg.region_id} midpoint pilot toward ${reg.peer_best_id} (${targetAlos.toFixed(1)}d stay) with ${seed.medicines_waste_cut_pct}% medicines waste cut.`,
          },
          {emitEvent: true},
        );
        if (isPlatformBrowser(this.platformId)) {
          void this.requestAiBrief();
        }
      }
    });
  }

  onRegionChange(event: Event): void {
    const el = event.target as HTMLSelectElement;
    this.data.selectedRegionId.set(el.value);
    this.lastRecordedId.set(null);
  }

  resetToSeededBaseline(): void {
    const seed = this.data.overview()?.headline.seeded_what_if;
    if (!seed) return;
    this.data.selectedRegionId.set(seed.region_id);
    this.initializedForRegion = seed.region_id;
    this.leverForm.patchValue({
      targetAlosDays: seed.target_alos_days,
      medicinesWasteCutPct: seed.medicines_waste_cut_pct,
      readmissionCutPctPoints: seed.readmission_cut_pp,
      assumedBedOccupancyPct: seed.assumed_bed_occupancy_pct,
      turnoverCapturePct: seed.turnover_capture_pct,
      rationale: `Seeded baseline (${seed.region_id}): cut stays from ${seed.baseline_alos_days.toFixed(2)}d to ${seed.target_alos_days.toFixed(1)}d toward peer ${seed.peer_best_id} with ${seed.medicines_waste_cut_pct}% medicines waste cut.`,
    });
    void this.requestAiBrief();
  }

  async requestAiBrief(): Promise<void> {
    const reg = this.activeRegion();
    const res = this.impactResult();
    if (!reg || !res || !isPlatformBrowser(this.platformId)) return;

    this.explaining.set(true);
    try {
      const reply = await firstValueFrom(
        this.http.post<ExplainResponse>('/api/explain', {
          regionId: reg.region_id,
          regionName: reg.region_name,
          countryName: reg.country_name,
          baselineAlosDays: reg.alos_days,
          targetAlosDays: res.targetAlosDays,
          medicinesWasteCutPct: this.leverValues().medicinesWasteCutPct,
          readmissionCutPctPoints: this.leverValues().readmissionCutPctPoints,
          assumedBedOccupancyPct: res.assumedBedOccupancyPct,
          turnoverCapturePct: res.turnoverCapturePct,
          patientsGained: res.patientsGained,
          patientsGainedPct: res.patientsGainedPct,
          totalBedDaysSaved: res.totalBedDaysSaved,
          totalPoundsSavedGbp: res.totalPoundsSavedGbp,
          totalCo2eAvoidedTonnes: res.totalCo2eAvoidedTonnes,
          peerBestId: reg.peer_best_id,
        }),
      );
      if (isDevMode()) {
        console.log('[What-If /api/explain] mode:', reply.mode, 'model:', reply.model);
      }
      this.explanationText.set(reply.explanation);
      this.explanationMode.set(reply.mode);
    } catch {
      this.explanationMode.set('template-fallback');
      if (isDevMode()) {
        console.log('[What-If /api/explain] mode: template-fallback (network error)');
      }
      this.explanationText.set(
        `Reducing length of stay in ${reg.region_name} (${reg.region_id}) from ${reg.alos_days}d to ${res.targetAlosDays}d saves ${res.totalBedDaysSaved.toLocaleString('en-GB')} estimated bed-days, enables an illustrative +${res.patientsGained.toLocaleString('en-GB')} additional patients (+${res.patientsGainedPct}%), saves £${res.totalPoundsSavedGbp.toLocaleString('en-GB')}, and avoids ${res.totalCo2eAvoidedTonnes.toLocaleString('en-GB')} t CO2e/yr. Manager approval is required.`,
      );
    } finally {
      this.explaining.set(false);
    }
  }

  submitDecision(decision: AuditDecision): void {
    const reg = this.activeRegion();
    const res = this.impactResult();
    if (!reg || !res) return;

    const raw = this.leverForm.getRawValue();
    const medWastePct = reg.medicines_annual_spend_gbp > 0
      ? ((reg.medicines_annual_waste_gbp / reg.medicines_annual_spend_gbp) * 100).toFixed(2)
      : '0.00';
    const entry = this.audit.recordDecision({
      reviewer: raw.reviewer,
      regionId: reg.region_id,
      regionName: reg.region_name,
      decision,
      beforeSummary: `ALOS ${reg.alos_days.toFixed(2)}d · Readm ${reg.readmission_30d_pct.toFixed(1)}% · Med waste ${medWastePct}%`,
      afterSummary:
        decision === 'Rejected'
          ? 'No change applied (proposal rejected)'
          : `Target ALOS ${res.targetAlosDays.toFixed(2)}d · Readm -${raw.readmissionCutPctPoints.toFixed(1)}pp · Med waste cut ${raw.medicinesWasteCutPct}% (Occ ${res.assumedBedOccupancyPct}%, Cap ${res.turnoverCapturePct}%)`,
      patientsGained: decision === 'Rejected' ? 0 : res.patientsGained,
      bedDaysSaved: decision === 'Rejected' ? 0 : res.totalBedDaysSaved,
      poundsSavedGbp: decision === 'Rejected' ? 0 : res.totalPoundsSavedGbp,
      co2eAvoidedTonnes: decision === 'Rejected' ? 0 : res.totalCo2eAvoidedTonnes,
      rationale: raw.rationale.trim() || `${decision} via What-If Copilot`,
    });

    this.lastRecordedId.set(entry.id);
    this.lastRecordedDecision.set(decision);
  }
}
