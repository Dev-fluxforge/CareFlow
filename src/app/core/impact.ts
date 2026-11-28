export interface RegionImpactBaseline {
  region_id: string;
  region_name: string;
  country_code: string;
  country_name: string;
  population: number;
  annual_admissions: number;
  alos_days: number;
  peer_best_alos_days: number;
  peer_best_id: string;
  readmission_30d_pct: number;
  medicines_annual_spend_gbp: number;
  medicines_annual_waste_gbp: number;
  medicines_annual_co2e_tonnes: number;
}

export interface WhatIfLevers {
  targetAlosDays: number;
  medicinesWasteCutPct: number; // 0 to 100 (% reduction in wasted medicines)
  readmissionCutPctPoints: number; // 0 to 5 percentage points reduction
}

export interface WhatIfImpactResult {
  regionId: string;
  regionName: string;
  baselineAlosDays: number;
  targetAlosDays: number;
  alosReductionDays: number;
  alosBedDaysSaved: number;
  readmissionBedDaysSaved: number;
  totalBedDaysSaved: number;
  patientsGained: number;
  patientsGainedPct: number;
  bedPoundsSavedGbp: number;
  medicinesPoundsSavedGbp: number;
  totalPoundsSavedGbp: number;
  bedCo2eAvoidedTonnes: number;
  medicinesCo2eAvoidedTonnes: number;
  totalCo2eAvoidedTonnes: number;
}

export const IMPACT_CONSTANTS = {
  BED_UTILIZATION_CAPTURE_RATE: 0.405,
  CO2E_KG_PER_BED_DAY: 21.875,
  COST_PER_BED_DAY_GBP: 410,
  AVG_READMISSION_STAY_DAYS: 5.2,
  MEDICINES_WASTE_EMISSIONS_SHARE: 0.0375, // ~3.75% (£300m / £8bn) of regional medicines emissions sit in wasted stock
} as const;

export function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export function calculateWhatIfImpact(
  region: RegionImpactBaseline,
  levers: WhatIfLevers,
): WhatIfImpactResult {
  const safeAlosTarget = clamp(levers.targetAlosDays, 3.5, region.alos_days);
  const safeMedCutPct = clamp(levers.medicinesWasteCutPct, 0, 100);
  const safeReadmCut = clamp(levers.readmissionCutPctPoints, 0, Math.min(5, region.readmission_30d_pct));

  const alosReductionDays = Math.max(0, Number((region.alos_days - safeAlosTarget).toFixed(2)));
  const alosBedDaysSaved = Math.round(region.annual_admissions * alosReductionDays);

  const readmissionEpisodesAvoided = region.annual_admissions * (safeReadmCut / 100);
  const readmissionBedDaysSaved = Math.round(
    readmissionEpisodesAvoided * IMPACT_CONSTANTS.AVG_READMISSION_STAY_DAYS,
  );

  const totalBedDaysSaved = alosBedDaysSaved + readmissionBedDaysSaved;

  const patientsGained = Math.round(
    (alosBedDaysSaved / Math.max(1, safeAlosTarget)) * IMPACT_CONSTANTS.BED_UTILIZATION_CAPTURE_RATE,
  );
  const patientsGainedPct =
    region.annual_admissions > 0
      ? Number(((patientsGained / region.annual_admissions) * 100).toFixed(1))
      : 0;

  const bedPoundsSavedGbp = Math.round(totalBedDaysSaved * IMPACT_CONSTANTS.COST_PER_BED_DAY_GBP);
  const medicinesPoundsSavedGbp = Math.round(
    region.medicines_annual_waste_gbp * (safeMedCutPct / 100),
  );
  const totalPoundsSavedGbp = bedPoundsSavedGbp + medicinesPoundsSavedGbp;

  const bedCo2eAvoidedTonnes = Number(
    ((totalBedDaysSaved * IMPACT_CONSTANTS.CO2E_KG_PER_BED_DAY) / 1000).toFixed(1),
  );
  const medicinesWastedCo2eBaseline =
    region.medicines_annual_co2e_tonnes * IMPACT_CONSTANTS.MEDICINES_WASTE_EMISSIONS_SHARE;
  const medicinesCo2eAvoidedTonnes = Number(
    (medicinesWastedCo2eBaseline * (safeMedCutPct / 100)).toFixed(1),
  );
  const totalCo2eAvoidedTonnes = Number(
    (bedCo2eAvoidedTonnes + medicinesCo2eAvoidedTonnes).toFixed(1),
  );

  return {
    regionId: region.region_id,
    regionName: region.region_name,
    baselineAlosDays: region.alos_days,
    targetAlosDays: Number(safeAlosTarget.toFixed(2)),
    alosReductionDays,
    alosBedDaysSaved,
    readmissionBedDaysSaved,
    totalBedDaysSaved,
    patientsGained,
    patientsGainedPct,
    bedPoundsSavedGbp,
    medicinesPoundsSavedGbp,
    totalPoundsSavedGbp,
    bedCo2eAvoidedTonnes,
    medicinesCo2eAvoidedTonnes,
    totalCo2eAvoidedTonnes,
  };
}
