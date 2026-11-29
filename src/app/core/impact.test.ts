import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateWhatIfImpact,
  estimateAnnualDischarges,
  IMPACT_CONSTANTS,
  RegionImpactBaseline,
} from './impact';

// Official computed baseline for GBR-R09 (United Kingdom Region 09) vs GBR-R06 (United Kingdom Region 06)
const GBR_R09_SEED: RegionImpactBaseline = {
  region_id: 'GBR-R09',
  region_name: 'United Kingdom Region 09',
  country_code: 'GBR',
  country_name: 'United Kingdom',
  population: 9133000,
  total_beds: 19727,
  annual_admissions: 794844,
  alos_days: 7.7,
  peer_best_alos_days: 6.15,
  peer_best_id: 'GBR-R06',
  readmission_30d_pct: 11.53,
  medicines_annual_spend_gbp: 1066643309,
  medicines_annual_waste_gbp: 39999124,
  medicines_annual_co2e_tonnes: 833315.1,
};

test('estimateAnnualDischarges derives discharges from beds * occupancy * 365 / ALOS', () => {
  const discharges = estimateAnnualDischarges(19727, 85, 7.7);
  assert.equal(discharges, Math.round((19727 * 0.85 * 365) / 7.7));
});

test('GBR-R09 seeded scenario (6.9d stay, 10% medicines waste cut, 85% occ, 50% capture) produces consistent savings', () => {
  const result = calculateWhatIfImpact(GBR_R09_SEED, {
    targetAlosDays: 6.9,
    medicinesWasteCutPct: 10,
    readmissionCutPctPoints: 0,
    assumedBedOccupancyPct: IMPACT_CONSTANTS.DEFAULT_ASSUMED_BED_OCCUPANCY_PCT,
    turnoverCapturePct: IMPACT_CONSTANTS.DEFAULT_TURNOVER_CAPTURE_PCT,
  });

  const expectedDischarges = Math.round((19727 * 0.85 * 365) / 7.7);
  const expectedAlosSaved = Math.round(expectedDischarges * 0.8);

  assert.equal(result.assumedBedOccupancyPct, 85);
  assert.equal(result.turnoverCapturePct, 50);
  assert.equal(result.estimatedAnnualAdmissions, expectedDischarges);
  assert.equal(result.alosReductionDays, 0.8);
  assert.equal(result.alosBedDaysSaved, expectedAlosSaved);
  assert.equal(result.patientsGained, Math.round((expectedAlosSaved / 6.9) * 0.5));
  assert.equal(result.medicinesPoundsSavedGbp, Math.round(39999124 * 0.1));
  assert.equal(result.bedPoundsSavedGbp, Math.round(expectedAlosSaved * 410));
  assert.equal(result.totalPoundsSavedGbp, result.bedPoundsSavedGbp + result.medicinesPoundsSavedGbp);
  assert.ok(result.totalCo2eAvoidedTonnes > 10000);
});

test('Adjusting assumedBedOccupancyPct and turnoverCapturePct updates estimates transparently', () => {
  const baseline = calculateWhatIfImpact(GBR_R09_SEED, {
    targetAlosDays: 6.9,
    medicinesWasteCutPct: 0,
    readmissionCutPctPoints: 0,
    assumedBedOccupancyPct: 85,
    turnoverCapturePct: 50,
  });
  const higherCapture = calculateWhatIfImpact(GBR_R09_SEED, {
    targetAlosDays: 6.9,
    medicinesWasteCutPct: 0,
    readmissionCutPctPoints: 0,
    assumedBedOccupancyPct: 90,
    turnoverCapturePct: 75,
  });

  assert.ok(higherCapture.estimatedAnnualAdmissions > baseline.estimatedAnnualAdmissions);
  assert.ok(higherCapture.patientsGained > baseline.patientsGained);
});

test('Zero-lever baseline produces zero savings and zero patients gained', () => {
  const result = calculateWhatIfImpact(GBR_R09_SEED, {
    targetAlosDays: 7.7,
    medicinesWasteCutPct: 0,
    readmissionCutPctPoints: 0,
  });

  assert.equal(result.alosBedDaysSaved, 0);
  assert.equal(result.patientsGained, 0);
  assert.equal(result.totalPoundsSavedGbp, 0);
  assert.equal(result.totalCo2eAvoidedTonnes, 0);
});

test('Clamps out-of-range inputs safely (cannot increase ALOS above baseline or cut >100% waste)', () => {
  const result = calculateWhatIfImpact(GBR_R09_SEED, {
    targetAlosDays: 12.0,
    medicinesWasteCutPct: 150,
    readmissionCutPctPoints: -2,
    assumedBedOccupancyPct: 120,
    turnoverCapturePct: 200,
  });

  assert.equal(result.targetAlosDays, 7.7);
  assert.equal(result.alosBedDaysSaved, 0);
  assert.equal(result.medicinesPoundsSavedGbp, GBR_R09_SEED.medicines_annual_waste_gbp);
  assert.equal(result.readmissionBedDaysSaved, 0);
  assert.equal(result.assumedBedOccupancyPct, 98);
  assert.equal(result.turnoverCapturePct, 100);
});
