import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateWhatIfImpact, RegionImpactBaseline} from './impact';

const GBR_R09_SEED: RegionImpactBaseline = {
  region_id: 'GBR-R09',
  region_name: 'South East Coast',
  country_code: 'GBR',
  country_name: 'United Kingdom',
  population: 6150000,
  annual_admissions: 580000,
  alos_days: 7.1,
  peer_best_alos_days: 5.5,
  peer_best_id: 'GBR-R06',
  readmission_30d_pct: 13.4,
  medicines_annual_spend_gbp: 727810651,
  medicines_annual_waste_gbp: 27292899,
  medicines_annual_co2e_tonnes: 568602,
};

test('GBR-R09 seeded scenario (6.3d stay, 10% medicines waste cut) produces consistent positive savings', () => {
  const result = calculateWhatIfImpact(GBR_R09_SEED, {
    targetAlosDays: 6.3,
    medicinesWasteCutPct: 10,
    readmissionCutPctPoints: 0,
  });

  assert.equal(result.alosReductionDays, 0.8);
  assert.equal(result.alosBedDaysSaved, 464000);
  assert.equal(result.patientsGained, Math.round((464000 / 6.3) * 0.405));
  assert.equal(result.medicinesPoundsSavedGbp, 2729290);
  assert.equal(result.bedPoundsSavedGbp, 464000 * 410);
  assert.equal(result.totalPoundsSavedGbp, result.bedPoundsSavedGbp + result.medicinesPoundsSavedGbp);
  assert.ok(result.totalCo2eAvoidedTonnes > 10000);
});

test('Zero-lever baseline produces zero savings and zero patients gained', () => {
  const result = calculateWhatIfImpact(GBR_R09_SEED, {
    targetAlosDays: 7.1,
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
  });

  assert.equal(result.targetAlosDays, 7.1);
  assert.equal(result.alosBedDaysSaved, 0);
  assert.equal(result.medicinesPoundsSavedGbp, GBR_R09_SEED.medicines_annual_waste_gbp);
  assert.equal(result.readmissionBedDaysSaved, 0);
});
