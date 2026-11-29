import {DecimalPipe} from '@angular/common';
import {ChangeDetectionStrategy, Component, inject, signal} from '@angular/core';
import {CareflowData} from '../../core/data';
import {CalcPopover} from '../../shared/calc-popover';
import {AppIcon} from '../../shared/icon';
import {KpiCard} from '../../shared/kpi-card';
import {SourceBadge} from '../../shared/source-badge';
import {StatePanel} from '../../shared/state-panel';

@Component({
  selector: 'app-medicines-waste',
  imports: [DecimalPipe, AppIcon, KpiCard, SourceBadge, CalcPopover, StatePanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 class="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
            Medicines Waste &amp; Carbon Module
          </h1>
          <p class="mt-1 text-sm text-slate-600 max-w-3xl">
            Published England prescribing waste and Greener NHS carbon figures paired with illustrative NHSBSA category, regional population allocation, and USAID African supply-chain estimates.
          </p>
        </div>
        <div class="flex items-center gap-3 shrink-0">
          <app-source-badge kind="illustrative" />
          <app-calc-popover
            title="UK Regional Medicines Allocation"
            formula="RegionShare = RegionPop / UKTotalPop; RegionWaste = £300m * RegionShare"
            inputs="Published England £300m waste on ~£8bn bill (~3.8%); 25% NHS emissions; regional population weights"
          />
        </div>
      </div>

      @if (data.loadingMedicines()) {
        <app-state-panel mode="loading" />
      } @else if (data.errorMedicines()) {
        <app-state-panel
          mode="error"
          [message]="data.errorMedicines()!"
          (action)="data.ensureMedicines()"
        />
      } @else if (data.medicines(); as med) {
        <!-- Explicit assumption banner -->
        <div role="note" class="rounded-lg border border-teal-200 bg-teal-50/60 p-4 flex items-start gap-3 text-xs text-slate-700">
          <app-icon name="public" iconClass="w-[18px] h-[18px] text-teal-800 mt-0.5" />
          <div class="space-y-1 leading-relaxed">
            <div class="font-semibold text-slate-900">
              Country-Level Join Assumption &amp; Illustrative Estimates
            </div>
            <p>{{ med.published_figures.allocation_assumption }}</p>
            <p class="text-slate-500">Cited published figures: {{ med.published_figures.source_citation }}</p>
          </div>
        </div>

        <!-- Published headline KPIs (only cited public figures carry 'external') -->
        <section class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <app-kpi-card
            label="Annual Medicines Waste (England)"
            [value]="'£' + ((med.published_figures.england_annual_waste_gbp / 1000000) | number: '1.0-0') + 'm'"
            [context]="'Estimated annual wasted medicines against an ~£' + ((med.published_figures.england_total_bill_gbp / 1000000000) | number: '1.0-0') + 'bn total prescribing bill (~' + (med.published_figures.england_waste_pct | number: '1.1-1') + '%).'"
            period="York / UCL School of Pharmacy"
            source="external"
            formula="£300,000,000 / £8,000,000,000 = 3.75% (~3.8%)"
            inputs="Published England NHS prescribing waste study"
          />
          <app-kpi-card
            label="Medicines Share of NHS Emissions"
            [value]="(med.published_figures.england_medicines_emissions_share_pct | number: '1.0-0') + '%'"
            [context]="'Roughly ' + ((med.published_figures.england_medicines_co2e_tonnes / 1000000) | number: '1.2-2') + ' MtCO2e/yr across manufacturing, cold chain, dispensing, and disposal.'"
            period="Greener NHS"
            source="external"
            formula="MedicinesCO2e / TotalNHSEnglandCO2e = 25%"
            inputs="Greener NHS Net Zero carbon footprint breakdown"
          />
          <app-kpi-card
            label="Inhalers Share of NHS Emissions"
            [value]="(med.published_figures.england_inhalers_emissions_share_pct | number: '1.0-0') + '%'"
            context="Propellant-driven pressurised metered-dose inhalers (pMDIs) drive high carbon intensity."
            period="Greener NHS"
            source="external"
            formula="InhalerPropellantCO2e / TotalNHSEnglandCO2e = 3%"
            inputs="Greener NHS respiratory propellant inventory"
          />
          <app-kpi-card
            label="10% Waste Cut Opportunity (UK)"
            [value]="'£' + (((med.published_figures.england_annual_waste_gbp * 0.10) / 1000000) | number: '1.1-1') + 'm / yr'"
            context="Illustrative, based on published figures: 10% cut across population-weighted UK regions."
            period="Illustrative Roll-up"
            source="illustrative"
            formula="0.10 * £300,000,000 shared across UK regions"
            inputs="Published England waste baseline * 10% intervention target"
          />
        </section>

        <!-- Sub-navigation inside Medicines Module -->
        <div class="inline-flex flex-wrap rounded-md border border-slate-200 bg-slate-100 p-0.5" role="group" aria-label="Medicines dataset view">
          <button
            type="button"
            (click)="activeView.set('nhsbsa')"
            [class]="activeView() === 'nhsbsa' ? 'bg-white text-slate-900 shadow-xs px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer' : 'text-slate-600 hover:text-slate-900 px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer'"
          >
            NHSBSA High-Waste Categories
          </button>
          <button
            type="button"
            (click)="activeView.set('regional')"
            [class]="activeView() === 'regional' ? 'bg-white text-slate-900 shadow-xs px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer' : 'text-slate-600 hover:text-slate-900 px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer'"
          >
            UK Regional Population Allocation
          </button>
          <button
            type="button"
            (click)="activeView.set('usaid')"
            [class]="activeView() === 'usaid' ? 'bg-white text-slate-900 shadow-xs px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer' : 'text-slate-600 hover:text-slate-900 px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer'"
          >
            USAID African Supply Chains
          </button>
        </div>

        @if (activeView() === 'nhsbsa') {
          <section class="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div class="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="text-base font-semibold text-slate-900">
                  NHSBSA English Prescribing &amp; Secondary Care High-Waste Groups
                </h2>
                <p class="text-xs text-slate-500">
                  Illustrative, based on published figures: category breakdown highlighting over-ordering flags, annual spend, estimated waste, and carbon impact.
                </p>
              </div>
              <app-source-badge kind="illustrative" />
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse text-xs">
                <thead>
                  <tr class="border-b border-slate-200 bg-slate-50 text-slate-600 font-medium">
                    <th class="py-2.5 px-4">BNF / Medicine Group</th>
                    <th class="py-2.5 px-3">Clinical Area</th>
                    <th class="py-2.5 px-3 text-right">Annual Spend (£m)</th>
                    <th class="py-2.5 px-3 text-right">Est. Waste (£m)</th>
                    <th class="py-2.5 px-3 text-right">CO2e (t/yr)</th>
                    <th class="py-2.5 px-3">Over-Ordering</th>
                    <th class="py-2.5 px-4">Suggested Pharmacist Action</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 tabular-nums">
                  @for (cat of med.nhsbsa_categories; track cat.bnf_chapter_code) {
                    <tr class="hover:bg-slate-50/70">
                      <td class="py-2.5 px-4">
                        <div class="font-medium text-slate-900">{{ cat.medicine_group }}</div>
                        <div class="font-mono text-[11px] text-slate-500">BNF {{ cat.bnf_chapter_code }}</div>
                      </td>
                      <td class="py-2.5 px-3 text-slate-700">{{ cat.clinical_area }}</td>
                      <td class="py-2.5 px-3 text-right font-mono text-slate-900">
                        £{{ (cat.annual_england_spend_gbp / 1000000) | number: '1.0-0' }}m
                      </td>
                      <td class="py-2.5 px-3 text-right font-mono font-semibold text-red-700">
                        £{{ (cat.estimated_annual_waste_gbp / 1000000) | number: '1.1-1' }}m
                      </td>
                      <td class="py-2.5 px-3 text-right font-mono text-slate-900">
                        {{ cat.annual_co2e_tonnes | number }}
                      </td>
                      <td class="py-2.5 px-3">
                        <span [class]="cat.over_ordering_risk === 'High' ? 'font-semibold text-red-700' : 'font-semibold text-amber-700'">
                          {{ cat.over_ordering_risk }} Risk
                        </span>
                      </td>
                      <td class="py-2.5 px-4 text-slate-700 max-w-xs">{{ cat.recommended_intervention }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </section>
        } @else if (activeView() === 'regional') {
          <section class="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div class="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="text-base font-semibold text-slate-900">
                  Population-Weighted Allocation Across UK Regions
                </h2>
                <p class="text-xs text-slate-500">
                  Illustrative, based on published figures: country-level £8.0bn spend and £300m waste distributed proportionally by synthetic UK regional population.
                </p>
              </div>
              <app-source-badge kind="derived" />
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse text-xs">
                <thead>
                  <tr class="border-b border-slate-200 bg-slate-50 text-slate-600 font-medium">
                    <th class="py-2.5 px-4">UK Region</th>
                    <th class="py-2.5 px-3 text-right">Pop Share</th>
                    <th class="py-2.5 px-3 text-right">Allocated Spend</th>
                    <th class="py-2.5 px-3 text-right">Allocated Waste</th>
                    <th class="py-2.5 px-3 text-right">10% Cut (£ Saved)</th>
                    <th class="py-2.5 px-4 text-right">10% Cut (CO2e t)</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 tabular-nums">
                  @for (u of med.uk_regional_allocation; track u.region_id) {
                    <tr class="hover:bg-slate-50/70">
                      <td class="py-2.5 px-4">
                        <span class="font-mono font-semibold text-slate-900">{{ u.region_id }}</span>
                        <span class="text-slate-400"> &middot; </span>
                        <span class="text-slate-800">{{ u.region_name }}</span>
                      </td>
                      <td class="py-2.5 px-3 text-right font-mono text-slate-700">{{ u.population_share_pct | number: '1.1-1' }}%</td>
                      <td class="py-2.5 px-3 text-right font-mono text-slate-900">
                        £{{ (u.allocated_spend_gbp / 1000000) | number: '1.1-1' }}m
                      </td>
                      <td class="py-2.5 px-3 text-right font-mono text-red-700 font-medium">
                        £{{ (u.allocated_waste_gbp / 1000000) | number: '1.1-1' }}m
                      </td>
                      <td class="py-2.5 px-3 text-right font-mono font-semibold text-teal-800">
                        £{{ (u.potential_10pct_cut_gbp / 1000000) | number: '1.2-2' }}m
                      </td>
                      <td class="py-2.5 px-4 text-right font-mono text-slate-900">
                        {{ (u.potential_10pct_cut_co2e_tonnes * 0.0375) | number: '1.0-0' }} t
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </section>
        } @else {
          <section class="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div class="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="text-base font-semibold text-slate-900">
                  USAID Supply Chain Shipment Pricing Extract (African Health Systems)
                </h2>
                <p class="text-xs text-slate-500">
                  Illustrative, based on published figures: demonstrates portability of CareFlow's waste and freight-carbon module to LMIC public-sector supply chains.
                </p>
              </div>
              <app-source-badge kind="illustrative" />
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse text-xs">
                <thead>
                  <tr class="border-b border-slate-200 bg-slate-50 text-slate-600 font-medium">
                    <th class="py-2.5 px-4">Country</th>
                    <th class="py-2.5 px-3">Commodity</th>
                    <th class="py-2.5 px-3">Mode</th>
                    <th class="py-2.5 px-3 text-right">Shipment Value</th>
                    <th class="py-2.5 px-3 text-right">Freight Markup</th>
                    <th class="py-2.5 px-3 text-right">Expiry Risk</th>
                    <th class="py-2.5 px-4">Recommended Supply Fix</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 tabular-nums">
                  @for (s of med.usaid_supply_chain; track s.country_code) {
                    <tr class="hover:bg-slate-50/70">
                      <td class="py-2.5 px-4 font-medium text-slate-900">{{ s.country_name }} ({{ s.country_code }})</td>
                      <td class="py-2.5 px-3 text-slate-800">{{ s.commodity_group }}</td>
                      <td class="py-2.5 px-3 font-mono text-slate-700">{{ s.shipment_mode }}</td>
                      <td class="py-2.5 px-3 text-right font-mono text-slate-900">&#36;{{ s.annual_shipment_value_usd | number }}</td>
                      <td class="py-2.5 px-3 text-right font-mono text-amber-700 font-semibold">{{ s.freight_markup_pct | number: '1.1-1' }}%</td>
                      <td class="py-2.5 px-3 text-right font-mono text-red-700">{{ s.expiry_spoilage_risk_pct | number: '1.1-1' }}%</td>
                      <td class="py-2.5 px-4 text-slate-700 max-w-xs">{{ s.recommended_intervention }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </section>
        }
      }
    </div>
  `,
})
export class MedicinesWaste {
  readonly data = inject(CareflowData);
  readonly activeView = signal<'nhsbsa' | 'regional' | 'usaid'>('nhsbsa');

  constructor() {
    void this.data.ensureMedicines();
  }
}
