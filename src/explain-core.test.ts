import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_TIMEOUT_MS,
  buildTemplateExplanation,
  DEFAULT_AI_MODEL,
  generateExplainBriefing,
  isValidExplainBody,
  resolveAiModel,
} from './explain-core';

test('AI_TIMEOUT_MS is 8 seconds and DEFAULT_AI_MODEL is gemini-2.5-flash', () => {
  assert.equal(AI_TIMEOUT_MS, 8000);
  assert.equal(DEFAULT_AI_MODEL, 'gemini-2.5-flash');
});

test('resolveAiModel respects AI_MODEL env var and falls back to default', () => {
  const prev = process.env['AI_MODEL'];
  try {
    delete process.env['AI_MODEL'];
    assert.equal(resolveAiModel(), DEFAULT_AI_MODEL);

    process.env['AI_MODEL'] = 'gemini-2.5-pro';
    assert.equal(resolveAiModel(), 'gemini-2.5-pro');
  } finally {
    if (prev === undefined) delete process.env['AI_MODEL'];
    else process.env['AI_MODEL'] = prev;
  }
});

test('generateExplainBriefing falls back to template-fallback when GEMINI_API_KEY is absent', async () => {
  const prevKey = process.env['GEMINI_API_KEY'];
  try {
    delete process.env['GEMINI_API_KEY'];
    const result = await generateExplainBriefing({
      regionId: 'GBR-R09',
      regionName: 'South East Coast',
      countryName: 'United Kingdom',
      baselineAlosDays: 7.1,
      targetAlosDays: 6.3,
      medicinesWasteCutPct: 10,
      readmissionCutPctPoints: 0,
      patientsGained: 29829,
      patientsGainedPct: 5.1,
      totalBedDaysSaved: 464000,
      totalPoundsSavedGbp: 192969290,
      totalCo2eAvoidedTonnes: 10252.4,
      peerBestId: 'GBR-R06',
    });

    assert.equal(result.mode, 'template-fallback');
    assert.equal(result.model, 'deterministic-template');
    assert.match(result.explanation, /GBR-R09/);
    assert.match(result.explanation, /association rather than guaranteed cause/i);
  } finally {
    if (prevKey === undefined) delete process.env['GEMINI_API_KEY'];
    else process.env['GEMINI_API_KEY'] = prevKey;
  }
});

test('isValidExplainBody rejects empty payloads and accepts regionId + regionName', () => {
  assert.equal(isValidExplainBody(null), false);
  assert.equal(isValidExplainBody({regionId: 'GBR-R09'}), false);
  assert.equal(isValidExplainBody({regionId: 'GBR-R09', regionName: 'South East Coast'}), true);
});

test('buildTemplateExplanation handles zero ALOS change cleanly', () => {
  const text = buildTemplateExplanation({
    regionId: 'GBR-R06',
    regionName: 'Thames Valley & Oxford',
    countryName: 'United Kingdom',
    baselineAlosDays: 5.5,
    targetAlosDays: 5.5,
    medicinesWasteCutPct: 10,
    readmissionCutPctPoints: 0,
    patientsGained: 0,
    patientsGainedPct: 0,
    totalBedDaysSaved: 0,
    totalPoundsSavedGbp: 2270000,
    totalCo2eAvoidedTonnes: 180,
  });

  assert.match(text, /Keeping average length of stay steady/);
});
