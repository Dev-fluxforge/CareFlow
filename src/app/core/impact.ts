export interface RegionImpactBaseline {
  region_id: string;
  region_name: string;
  country_code: string;
  country_name: string;
  population: number;
  total_beds: number;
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
  assumedBedOccupancyPct?: number; // user-adjustable assumption, default 85%
  turnoverCapturePct?: number; // user-adjustable assumption, default 50%
}

export interface WhatIfImpactResult {
  regionId: string;
  regionName: string;
  baselineAlosDays: number;
  targetAlosDays: number;
  alosReductionDays: number;
  estimatedAnnualAdmissions: number;
  assumedBedOccupancyPct: number;
  turnoverCapturePct: number;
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
  DEFAULT_ASSUMED_BED_OCCUPANCY_PCT: 85,
  DEFAULT_TURNOVER_CAPTURE_PCT: 50,
  CO2E_KG_PER_BED_DAY: 21.875,
  COST_PER_BED_DAY_GBP: 410,
  AVG_READMISSION_STAY_DAYS: 5.2,
  MEDICINES_WASTE_EMISSIONS_SHARE: 0.0375, // ~3.75% (£300m / £8bn) of regional medicines emissions sit in wasted stock
} as const;

export function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export function estimateAnnualDischarges(
  totalBeds: number,
  assumedBedOccupancyPct: number,
  baselineAlosDays: number,
): number {
  if (totalBeds <= 0 || baselineAlosDays <= 0) return 0;
  const occ = clamp(assumedBedOccupancyPct, 50, 99) / 100;
  return Math.round((totalBeds * occ * 365) / Math.max(1, baselineAlosDays));
}

export function calculateWhatIfImpact(
  region: RegionImpactBaseline,
  levers: WhatIfLevers,
): WhatIfImpactResult {
  const safeAlosTarget = clamp(levers.targetAlosDays, 3.0, region.alos_days);
  const safeMedCutPct = clamp(levers.medicinesWasteCutPct, 0, 100);
  const safeReadmCut = clamp(levers.readmissionCutPctPoints, 0, Math.min(5, region.readmission_30d_pct));
  const safeOccPct = clamp(
    levers.assumedBedOccupancyPct ?? IMPACT_CONSTANTS.DEFAULT_ASSUMED_BED_OCCUPANCY_PCT,
    60,
    98,
  );
  const safeCapturePct = clamp(
    levers.turnoverCapturePct ?? IMPACT_CONSTANTS.DEFAULT_TURNOVER_CAPTURE_PCT,
    10,
    100,
  );

  // Derive estimated annual discharges directly from beds_per_1000 * pop_k * occupancy * 365 / baseline ALOS
  const estimatedAnnualAdmissions =
    region.total_beds > 0
      ? estimateAnnualDischarges(region.total_beds, safeOccPct, region.alos_days)
      : region.annual_admissions;

  const alosReductionDays = Math.max(0, Number((region.alos_days - safeAlosTarget).toFixed(2)));
  const alosBedDaysSaved = Math.round(estimatedAnnualAdmissions * alosReductionDays);

  const readmissionEpisodesAvoided = estimatedAnnualAdmissions * (safeReadmCut / 100);
  const readmissionBedDaysSaved = Math.round(
    readmissionEpisodesAvoided * IMPACT_CONSTANTS.AVG_READMISSION_STAY_DAYS,
  );

  const totalBedDaysSaved = alosBedDaysSaved + readmissionBedDaysSaved;

  const patientsGained = Math.round(
    (alosBedDaysSaved / Math.max(1, safeAlosTarget)) * (safeCapturePct / 100),
  );
  const patientsGainedPct =
    estimatedAnnualAdmissions > 0
      ? Number(((patientsGained / estimatedAnnualAdmissions) * 100).toFixed(1))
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
    estimatedAnnualAdmissions,
    assumedBedOccupancyPct: safeOccPct,
    turnoverCapturePct: safeCapturePct,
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
